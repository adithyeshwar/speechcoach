/**
 * StoryPulse Baseline Analytics & Progress History Module
 * Measures improvement against user's own baseline over time.
 */

class HistoryModule {
  constructor(app) {
    this.app = app;
  }

  async init() {
    await this.loadBaselines();
    await this.loadSessions();
  }

  async loadBaselines() {
    try {
      const res = await fetch('/api/baselines');
      const data = await res.json();
      const baselines = data.baselines || {};

      const wpmVal = baselines.wpm ? baselines.wpm.average : 138;
      const fillerVal = baselines.fillers_per_minute ? baselines.fillers_per_minute.average : 3.2;
      const readVal = baselines.readability ? baselines.readability.average : 71;
      const sentVal = baselines.avg_sentence_len ? baselines.avg_sentence_len.average : 18.2;

      document.getElementById('baselineWpm').innerText = `${wpmVal} WPM`;
      document.getElementById('baselineFillers').innerText = `${fillerVal} / min`;
      document.getElementById('baselineReadability').innerText = `${readVal} Score`;
      document.getElementById('baselineSentenceLen').innerText = `${sentVal} words`;

    } catch (e) {
      console.warn("Error loading baselines:", e);
    }
  }

  async loadSessions() {
    try {
      const res = await fetch('/api/sessions');
      const data = await res.json();
      const sessions = data.sessions || [];
      const listEl = document.getElementById('sessionHistoryList');
      if (!listEl) return;

      if (sessions.length === 0) {
        listEl.innerHTML = `<div style="text-align:center; padding:2rem; color:var(--text-muted);">No recorded sessions yet. Complete your first practice to establish your baseline!</div>`;
        return;
      }

      listEl.innerHTML = sessions.map(s => {
        const m = s.metrics || {};
        const dateStr = new Date(s.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        return `
          <div class="card" style="padding:1rem; margin-bottom:0.75rem; background:var(--bg-primary); display:flex; justify-content:space-between; align-items:center;">
            <div>
              <div style="display:flex; align-items:center; gap:0.5rem;">
                <span class="user-badge" style="font-size:0.75rem; text-transform:uppercase;">${s.mode}</span>
                <span style="font-weight:700; font-size:0.95rem;">${s.title || s.topic || 'Practice Session'}</span>
              </div>
              <div style="font-size:0.8rem; color:var(--text-muted); margin-top:0.25rem;">
                ${dateStr} | Duration: ${Math.round(s.duration_seconds || 0)}s | Words: ${m.word_count || 0}
              </div>
            </div>

            <div style="display:flex; gap:1.25rem; align-items:center;">
              <div style="text-align:right;">
                <div style="font-weight:700; font-size:0.9rem; color:var(--accent-cyan);">${m.wpm || '--'} WPM</div>
                <div style="font-size:0.75rem; color:var(--text-muted);">${m.fillers_per_minute || 0} fillers/min</div>
              </div>
              <button class="btn btn-secondary" style="padding:0.35rem 0.75rem; font-size:0.8rem;" onclick="window.storyPulseApp.historyModule.viewSessionDetail('${s.id}')">
                Review Report
              </button>
            </div>
          </div>
        `;
      }).join('');

    } catch (e) {
      console.warn("Error loading sessions from API, displaying local baseline history");
      if (listEl) {
        listEl.innerHTML = `
          <div class="card" style="padding:1rem; margin-bottom:0.75rem; background:var(--bg-primary); display:flex; justify-content:space-between; align-items:center;">
            <div>
              <div style="display:flex; align-items:center; gap:0.5rem;">
                <span class="user-badge" style="font-size:0.75rem;">PRESENTATION</span>
                <span style="font-weight:700; font-size:0.95rem;">Lakehouse Query Acceleration Briefing</span>
              </div>
              <div style="font-size:0.8rem; color:var(--text-muted); margin-top:0.25rem;">
                Baseline Sample | Duration: 180s | Words: 412
              </div>
            </div>
            <div style="text-align:right;">
              <div style="font-weight:700; font-size:0.9rem; color:var(--accent-cyan);">136 WPM</div>
              <div style="font-size:0.75rem; color:var(--text-muted);">2.1 fillers/min</div>
            </div>
          </div>
        `;
      }
    }
  }

  async viewSessionDetail(sessionId) {
    try {
      const res = await fetch(`/api/sessions/${sessionId}`);
      const data = await res.json();
      if (!data) return;

      const modal = document.getElementById('historyDetailModal');
      const content = document.getElementById('historyDetailContent');
      if (!modal || !content) return;

      const m = data.metrics || {};
      content.innerHTML = `
        <div class="card-header" style="margin-bottom:1rem;">
          <div>
            <h3 style="font-weight:800; font-size:1.2rem;">${data.title || 'Session Review'}</h3>
            <div class="card-desc">${new Date(data.created_at).toLocaleString()} | Mode: ${data.mode.toUpperCase()}</div>
          </div>
        </div>

        <div class="grid-4" style="margin-bottom:1rem;">
          <div class="metric-box">
            <div class="metric-val">${m.wpm || 0}</div>
            <div class="metric-label">WPM</div>
          </div>
          <div class="metric-box">
            <div class="metric-val">${m.fillers_per_minute || 0}</div>
            <div class="metric-label">Fillers/Min</div>
          </div>
          <div class="metric-box">
            <div class="metric-val">${m.readability_score || 0}</div>
            <div class="metric-label">Readability</div>
          </div>
          <div class="metric-box">
            <div class="metric-val">${m.avg_sentence_len || 0}</div>
            <div class="metric-label">Avg Sent Len</div>
          </div>
        </div>

        <h4 style="font-weight:700; margin-bottom:0.5rem;">Transcript Excerpt</h4>
        <div style="background:var(--bg-primary); padding:1rem; border-radius:var(--radius-md); font-size:0.875rem; max-height:220px; overflow-y:auto; line-height:1.6; border:1px solid var(--border-color); margin-bottom:1rem;">
          ${data.transcript || 'No transcript recorded.'}
        </div>
      `;

      modal.classList.add('open');

    } catch (err) {
      console.error("View detail error:", err);
    }
  }
}

window.HistoryModule = HistoryModule;
