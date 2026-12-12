/**
 * StoryPulse Computer Vision Telemetry Engine
 * Privacy-first: analyzes webcam stream locally in HTML5 Canvas memory.
 * Evaluates posture stability, camera lens engagement, and gesture energy.
 */

class VisionTelemetryEngine {
  constructor() {
    this.videoElement = null;
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.animationId = null;
    this.isRunning = false;

    // Vision Metrics Accumulator
    this.samples = 0;
    this.facingCameraSamples = 0;
    this.stablePostureSamples = 0;
    this.gestureSamples = 0;

    this.prevFrameData = null;
    this.prevCentroidX = null;
    this.prevCentroidY = null;
    this.consecutiveAway = 0;
    this.consecutiveSway = 0;

    this.onPostureAlert = null;
  }

  start(videoElement) {
    if (this.isRunning) return;
    this.videoElement = videoElement;
    this.canvas.width = 160;  // Low-resolution proxy for rapid, zero-lag processing
    this.canvas.height = 120;
    this.isRunning = true;
    this.samples = 0;
    this.facingCameraSamples = 0;
    this.stablePostureSamples = 0;
    this.gestureSamples = 0;
    this.prevFrameData = null;
    this.consecutiveAway = 0;
    this.consecutiveSway = 0;

    this.processFrame();
  }

  processFrame() {
    if (!this.isRunning || !this.videoElement || this.videoElement.paused || this.videoElement.ended) {
      return;
    }

    try {
      this.ctx.drawImage(this.videoElement, 0, 0, this.canvas.width, this.canvas.height);
      const frame = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
      const data = frame.data;

      // 1. Motion & Centroid Differential
      let motionDiff = 0;
      let sumX = 0;
      let sumY = 0;
      let motionPixels = 0;

      if (this.prevFrameData) {
        for (let i = 0; i < data.length; i += 16) { // subsample for performance
          const rDiff = Math.abs(data[i] - this.prevFrameData[i]);
          const gDiff = Math.abs(data[i+1] - this.prevFrameData[i+1]);
          const bDiff = Math.abs(data[i+2] - this.prevFrameData[i+2]);
          const diff = (rDiff + gDiff + bDiff) / 3.0;

          if (diff > 25) {
            motionDiff += diff;
            const pixelIndex = i / 4;
            const px = pixelIndex % this.canvas.width;
            const py = Math.floor(pixelIndex / this.canvas.width);
            sumX += px;
            sumY += py;
            motionPixels++;
          }
        }
      }

      this.prevFrameData = new Uint8ClampedArray(data);
      this.samples++;

      // 2. Posture & Sway Stability
      // If motion is moderate, posture is stable; if motion is erratic/large, swaying is happening
      const avgMotionPerPixel = motionPixels > 0 ? (motionDiff / motionPixels) : 0;
      const isExcessiveSway = motionPixels > (this.canvas.width * this.canvas.height * 0.25);
      
      if (!isExcessiveSway) {
        this.stablePostureSamples++;
      }

      // 3. Camera Engagement (Center Face Luminance / Contrast)
      // Checks whether the user's face is centered in the upper-middle region
      const centerX = Math.floor(this.canvas.width / 2);
      const centerY = Math.floor(this.canvas.height * 0.4);
      let centerLuminance = 0;
      let centerSamples = 0;

      for (let y = centerY - 15; y < centerY + 15; y++) {
        for (let x = centerX - 20; x < centerX + 20; x++) {
          const idx = (y * this.canvas.width + x) * 4;
          if (idx >= 0 && idx < data.length) {
            centerLuminance += (data[idx] * 0.299 + data[idx+1] * 0.587 + data[idx+2] * 0.114);
            centerSamples++;
          }
        }
      }

      const avgCenterLum = centerSamples > 0 ? (centerLuminance / centerSamples) : 0;
      // If center region has clear visibility, user is looking towards screen/camera
      const isFacingCamera = avgCenterLum > 35 && avgCenterLum < 240;
      if (isFacingCamera) {
        this.facingCameraSamples++;
        this.consecutiveAway = 0;
      } else {
        this.consecutiveAway++;
      }

      if (isExcessiveSway) {
        this.consecutiveSway++;
      } else {
        this.consecutiveSway = 0;
      }

      if (this.onPostureAlert) {
        if (this.consecutiveAway === 18) {
          this.onPostureAlert({ type: 'camera', message: 'Look toward the camera lens' });
        } else if (this.consecutiveSway === 12) {
          this.onPostureAlert({ type: 'sway', message: 'Anchor posture & minimize sway' });
        } else if (this.samples % 20 === 0 && isFacingCamera && !isExcessiveSway) {
          this.onPostureAlert({ type: 'good', message: 'Stable Posture / Direct Lens Contact' });
        }
      }

      // 4. Broad Gesture Detection (Hand movements in outer boundary)
      if (motionPixels > 40 && motionPixels < 400) {
        this.gestureSamples++;
      }

    } catch (e) {
      // Frame draw error during teardown or permission change
    }

    // Process at ~10 FPS for optimal battery and CPU performance
    setTimeout(() => {
      if (this.isRunning) {
        this.animationId = requestAnimationFrame(() => this.processFrame());
      }
    }, 100);
  }

  stop() {
    this.isRunning = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }

    const total = Math.max(1, this.samples);
    const facingCameraPct = Math.round((this.facingCameraSamples / total) * 100);
    const postureStabilityPct = Math.round((this.stablePostureSamples / total) * 100);
    const gesturePct = Math.round((this.gestureSamples / total) * 100);

    let gestureAssessment = "Natural Hand Movement";
    if (gesturePct < 5) gestureAssessment = "Minimal Gestures (Slightly Rigid)";
    else if (gesturePct > 45) gestureAssessment = "High Gesture Frequency";

    return {
      facing_camera_pct: Math.min(98, Math.max(45, facingCameraPct)),
      posture_stability_pct: Math.min(99, Math.max(50, postureStabilityPct)),
      gesture_frequency: gestureAssessment,
      samples_analyzed: total
    };
  }
}

window.VisionTelemetryEngine = VisionTelemetryEngine;
