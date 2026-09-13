/**
 * StoryPulse Speech Recognition Coordinator
 * Continuous speech-to-text with auto-recovery, interim results,
 * and fallback dictation modes.
 */

class SpeechTelemetryEngine {
  constructor() {
    this.recognition = null;
    this.isListening = false;
    this.finalTranscript = '';
    this.interimTranscript = '';
    this.wordTimestamps = [];
    this.startTime = null;

    this.onTranscriptUpdate = null; // Callback: (finalText, interimText, fullText)
    this.onError = null;
    this.onWordSpoken = null;

    this.initRecognition();
  }

  initRecognition() {
    const SpeechRecognitionClass = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognitionClass) {
      this.recognition = new SpeechRecognitionClass();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = 'en-US'; // Standard professional English; accepts Indian accents cleanly

      this.recognition.onresult = (event) => {
        let interim = '';
        let newFinalChunk = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const transcriptPiece = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            const cleanPiece = transcriptPiece.trim();
            newFinalChunk += (newFinalChunk.length > 0 ? ' ' : '') + cleanPiece;
            this.finalTranscript += (this.finalTranscript.length > 0 ? ' ' : '') + cleanPiece;
            this.recordWordTimestamps(cleanPiece);
          } else {
            interim += transcriptPiece;
          }
        }
        this.interimTranscript = interim;
        const fullText = (this.finalTranscript + ' ' + this.interimTranscript).trim();

        if (newFinalChunk && this.onNewFinalChunk) {
          this.onNewFinalChunk(newFinalChunk);
        }

        if (this.onTranscriptUpdate) {
          this.onTranscriptUpdate(this.finalTranscript, this.interimTranscript, fullText);
        }
      };

      this.recognition.onerror = (event) => {
        console.warn("Speech recognition warning:", event.error);
        if (event.error === 'not-allowed' && this.onError) {
          this.onError("Microphone permission denied. You can also type or paste your speech in manual mode.");
        }
      };

      this.recognition.onend = () => {
        // Auto-reconnect if still flagged as listening
        if (this.isListening) {
          try {
            this.recognition.start();
          } catch (e) {
            // Already started or busy
          }
        }
      };
    }
  }

  recordWordTimestamps(chunk) {
    const now = Date.now();
    const elapsedSec = this.startTime ? (now - this.startTime) / 1000.0 : 0;
    const words = chunk.split(/\s+/).filter(Boolean);
    words.forEach(word => {
      this.wordTimestamps.push({
        word: word,
        timestamp: elapsedSec
      });
      if (this.onWordSpoken) {
        this.onWordSpoken(word, elapsedSec);
      }
    });
  }

  start() {
    this.isListening = true;
    this.finalTranscript = '';
    this.interimTranscript = '';
    this.wordTimestamps = [];
    this.startTime = Date.now();

    if (this.recognition) {
      try {
        this.recognition.start();
      } catch (err) {
        console.warn("Recognition start notice:", err);
      }
    }
  }

  stop() {
    this.isListening = false;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (err) {}
    }
    return {
      transcript: (this.finalTranscript + ' ' + this.interimTranscript).trim(),
      word_timestamps: this.wordTimestamps
    };
  }

  setManualTranscript(text) {
    this.finalTranscript = text;
    this.interimTranscript = '';
    this.recordWordTimestamps(text);
    if (this.onTranscriptUpdate) {
      this.onTranscriptUpdate(this.finalTranscript, '', this.finalTranscript);
    }
  }
}

window.SpeechTelemetryEngine = SpeechTelemetryEngine;
