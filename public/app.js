import {
  playBeep,
  playCheckClick,
  playFanfare,
  playScanStart,
  playStampFail,
  playStampPass,
  setMuted,
} from './sfx.js';

const STORAGE_KEY_API = 'ucaptcha_gemini_key';
const STORAGE_KEY_MODEL = 'ucaptcha_gemini_model';

/* ---------------- ROTATING FEEDBACK POOLS ---------------- */
const INTRO_ROTATING_MESSAGES = [
  {
    scan: 'Measuring cursor hesitation and unresolved dread...',
    escalate: 'Anomaly detected — escalating to five-stage audit.',
  },
  {
    scan: 'Sampling posture, caffeine residue, and mild regret...',
    escalate: 'Suspiciously biological — opening Form 404-B.',
  },
  {
    scan: 'Auditing blink cadence against known microwave firmware...',
    escalate: 'Soul residue suspected — commencing interrogation.',
  },
  {
    scan: 'Checking whether your pointer trembles like a tired mammal...',
    escalate: 'Possible sentience — deploying unreasonable proofs.',
  },
  {
    scan: 'Cross-referencing checkbox click with existential fatigue...',
    escalate: 'Verification incomplete — five manual audits required.',
  },
];

const STAGE_FEEDBACK_POOLS = {
  draw: [
    'Verifier-9 note: Straight lines are suspicious; emotional wobbles are welcome.',
    'Verifier-9 note: Ink confidence does not equal human authenticity. Make it weirder.',
    'Verifier-9 note: Pretend you are drawing with a dry ballpoint pen on a receipt.',
    'Verifier-9 note: Algorithms optimize symmetry. Humans draw lopsided despair.',
    'Verifier-9 note: Every extra eyebrow furrow lowers your bot probability.',
  ],
  text: [
    'Verifier-9 note: Avoid sounding like a polite help-center article.',
    'Verifier-9 note: Short, petty, and oddly specific phrasing passes fastest.',
    'Verifier-9 note: If your sentence could appear in a quarterly memo, rewrite it.',
    'Verifier-9 note: Mind the word budget; counting on fingers is encouraged.',
    'Verifier-9 note: Honest human exhaustion beats polished cleverness.',
  ],
  chaos: [
    'Verifier-9 note: Do not draw neat circles. Hesitate, backtrack, and second-guess.',
    'Verifier-9 note: Think of searching aisle 9 for something you already walked past.',
    'Verifier-9 note: Smooth arcs scream automation; sudden wrist pivots look real.',
    'Verifier-9 note: Pause awkwardly once or twice as if checking your pocket.',
    'Verifier-9 note: Organic panic leaves jagged, asymmetrical footprints.',
  ],
  audio: [
    'Verifier-9 note: Half-hearted whispers confuse the sensor. Commit to the bit.',
    'Verifier-9 note: No microphone nearby? The foley transcript backup works cleanly.',
    'Verifier-9 note: Give the mic at least one dramatic second of authentic misery.',
    'Verifier-9 note: Imagine it is 4:58 PM on Friday and someone asks for a quick sync.',
    'Verifier-9 note: Mechanical impressions and theatrical sighs are scored generously.',
  ],
  webcam: [
    'Verifier-9 note: Deadpan exhaustion reads cleaner than forced smiles.',
    'Verifier-9 note: Camera shy? Upload a photo or use the emergency self-portrait sketch.',
    'Verifier-9 note: Raise one eyebrow or wince like a 2016 memory just surfaced.',
    'Verifier-9 note: Perfect lighting is optional; visible spiritual fatigue helps.',
    'Verifier-9 note: Even a hasty stick-figure self-portrait reveals human shame.',
  ],
};

const JUDGING_ROTATING_MESSAGES = [
  'Holding your evidence up to a fluorescent desk lamp...',
  'Consulting the Bureau of Petty Grievances...',
  'Scanning for suspiciously smooth spline curves...',
  'Measuring emotional humidity and wrist regret...',
  'Cross-checking against known smart-toaster telemetry...',
  'Translating questionable choices into a permanent record...',
];

const state = {
  rounds: [],
  results: [],
  currentIndex: 0,
  suspicion: 50,
  difficulty: 'unhinged',
  hasServerKey: false,
  defaultModel: 'gemini-4-hydrogen',
  userApiKey: localStorage.getItem(STORAGE_KEY_API) || '',
  userModel: localStorage.getItem(STORAGE_KEY_MODEL) || '',
  isSubmitting: false,
  muted: false,
  introAttempt: 0,
  sessionAttempt: 0,
  globalJudgeAttempt: 0,
  stageAttemptCounts: {},
  stagePreviousVerdicts: {},
};

// DOM References
const el = {
  riskReadout: document.getElementById('riskReadout'),
  suspicionText: document.getElementById('suspicionText'),
  difficultySelect: document.getElementById('difficultySelect'),
  modeBadgeBtn: document.getElementById('modeBadgeBtn'),
  modeBadgeText: document.getElementById('modeBadgeText'),
  muteBtn: document.getElementById('muteBtn'),
  footerModeNote: document.getElementById('footerModeNote'),

  introView: document.getElementById('introView'),
  startCaptchaBtn: document.getElementById('startCaptchaBtn'),
  introCheckbox: document.getElementById('introCheckbox'),
  introStatus: document.getElementById('introStatus'),

  challengeView: document.getElementById('challengeView'),
  stepperBar: document.getElementById('stepperBar'),
  challengeBadge: document.getElementById('challengeBadge'),
  challengePrompt: document.getElementById('challengePrompt'),
  challengeHint: document.getElementById('challengeHint'),
  stageFeedback: document.getElementById('stageFeedback'),
  shufflePromptBtn: document.getElementById('shufflePromptBtn'),

  drawWorkspace: document.getElementById('drawWorkspace'),
  drawCanvas: document.getElementById('drawCanvas'),
  colorSwatches: document.getElementById('colorSwatches'),
  drawUndoBtn: document.getElementById('drawUndoBtn'),
  drawClearBtn: document.getElementById('drawClearBtn'),
  drawTelemetry: document.getElementById('drawTelemetry'),

  textWorkspace: document.getElementById('textWorkspace'),
  textResponseInput: document.getElementById('textResponseInput'),
  textWordBadge: document.getElementById('textWordBadge'),
  textConstraintLabel: document.getElementById('textConstraintLabel'),

  chaosWorkspace: document.getElementById('chaosWorkspace'),
  radarCanvas: document.getElementById('radarCanvas'),
  radarOverlayLabel: document.getElementById('radarOverlayLabel'),
  chaosStartBtn: document.getElementById('chaosStartBtn'),
  chaosResetBtn: document.getElementById('chaosResetBtn'),
  chaosTelemetry: document.getElementById('chaosTelemetry'),
  chaosTimerLabel: document.getElementById('chaosTimerLabel'),

  audioWorkspace: document.getElementById('audioWorkspace'),
  waveCanvas: document.getElementById('waveCanvas'),
  audioRecordBtn: document.getElementById('audioRecordBtn'),
  audioPlayBtn: document.getElementById('audioPlayBtn'),
  toggleFoleyBtn: document.getElementById('toggleFoleyBtn'),
  audioPreviewPlayer: document.getElementById('audioPreviewPlayer'),
  foleyFallbackBox: document.getElementById('foleyFallbackBox'),
  foleyTextInput: document.getElementById('foleyTextInput'),
  audioTelemetry: document.getElementById('audioTelemetry'),

  webcamWorkspace: document.getElementById('webcamWorkspace'),
  webcamLiveGroup: document.getElementById('webcamLiveGroup'),
  webcamVideo: document.getElementById('webcamVideo'),
  webcamPreview: document.getElementById('webcamPreview'),
  webcamPlaceholder: document.getElementById('webcamPlaceholder'),
  webcamCountdown: document.getElementById('webcamCountdown'),
  webcamEnableBtn: document.getElementById('webcamEnableBtn'),
  webcamSnapBtn: document.getElementById('webcamSnapBtn'),
  webcamInstantBtn: document.getElementById('webcamInstantBtn'),
  webcamRetakeBtn: document.getElementById('webcamRetakeBtn'),
  webcamUploadInput: document.getElementById('webcamUploadInput'),
  toggleWebcamSketchBtn: document.getElementById('toggleWebcamSketchBtn'),
  webcamSketchFallback: document.getElementById('webcamSketchFallback'),
  webcamSketchCanvas: document.getElementById('webcamSketchCanvas'),
  webcamSketchClearBtn: document.getElementById('webcamSketchClearBtn'),
  backToCameraBtn: document.getElementById('backToCameraBtn'),
  webcamTelemetry: document.getElementById('webcamTelemetry'),

  judgeErrorBanner: document.getElementById('judgeErrorBanner'),
  judgeErrorText: document.getElementById('judgeErrorText'),
  fallbackDemoRoundBtn: document.getElementById('fallbackDemoRoundBtn'),

  verdictBox: document.getElementById('verdictBox'),
  verdictStamp: document.getElementById('verdictStamp'),
  verdictScore: document.getElementById('verdictScore'),
  verdictRoast: document.getElementById('verdictRoast'),
  verdictEvidence: document.getElementById('verdictEvidence'),
  retryRoundBtn: document.getElementById('retryRoundBtn'),
  nextRoundBtn: document.getElementById('nextRoundBtn'),
  submitFooter: document.getElementById('submitFooter'),
  submitAuditBtn: document.getElementById('submitAuditBtn'),

  certificateView: document.getElementById('certificateView'),
  certArchetype: document.getElementById('certArchetype'),
  certMeta: document.getElementById('certMeta'),
  certSeal: document.getElementById('certSeal'),
  certSummary: document.getElementById('certSummary'),
  certRoundsGrid: document.getElementById('certRoundsGrid'),
  downloadCertBtn: document.getElementById('downloadCertBtn'),
  playAgainBtn: document.getElementById('playAgainBtn'),

  settingsModal: document.getElementById('settingsModal'),
  apiKeyInput: document.getElementById('apiKeyInput'),
  modelSelect: document.getElementById('modelSelect'),
  customModelGroup: document.getElementById('customModelGroup'),
  customModelInput: document.getElementById('customModelInput'),
  clearKeyBtn: document.getElementById('clearKeyBtn'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  saveSettingsBtn: document.getElementById('saveSettingsBtn'),
};

function pickRotated(arr, index) {
  return arr[((index % arr.length) + arr.length) % arr.length];
}

function nextStageAttempt(challengeKey) {
  const next = (state.stageAttemptCounts[challengeKey] || 0) + 1;
  state.stageAttemptCounts[challengeKey] = next;
  return next;
}

function currentStageFeedback(type, attemptNum) {
  const pool = STAGE_FEEDBACK_POOLS[type] || [];
  if (pool.length === 0) return '';
  return pickRotated(pool, attemptNum - 1);
}

function activeModel() {
  return state.userModel || state.defaultModel || 'gemini-4-hydrogen';
}

function isLiveMode() {
  return Boolean(state.userApiKey || state.hasServerKey);
}

function apiHeaders(extra = {}) {
  const headers = { 'Content-Type': 'application/json', ...extra };
  if (state.userApiKey) {
    headers['x-gemini-api-key'] = state.userApiKey;
  }
  if (state.userModel) {
    headers['x-gemini-model'] = state.userModel;
  }
  return headers;
}

function updateModeHud() {
  const live = isLiveMode();
  const modelName = activeModel();
  el.modeBadgeBtn.classList.toggle('wine', live);
  el.modeBadgeBtn.classList.toggle('gold', !live);
  el.modeBadgeText.textContent = live ? `Gemini Live (${modelName})` : 'Demo Judge';
  el.footerModeNote.textContent = live
    ? `Judge: Gemini (${modelName})`
    : 'Judge: Demo Simulator (click Demo Judge above to add API key)';
}

function updateSuspicion(nextVal) {
  state.suspicion = Math.max(0, Math.min(100, Math.round(nextVal)));
  el.suspicionText.textContent = `${state.suspicion}%`;
  el.riskReadout.classList.toggle('high', state.suspicion >= 60);
}

/* ---------------- SKETCH PAD FACTORY ---------------- */
function createSketchPad(canvas, onChange) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let drawing = false;
  let lastPt = null;
  let color = '#000000';
  let size = 4;
  let strokeCount = 0;
  const colorsUsed = new Set();
  const history = [];

  function reset() {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    strokeCount = 0;
    colorsUsed.clear();
    history.length = 0;
    onChange?.(getStats());
  }

  function getPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  }

  function computeInkRatio() {
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let nonWhite = 0;
    const step = 16;
    let sampled = 0;
    for (let i = 0; i < data.length; i += step) {
      sampled += 1;
      if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) {
        nonWhite += 1;
      }
    }
    return sampled > 0 ? nonWhite / sampled : 0;
  }

  function getStats() {
    return {
      strokeCount,
      colorsUsed: colorsUsed.size,
      inkRatio: Number(computeInkRatio().toFixed(4)),
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    history.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (history.length > 20) history.shift();
    drawing = true;
    lastPt = getPoint(e);
    strokeCount += 1;
    colorsUsed.add(color);

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(lastPt.x, lastPt.y, size / 2, 0, Math.PI * 2);
    ctx.fill();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drawing || !lastPt) return;
    const pt = getPoint(e);
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPt.x, lastPt.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPt = pt;
  });

  function endStroke() {
    if (!drawing) return;
    drawing = false;
    lastPt = null;
    onChange?.(getStats());
  }

  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);

  reset();

  return {
    reset,
    undo() {
      const prev = history.pop();
      if (prev) {
        ctx.putImageData(prev, 0, 0);
        strokeCount = Math.max(0, strokeCount - 1);
        onChange?.(getStats());
      }
    },
    setColor(c) { color = c; },
    setSize(s) { size = Number(s) || 4; },
    getStats,
    toDataUrl() { return canvas.toDataURL('image/png'); },
  };
}

const mainDrawPad = createSketchPad(el.drawCanvas, (stats) => {
  el.drawTelemetry.textContent = `Strokes: ${stats.strokeCount} // Ink: ${(stats.inkRatio * 100).toFixed(1)}%`;
});

const webcamSketchPad = createSketchPad(el.webcamSketchCanvas, () => {});

/* ---------------- CHAOS CURSOR RADAR ---------------- */
const chaosCtrl = (() => {
  const ctx = el.radarCanvas.getContext('2d');
  const DURATION_MS = 4000;
  let active = false;
  let finished = false;
  let startTime = 0;
  let timerId = null;
  let points = [];

  function drawGrid() {
    const w = el.radarCanvas.width;
    const h = el.radarCanvas.height;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(55, 55, 55, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 36) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y <= h; y += 36) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(55, 55, 55, 0.28)';
    [55, 110, 165].forEach((r) => {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    });
  }

  function renderTrail() {
    drawGrid();
    if (points.length < 2) return;
    const palette = ['#000000', '#7e4b14', '#74002d'];
    for (let i = 1; i < points.length; i += 1) {
      const p0 = points[i - 1];
      const p1 = points[i];
      const segColor = palette[Math.min(2, Math.floor((i / points.length) * 3))];
      ctx.strokeStyle = segColor;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    ctx.fillStyle = '#7e4b14';
    ctx.beginPath(); ctx.arc(points[0].x, points[0].y, 5, 0, Math.PI * 2); ctx.fill();
    const last = points[points.length - 1];
    ctx.fillStyle = '#74002d';
    ctx.beginPath(); ctx.arc(last.x, last.y, 5, 0, Math.PI * 2); ctx.fill();
  }

  function computeMetrics() {
    if (points.length < 2) {
      return { pointCount: points.length, totalDistance: 0, directionReversals: 0, speedStdDev: 0, pauseCount: 0 };
    }
    let totalDistance = 0;
    let directionReversals = 0;
    let pauseCount = 0;
    const speeds = [];
    let prevVec = null;
    let pauseAccumulator = 0;

    for (let i = 1; i < points.length; i += 1) {
      const dx = points[i].x - points[i - 1].x;
      const dy = points[i].y - points[i - 1].y;
      const dt = Math.max(1, points[i].t - points[i - 1].t);
      const dist = Math.hypot(dx, dy);
      totalDistance += dist;
      const speed = dist / dt;
      speeds.push(speed);

      if (speed < 0.08) {
        pauseAccumulator += dt;
        if (pauseAccumulator >= 140) {
          pauseCount += 1;
          pauseAccumulator = 0;
        }
      } else {
        pauseAccumulator = 0;
      }

      if (dist > 3) {
        const vec = { x: dx / dist, y: dy / dist };
        if (prevVec) {
          const dot = prevVec.x * vec.x + prevVec.y * vec.y;
          if (dot < 0.2) directionReversals += 1;
        }
        prevVec = vec;
      }
    }

    const mean = speeds.reduce((a, b) => a + b, 0) / speeds.length;
    const variance = speeds.reduce((acc, s) => acc + (s - mean) ** 2, 0) / speeds.length;
    return {
      pointCount: points.length,
      totalDistance: Math.round(totalDistance),
      directionReversals,
      speedStdDev: Number(Math.sqrt(variance).toFixed(3)),
      pauseCount,
    };
  }

  function stopCapture() {
    active = false;
    finished = true;
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    el.chaosTimerLabel.textContent = 'Capture complete.';
    el.radarOverlayLabel.textContent = 'Trajectory locked — ready for verdict';
    playBeep(880);
  }

  function startCapture() {
    if (timerId) clearInterval(timerId);
    points = [];
    drawGrid();
    active = true;
    finished = false;
    startTime = performance.now();
    el.radarOverlayLabel.textContent = 'Recording panic path — keep moving';
    playScanStart();

    timerId = setInterval(() => {
      const elapsed = performance.now() - startTime;
      const remaining = Math.max(0, (DURATION_MS - elapsed) / 1000);
      el.chaosTimerLabel.textContent = `Remaining: ${remaining.toFixed(1)}s`;
      const m = computeMetrics();
      el.chaosTelemetry.textContent = `Samples: ${m.pointCount} // Reversals: ${m.directionReversals}`;
      if (elapsed >= DURATION_MS) {
        stopCapture();
      }
    }, 80);
  }

  function getPoint(e) {
    const rect = el.radarCanvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * el.radarCanvas.width) / rect.width,
      y: ((e.clientY - rect.top) * el.radarCanvas.height) / rect.height,
      t: performance.now(),
    };
  }

  el.radarCanvas.addEventListener('pointerdown', (e) => {
    if (!active && !finished) {
      startCapture();
    }
    if (active) {
      points.push(getPoint(e));
      renderTrail();
    }
  });

  el.radarCanvas.addEventListener('pointermove', (e) => {
    if (!active) return;
    points.push(getPoint(e));
    renderTrail();
  });

  return {
    reset() {
      if (timerId) clearInterval(timerId);
      timerId = null;
      active = false;
      finished = false;
      points = [];
      drawGrid();
      el.chaosTelemetry.textContent = 'Samples: 0 // Reversals: 0';
      el.chaosTimerLabel.textContent = 'Remaining: 4.0s';
      el.radarOverlayLabel.textContent = 'Click Start or press inside pad';
    },
    startCapture,
    getMetrics: computeMetrics,
    toDataUrl() { return el.radarCanvas.toDataURL('image/png'); },
  };
})();

/* ---------------- AUDIO RECORDER ---------------- */
const audioCtrl = (() => {
  const ctx = el.waveCanvas.getContext('2d');
  let mediaRecorder = null;
  let stream = null;
  let audioCtx = null;
  let analyser = null;
  let animId = null;
  let stopTimeout = null;
  let chunks = [];
  let isRecording = false;
  let startTs = 0;
  let peakLevel = 0;
  let durationMs = 0;
  let audioDataUrl = null;
  let foleyMode = false;

  function drawIdleWave() {
    const w = el.waveCanvas.width;
    const h = el.waveCanvas.height;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#373737';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
  }

  function drawLiveWave() {
    if (!analyser || !isRecording) return;
    const buffer = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteTimeDomainData(buffer);

    let maxDeviation = 0;
    for (let i = 0; i < buffer.length; i += 1) {
      const dev = Math.abs(buffer[i] - 128) / 128;
      if (dev > maxDeviation) maxDeviation = dev;
    }
    if (maxDeviation > peakLevel) peakLevel = maxDeviation;

    const w = el.waveCanvas.width;
    const h = el.waveCanvas.height;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#74002d';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const slice = w / buffer.length;
    for (let i = 0; i < buffer.length; i += 1) {
      const y = (buffer[i] / 255) * h;
      if (i === 0) ctx.moveTo(0, y);
      else ctx.lineTo(i * slice, y);
    }
    ctx.stroke();
    animId = requestAnimationFrame(drawLiveWave);
  }

  function cleanupHardware() {
    if (animId) cancelAnimationFrame(animId);
    animId = null;
    if (stopTimeout) clearTimeout(stopTimeout);
    stopTimeout = null;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    analyser = null;
  }

  function stopRecording() {
    if (!isRecording) return;
    isRecording = false;
    durationMs = Math.max(100, Math.round(performance.now() - startTs));
    el.audioRecordBtn.classList.remove('active');
    el.audioRecordBtn.textContent = 'Re-Record (Max 5s)';
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
    }
    cleanupHardware();
  }

  async function toggleRecord() {
    if (isRecording) {
      stopRecording();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      foleyMode = true;
      el.foleyFallbackBox.classList.remove('hidden');
      el.audioTelemetry.textContent = 'Mic unavailable — using Foley Text Backup';
      return;
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = [];
      peakLevel = 0;
      audioDataUrl = null;
      el.audioPlayBtn.disabled = true;

      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        audioCtx = new AC();
        const source = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
      }

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      mediaRecorder = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);

      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          audioDataUrl = String(reader.result || '');
          el.audioPreviewPlayer.src = audioDataUrl;
          el.audioPlayBtn.disabled = false;
          el.audioTelemetry.textContent = `Captured ${(durationMs / 1000).toFixed(1)}s // Peak ${(peakLevel * 100).toFixed(0)}%`;
        };
        reader.readAsDataURL(blob);
      };

      isRecording = true;
      startTs = performance.now();
      el.audioRecordBtn.classList.add('active');
      el.audioRecordBtn.textContent = 'Stop Recording';
      el.audioTelemetry.textContent = 'Listening... perform your human sound';
      mediaRecorder.start();
      if (analyser) drawLiveWave();
      stopTimeout = setTimeout(stopRecording, 5000);
    } catch {
      cleanupHardware();
      foleyMode = true;
      el.foleyFallbackBox.classList.remove('hidden');
      el.audioTelemetry.textContent = 'Mic permission blocked — Foley Text Backup active';
    }
  }

  return {
    reset() {
      stopRecording();
      cleanupHardware();
      audioDataUrl = null;
      durationMs = 0;
      peakLevel = 0;
      foleyMode = false;
      el.audioPlayBtn.disabled = true;
      el.audioRecordBtn.textContent = 'Record (Max 5s)';
      el.foleyTextInput.value = '';
      el.foleyFallbackBox.classList.add('hidden');
      el.audioTelemetry.textContent = 'Status: Ready // Duration: 0.0s';
      drawIdleWave();
    },
    toggleRecord,
    toggleFoley() {
      foleyMode = !foleyMode;
      el.foleyFallbackBox.classList.toggle('hidden', !foleyMode);
    },
    playPreview() {
      if (el.audioPreviewPlayer.src) {
        el.audioPreviewPlayer.currentTime = 0;
        el.audioPreviewPlayer.play().catch(() => {});
      }
    },
    getSubmission() {
      return {
        audioDataUrl,
        foleyText: el.foleyTextInput.value.trim(),
        metrics: {
          durationMs,
          peakLevel: Number(peakLevel.toFixed(3)),
        },
      };
    },
  };
})();

/* ---------------- WEBCAM BIOMETRIC SCANNER ---------------- */
const webcamCtrl = (() => {
  let stream = null;
  let capturedDataUrl = null;
  let sketchMode = false;
  let countdownTimer = null;

  function stopStream() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
    el.webcamCountdown.classList.add('hidden');
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    el.webcamVideo.srcObject = null;
  }

  async function startCamera() {
    stopStream();
    capturedDataUrl = null;
    el.webcamPreview.classList.add('hidden');
    el.webcamRetakeBtn.classList.add('hidden');

    if (!navigator.mediaDevices?.getUserMedia) {
      el.webcamPlaceholder.classList.remove('hidden');
      el.webcamPlaceholder.textContent = 'Camera unavailable. Upload a photo or use Emergency Sketch.';
      el.webcamTelemetry.textContent = 'Sensor: Unavailable (Upload/Sketch ready)';
      return;
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 400 } },
      });
      el.webcamVideo.srcObject = stream;
      el.webcamVideo.classList.remove('hidden');
      el.webcamPlaceholder.classList.add('hidden');
      el.webcamSnapBtn.disabled = false;
      el.webcamInstantBtn.disabled = false;
      el.webcamTelemetry.textContent = 'Sensor: Live — frame your expression';
    } catch {
      el.webcamVideo.classList.add('hidden');
      el.webcamPlaceholder.classList.remove('hidden');
      el.webcamPlaceholder.textContent = 'Camera blocked or missing. Upload a photo or click "Emergency sketch".';
      el.webcamSnapBtn.disabled = true;
      el.webcamInstantBtn.disabled = true;
      el.webcamTelemetry.textContent = 'Sensor: Standby (Upload/Sketch ready)';
    }
  }

  function captureFrame() {
    if (!stream || el.webcamVideo.videoWidth === 0) return;
    const off = document.createElement('canvas');
    off.width = 560;
    off.height = 350;
    const ctx = off.getContext('2d');
    ctx.translate(off.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(el.webcamVideo, 0, 0, off.width, off.height);
    capturedDataUrl = off.toDataURL('image/jpeg', 0.85);
    stopStream();

    el.webcamVideo.classList.add('hidden');
    el.webcamPreview.src = capturedDataUrl;
    el.webcamPreview.classList.remove('hidden');
    el.webcamSnapBtn.disabled = true;
    el.webcamInstantBtn.disabled = true;
    el.webcamRetakeBtn.classList.remove('hidden');
    el.webcamTelemetry.textContent = 'Biometric frame frozen for inspection.';
    playCheckClick();
  }

  function startCountdown() {
    if (!stream || countdownTimer) return;
    let left = 3;
    el.webcamCountdown.textContent = String(left);
    el.webcamCountdown.classList.remove('hidden');
    playBeep(560);

    countdownTimer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(countdownTimer);
        countdownTimer = null;
        el.webcamCountdown.classList.add('hidden');
        captureFrame();
      } else {
        el.webcamCountdown.textContent = String(left);
        playBeep(560 + (3 - left) * 120);
      }
    }, 850);
  }

  function handleUpload(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const off = document.createElement('canvas');
        const scale = Math.min(1, 640 / img.width);
        off.width = Math.max(160, Math.round(img.width * scale));
        off.height = Math.max(120, Math.round(img.height * scale));
        off.getContext('2d').drawImage(img, 0, 0, off.width, off.height);
        capturedDataUrl = off.toDataURL('image/jpeg', 0.85);
        stopStream();
        sketchMode = false;
        el.webcamSketchFallback.classList.add('hidden');
        el.webcamLiveGroup.classList.remove('hidden');
        el.webcamVideo.classList.add('hidden');
        el.webcamPlaceholder.classList.add('hidden');
        el.webcamPreview.src = capturedDataUrl;
        el.webcamPreview.classList.remove('hidden');
        el.webcamRetakeBtn.classList.remove('hidden');
        el.webcamTelemetry.textContent = 'Uploaded photo loaded for biometric inspection.';
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }

  return {
    reset() {
      stopStream();
      capturedDataUrl = null;
      sketchMode = false;
      webcamSketchPad.reset();
      el.webcamSketchFallback.classList.add('hidden');
      el.webcamLiveGroup.classList.remove('hidden');
      el.webcamVideo.classList.add('hidden');
      el.webcamPreview.classList.add('hidden');
      el.webcamPlaceholder.classList.remove('hidden');
      el.webcamPlaceholder.textContent = 'Enable camera, upload a photo, or switch to Emergency Sketch.';
      el.webcamSnapBtn.disabled = true;
      el.webcamInstantBtn.disabled = true;
      el.webcamRetakeBtn.classList.add('hidden');
      el.webcamUploadInput.value = '';
      el.webcamTelemetry.textContent = 'Sensor: Standby';
    },
    startCamera,
    stopStream,
    captureFrame,
    startCountdown,
    handleUpload,
    setSketchMode(enabled) {
      sketchMode = enabled;
      if (enabled) stopStream();
      el.webcamLiveGroup.classList.toggle('hidden', enabled);
      el.webcamSketchFallback.classList.toggle('hidden', !enabled);
      el.webcamTelemetry.textContent = enabled
        ? 'Emergency self-portrait sketch active'
        : 'Sensor: Standby';
    },
    getSubmission() {
      if (sketchMode) {
        const stats = webcamSketchPad.getStats();
        return {
          fallbackSketchDataUrl: stats.strokeCount > 0 ? webcamSketchPad.toDataUrl() : null,
          metrics: stats,
        };
      }
      return {
        imageDataUrl: capturedDataUrl,
        metrics: { hasPhoto: Boolean(capturedDataUrl) },
      };
    },
  };
})();

/* ---------------- ROUND RENDERING & GAME LOOP ---------------- */
function updateStepper() {
  const chips = el.stepperBar.querySelectorAll('.step-chip');
  chips.forEach((chip, idx) => {
    chip.classList.remove('active', 'passed', 'failed');
    if (idx === state.currentIndex) {
      chip.classList.add('active');
    } else if (state.results[idx]) {
      chip.classList.add(state.results[idx].verdict?.passed ? 'passed' : 'failed');
    }
  });
}

function updateTextCounter() {
  const ch = state.rounds[state.currentIndex];
  const words = el.textResponseInput.value.trim()
    ? el.textResponseInput.value.trim().split(/\s+/).length
    : 0;
  const minW = ch?.constraints?.minWords ?? 5;
  const maxW = ch?.constraints?.maxWords ?? 16;
  const ok = words >= minW && words <= maxW;
  el.textWordBadge.textContent = `${words} word${words === 1 ? '' : 's'}`;
  el.textWordBadge.classList.toggle('ok', ok);
  el.textWordBadge.classList.toggle('warn', !ok);
  el.textConstraintLabel.textContent = `Target: ${minW}–${maxW} words`;
}

function showCurrentRound({ isRetry = false } = {}) {
  const ch = state.rounds[state.currentIndex];
  if (!ch) return;

  const visitCount = (state.stageAttemptCounts[ch.id] || 0) + (isRetry ? 1 : 0);
  if (isRetry) {
    state.stageAttemptCounts[ch.id] = visitCount;
  }

  webcamCtrl.stopStream();
  audioCtrl.reset();
  chaosCtrl.reset();
  mainDrawPad.reset();
  webcamCtrl.reset();
  el.textResponseInput.value = '';

  el.judgeErrorBanner.classList.add('hidden');
  el.verdictBox.classList.add('hidden');
  el.submitFooter.classList.remove('hidden');
  el.submitAuditBtn.disabled = false;
  el.submitAuditBtn.textContent = 'Submit for Interrogation';

  el.challengeBadge.textContent = `round ${state.currentIndex + 1} of ${state.rounds.length} — ${ch.code || ch.type}`;
  el.challengePrompt.textContent = ch.prompt;
  el.challengeHint.textContent = ch.hint || '';
  el.stageFeedback.textContent = currentStageFeedback(ch.type, visitCount + 1);

  el.drawWorkspace.classList.toggle('hidden', ch.type !== 'draw');
  el.textWorkspace.classList.toggle('hidden', ch.type !== 'text');
  el.chaosWorkspace.classList.toggle('hidden', ch.type !== 'chaos');
  el.audioWorkspace.classList.toggle('hidden', ch.type !== 'audio');
  el.webcamWorkspace.classList.toggle('hidden', ch.type !== 'webcam');

  if (ch.type === 'text') {
    updateTextCounter();
  }
  updateStepper();
}

function collectSubmission(challenge) {
  switch (challenge.type) {
    case 'draw': {
      const stats = mainDrawPad.getStats();
      return {
        imageDataUrl: stats.strokeCount > 0 ? mainDrawPad.toDataUrl() : null,
        metrics: stats,
      };
    }
    case 'text': {
      const text = el.textResponseInput.value.trim();
      const wordCount = text ? text.split(/\s+/).length : 0;
      return {
        text,
        metrics: { wordCount, charCount: text.length },
      };
    }
    case 'chaos': {
      const metrics = chaosCtrl.getMetrics();
      return {
        imageDataUrl: metrics.pointCount > 1 ? chaosCtrl.toDataUrl() : null,
        metrics,
      };
    }
    case 'audio':
      return audioCtrl.getSubmission();
    case 'webcam':
      return webcamCtrl.getSubmission();
    default:
      return {};
  }
}

async function submitAudit(forceDemo = false) {
  if (state.isSubmitting) return;
  const ch = state.rounds[state.currentIndex];
  const submission = collectSubmission(ch);
  const attempt = nextStageAttempt(ch.id);
  const prior = state.stagePreviousVerdicts[ch.id] || [];

  state.globalJudgeAttempt += 1;
  state.isSubmitting = true;
  el.judgeErrorBanner.classList.add('hidden');
  el.submitAuditBtn.disabled = true;
  el.submitAuditBtn.textContent = isLiveMode() && !forceDemo ? 'Verifier-9 inspecting...' : 'Running audit...';
  el.stageFeedback.textContent = pickRotated(JUDGING_ROTATING_MESSAGES, state.globalJudgeAttempt - 1);

  try {
    const res = await fetch('/api/judge', {
      method: 'POST',
      headers: apiHeaders(forceDemo ? { 'x-demo-mode': 'true' } : {}),
      body: JSON.stringify({
        challenge: ch,
        submission,
        difficulty: state.difficulty,
        attempt,
        previousVerdicts: prior,
        forceDemo,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || `Judge failed (${res.status})`);
    }

    const verdict = data.verdict;
    state.stagePreviousVerdicts[ch.id] = [
      ...prior,
      { verdictTitle: verdict.verdictTitle, roast: verdict.roast },
    ].slice(-4);

    const thumbnailUrl = submission.imageDataUrl || submission.fallbackSketchDataUrl || null;
    state.results[state.currentIndex] = {
      type: ch.type,
      title: ch.title,
      prompt: ch.prompt,
      verdict,
      thumbnailUrl,
    };

    updateSuspicion(state.suspicion + (verdict.botSuspicionDelta || 0));
    renderVerdict(verdict);
  } catch (err) {
    el.judgeErrorText.textContent = `Gemini error: ${err.message}`;
    el.judgeErrorBanner.classList.remove('hidden');
    el.submitAuditBtn.disabled = false;
    el.submitAuditBtn.textContent = 'Submit for Interrogation';
  } finally {
    state.isSubmitting = false;
  }
}

function renderVerdict(verdict) {
  el.submitFooter.classList.add('hidden');
  el.verdictBox.classList.remove('hidden', 'pass', 'fail');
  el.verdictBox.classList.add(verdict.passed ? 'pass' : 'fail');

  el.verdictStamp.textContent = verdict.verdictTitle;
  el.verdictScore.textContent = `${verdict.score} / 100`;
  el.verdictRoast.textContent = verdict.roast;
  el.verdictEvidence.textContent = `Forensic note: ${verdict.evidenceNote} (${verdict.mode === 'gemini' ? `Gemini: ${verdict.model || activeModel()}` : 'Demo Engine'})`;

  const isLast = state.currentIndex >= state.rounds.length - 1;
  el.nextRoundBtn.textContent = isLast ? 'Issue Final Verdict →' : 'Next Audit →';

  if (verdict.passed) playStampPass();
  else playStampFail();
  updateStepper();
}

async function finishGauntlet() {
  webcamCtrl.stopStream();
  audioCtrl.reset();
  state.sessionAttempt += 1;

  const valid = state.results.filter(Boolean);
  const passedCount = valid.filter((r) => r.verdict?.passed).length;
  const averageScore = valid.length
    ? Math.round(valid.reduce((sum, r) => sum + (r.verdict?.score || 0), 0) / valid.length)
    : 0;

  let dossier = {
    certifiedHuman: passedCount >= 3,
    classification: passedCount >= 3 ? 'PROBABLE HUMAN' : 'UNREGISTERED APPLIANCE',
    archetype: passedCount >= 3 ? 'Overthinking Mammal' : 'Suspicious Toaster',
    summaryNote: `Cleared ${passedCount}/${valid.length} audits at ${averageScore}% average humanity.`,
    clearanceCode: `BHV-${Math.floor(1000 + Math.random() * 8999)}`,
  };

  try {
    const res = await fetch('/api/dossier', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        rounds: valid,
        averageScore,
        passedCount,
        difficulty: state.difficulty,
        attempt: state.sessionAttempt,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.dossier) dossier = data.dossier;
    }
  } catch {
    // keep local fallback dossier
  }

  state.lastDossier = { ...dossier, averageScore, passedCount, rounds: valid };

  el.challengeView.classList.add('hidden');
  el.certificateView.classList.remove('hidden');
  el.certArchetype.textContent = dossier.archetype;
  el.certMeta.textContent = `Humanity Index: ${averageScore}% // Passed: ${passedCount}/${valid.length} // ID: ${dossier.clearanceCode}`;
  el.certSeal.textContent = dossier.classification.toLowerCase();
  el.certSeal.classList.toggle('human', dossier.certifiedHuman);
  el.certSeal.classList.toggle('bot', !dossier.certifiedHuman);
  el.certSummary.textContent = dossier.summaryNote;

  el.certRoundsGrid.innerHTML = '';
  valid.forEach((item, idx) => {
    const tile = document.createElement('div');
    tile.className = 'cert-round-tile';

    const head = document.createElement('div');
    head.className = 'cert-tile-head';
    head.innerHTML = `<span class="small-caps">${idx + 1}. ${item.type}</span><span style="color:${item.verdict.passed ? '#7e4b14' : '#74002d'}">${item.verdict.score}%</span>`;
    tile.appendChild(head);

    if (item.thumbnailUrl) {
      const img = document.createElement('img');
      img.className = 'cert-thumb';
      img.src = item.thumbnailUrl;
      img.alt = `${item.type} evidence`;
      tile.appendChild(img);
    }

    const roast = document.createElement('div');
    roast.className = 'cert-tile-roast';
    roast.textContent = item.verdict.roast;
    tile.appendChild(roast);

    el.certRoundsGrid.appendChild(tile);
  });

  playFanfare(dossier.certifiedHuman);
}

function downloadCertificatePng() {
  const d = state.lastDossier;
  if (!d) return;
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 620;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, 944, 564);

  ctx.beginPath();
  ctx.moveTo(56, 108);
  ctx.lineTo(944, 108);
  ctx.stroke();

  ctx.fillStyle = '#373737';
  ctx.font = '20px Newsreader, Georgia, serif';
  ctx.fillText('BUREAU OF HUMAN VERIFICATION — FINAL DOSSIER', 56, 82);

  ctx.fillStyle = '#000000';
  ctx.font = '42px Newsreader, Georgia, serif';
  ctx.fillText(d.archetype, 56, 174);

  ctx.fillStyle = '#373737';
  ctx.font = '19px Newsreader, Georgia, serif';
  ctx.fillText(`Humanity Index: ${d.averageScore}%   |   Audits Cleared: ${d.passedCount}/${d.rounds.length}   |   ID: ${d.clearanceCode}`, 56, 214);

  // Seal
  ctx.save();
  ctx.translate(825, 185);
  ctx.strokeStyle = d.certifiedHuman ? '#7e4b14' : '#74002d';
  ctx.lineWidth = 2;
  ctx.strokeRect(-115, -26, 230, 52);
  ctx.fillStyle = d.certifiedHuman ? '#7e4b14' : '#74002d';
  ctx.font = '18px Newsreader, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(d.classification, 0, 7);
  ctx.restore();

  // Summary wrapped
  ctx.fillStyle = '#000000';
  ctx.font = 'italic 23px Newsreader, Georgia, serif';
  const words = d.summaryNote.split(' ');
  let line = '';
  let y = 278;
  for (const w of words) {
    const test = line + w + ' ';
    if (ctx.measureText(test).width > 880) {
      ctx.fillText(line.trim(), 56, y);
      line = w + ' ';
      y += 32;
    } else {
      line = test;
    }
  }
  if (line.trim()) ctx.fillText(line.trim(), 56, y);

  let rx = 56;
  const ry = 415;
  d.rounds.forEach((r, idx) => {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#373737';
    ctx.lineWidth = 1;
    ctx.fillRect(rx, ry, 168, 128);
    ctx.strokeRect(rx, ry, 168, 128);

    ctx.fillStyle = '#000000';
    ctx.font = '16px Newsreader, Georgia, serif';
    ctx.fillText(`${idx + 1}. ${r.type}`, rx + 12, ry + 28);

    ctx.fillStyle = r.verdict.passed ? '#7e4b14' : '#74002d';
    ctx.font = '28px Newsreader, Georgia, serif';
    ctx.fillText(`${r.verdict.score}%`, rx + 12, ry + 68);

    ctx.fillStyle = '#373737';
    ctx.font = 'italic 13px Newsreader, Georgia, serif';
    ctx.fillText(r.verdict.verdictTitle.slice(0, 18), rx + 12, ry + 102);
    rx += 180;
  });

  const link = document.createElement('a');
  link.download = `unreasonable-captcha-${d.clearanceCode}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

async function startNewSession() {
  updateSuspicion(50);
  state.currentIndex = 0;
  state.results = [];
  state.stageAttemptCounts = {};
  state.stagePreviousVerdicts = {};

  const exclude = state.rounds.map((r) => r.id).filter(Boolean).join(',');
  const res = await fetch(`/api/session${exclude ? `?exclude=${encodeURIComponent(exclude)}` : ''}`);
  const data = await res.json();
  state.rounds = data.rounds || [];

  el.introView.classList.add('hidden');
  el.certificateView.classList.add('hidden');
  el.challengeView.classList.remove('hidden');
  showCurrentRound();
}

/* ---------------- EVENT WIRING ---------------- */
async function handleIntroClick() {
  if (el.introCheckbox.classList.contains('scanning')) return;
  const msg = pickRotated(INTRO_ROTATING_MESSAGES, state.introAttempt);
  state.introAttempt += 1;

  playCheckClick();
  el.introCheckbox.classList.add('scanning');
  el.introStatus.textContent = msg.scan;

  await new Promise((r) => setTimeout(r, 850));
  el.introStatus.textContent = msg.escalate;
  playScanStart();
  await new Promise((r) => setTimeout(r, 550));

  el.introCheckbox.classList.remove('scanning');
  el.introStatus.textContent = '';
  await startNewSession();
}

el.startCaptchaBtn.addEventListener('click', handleIntroClick);
el.startCaptchaBtn.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    handleIntroClick();
  }
});

// Draw controls
el.colorSwatches.addEventListener('click', (e) => {
  const btn = e.target.closest('.swatch');
  if (!btn) return;
  el.colorSwatches.querySelectorAll('.swatch').forEach((s) => s.classList.remove('selected'));
  btn.classList.add('selected');
  mainDrawPad.setColor(btn.dataset.color);
});

document.querySelectorAll('#drawWorkspace [data-size]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#drawWorkspace [data-size]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    mainDrawPad.setSize(btn.dataset.size);
  });
});

el.drawUndoBtn.addEventListener('click', () => mainDrawPad.undo());
el.drawClearBtn.addEventListener('click', () => mainDrawPad.reset());

// Text controls
el.textResponseInput.addEventListener('input', updateTextCounter);

// Chaos controls
el.chaosStartBtn.addEventListener('click', () => chaosCtrl.startCapture());
el.chaosResetBtn.addEventListener('click', () => chaosCtrl.reset());

// Audio controls
el.audioRecordBtn.addEventListener('click', () => audioCtrl.toggleRecord());
el.audioPlayBtn.addEventListener('click', () => audioCtrl.playPreview());
el.toggleFoleyBtn.addEventListener('click', () => audioCtrl.toggleFoley());

// Webcam controls
el.webcamEnableBtn.addEventListener('click', () => webcamCtrl.startCamera());
el.webcamSnapBtn.addEventListener('click', () => webcamCtrl.startCountdown());
el.webcamInstantBtn.addEventListener('click', () => webcamCtrl.captureFrame());
el.webcamRetakeBtn.addEventListener('click', () => webcamCtrl.startCamera());
el.webcamUploadInput.addEventListener('change', (e) => webcamCtrl.handleUpload(e.target.files?.[0]));
el.toggleWebcamSketchBtn.addEventListener('click', () => webcamCtrl.setSketchMode(true));
el.backToCameraBtn.addEventListener('click', () => webcamCtrl.setSketchMode(false));
el.webcamSketchClearBtn.addEventListener('click', () => webcamSketchPad.reset());

// Audit submission & navigation
el.submitAuditBtn.addEventListener('click', () => submitAudit(false));
el.fallbackDemoRoundBtn.addEventListener('click', () => submitAudit(true));
el.retryRoundBtn.addEventListener('click', () => showCurrentRound({ isRetry: true }));
el.nextRoundBtn.addEventListener('click', () => {
  if (state.currentIndex < state.rounds.length - 1) {
    state.currentIndex += 1;
    showCurrentRound();
  } else {
    finishGauntlet();
  }
});

el.shufflePromptBtn.addEventListener('click', async () => {
  const ch = state.rounds[state.currentIndex];
  if (!ch) return;
  el.shufflePromptBtn.disabled = true;
  el.shufflePromptBtn.textContent = 'Generating...';
  try {
    const res = await fetch('/api/challenge', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        type: ch.type,
        difficulty: state.difficulty,
        excludeId: ch.id,
        excludePrompt: ch.prompt,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.challenge) {
        state.rounds[state.currentIndex] = data.challenge;
        showCurrentRound({ isRetry: true });
      }
    }
  } finally {
    el.shufflePromptBtn.disabled = false;
    el.shufflePromptBtn.textContent = 'Shuffle prompt';
  }
});

// HUD Controls
el.difficultySelect.addEventListener('change', (e) => {
  state.difficulty = e.target.value;
});

el.muteBtn.addEventListener('click', () => {
  state.muted = !state.muted;
  setMuted(state.muted);
  el.muteBtn.textContent = state.muted ? 'SFX: Off' : 'SFX: On';
});

// Certificate Controls
el.downloadCertBtn.addEventListener('click', downloadCertificatePng);
el.playAgainBtn.addEventListener('click', startNewSession);

// Settings Modal
function openSettings() {
  el.apiKeyInput.value = state.userApiKey;
  const presetValues = Array.from(el.modelSelect.options).map((o) => o.value);
  const currentM = activeModel();
  if (presetValues.includes(currentM) && currentM !== 'custom') {
    el.modelSelect.value = currentM;
    el.customModelGroup.classList.add('hidden');
  } else {
    el.modelSelect.value = 'custom';
    el.customModelInput.value = currentM;
    el.customModelGroup.classList.remove('hidden');
  }
  el.settingsModal.classList.remove('hidden');
}

el.modeBadgeBtn.addEventListener('click', openSettings);
el.closeSettingsBtn.addEventListener('click', () => el.settingsModal.classList.add('hidden'));
el.modelSelect.addEventListener('change', () => {
  el.customModelGroup.classList.toggle('hidden', el.modelSelect.value !== 'custom');
});
el.clearKeyBtn.addEventListener('click', () => {
  state.userApiKey = '';
  localStorage.removeItem(STORAGE_KEY_API);
  el.apiKeyInput.value = '';
  updateModeHud();
  el.settingsModal.classList.add('hidden');
});
el.saveSettingsBtn.addEventListener('click', () => {
  const key = el.apiKeyInput.value.trim();
  const chosenModel = el.modelSelect.value === 'custom'
    ? el.customModelInput.value.trim()
    : el.modelSelect.value;
  state.userApiKey = key;
  state.userModel = chosenModel || state.defaultModel;
  if (key) localStorage.setItem(STORAGE_KEY_API, key);
  else localStorage.removeItem(STORAGE_KEY_API);
  localStorage.setItem(STORAGE_KEY_MODEL, state.userModel);
  updateModeHud();
  el.settingsModal.classList.add('hidden');
});

// Boot
async function init() {
  try {
    const res = await fetch('/api/health');
    if (res.ok) {
      const data = await res.json();
      state.hasServerKey = Boolean(data.hasServerKey);
      state.defaultModel = data.defaultModel || 'gemini-4-hydrogen';
    }
  } catch {
    // stay in demo mode
  }
  updateModeHud();
  updateSuspicion(50);
}

init();
