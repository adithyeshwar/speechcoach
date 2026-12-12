/**
 * StoryPulse Shared API, Safe JSON, Local Telemetry & Offline Persistence Helper
 * Ensures seamless operation both with local Python/SQLite backend and static hosting (Netlify/GitHub Pages).
 */

const StoryPulseAPI = (() => {
  const SESSIONS_KEY = 'storypulse_local_sessions';
  const BASELINES_KEY = 'storypulse_local_baselines';

  const DEFAULT_BASELINES = {
    wpm: { average: 142.0, samples: 1, total: 142.0 },
    fillers_per_minute: { average: 3.8, samples: 1, total: 3.8 },
    readability: { average: 68.5, samples: 1, total: 68.5 },
    avg_sentence_len: { average: 19.4, samples: 1, total: 19.4 }
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function fetchJson(url, options = {}) {
    try {
      const res = await fetch(url, options);
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !contentType.includes('application/json')) {
        return null;
      }
      return await res.json();
    } catch (err) {
      return null;
    }
  }

  function analyzeTelemetryLocal(transcript, durationSeconds = 0) {
    const text = (transcript || '').trim();
    const words = text.match(/\b[A-Za-z0-9_']+\b/g) || [];
    const wordCount = words.length;

    let durSec = Number(durationSeconds) || 0;
    if (durSec <= 0) {
      durSec = Math.max(10, (wordCount / 135) * 60);
    }
    const durMin = Math.max(0.1, durSec / 60.0);
    const wpm = Math.round((wordCount / durMin) * 10) / 10;

    const fillerRegex = /\b(um|uh|er|ah|like|you know|basically|actually|literally|sort of|kind of|to be honest|i mean|right now|at the end of the day)\b/gi;
    const fillerMatches = text.match(fillerRegex) || [];
    const totalFillers = fillerMatches.length;
    const fillersPerMin = Math.round((totalFillers / durMin) * 10) / 10;

    const sentences = text.split(/[.!?]+/).map(s => s.trim()).filter(Boolean);
    const sentenceLengths = sentences.map(s => (s.match(/\b\w+\b/g) || []).length);
    const avgSentenceLen = sentenceLengths.length
      ? Math.round((sentenceLengths.reduce((a, b) => a + b, 0) / sentenceLengths.length) * 10) / 10
      : 0;
    const runOnCount = sentenceLengths.filter(len => len > 32).length;

    let syllables = 0;
    words.forEach(w => {
      const lower = w.toLowerCase();
      let count = (lower.match(/[aeiouy]+/g) || []).length;
      if (lower.endsWith('e') && !lower.endsWith('le') && count > 1) count -= 1;
      syllables += Math.max(1, count);
    });

    let readability = 70.0;
    if (wordCount > 0 && sentences.length > 0) {
      const fre = 206.835 - 1.015 * (wordCount / sentences.length) - 84.6 * (syllables / wordCount);
      readability = Math.round(Math.max(0, Math.min(100, fre)) * 10) / 10;
    }

    return {
      word_count: wordCount,
      duration_seconds: Math.round(durSec * 10) / 10,
      wpm,
      total_fillers: totalFillers,
      fillers_per_minute: fillersPerMin,
      filler_percentage: wordCount > 0 ? Math.round((totalFillers / wordCount) * 1000) / 10 : 0,
      sentence_count: sentences.length,
      avg_sentence_len: avgSentenceLen,
      run_on_count: runOnCount,
      readability_score: readability
    };
  }

  function loadLocalSessions() {
    try {
      const raw = localStorage.getItem(SESSIONS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function loadLocalBaselines() {
    try {
      const raw = localStorage.getItem(BASELINES_KEY);
      return raw ? JSON.parse(raw) : JSON.parse(JSON.stringify(DEFAULT_BASELINES));
    } catch {
      return JSON.parse(JSON.stringify(DEFAULT_BASELINES));
    }
  }

  function saveLocalSession(session) {
    const sessions = loadLocalSessions().filter(s => s.id !== session.id);
    sessions.unshift(session);
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions.slice(0, 25)));
    } catch {}

    const m = session.metrics || {};
    const baselines = loadLocalBaselines();
    const updates = {
      wpm: m.wpm,
      fillers_per_minute: m.fillers_per_minute,
      readability: m.readability_score,
      avg_sentence_len: m.avg_sentence_len
    };

    Object.entries(updates).forEach(([key, val]) => {
      if (typeof val === 'number' && val > 0) {
        const entry = baselines[key] || { average: 0, samples: 0, total: 0 };
        const prevTotal = typeof entry.total === 'number' ? entry.total : entry.average * entry.samples;
        const nextSamples = (entry.samples || 0) + 1;
        const nextTotal = prevTotal + val;
        baselines[key] = {
          total: nextTotal,
          samples: nextSamples,
          average: Math.round((nextTotal / nextSamples) * 10) / 10
        };
      }
    });

    try {
      localStorage.setItem(BASELINES_KEY, JSON.stringify(baselines));
    } catch {}
  }

  async function saveSession(payload) {
    const session = {
      id: payload.id || `sess_${Date.now()}`,
      mode: payload.mode || 'presentation',
      title: payload.title || `${(payload.mode || 'Session').toUpperCase()} Practice`,
      topic: payload.topic || '',
      audience: payload.audience || '',
      duration_seconds: payload.duration_seconds || 0,
      transcript: payload.transcript || '',
      metrics: payload.metrics || {},
      feedback: payload.feedback || {},
      created_at: payload.created_at || new Date().toISOString()
    };

    saveLocalSession(session);
    const serverRes = await fetchJson('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(session)
    });
    return serverRes || { status: 'saved_local', session_id: session.id };
  }

  async function getSessions() {
    const data = await fetchJson('/api/sessions');
    if (data && Array.isArray(data.sessions)) {
      return data.sessions;
    }
    return loadLocalSessions();
  }

  async function getSessionById(sessionId) {
    const data = await fetchJson(`/api/sessions/${encodeURIComponent(sessionId)}`);
    if (data && data.id) return data;
    return loadLocalSessions().find(s => s.id === sessionId) || null;
  }

  async function getBaselines() {
    const data = await fetchJson('/api/baselines');
    if (data && data.baselines) return data.baselines;
    return loadLocalBaselines();
  }

  return {
    escapeHtml,
    fetchJson,
    analyzeTelemetryLocal,
    saveSession,
    getSessions,
    getSessionById,
    getBaselines
  };
})();

window.StoryPulseAPI = StoryPulseAPI;
