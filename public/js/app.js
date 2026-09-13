/**
 * StoryPulse Master Application Controller
 * Orchestrates navigation, themes, submodules, and settings.
 */

class StoryPulseApp {
  constructor() {
    this.currentTab = 'presentation';
    this.presentationModule = null;
    this.storyLabModule = null;
    this.roleplayModule = null;
    this.witLabModule = null;
    this.drillsModule = null;
    this.historyModule = null;
  }

  init() {
    this.initTheme();
    this.initTabs();
    this.initSubmodules();
    this.initSettingsModal();
  }

  initTheme() {
    const savedTheme = localStorage.getItem('storypulse_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);

    const toggleBtn = document.getElementById('btnToggleTheme');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'light' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('storypulse_theme', next);
        toggleBtn.innerText = next === 'light' ? '🌙' : '☀️';
      });
      toggleBtn.innerText = savedTheme === 'light' ? '🌙' : '☀️';
    }
  }

  initTabs() {
    const tabs = document.querySelectorAll('.nav-tab');
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const target = tab.getAttribute('data-target');
        this.switchTab(target);
      });
    });
  }

  switchTab(tabId) {
    this.currentTab = tabId;
    document.querySelectorAll('.nav-tab').forEach(t => {
      t.classList.toggle('active', t.getAttribute('data-target') === tabId);
    });

    document.querySelectorAll('.tab-pane').forEach(p => {
      p.classList.toggle('active', p.id === `tab-${tabId}`);
    });

    if (tabId === 'history' && this.historyModule) {
      this.historyModule.loadBaselines();
      this.historyModule.loadSessions();
    }
  }

  initSubmodules() {
    this.presentationModule = new PresentationRehearsalModule(this);
    this.presentationModule.init();

    this.storyLabModule = new StoryLabModule(this);
    this.storyLabModule.init();

    this.roleplayModule = new RoleplayModule(this);
    this.roleplayModule.init();

    this.witLabModule = new WitLabModule(this);
    this.witLabModule.init();

    this.drillsModule = new DrillsModule(this);
    this.drillsModule.init();

    this.historyModule = new HistoryModule(this);
    this.historyModule.init();
  }

  initSettingsModal() {
    const btnSettings = document.getElementById('btnOpenSettings');
    const modal = document.getElementById('settingsModal');
    const btnClose = document.getElementById('btnCloseSettings');
    const btnSave = document.getElementById('btnSaveSettings');

    if (btnSettings && modal) {
      btnSettings.addEventListener('click', () => modal.classList.add('open'));
    }
    if (btnClose && modal) {
      btnClose.addEventListener('click', () => modal.classList.remove('open'));
    }
    if (btnSave && modal) {
      btnSave.addEventListener('click', async () => {
        const apiKey = document.getElementById('geminiApiKeyInput')?.value || "";
        localStorage.setItem('storypulse_gemini_key', apiKey);
        try {
          await fetch('/api/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gemini_api_key: apiKey })
          });
        } catch (e) {}
        alert("Settings saved successfully.");
        modal.classList.remove('open');
      });
    }

    // Pre-populate from backend or localStorage
    fetch('/api/config').then(r => r.json()).then(data => {
      const input = document.getElementById('geminiApiKeyInput');
      if (input) {
        if (data.masked_key) {
          input.placeholder = `Configured on server: ${data.masked_key}`;
        }
        const savedKey = localStorage.getItem('storypulse_gemini_key');
        if (savedKey) input.value = savedKey;
      }
    }).catch(() => {});
  }
}

function bootStoryPulse() {
  if (!window.storyPulseApp) {
    window.storyPulseApp = new StoryPulseApp();
    window.storyPulseApp.init();
    if (typeof console !== "undefined" && console.log) console.log("StoryPulse initialized successfully");
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootStoryPulse);
} else {
  bootStoryPulse();
}
