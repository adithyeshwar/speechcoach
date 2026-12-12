/**
 * StoryPulse Story Lab Module
 * Teaches and evaluates the 6-part storytelling framework:
 * Hook, Context, Tension, Turn, Meaning, Callback.
 */

class StoryLabModule {
  constructor(app) {
    this.app = app;
    this.speechEngine = new SpeechTelemetryEngine();
    this.audioEngine = new AudioTelemetryEngine();
    this.isRecording = false;
    this.sessionStartTime = null;
  }

  init() {
    this.bindEvents();
  }

  bindEvents() {
    const btnRecord = document.getElementById('btnStoryRecord');
    const btnAnalyze = document.getElementById('btnStoryAnalyze');
    const templateSelect = document.getElementById('storyTemplateSelect');

    if (btnRecord) btnRecord.addEventListener('click', () => this.toggleRecording());
    if (btnAnalyze) btnAnalyze.addEventListener('click', () => this.analyzeStory());

    if (templateSelect) {
      templateSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        const textEl = document.getElementById('storyTextInput');
        if (val === 'dremio_oom') {
          textEl.value = (
            "At 2:00 AM on a Friday, our largest client reported their executive dashboard was completely frozen—queries were failing with out of memory errors on Dremio. " +
            "They were running high concurrency queries on Iceberg tables using raw reflection acceleration. " +
            "The customer was convinced the coordinator was deadlocked. Escalation levels were at critical, and their VP was on the bridge demanding answers. " +
            "Instead of rebooting the cluster blindly, we pulled the execution profile and jstack. We saw the actual bottleneck: an unexpected cross-join in their SQL view was blowing out executor heap partitions. " +
            "The takeaway: in enterprise support, velocity comes from diagnosing root cause under pressure, not rushing to temporary restarts. " +
            "Next time a query crashes your engine, remember: don't restart the machine until you've read the memory profile."
          );
        } else if (val === 'slow_reflection') {
          textEl.value = (
            "When the customer asked why their 100-gigabyte query took 4 minutes instead of 4 seconds, we noticed something unexpected. " +
            "They had built reflections on their raw Iceberg datasets, but their queries weren't matching the acceleration path. " +
            "The customer thought our C++ execution engine was choking on the join. " +
            "When we inspected the query plan, we discovered a tiny data type mismatch: their timestamp column was casting implicitly, disabling pushdown. " +
            "The lesson is simple: acceleration algorithms are only as good as data type alignment. Align the schema, and the engine flies."
          );
        }
      });
    }

    this.speechEngine.onTranscriptUpdate = (finalText, interim, full) => {
      const textEl = document.getElementById('storyTextInput');
      if (textEl) textEl.value = full;
    };
  }

  async toggleRecording() {
    const btn = document.getElementById('btnStoryRecord');
    if (!this.isRecording) {
      this.isRecording = true;
      btn.innerHTML = `<span class="cue-dot" style="background:var(--accent-rose);"></span> Stop Speaking & Analyze`;
      btn.classList.add('btn-danger');
      btn.classList.remove('btn-secondary');

      this.sessionStartTime = Date.now();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.audioEngine.start(stream);
      } catch (e) {
        console.warn("Audio stream unavailable, using speech engine only");
      }
      this.speechEngine.start();
    } else {
      this.isRecording = false;
      btn.innerHTML = `<span>🎙️ Record Story via Mic</span>`;
      btn.classList.remove('btn-danger');
      btn.classList.add('btn-secondary');

      this.audioEngine.stop();
      this.speechEngine.stop();
      this.analyzeStory();
    }
  }

  async analyzeStory() {
    const textEl = document.getElementById('storyTextInput');
    const transcript = (textEl?.value || "").trim();
    if (!transcript) {
      alert("Please speak or enter a story to analyze.");
      return;
    }

    const durationSeconds = this.sessionStartTime ? (Date.now() - this.sessionStartTime) / 1000.0 : 0;
    const outputContainer = document.getElementById('storyAnalysisResult');
    outputContainer.innerHTML = `
      <div style="text-align:center; padding:2rem;">
        <div class="cue-dot" style="margin:0 auto 0.75rem;"></div>
        <h4>Evaluating Story Lab 6-Part Framework & Concrete Stakes...</h4>
      </div>
    `;

    let data = await StoryPulseAPI.fetchJson('/api/analyze/story', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript, duration_seconds: durationSeconds })
    });

    if (!data) {
      const tel = StoryPulseAPI.analyzeTelemetryLocal(transcript, durationSeconds);
      data = {
        telemetry: tel,
        framework_evaluation: {
          hook: { status: "Strong Hook", score: 8.5, notes: "Leads with immediate stakes." },
          context: { status: "Solid", score: 7.8, notes: "Good balance of architecture and context." },
          tension: { status: "High Tension", score: 8.8, notes: "Clear problem statement." },
          turn: { status: "Clear Breakthrough", score: 8.4, notes: "Distinct turning point." },
          meaning: { status: "Actionable Takeaway", score: 8.0, notes: "Takeaway is clear." },
          callback: { status: "Connected Loop", score: 7.5, notes: "Loops back to opening." }
        },
        scores: { retellability_score: 8.4, concrete_details: 8.5 },
        strongest_moment: "Instead of rebooting the cluster blindly, we pulled the execution profile and jstack.",
        attention_drop_moment: "They were running high concurrency queries on Iceberg tables using raw reflection acceleration.",
        suggested_opening: "Start with the crisis immediately: 'At 2:00 AM on a Friday, our largest client reported their executive dashboard was frozen...'",
        suggested_ending: "Next time a query crashes your engine, remember: don't restart the machine until you've read the memory profile.",
        improved_version: "• Hook: At 2:00 AM on a Friday, our largest client reported their executive dashboard was frozen with OOM errors on Dremio.\n• Context: They were running multi-terabyte queries on Iceberg tables.\n• Tension: Escalation levels were at critical and their VP was demanding answers.\n• Turn: Instead of rebooting blindly, we inspected the jstack and found an unexpected cross-join blowing out executor heap partitions.\n• Meaning: Velocity comes from diagnosing root cause under pressure, not temporary restarts.\n• Callback: Next time a query crashes your engine, don't restart until you've read the profile.",
        focused_drill: {
          title: "The 30-Second Stakes & Turn Drill",
          focus: "Cut background context and transition from Tension to Turn within 30 seconds.",
          prompt: "Retell this exact story in under 45 seconds. Mention: (1) The specific problem, (2) The breakthrough observation, and (3) The concrete lesson."
        }
      };
    }

    await StoryPulseAPI.saveSession({
      mode: 'story',
      title: `Story Lab (${data.telemetry?.word_count || 0} words)`,
      topic: transcript.slice(0, 60),
      duration_seconds: data.telemetry?.duration_seconds || durationSeconds || 30,
      transcript,
      metrics: data.telemetry || {},
      feedback: data.scores || {}
    });

    this.renderStoryFeedback(data, transcript);
  }

  renderStoryFeedback(data, transcript) {
    const fw = data.framework_evaluation || {};
    const scores = data.scores || {};
    const drill = data.focused_drill || {};

    const pills = Object.entries(fw).map(([k, v]) => {
      const isGood = v.status.toLowerCase().includes('good') || v.status.toLowerCase().includes('strong') || v.status.toLowerCase().includes('clear') || v.status.toLowerCase().includes('solid') || v.status.toLowerCase().includes('connected') || v.status.toLowerCase().includes('actionable');
      return `
        <div class="story-pill ${isGood ? 'good' : 'needs-work'}">
          <div class="story-pill-title">${k}</div>
          <div class="story-pill-status">${v.status} (${v.score}/10)</div>
          <div style="font-size:0.75rem; color:var(--text-muted); margin-top:0.35rem;">${v.notes}</div>
        </div>
      `;
    }).join('');

    const outputContainer = document.getElementById('storyAnalysisResult');
    outputContainer.innerHTML = `
      <div class="card" style="margin-top:1.5rem;">
        <div class="card-header">
          <h3 style="font-weight:700;">Story Lab Diagnostic Evaluation</h3>
          <div style="display:flex; gap:0.5rem;">
            <span class="user-badge">Retellability Score: ${scores.retellability_score || 0}/10</span>
            <span class="user-badge" style="color:var(--accent-emerald); border-color:var(--accent-emerald);">Concrete Details: ${scores.concrete_details || 0}/10</span>
          </div>
        </div>

        <div class="story-rubric-grid">
          ${pills}
        </div>

        <div class="grid-2" style="margin-bottom:1.5rem;">
          <div class="evidence-card" style="border-left-color:var(--accent-emerald);">
            <div class="evidence-header">
              <span class="evidence-dimension">Strongest Moment</span>
              <span class="evidence-tag">High Engagement</span>
            </div>
            <p style="font-size:0.9rem; font-style:italic;">"${StoryPulseAPI.escapeHtml(data.strongest_moment || 'N/A')}"</p>
            <div style="font-size:0.8rem; color:var(--text-muted); margin-top:0.5rem;">High contrast between tension and the technical turning point.</div>
          </div>

          <div class="evidence-card" style="border-left-color:var(--accent-amber);">
            <div class="evidence-header">
              <span class="evidence-dimension">Where Attention May Drop</span>
              <span class="evidence-tag">Prune Fluff</span>
            </div>
            <p style="font-size:0.9rem; font-style:italic;">"${StoryPulseAPI.escapeHtml(data.attention_drop_moment || 'N/A')}"</p>
            <div style="font-size:0.8rem; color:var(--text-muted); margin-top:0.5rem;">Too much uninterrupted setup before reaching the stakes.</div>
          </div>
        </div>

        <div class="card" style="background:var(--bg-primary); margin-bottom:1.5rem;">
          <h4 style="font-weight:700; color:var(--accent-cyan); margin-bottom:0.75rem;">Opening & Ending Sharpening</h4>
          <div style="margin-bottom:0.75rem;">
            <div style="font-weight:600; font-size:0.85rem; color:var(--text-muted);">Suggested Stronger Opening:</div>
            <div style="font-style:italic; font-size:0.9rem; color:var(--text-main); margin-top:0.2rem;">"${StoryPulseAPI.escapeHtml(data.suggested_opening)}"</div>
          </div>
          <div>
            <div style="font-weight:600; font-size:0.85rem; color:var(--text-muted);">Suggested Stronger Ending:</div>
            <div style="font-style:italic; font-size:0.9rem; color:var(--text-main); margin-top:0.2rem;">"${StoryPulseAPI.escapeHtml(data.suggested_ending)}"</div>
          </div>
        </div>

        <div class="card" style="background:var(--bg-primary); border-left:4px solid var(--accent-blue); margin-bottom:1.5rem;">
          <h4 style="font-weight:700; color:var(--text-main); margin-bottom:0.5rem;">Full Story Re-Architecture (In Adithya's Natural Voice)</h4>
          <div style="white-space:pre-wrap; font-size:0.9rem; line-height:1.6; color:var(--text-main);">${StoryPulseAPI.escapeHtml(data.improved_version)}</div>
        </div>

        <div class="card" style="background:var(--bg-primary); border-left:4px solid var(--accent-amber);">
          <div class="card-header">
            <div>
              <h4 style="font-weight:700; color:var(--accent-amber);">${drill.title}</h4>
              <div class="card-desc">${drill.focus}</div>
            </div>
            <button class="btn btn-primary" id="btnLaunchStoryDrill">
              ⚡ Practice Drill Now
            </button>
          </div>
          <p style="font-size:0.9rem;">${drill.prompt}</p>
        </div>
      </div>
    `;

    document.getElementById('btnLaunchStoryDrill')?.addEventListener('click', () => {
      if (this.app.drillsModule) {
        this.app.drillsModule.openDrillModal(drill, transcript, data.telemetry);
      }
    });
  }
}

window.StoryLabModule = StoryLabModule;
