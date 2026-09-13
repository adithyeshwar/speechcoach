/**
 * StoryPulse Audio Telemetry & Visualizer Engine
 * Captures microphone input, renders real-time waveform,
 * and detects pause frequency and duration via Web Audio API.
 */

class AudioTelemetryEngine {
  constructor() {
    this.audioContext = null;
    this.analyser = null;
    this.microphone = null;
    this.dataArray = null;
    this.animationId = null;
    this.isRecording = false;

    // Pause detection state
    this.silenceThreshold = 0.015; // RMS threshold
    this.silenceStartTime = null;
    this.pauseEvents = [];
    this.onPauseDetected = null;
    this.onVolumeUpdate = null;
  }

  async start(stream, canvasElement = null) {
    if (this.isRecording) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      this.audioContext = new AudioContextClass();
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }

      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.8;

      this.microphone = this.audioContext.createMediaStreamSource(stream);
      this.microphone.connect(this.analyser);

      const bufferLength = this.analyser.frequencyBinCount;
      this.dataArray = new Uint8Array(bufferLength);

      this.isRecording = true;
      this.pauseEvents = [];
      this.silenceStartTime = null;

      if (canvasElement) {
        this.renderWaveform(canvasElement);
      } else {
        this.monitorAudioLevels();
      }
    } catch (err) {
      console.warn("AudioTelemetryEngine initialization notice:", err);
    }
  }

  monitorAudioLevels() {
    if (!this.isRecording || !this.analyser) return;
    this.analyser.getByteFrequencyData(this.dataArray);

    let sum = 0;
    for (let i = 0; i < this.dataArray.length; i++) {
      const normalized = this.dataArray[i] / 255.0;
      sum += normalized * normalized;
    }
    const rms = Math.sqrt(sum / this.dataArray.length);

    this.processSilenceDetection(rms);
    if (this.onVolumeUpdate) {
      this.onVolumeUpdate(Math.min(1.0, rms * 4.0));
    }

    this.animationId = requestAnimationFrame(() => this.monitorAudioLevels());
  }

  renderWaveform(canvas) {
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;

    const draw = () => {
      if (!this.isRecording) return;
      this.animationId = requestAnimationFrame(draw);

      this.analyser.getByteTimeDomainData(this.dataArray);

      // Compute RMS for pause detection
      let sum = 0;
      for (let i = 0; i < this.dataArray.length; i++) {
        const val = (this.dataArray[i] - 128) / 128.0;
        sum += val * val;
      }
      const rms = Math.sqrt(sum / this.dataArray.length);
      this.processSilenceDetection(rms);

      if (this.onVolumeUpdate) {
        this.onVolumeUpdate(Math.min(1.0, rms * 5.0));
      }

      // Draw waveform
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, width, height);

      ctx.lineWidth = 2;
      ctx.strokeStyle = '#06b6d4';
      ctx.beginPath();

      const sliceWidth = width * 1.0 / this.dataArray.length;
      let x = 0;

      for (let i = 0; i < this.dataArray.length; i++) {
        const v = this.dataArray[i] / 128.0;
        const y = v * height / 2;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
        x += sliceWidth;
      }

      ctx.lineTo(width, height / 2);
      ctx.stroke();
    };

    draw();
  }

  processSilenceDetection(rms) {
    const now = performance.now();
    const isSilent = rms < this.silenceThreshold;

    if (isSilent) {
      if (!this.silenceStartTime) {
        this.silenceStartTime = now;
      }
    } else {
      if (this.silenceStartTime) {
        const durationSeconds = (now - this.silenceStartTime) / 1000.0;
        // Only count intentional pauses longer than 600ms
        if (durationSeconds >= 0.6) {
          const pauseType = durationSeconds > 3.0 ? 'hesitation' : 'thoughtful';
          const pauseObj = {
            duration: Math.round(durationSeconds * 10) / 10,
            type: pauseType,
            timestamp: new Date().toISOString()
          };
          this.pauseEvents.push(pauseObj);
          if (this.onPauseDetected) {
            this.onPauseDetected(pauseObj);
          }
        }
        this.silenceStartTime = null;
      }
    }
  }

  stop() {
    this.isRecording = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
    if (this.audioContext && this.audioContext.state !== 'closed') {
      this.audioContext.close();
      this.audioContext = null;
    }
    return {
      pause_events: [...this.pauseEvents],
      pause_count: this.pauseEvents.length,
      hesitation_count: this.pauseEvents.filter(p => p.type === 'hesitation').length
    };
  }
}

window.AudioTelemetryEngine = AudioTelemetryEngine;
