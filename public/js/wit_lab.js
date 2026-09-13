/**
 * StoryPulse Wit Lab Module
 * Teaches natural, context-appropriate conversational wit for technical professionals.
 * Evaluates safety, flags forced humor, and generates Safe, Witty, and Bold tiers.
 */

class WitLabModule {
  constructor(app) {
    this.app = app;
  }

  init() {
    this.bindEvents();
  }

  bindEvents() {
    const btnGen = document.getElementById('btnWitGenerate');
    const select = document.getElementById('witPromptSelect');

    if (btnGen) btnGen.addEventListener('click', () => this.generateWit());

    if (select) {
      select.addEventListener('change', (e) => {
        const val = e.target.value;
        const input = document.getElementById('witStatementInput');
        if (val === 'cluster_oom') {
          input.value = "The Dremio cluster crashed again right in the middle of our customer's quarterly executive review.";
        } else if (val === 'slow_query') {
          input.value = "A single unoptimized SQL join has been consuming 95% of executor CPU for the past three hours.";
        } else if (val === 'impossible_sla') {
          input.value = "The client expects 200 concurrent users to run ad-hoc analytical queries with sub-second latency on unpartitioned data.";
        } else if (val === 'reboot_suggestion') {
          input.value = "The client keeps rebooting their coordinator node every 20 minutes instead of checking the thread dump.";
        }
      });
    }
  }

  async generateWit() {
    const input = document.getElementById('witStatementInput');
    const statement = (input?.value || "").trim();
    if (!statement) {
      alert("Please enter or select a statement to analyze.");
      return;
    }

    const outputContainer = document.getElementById('witResultsContainer');
    outputContainer.innerHTML = `
      <div style="text-align:center; padding:2rem;">
        <div class="cue-dot" style="margin:0 auto 0.5rem;"></div>
        <h4>Analyzing Conversational Archetypes & Context Guardrails...</h4>
      </div>
    `;

    let data = null;
    try {
      const res = await fetch('/api/wit/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ statement })
      });
      if (res.ok) data = await res.json();
    } catch (e) {
      console.warn("Backend unavailable, using client-side wit generator");
    }

    if (!data) {
      // Client-side fallback generator
      data = {
        original_input: statement,
        safe_professional: {
          version: `To be direct: ${statement.replace(/\.$/, "")}. Let's isolate the root cause before changing configurations.`,
          archetype: "Observation & Understatement",
          why_it_works: "Demonstrates quiet authority and emotional stability under pressure. Reassures the listener immediately."
        },
        lightly_witty: {
          version: `Right now, the cluster is behaving like a highway during rush hour with only one lane open: ${statement.replace(/\.$/, "")}. Let's widen the lanes before we blame the cars.`,
          archetype: "Unexpected Analogy",
          why_it_works: "Demystifies technical bottleneck without trivializing the business impact. Gives non-engineers an intuitive picture."
        },
        bolder: {
          version: `The good news is the server isn't on fire. The bad news is ${statement.replace(/\.$/, "")}. Let's fix the query plan before the coordinator decides to take an unscheduled vacation.`,
          archetype: "Contrast & Light Self-Awareness",
          why_it_works: "Breaks awkward executive tension by acknowledging the obvious absurdity, while pivoting immediately to the technical solution."
        },
        warning: /p1|outage|down|crash/i.test(statement) ? "CAUTION: This topic indicates an active production crisis. Use only safe understated humor after the immediate fix is established." : ""
      };
    }
    this.renderWitOptions(data);
  }

  renderWitOptions(data) {
    const outputContainer = document.getElementById('witResultsContainer');
    if (data.error) {
      outputContainer.innerHTML = `
        <div class="card" style="border-left:4px solid var(--accent-rose); margin-top:1.5rem;">
          <h4 style="color:var(--accent-rose); font-weight:700;">Safety & Etiquette Guardrail Triggered</h4>
          <p style="font-size:0.9rem; margin-top:0.5rem;">${data.error}</p>
          <div style="font-size:0.8rem; color:var(--text-muted); margin-top:0.75rem;">
            StoryPulse Principle #8: Wit must serve the message and never demean customer knowledge or individuals.
          </div>
        </div>
      `;
      return;
    }

    const safe = data.safe_professional || {};
    const light = data.lightly_witty || {};
    const bold = data.bolder || {};

    outputContainer.innerHTML = `
      <div style="margin-top:1.5rem;">
        ${data.warning ? `
          <div style="background:rgba(245, 158, 11, 0.1); border:1px solid var(--accent-amber); padding:0.75rem 1rem; border-radius:var(--radius-md); font-size:0.85rem; color:var(--accent-amber); margin-bottom:1.5rem; display:flex; gap:0.5rem; align-items:center;">
            <span>⚠️</span>
            <div><strong>Context Advisory:</strong> ${data.warning}</div>
          </div>
        ` : ''}

        <div class="grid-3">
          <div class="wit-tier-card">
            <div>
              <div class="wit-tier-title">Tier 1: Safe Professional</div>
              <div style="font-size:0.75rem; color:var(--accent-cyan); margin-bottom:0.5rem; font-weight:600;">${safe.archetype || 'Observation'}</div>
              <div class="wit-content">"${safe.version || ''}"</div>
            </div>
            <div class="wit-why">
              <strong>Why it works:</strong> ${safe.why_it_works || ''}
            </div>
          </div>

          <div class="wit-tier-card" style="border-color:var(--accent-blue);">
            <div>
              <div class="wit-tier-title" style="color:var(--accent-blue);">Tier 2: Lightly Witty</div>
              <div style="font-size:0.75rem; color:var(--accent-blue); margin-bottom:0.5rem; font-weight:600;">${light.archetype || 'Unexpected Analogy'}</div>
              <div class="wit-content">"${light.version || ''}"</div>
            </div>
            <div class="wit-why">
              <strong>Why it works:</strong> ${light.why_it_works || ''}
            </div>
          </div>

          <div class="wit-tier-card" style="border-color:var(--accent-emerald);">
            <div>
              <div class="wit-tier-title" style="color:var(--accent-emerald);">Tier 3: Bolder Reframing</div>
              <div style="font-size:0.75rem; color:var(--accent-emerald); margin-bottom:0.5rem; font-weight:600;">${bold.archetype || 'Contrast & Self-Awareness'}</div>
              <div class="wit-content">"${bold.version || ''}"</div>
            </div>
            <div class="wit-why">
              <strong>Why it works:</strong> ${bold.why_it_works || ''}
            </div>
          </div>
        </div>

        <div class="card" style="margin-top:1.5rem; background:var(--bg-primary);">
          <h4 style="font-weight:700; margin-bottom:0.5rem;">Wit Coaching Principles for Adithya</h4>
          <ul style="padding-left:1.2rem; font-size:0.85rem; line-height:1.7; color:var(--text-muted);">
            <li><strong>Understatement over hyperbole:</strong> In P1 escalations, staying completely unflustered is witty in itself.</li>
            <li><strong>Blame the architecture, not the human:</strong> Direct humor toward memory buffers, lock contentions, or unindexed tables—never toward the DBA who wrote it.</li>
            <li><strong>The 5-Second Rule:</strong> If a witty remark doesn't advance the listener's understanding or relieve pressure within 5 seconds, cut it.</li>
          </ul>
        </div>
      </div>
    `;
  }
}

window.WitLabModule = WitLabModule;
