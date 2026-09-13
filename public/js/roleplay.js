const DEFAULT_PERSONAS = {
  "impatient_vp": {
    "name": "David Sterling (VP of Data Engineering)",
    "personality": "Direct, time-constrained, results-oriented, hates long backstories.",
    "context": "Production reporting dashboard is lagging 45 minutes behind schedule. Executive meeting in 15 minutes.",
    "opening_line": "Adithya, I have 90 seconds before I brief the CFO. Is the Dremio cluster back up, and why did this happen during the month-end run?",
    "evaluation_criteria": ["Lead with conclusion (BLUF)", "Avoid jargon", "Give clear ETA or actionable status"]
  },
  "frustrated_dba": {
    "name": "Sarah Chen (Senior Lakehouse Administrator)",
    "personality": "Technically knowledgeable, defensive of her queries, stressed about SLA.",
    "context": "Her team's reflection refresh failed with OutOfMemory error. Believes Dremio software has a bug.",
    "opening_line": "Our reflections ran fine for six months. We didn't change anything in our SQL, but your engine threw an OutOfMemory error and halted our pipeline. What did your latest patch break?",
    "evaluation_criteria": ["Acknowledge frustration without taking false blame", "Separate facts from assumptions", "Ask for execution profile calmly"]
  },
  "unsupported_promise": {
    "name": "Mark Miller (Lead DevOps Engineer)",
    "personality": "Urgent, pushy, asking for risky custom hotfix directly on production.",
    "context": "Wants an untested experimental configuration toggle turned on right now on production cluster.",
    "opening_line": "I read on the Dremio community forum that changing 'dremio.exec.storage.max_partitions' bypasses this limit. Can you give me the green light to set that on production right now?",
    "evaluation_criteria": ["Hold firm safety boundary", "Explain risk clearly", "Offer safe alternative path"]
  },
  "skeptical_colleague": {
    "name": "Karthik Raman (Staff Software Engineer)",
    "personality": "Analytic, skeptical, challenges assumptions.",
    "context": "Debugging an executor disconnect issue. Thinks GC pause hypothesis is incorrect.",
    "opening_line": "I saw your ticket notes saying GC pauses killed executor 4. But look at the Linux dmesg logs—I see network socket reset errors at the exact same timestamp. Why do you think it's GC instead of network packet drop?",
    "evaluation_criteria": ["Cite observable evidence", "Validate colleague's observation", "Propose test to prove/disprove"]
  },
  "nontechnical_director": {
    "name": "Elena Rostova (Director of Business Intelligence)",
    "personality": "Business-driven, zero low-level database knowledge, wants business impact.",
    "context": "Needs to explain to executive leadership why switching to Apache Arrow and Dremio matters.",
    "opening_line": "Adithya, the team is asking for budget for our data lakehouse migration. In plain English, what does Apache Arrow actually do that our existing database didn't?",
    "evaluation_criteria": ["Use simple real-world analogy", "Avoid buzzword soup", "Highlight end-user speed and cost"]
  }
};
/**
 * StoryPulse Conversation Role-play Module
 * Realistic simulations of high-stakes customer calls, escalations,
 * executive updates, and technical challenges with realistic friction.
 */

class RoleplayModule {
  constructor(app) {
    this.app = app;
    this.speechEngine = new SpeechTelemetryEngine();
    this.currentPersonaId = 'impatient_vp';
    this.conversationHistory = [];
    this.isRecording = false;
    this.interruptionMode = false;
    this.ttsEnabled = true;

    this.personas = { ...DEFAULT_PERSONAS };
  }

  async init() {
    this.bindEvents();
    this.renderPersonaSelect();
    this.resetConversation();
    await this.loadPersonas();
  }

  async loadPersonas() {
    try {
      const res = await fetch('/api/personas');
      const data = await res.json();
      this.personas = data.personas || {};
      this.renderPersonaSelect();
    } catch (e) {
      console.warn("Could not load personas from API, using fallback");
    }
  }

  renderPersonaSelect() {
    const select = document.getElementById('roleplayPersonaSelect');
    if (!select) return;
    select.innerHTML = Object.entries(this.personas).map(([id, p]) => `
      <option value="${id}">${p.name} — ${p.context}</option>
    `).join('');

    select.addEventListener('change', (e) => {
      this.currentPersonaId = e.target.value;
      this.resetConversation();
    });
  }

  bindEvents() {
    const btnSend = document.getElementById('btnRoleplaySend');
    const btnRecord = document.getElementById('btnRoleplayRecord');
    const btnReset = document.getElementById('btnRoleplayReset');
    const toggleInterruption = document.getElementById('toggleInterruptionMode');
    const toggleTts = document.getElementById('toggleRoleplayTts');

    if (btnSend) btnSend.addEventListener('click', () => this.sendUserMessage());
    if (btnReset) btnReset.addEventListener('click', () => this.resetConversation());

    const input = document.getElementById('roleplayUserInput');
    if (input) {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this.sendUserMessage();
        }
      });
    }

    if (toggleInterruption) {
      toggleInterruption.addEventListener('change', (e) => {
        this.interruptionMode = e.target.checked;
        const note = document.getElementById('interruptionModeNotice');
        if (note) note.style.display = this.interruptionMode ? 'inline-block' : 'none';
      });
    }

    if (toggleTts) {
      toggleTts.addEventListener('change', (e) => {
        this.ttsEnabled = e.target.checked;
      });
    }

    if (btnRecord) {
      btnRecord.addEventListener('click', () => this.toggleVoiceInput());
    }

    this.speechEngine.onTranscriptUpdate = (finalText, interim, full) => {
      const textEl = document.getElementById('roleplayUserInput');
      if (textEl) textEl.value = full;
    };
  }

  toggleVoiceInput() {
    const btn = document.getElementById('btnRoleplayRecord');
    if (!this.isRecording) {
      this.isRecording = true;
      btn.innerHTML = `<span class="cue-dot" style="background:var(--accent-rose);"></span> Listening...`;
      btn.classList.add('btn-danger');
      btn.classList.remove('btn-secondary');
      this.speechEngine.start();
    } else {
      this.isRecording = false;
      btn.innerHTML = `<span>🎙️ Speak Reply</span>`;
      btn.classList.remove('btn-danger');
      btn.classList.add('btn-secondary');
      this.speechEngine.stop();
    }
  }

  resetConversation() {
    this.conversationHistory = [];
    const chatContainer = document.getElementById('roleplayChatFeed');
    const persona = this.personas[this.currentPersonaId];
    if (!persona || !chatContainer) return;

    chatContainer.innerHTML = `
      <div class="chat-bubble persona">
        <div style="font-weight:700; font-size:0.8rem; color:var(--accent-cyan); margin-bottom:0.25rem;">${persona.name}</div>
        <div>${persona.opening_line}</div>
      </div>
    `;

    document.getElementById('roleplayCriteriaBox').innerHTML = `
      <div style="font-weight:700; font-size:0.85rem; margin-bottom:0.35rem; color:var(--text-muted);">Coaching Criteria for this Role-play:</div>
      <ul style="padding-left:1.2rem; font-size:0.85rem; color:var(--text-main);">
        ${persona.evaluation_criteria.map(c => `<li>${c}</li>`).join('')}
      </ul>
    `;

    if (this.ttsEnabled && 'speechSynthesis' in window) {
      this.speakText(persona.opening_line);
    }
  }

  async sendUserMessage() {
    const input = document.getElementById('roleplayUserInput');
    const userMsg = (input?.value || "").trim();
    if (!userMsg) return;

    input.value = '';
    const chatContainer = document.getElementById('roleplayChatFeed');

    // Append User Bubble
    const userBubble = document.createElement('div');
    userBubble.className = 'chat-bubble user';
    userBubble.innerHTML = `
      <div style="font-weight:700; font-size:0.8rem; color:#bfdbfe; margin-bottom:0.25rem;">Adithya (You)</div>
      <div>${userMsg}</div>
    `;
    chatContainer.appendChild(userBubble);
    chatContainer.scrollTop = chatContainer.scrollHeight;

    this.conversationHistory.push({ role: 'user', content: userMsg });

    // Typing placeholder
    const typingIndicator = document.createElement('div');
    typingIndicator.className = 'chat-bubble persona';
    typingIndicator.id = 'roleplayTypingIndicator';
    typingIndicator.innerHTML = `<span class="cue-dot" style="display:inline-block;"></span> <em>Thinking...</em>`;
    chatContainer.appendChild(typingIndicator);
    chatContainer.scrollTop = chatContainer.scrollHeight;

    let data = null;
    try {
      const res = await fetch('/api/roleplay/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          persona_id: this.currentPersonaId,
          conversation_history: this.conversationHistory,
          user_message: userMsg,
          interruption_mode: this.interruptionMode
        })
      });
      if (res.ok) {
        data = await res.json();
      }
    } catch (err) {
      console.warn("Backend unavailable, using client-side roleplay fallback");
    }

    // Client-side fallback if server offline
    if (!data) {
      const persona = this.personas[this.currentPersonaId] || DEFAULT_PERSONAS["impatient_vp"];
      const hasBluf = /^(yes|no|the cluster is|the root cause is|we are|status is)/i.test(userMsg.trim());
      let reply = "Understood. Walk me through the exact evidence in the query execution profile.";
      let tip = "Make sure you lead with the conclusion (BLUF) in your very first sentence.";
      
      if (this.currentPersonaId === "impatient_vp") {
        if (!hasBluf && userMsg.split(/\s+/).length > 12) {
          reply = "Adithya, that is too much backstory. Bottom line me: Are executive reports working right now, yes or no?";
          tip = "You led with investigation steps rather than the bottom-line status.";
        } else {
          reply = "Good. Send me a 2-bullet summary by 3 PM explaining what preventive safeguard we're adding so this doesn't repeat.";
          tip = "Crisp, concise delivery. You respected his time constraint.";
        }
      } else if (this.currentPersonaId === "frustrated_dba") {
        reply = "I have the query profile downloaded right here. How fast can you review the memory allocation breakdown?";
        tip = "Pivoting to shared observable telemetry defused emotional defensiveness.";
      }
      
      data = {
        persona: persona.name,
        simulated_response: reply,
        coaching_tip: tip
      };
    }

    document.getElementById('roleplayTypingIndicator')?.remove();

    if (data.coaching_tip) {
      const tipEl = document.createElement('div');
      tipEl.className = 'chat-tip';
      tipEl.innerHTML = `💡 <strong>Coach Observation:</strong> ${data.coaching_tip}`;
      chatContainer.appendChild(tipEl);
    }

    const personaBubble = document.createElement('div');
    personaBubble.className = 'chat-bubble persona';
    personaBubble.innerHTML = `
      <div style="font-weight:700; font-size:0.8rem; color:var(--accent-cyan); margin-bottom:0.25rem;">${data.persona}</div>
      <div>${data.simulated_response}</div>
    `;
    chatContainer.appendChild(personaBubble);
    chatContainer.scrollTop = chatContainer.scrollHeight;

    this.conversationHistory.push({ role: 'persona', content: data.simulated_response });

    if (this.ttsEnabled && 'speechSynthesis' in window) {
      this.speakText(data.simulated_response);
    }
  }

  speakText(text) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.05;
    utterance.pitch = 1.0;
    window.speechSynthesis.speak(utterance);
  }
}

window.RoleplayModule = RoleplayModule;
