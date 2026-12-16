/**
 * Synthesized Web Audio sound effects for tactile CAPTCHA feedback.
 */

let audioCtx = null;
let isMuted = false;

function getCtx() {
  if (isMuted || typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone({ freq = 440, endFreq = null, duration = 0.12, type = 'sine', gain = 0.08, delay = 0 }) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }
  vol.gain.setValueAtTime(0.0001, now);
  vol.gain.linearRampToValueAtTime(gain, now + 0.01);
  vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(vol);
  vol.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function setMuted(muted) {
  isMuted = Boolean(muted);
}

export function getMuted() {
  return isMuted;
}

export function playCheckClick() {
  playTone({ freq: 520, endFreq: 780, duration: 0.08, type: 'triangle', gain: 0.09 });
}

export function playScanStart() {
  playTone({ freq: 330, endFreq: 660, duration: 0.14, type: 'sine', gain: 0.07 });
  playTone({ freq: 660, endFreq: 990, duration: 0.16, type: 'triangle', gain: 0.06, delay: 0.1 });
}

export function playBeep(pitch = 680) {
  playTone({ freq: pitch, duration: 0.09, type: 'square', gain: 0.04 });
}

export function playStampPass() {
  playTone({ freq: 180, endFreq: 90, duration: 0.11, type: 'triangle', gain: 0.14 });
  playTone({ freq: 523.25, duration: 0.12, type: 'triangle', gain: 0.08, delay: 0.06 });
  playTone({ freq: 659.25, duration: 0.18, type: 'triangle', gain: 0.08, delay: 0.14 });
}

export function playStampFail() {
  playTone({ freq: 170, endFreq: 110, duration: 0.16, type: 'sawtooth', gain: 0.08 });
  playTone({ freq: 135, endFreq: 85, duration: 0.24, type: 'sawtooth', gain: 0.08, delay: 0.14 });
}

export function playFanfare(passed) {
  if (passed) {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      playTone({ freq, duration: 0.22, type: 'triangle', gain: 0.08, delay: idx * 0.09 });
    });
  } else {
    [311.13, 277.18, 246.94, 196.0].forEach((freq, idx) => {
      playTone({ freq, duration: 0.24, type: 'sawtooth', gain: 0.06, delay: idx * 0.11 });
    });
  }
}
