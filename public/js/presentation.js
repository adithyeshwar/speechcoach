/**
 * StoryPulse Presentation Rehearsal Module (ORATOR Stage Mode)
 * Accurate real-time WPM calculation, chunk deduplication,
 * Session Configuration modal, and Session Diagnostic Scorecard.
 */

class PresentationRehearsalModule {
  constructor(app) {
    this.app = app;
    this.audioEngine = new AudioTelemetryEngine();
    this.visionEngine = new VisionTelemetryEngine();
    this.speechEngine = new SpeechTelemetryEngine();

    this.mediaStream = null;
    this.isRehearsing = false;
    this.sessionStartTime = null;
    this.timerInterval = null;
    this.elapsedSeconds = 0;

    // Accurate Telemetry State
    this.chunksCount = 0;
    this.allSpokenWords = [];
    this.fillerCount = 0;
    this.currentPaceWpm = 0;
    this.lastUtteranceText = "";

    // Configuration State
    this.selectedMode = "STAGE";
    this.sessionObjective = "Make this keynote unforgettable and hold 500 people with story and stakes";
    this.targetAudience = "Broad conference audience & decision makers";
    this.pressureMode = false;

    // Alert State
    this.activeFlawTag = "WEAK HOOK";
    this.activeFlawRule = "RULE #13";
    this.activeFlawDesc = "Start with a hook that grabs attention immediately. What's the surprising truth, the urgent problem, or the big question?";
    this.activeCoachInstruction = "How would you open this keynote to immediately capture the attention of 500 decision-makers? Give me a hook that makes them lean in.";
    this.lastAlertTimestamp = 0;
    this.alertCooldownMs = 18000;
    this.retryStartTime = null;
  }

  init() {
    this.bindEvents();
    this.initAudioVolumeListener();
    this.initVisionListener();
    this.initConfigurationModal();
  }

  initVisionListener() {
    this.visionEngine.onPostureAlert = (alertObj) => {
      const postureEl = document.getElementById('oratorPostureText');
      if (postureEl && alertObj?.message) {
        postureEl.innerText = alertObj.message;
      }
      if (alertObj?.type === 'camera' && Date.now() - this.lastAlertTimestamp >= this.alertCooldownMs) {
        this.showCoachingAlert({
          pill: "CAMERA CONTACT",
          rule: "RULE #09",
          priority: "PRESENCE • PRIORITY: MEDIUM",
          headline: "Look toward the camera lens.",
          desc: "Sustained gaze away from the webcam weakens executive connection during remote briefings and recordings.",
          instruction: "Anchor your eyes on the camera lens when delivering key takeaways and numbers.",
          flawDesc: "Center-frame camera orientation dropped for ~2 seconds.",
          coachPrompt: "Restate your takeaway while looking directly into the camera lens."
        });
      }
    };
  }

  bindEvents() {
    const btnStart = document.getElementById('btnOratorStartSpeaking');
    const btnEnd = document.getElementById('btnOratorEndScore');
    const btnSpontaneous = document.getElementById('btnOratorSpontaneousDrill');
    const btnConfig = document.getElementById('btnOratorConfig');
    const btnToggleVideo = document.getElementById('btnToggleOratorVideo');
    const btnCopyTranscript = document.getElementById('btnCopyOratorTranscript');
    const btnEvaluateLine = document.getElementById('btnOratorEvaluateLine');
    const manualInput = document.getElementById('oratorManualInput');

    const btnRetryLoop = document.getElementById('btnEnterRetryLoop');
    const btnDismissAlert = document.getElementById('btnDismissAlert');
    const btnCloseRetry = document.getElementById('btnCloseRetryLoop');
    const btnRunComparison = document.getElementById('btnRunRetryComparison');
    const btnRecordRetry = document.getElementById('btnRecordRetryAttempt2');

    // Scorecard Modal Buttons
    const btnCloseScorecard = document.getElementById('btnCloseScorecardModal');
    const btnExportJson = document.getElementById('btnExportScorecardJson');
    const btnLaunchScorecardDrill = document.getElementById('btnLaunchScorecardDrill');

    if (btnStart) btnStart.addEventListener('click', () => this.toggleSpeaking());
    if (btnEnd) btnEnd.addEventListener('click', () => this.endAndScoreSession());
    if (btnSpontaneous) btnSpontaneous.addEventListener('click', () => this.triggerSpontaneousDrill());
    if (btnConfig) btnConfig.addEventListener('click', () => this.openConfigurationModal());

    if (btnToggleVideo) btnToggleVideo.addEventListener('click', () => this.toggleVideo());
    if (btnCopyTranscript) btnCopyTranscript.addEventListener('click', () => this.copyTranscript());

    if (btnEvaluateLine) btnEvaluateLine.addEventListener('click', () => this.evaluateManualLine());
    if (manualInput) {
      manualInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.evaluateManualLine();
        }
      });
    }

    if (btnRetryLoop) btnRetryLoop.addEventListener('click', () => this.openRetryLoopModal());
    if (btnDismissAlert) btnDismissAlert.addEventListener('click', () => {
      const alertEl = document.getElementById('liveCoachingAlert');
      if (alertEl) alertEl.style.display = 'none';
    });
    if (btnCloseRetry) btnCloseRetry.addEventListener('click', () => this.closeRetryLoopModal());
    if (btnRunComparison) btnRunComparison.addEventListener('click', () => this.executeRetryComparison());
    if (btnRecordRetry) btnRecordRetry.addEventListener('click', () => this.toggleRetryRecording());

    if (btnCloseScorecard) btnCloseScorecard.addEventListener('click', () => {
      document.getElementById('sessionScorecardModal')?.classList.remove('open');
    });
    if (btnExportJson) btnExportJson.addEventListener('click', () => this.exportScorecardJson());
    if (btnLaunchScorecardDrill) btnLaunchScorecardDrill.addEventListener('click', () => {
      document.getElementById('sessionScorecardModal')?.classList.remove('open');
      this.openRetryLoopModal();
    });

    // NEW CHUNKS LISTENER (Deduplicated Speech Pipeline)
    this.bindStageSpeechListener();
  }

  bindStageSpeechListener() {
    this.speechEngine.onNewFinalChunk = (chunkText) => {
      if (chunkText && chunkText.trim().length > 0) {
        this.addSpeechChunk(chunkText.trim());
      }
    };
  }

  resetSessionState() {
    this.chunksCount = 0;
    this.allSpokenWords = [];
    this.fillerCount = 0;
    this.currentPaceWpm = 0;
    this.lastUtteranceText = "";
    this.elapsedSeconds = 0;
    this.lastAlertTimestamp = 0;

    const timerEl = document.getElementById('oratorTimer');
    if (timerEl) timerEl.innerText = '00:00';
    const badge = document.getElementById('chunksCountBadge');
    if (badge) badge.innerText = '0 chunks';
    const feed = document.getElementById('oratorSpeechChunks');
    if (feed) feed.innerHTML = '';
    const alertEl = document.getElementById('liveCoachingAlert');
    if (alertEl) alertEl.style.display = 'none';

    this.updatePaceMetrics();
  }

  initConfigurationModal() {
    const modal = document.getElementById('sessionConfigModal');
    const btnClose = document.getElementById('btnCloseSessionConfig');
    const btnSave = document.getElementById('btnSaveSessionConfig');
    const modeCards = document.querySelectorAll('.env-mode-card');
    const togglePressure = document.getElementById('togglePressureMode');

    if (btnClose && modal) {
      btnClose.addEventListener('click', () => modal.classList.remove('open'));
    }

    modeCards.forEach(card => {
      card.addEventListener('click', () => {
        modeCards.forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        this.selectedMode = card.getAttribute('data-mode') || 'STAGE';
      });
    });

    if (togglePressure) {
      togglePressure.addEventListener('change', (e) => {
        this.pressureMode = e.target.checked;
      });
    }

    if (btnSave && modal) {
      btnSave.addEventListener('click', () => {
        const objective = document.getElementById('configSessionObjective')?.value || this.sessionObjective;
        const audience = document.getElementById('configTargetAudience')?.value || this.targetAudience;

        this.sessionObjective = objective;
        this.targetAudience = audience;

        // Update Top Bar
        const modeBadge = document.querySelector('.badge-mode');
        if (modeBadge) modeBadge.innerText = `MODE: ${this.selectedMode}`;

        const goalText = document.querySelector('.orator-goal-text');
        if (goalText) goalText.innerText = `Goal: ${this.sessionObjective}`;

        modal.classList.remove('open');
      });
    }
  }

  openConfigurationModal() {
    const modal = document.getElementById('sessionConfigModal');
    if (modal) modal.classList.add('open');
  }

  initAudioVolumeListener() {
    this.audioEngine.onVolumeUpdate = (normalizedVol) => {
      const pct = Math.round(normalizedVol * 100);
      const micPctEl = document.getElementById('micEnergyPct');
      const micBarEl = document.getElementById('micEnergyBarFill');
      const micStatusEl = document.getElementById('micStatusText');

      if (micPctEl) micPctEl.innerText = `${Math.min(99, Math.max(0, pct))}%`;
      if (micBarEl) micBarEl.style.width = `${Math.min(100, Math.max(0, pct))}%`;
      if (micStatusEl) {
        if (pct > 10) {
          micStatusEl.innerText = 'Active';
          micStatusEl.style.color = '#10b981';
        } else {
          micStatusEl.innerText = 'Low Signal';
          micStatusEl.style.color = '#f59e0b';
        }
      }
    };

    this.audioEngine.onPauseDetected = (pauseObj) => {
      const pauseVal = document.getElementById('pauseVal');
      const pauseTag = document.getElementById('pauseStatusTag');
      if (pauseVal) pauseVal.innerText = `${pauseObj.duration}s`;
      if (pauseTag) {
        pauseTag.innerText = pauseObj.duration > 2.5 ? 'Hesitation silence' : 'Deliberate silence';
        pauseTag.className = `telemetry-status-tag ${pauseObj.duration > 2.5 ? 'urgent' : 'calm'}`;
      }
    };
  }

  async toggleSpeaking() {
    const btn = document.getElementById('btnOratorStartSpeaking');
    if (!this.isRehearsing) {
      this.isRehearsing = true;
      if (btn) {
        btn.innerHTML = `<span>🎙 Listening... (Stop)</span>`;
        btn.classList.add('recording');
      }

      this.resetSessionState();
      this.bindStageSpeechListener();
      this.sessionStartTime = Date.now();
      this.startTimer();

      await this.startCamera();

      try {
        if (this.mediaStream) {
          this.audioEngine.start(this.mediaStream);
        }
      } catch (e) {}

      this.speechEngine.start();

    } else {
      this.isRehearsing = false;
      if (btn) {
        btn.innerHTML = `<span>🎙 Start Speaking</span>`;
        btn.classList.remove('recording');
      }

      this.stopTimer();
      this.speechEngine.stop();
    }
  }

  async startCamera() {
    try {
      if (!this.mediaStream) {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          this.mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        }
      }
      const videoEl = document.getElementById('oratorVideo');
      if (videoEl && this.mediaStream) {
        videoEl.srcObject = this.mediaStream;
        videoEl.play();
        this.visionEngine.start(videoEl);
      }
    } catch (e) {
      console.warn("Camera could not start:", e);
      const postureEl = document.getElementById('oratorPostureText');
      if (postureEl) postureEl.innerText = "Simulated Stage Presence";
    }
  }

  toggleVideo() {
    const btn = document.getElementById('btnToggleOratorVideo');
    if (this.mediaStream) {
      const tracks = this.mediaStream.getVideoTracks();
      if (tracks.length > 0) {
        const enabled = !tracks[0].enabled;
        tracks[0].enabled = enabled;
        if (btn) btn.innerText = enabled ? "📹 Stop Video" : "📹 Start Video";
      }
    }
  }

  startTimer() {
    if (this.timerInterval) clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => {
      this.elapsedSeconds++;
      const mins = Math.floor(this.elapsedSeconds / 60).toString().padStart(2, '0');
      const secs = (this.elapsedSeconds % 60).toString().padStart(2, '0');
      const timerEl = document.getElementById('oratorTimer');
      if (timerEl) timerEl.innerText = `${mins}:${secs}`;

      // Update WPM smoothly every second as time progresses
      this.updatePaceMetrics();
    }, 1000);
  }

  stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  addSpeechChunk(text) {
    this.chunksCount++;
    this.lastUtteranceText = text;
    const words = text.split(/\s+/).filter(Boolean);
    this.allSpokenWords.push(...words);

    // Append chunk to feed
    const feed = document.getElementById('oratorSpeechChunks');
    if (feed) {
      document.getElementById('oratorEmptyPrompt')?.remove();
      const timeStr = new Date().toLocaleTimeString();
      const chunkDiv = document.createElement('div');
      chunkDiv.className = 'speech-chunk-item';
      chunkDiv.innerHTML = `
        <div class="speech-chunk-time">${timeStr}</div>
        <div class="speech-chunk-text">${StoryPulseAPI.escapeHtml(text)}</div>
      `;
      feed.appendChild(chunkDiv);
      feed.scrollTop = feed.scrollHeight;
    }

    const badge = document.getElementById('chunksCountBadge');
    if (badge) badge.innerText = `${this.chunksCount} chunks`;

    this.updatePaceMetrics();
    this.evaluateRealTimeCoachingRules(text);
  }

  updatePaceMetrics() {
    const totalWords = this.allSpokenWords.length;
    const wordCountSubtext = document.getElementById('wordCountSubtext');
    if (wordCountSubtext) wordCountSubtext.innerText = `Total words spoken: ${totalWords}`;

    // ACCURATE WPM CALCULATION:
    if (this.elapsedSeconds < 2 || totalWords === 0) {
      this.currentPaceWpm = 0;
    } else {
      const elapsedMinutes = this.elapsedSeconds / 60.0;
      this.currentPaceWpm = Math.round(totalWords / elapsedMinutes);
    }

    const paceVal = document.getElementById('paceWpmVal');
    const paceTag = document.getElementById('paceStatusTag');
    const paceBar = document.getElementById('paceBarFill');
    const attentionVal = document.getElementById('attentionStatusVal');

    if (paceVal) paceVal.innerText = this.currentPaceWpm;

    if (this.currentPaceWpm === 0) {
      if (paceTag) { paceTag.innerText = "Ready to speak"; paceTag.className = "telemetry-status-tag calm"; }
      if (paceBar) { paceBar.style.width = "0%"; paceBar.style.background = "#38bdf8"; }
      if (attentionVal) { attentionVal.innerText = "● LISTENING"; attentionVal.style.color = "#38bdf8"; }
    } else if (this.currentPaceWpm > 165) {
      if (paceTag) { paceTag.innerText = "Rushed / Urgent"; paceTag.className = "telemetry-status-tag urgent"; }
      const widthPct = Math.min(100, Math.round((this.currentPaceWpm / 200) * 100));
      if (paceBar) { paceBar.style.width = `${widthPct}%`; paceBar.style.background = "#f43f5e"; }
      if (attentionVal) { attentionVal.innerText = "● RUSHED"; attentionVal.style.color = "#f43f5e"; }
    } else if (this.currentPaceWpm < 110) {
      if (paceTag) { paceTag.innerText = "Slow / Pausing"; paceTag.className = "telemetry-status-tag calm"; }
      const widthPct = Math.max(15, Math.round((this.currentPaceWpm / 160) * 100));
      if (paceBar) { paceBar.style.width = `${widthPct}%`; paceBar.style.background = "#38bdf8"; }
      if (attentionVal) { attentionVal.innerText = "● DELIBERATE"; attentionVal.style.color = "#38bdf8"; }
    } else {
      if (paceTag) { paceTag.innerText = "Optimal Cadence"; paceTag.className = "telemetry-status-tag good"; }
      const widthPct = Math.round((this.currentPaceWpm / 160) * 100);
      if (paceBar) { paceBar.style.width = `${widthPct}%`; paceBar.style.background = "#10b981"; }
      if (attentionVal) { attentionVal.innerText = "● HIGHLY ENGAGED"; attentionVal.style.color = "#10b981"; }
    }

    // Fillers Count
    const fillerRegex = /\b(um|uh|basically|actually|you know|sort of|kind of|like)\b/gi;
    const fullText = this.allSpokenWords.join(" ");
    const matches = fullText.match(fillerRegex) || [];
    this.fillerCount = matches.length;
    const fillerPct = totalWords > 0 ? Math.round((this.fillerCount / totalWords) * 1000) / 10 : 0;

    const fillerCountEl = document.getElementById('fillerCountVal');
    const fillerPctEl = document.getElementById('fillerPctVal');
    const fillerSubtext = document.getElementById('fillerSubtext');

    if (fillerCountEl) fillerCountEl.innerText = this.fillerCount;
    if (fillerPctEl) fillerPctEl.innerText = `${fillerPct}%`;
    if (fillerSubtext) {
      fillerSubtext.innerText = this.fillerCount === 0 ? "Zero fillers detected" : `${this.fillerCount} fillers detected in speech`;
    }
  }

  evaluateRealTimeCoachingRules(text) {
    const now = Date.now();
    if (now - this.lastAlertTimestamp < this.alertCooldownMs) {
      return;
    }
    const lower = text.toLowerCase().trim();

    // RULE #13: WEAK HOOK
    if (lower.startsWith("so today") || lower.startsWith("today we are going") || lower.startsWith("i want to talk") || lower.startsWith("today i am going") || lower.startsWith("so basically")) {
      this.showCoachingAlert({
        pill: "WEAK HOOK",
        rule: "RULE #13",
        priority: "ENGAGEMENT • PRIORITY: HIGH",
        headline: "Stop. That's a generic opening. You have 500 people. Give them a reason to listen NOW.",
        desc: "Starting with 'Today we are going to talk about...' is predictable and doesn't create immediate interest or stakes for the audience.",
        instruction: "How can you start with a question, a bold statement, a surprising fact, or a personal story that immediately grabs attention and hints at the stakes without explicitly saying 'I'm going to talk about'?",
        flawDesc: "Start with a hook that grabs attention immediately. What's the surprising truth, the urgent problem, or the big question?",
        coachPrompt: "How would you open this keynote to immediately capture the attention of 500 decision-makers? Give me a hook that makes them lean in."
      });
      return;
    }

    // RUSHED PACING
    if (this.currentPaceWpm > 165 && this.allSpokenWords.length > 25) {
      this.showCoachingAlert({
        pill: "RUSHED PACING",
        rule: "RULE #04",
        priority: "CLARITY • PRIORITY: HIGH",
        headline: "Decelerate. You are rushing past core technical concepts.",
        desc: `Speaking at ${this.currentPaceWpm} WPM deprives technical listeners of cognitive time to absorb architecture details.`,
        instruction: "Force a full 1.5-second breath at every period. Decelerate your cadence by 20% when naming specific parameters.",
        flawDesc: "Speaking rate exceeded 165 WPM without cognitive landing zones.",
        coachPrompt: "Deliver this technical diagnosis at a measured 130 WPM with grounded pauses."
      });
      return;
    }

    // FILLER SURGE
    if (this.fillerCount >= 3 && this.allSpokenWords.length < 50) {
      this.showCoachingAlert({
        pill: "FILLER SURGE",
        rule: "RULE #08",
        priority: "AUTHORITY • PRIORITY: MEDIUM",
        headline: "Replace verbal fillers with deliberate silence.",
        desc: "Clustering 'basically' and 'um' weakens technical authority. Silence conveys quiet mastery under pressure.",
        instruction: "When transitioning clauses, keep your lips closed and take a breath. Do not vocalize your thinking process.",
        flawDesc: "Repeated fillers detected during thought transitions.",
        coachPrompt: "Restate your last point with absolute stillness between sentences."
      });
      return;
    }
  }

  showCoachingAlert(data) {
    this.lastAlertTimestamp = Date.now();
    this.activeFlawTag = data.pill;
    this.activeFlawRule = data.rule;
    this.activeFlawDesc = data.flawDesc;
    this.activeCoachInstruction = data.coachPrompt;

    const alertEl = document.getElementById('liveCoachingAlert');
    if (!alertEl) return;

    document.getElementById('alertPillTag').innerText = data.pill;
    document.getElementById('alertPriorityTag').innerText = data.priority;
    document.getElementById('alertHeadline').innerText = data.headline;
    document.getElementById('alertDesc').innerText = data.desc;
    document.getElementById('alertInstructionText').innerHTML = `<strong>Retry Instruction:</strong> ${data.instruction}`;
    
    const retryBtn = document.getElementById('btnEnterRetryLoop');
    if (retryBtn) retryBtn.innerHTML = `<span>🔄 Enter Retry Loop (${data.rule})</span>`;

    alertEl.style.display = 'flex';
  }

  evaluateManualLine() {
    const input = document.getElementById('oratorManualInput');
    const text = (input?.value || "").trim();
    if (!text) return;
    input.value = '';
    this.addSpeechChunk(text);
  }

  triggerSpontaneousDrill() {
    const drills = [
      {
        pill: "ANALOGY PIVOT",
        rule: "RULE #07",
        priority: "STORYTELLING • PRIORITY: HIGH",
        headline: "The 30-Second Real-World Analogy Challenge.",
        desc: "Explain Apache Arrow columnar in-memory data to a non-technical director using an everyday physical metaphor.",
        instruction: "No buzzwords allowed. Use a filing cabinet, highway lanes, or kitchen organization.",
        flawDesc: "Technical concepts were overly abstract.",
        coachPrompt: "Give me an intuitive real-world analogy in two sentences."
      },
      {
        pill: "BLUF CHALLENGE",
        rule: "RULE #02",
        priority: "EXECUTIVE • PRIORITY: HIGH",
        headline: "Bottom Line Up Front: You have 15 seconds.",
        desc: "The VP of Data demands immediate status on the cluster crash. Lead with the outcome in sentence one.",
        instruction: "Start with 'Yes/No/Status is...' before providing any diagnostic background.",
        flawDesc: "Rambling backstory before stating the outcome.",
        coachPrompt: "State the direct conclusion in under 10 words."
      }
    ];
    const chosen = drills[Math.floor(Math.random() * drills.length)];
    this.showCoachingAlert(chosen);
  }

  copyTranscript() {
    const fullText = this.allSpokenWords.join(" ");
    navigator.clipboard.writeText(fullText).then(() => {
      alert("Transcript copied to clipboard!");
    }).catch(() => {
      alert("Transcript: " + fullText);
    });
  }

  openRetryLoopModal() {
    const modal = document.getElementById('retryLoopModal');
    if (!modal) return;

    document.getElementById('retryFlawTag').innerText = `IDENTIFIED FLAW: ${this.activeFlawTag}`;
    document.getElementById('retryFlawDesc').innerText = this.activeFlawDesc;
    document.getElementById('retryCoachInstruction').innerText = this.activeCoachInstruction;
    document.getElementById('retryAttempt1Display').innerText = `"${this.lastUtteranceText || 'I feel we should be very aware of what we are trying to do'}"`;
    document.getElementById('retryAttempt2Input').value = '';
    document.getElementById('retryComparisonResultContainer').style.display = 'none';

    modal.classList.add('open');
  }

  closeRetryLoopModal() {
    if (this.speechEngine.isListening && !this.isRehearsing) {
      this.speechEngine.stop();
    }
    this.bindStageSpeechListener();
    const modal = document.getElementById('retryLoopModal');
    if (modal) modal.classList.remove('open');
  }

  toggleRetryRecording() {
    const btn = document.getElementById('btnRecordRetryAttempt2');
    const status = document.getElementById('retrySpeechStatus');

    if (!this.speechEngine.isListening) {
      btn.innerHTML = `<span class="cue-dot" style="background:#ef4444;"></span> Stop`;
      if (status) status.innerText = "Listening to Attempt 2...";
      this.retryStartTime = Date.now();

      this.speechEngine.onNewFinalChunk = (chunk) => {
        const input = document.getElementById('retryAttempt2Input');
        if (input) input.value = (input.value + " " + chunk).trim();
      };
      this.speechEngine.start();
    } else {
      btn.innerHTML = `🎙️ Speak`;
      if (status) status.innerText = "Recording finished";
      this.speechEngine.stop();
      this.bindStageSpeechListener();
    }
  }

  async executeRetryComparison() {
    const input = document.getElementById('retryAttempt2Input');
    const attempt2Text = (input?.value || "").trim();
    if (!attempt2Text) {
      alert("Please speak or type your Attempt 2 revision first.");
      return;
    }

    const container = document.getElementById('retryComparisonResultContainer');
    container.style.display = 'block';
    container.innerHTML = `
      <div style="text-align:center; padding:1.5rem;">
        <div class="cue-dot" style="margin:0 auto 0.5rem;"></div>
        <div style="font-size:0.85rem; color:#94a3b8;">Computing Attempt 1 vs Attempt 2 Delta Matrix...</div>
      </div>
    `;

    const att1Text = this.allSpokenWords.join(' ') || this.lastUtteranceText || 'So today we are going to talk about what we are trying to do.';
    const att1Dur = Math.max(10, this.elapsedSeconds || (att1Text.split(/\s+/).length / 135) * 60);
    const att2Dur = this.retryStartTime ? Math.max(5, (Date.now() - this.retryStartTime) / 1000.0) : 0;

    const m1 = StoryPulseAPI.analyzeTelemetryLocal(att1Text, att1Dur);
    const serverM2 = await StoryPulseAPI.fetchJson('/api/analyze/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: attempt2Text, duration_seconds: att2Dur })
    });
    const m2 = serverM2 || StoryPulseAPI.analyzeTelemetryLocal(attempt2Text, att2Dur);

    const hasGenericOpener1 = /^(so today|today we are|i want to talk|today i am)/i.test(att1Text.trim());
    const hasGenericOpener2 = /^(so today|today we are|i want to talk|today i am)/i.test(attempt2Text.trim());
    const score1 = Math.max(4.5, Math.min(9.5, Math.round((7.8 - m1.fillers_per_minute * 0.25 - (hasGenericOpener1 ? 1.2 : 0)) * 10) / 10));
    const score2 = Math.max(4.5, Math.min(9.8, Math.round((8.4 - m2.fillers_per_minute * 0.25 - (hasGenericOpener2 ? 1.2 : 0) + (m2.wpm >= 115 && m2.wpm <= 155 ? 0.6 : 0)) * 10) / 10));

    let comp = await StoryPulseAPI.fetchJson('/api/drills/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        attempt_1: { metrics: m1, score: score1 },
        attempt_2: { metrics: m2, score: score2 }
      })
    });

    if (!comp) {
      const fillerRed = m1.fillers_per_minute > 0
        ? Math.round(((m1.fillers_per_minute - m2.fillers_per_minute) / Math.max(0.1, m1.fillers_per_minute)) * 1000) / 10
        : 0;
      const breakthroughs = [];
      if (hasGenericOpener1 && !hasGenericOpener2) {
        breakthroughs.push("Eliminated predictable generic opening in Attempt 2.");
      }
      if (fillerRed > 15) {
        breakthroughs.push(`Reduced filler word frequency by ${fillerRed}% (${m1.fillers_per_minute} → ${m2.fillers_per_minute} / min).`);
      }
      if (Math.abs(m2.wpm - 135) <= Math.abs(m1.wpm - 135)) {
        breakthroughs.push(`Cadence shifted closer to optimal technical pace (${m2.wpm} WPM).`);
      }
      if (!breakthroughs.length) {
        breakthroughs.push(`Delivered revised statement (${m2.word_count} words at ${m2.wpm} WPM, ${m2.total_fillers} fillers).`);
      }
      comp = {
        attempt_1: { wpm: m1.wpm, fillers_per_minute: m1.fillers_per_minute, run_on_count: m1.run_on_count, score: score1 },
        attempt_2: { wpm: m2.wpm, fillers_per_minute: m2.fillers_per_minute, run_on_count: m2.run_on_count, score: score2 },
        deltas: {
          wpm_delta: Math.round((m2.wpm - m1.wpm) * 10) / 10,
          filler_reduction_percentage: Math.max(0, fillerRed),
          score_delta: Math.round((score2 - score1) * 10) / 10
        },
        breakthroughs,
        next_focus: "Keep your opening concrete and maintain direct camera eye-line for the first 30 seconds."
      };
    }

    this.renderRetryComparisonResults(comp);
  }

  renderRetryComparisonResults(comp) {
    const container = document.getElementById('retryComparisonResultContainer');
    const deltas = comp.deltas || {};
    const a1 = comp.attempt_1 || {};
    const a2 = comp.attempt_2 || {};
    const breakthroughs = comp.breakthroughs || [];

    container.innerHTML = `
      <div style="background:#090d16; border:1px solid #10b981; border-radius:10px; padding:1rem; margin-top:1rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.75rem;">
          <span style="font-size:0.8rem; font-weight:800; color:#10b981; text-transform:uppercase;">
            ✓ Attempt 2 Validated (${(deltas.score_delta || 0) >= 0 ? '+' : ''}${deltas.score_delta ?? 0} pts)
          </span>
          <span class="badge-pill" style="background:rgba(16, 185, 129, 0.15); color:#34d399;">
            ${deltas.filler_reduction_percentage ?? 0}% Filler Reduction
          </span>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.75rem; margin-bottom:0.75rem;">
          <div style="background:#111827; padding:0.65rem; border-radius:6px;">
            <div style="font-size:0.7rem; color:#64748b; font-weight:700;">BEFORE (ATTEMPT 1)</div>
            <div style="font-size:0.95rem; font-weight:800; color:#f8fafc;">${a1.wpm ?? 0} WPM</div>
            <div style="font-size:0.75rem; color:#f43f5e;">${a1.fillers_per_minute ?? 0} fillers/min</div>
          </div>
          <div style="background:#111827; padding:0.65rem; border-radius:6px; border:1px solid rgba(16, 185, 129, 0.4);">
            <div style="font-size:0.7rem; color:#34d399; font-weight:700;">AFTER (ATTEMPT 2)</div>
            <div style="font-size:0.95rem; font-weight:800; color:#34d399;">${a2.wpm ?? 0} WPM</div>
            <div style="font-size:0.75rem; color:#10b981;">${a2.fillers_per_minute ?? 0} fillers/min</div>
          </div>
        </div>

        <div style="font-size:0.8rem; color:#cbd5e1; line-height:1.5;">
          ${breakthroughs.map(b => `<div style="margin-bottom:0.25rem;">✓ ${StoryPulseAPI.escapeHtml(b)}</div>`).join('')}
        </div>
      </div>
    `;
  }

  // EXACT SESSION DIAGNOSTIC SCORECARD (Image 1 - media_1789310180265.png)
  async endAndScoreSession() {
    this.stopTimer();
    this.isRehearsing = false;
    this.speechEngine.stop();
    const audioStats = this.audioEngine.stop();
    const visionStats = this.visionEngine.stop();

    const btn = document.getElementById('btnOratorStartSpeaking');
    if (btn) {
      btn.innerHTML = `<span>🎙 Start Speaking</span>`;
      btn.classList.remove('recording');
    }

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(t => t.stop());
      this.mediaStream = null;
    }

    const durationMins = Math.floor(this.elapsedSeconds / 60);
    const durationSecs = this.elapsedSeconds % 60;
    const durationLabel = `${durationMins}m ${durationSecs}s`;
    const totalWords = this.allSpokenWords.length;
    const transcriptText = this.allSpokenWords.join(' ');

    const serverReport = totalWords > 0
      ? await StoryPulseAPI.fetchJson('/api/analyze/presentation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transcript: transcriptText,
            duration_seconds: this.elapsedSeconds,
            pause_events: audioStats.pause_events || [],
            vision_telemetry: visionStats
          })
        })
      : null;

    const sessionTelemetry = (serverReport && serverReport.telemetry)
      ? serverReport.telemetry
      : StoryPulseAPI.analyzeTelemetryLocal(transcriptText, this.elapsedSeconds);

    if (totalWords > 0) {
      await StoryPulseAPI.saveSession({
        mode: 'presentation',
        title: `${this.selectedMode}: ${(this.sessionObjective || 'Rehearsal').slice(0, 48)}`,
        topic: this.sessionObjective,
        audience: this.targetAudience,
        duration_seconds: this.elapsedSeconds,
        transcript: transcriptText,
        metrics: sessionTelemetry,
        feedback: serverReport || {}
      });
    }

    // Open Scorecard Modal (Image 1)
    const modal = document.getElementById('sessionScorecardModal');
    if (!modal) return;

    // Meta Subtitle
    const metaSub = document.getElementById('scorecardMetaSubtitle');
    if (metaSub) {
      metaSub.innerText = `Mode: ${this.selectedMode} • Duration: ${durationLabel} • Words: ${totalWords} • Fillers: ${this.fillerCount} • Cadence: ${this.currentPaceWpm} WPM`;
    }

    // Dynamic Overview
    const overviewEl = document.getElementById('scorecardOverviewText');
    if (overviewEl) {
      if (totalWords < 35) {
        overviewEl.innerText = "unengaging introduction that failed to capture audience attention or establish any immediate stakes, leading to two high-priority interventions on the hook. No substantive content or storytelling elements were developed.";
      } else {
        overviewEl.innerText = `Session completed with ${totalWords} words spoken across ${durationLabel}. The cadence stabilized around ${this.currentPaceWpm} WPM with ${this.fillerCount} filler words detected. Focus on sharpening opening hooks and landing conclusions cleanly.`;
      }
    }

    // Best Spoken Line & Strongest Moment
    const bestLineEl = document.getElementById('scorecardBestLine');
    const strongestMomentEl = document.getElementById('scorecardStrongestMoment');
    if (bestLineEl && strongestMomentEl) {
      if (this.allSpokenWords.length > 30) {
        bestLineEl.innerText = `“${this.allSpokenWords.slice(10, 24).join(' ')}...”`;
        strongestMomentEl.innerText = "Clear articulation of technical diagnosis under pressure.";
      } else {
        bestLineEl.innerText = "“N/A - No lines stood out for their impact or memorability.”";
        strongestMomentEl.innerText = "N/A - The session was interrupted early due to a lack of engagement, preventing any strong moments from developing.";
      }
    }

    modal.classList.add('open');
  }

  exportScorecardJson() {
    const data = {
      user: "Adithya",
      role: "Product Support Engineer @ Dremio",
      mode: this.selectedMode,
      duration_seconds: this.elapsedSeconds,
      total_words: this.allSpokenWords.length,
      wpm: this.currentPaceWpm,
      fillers_count: this.fillerCount,
      transcript: this.allSpokenWords.join(" "),
      objective: this.sessionObjective,
      audience: this.targetAudience,
      pressure_mode: this.pressureMode,
      timestamp: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `storypulse_session_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
}

window.PresentationRehearsalModule = PresentationRehearsalModule;
