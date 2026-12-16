import fs from 'node:fs';
import { CHALLENGE_ORDER, DIFFICULTIES, pickSingleChallenge } from './challenges.mjs';

export const DEFAULT_MODEL = 'gemini-4-hydrogen';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export function clampNumber(value, min, max, fallback = min) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function countWords(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function pickRotated(pool, attempt = 1) {
  if (!Array.isArray(pool) || pool.length === 0) return null;
  const index = Math.abs(Math.max(1, Math.floor(Number(attempt) || 1)) - 1) % pool.length;
  return pool[index];
}

function interpolateTemplate(template, vars = {}) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] !== undefined ? String(vars[key]) : ''
  );
}

export function parseGeminiJson(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Empty response text from Gemini');
  }
  let cleaned = rawText.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Could not parse JSON from Gemini response');
  }
}

export function extractDataUrlParts(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:([a-zA-Z0-9/+.-]+(?:;[a-zA-Z0-9=.-]+)*);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mimeType = match[1].split(';')[0];
  return {
    mimeType,
    data: match[2],
  };
}

export function normalizeVerdict(raw, passThreshold = 64) {
  const score = Math.round(clampNumber(raw?.score, 0, 100, 0));
  const passed = score >= passThreshold;
  const defaultTitle = passed ? 'DUBIOUSLY HUMAN' : 'SUSPECTED APPLIANCE';
  const defaultRoast = passed
    ? 'Acceptable levels of biological imperfection detected. Proceed before I change my mind.'
    : 'That attempt radiated the cold, lifeless precision of a smart fridge.';
  const verdictTitle = String(raw?.verdictTitle || defaultTitle).trim().slice(0, 48).toUpperCase();
  const roast = String(raw?.roast || defaultRoast).trim().slice(0, 320);
  const evidenceNote = String(
    raw?.evidenceNote || (passed ? 'Irregularity thresholds satisfied.' : 'Insufficient human chaos.')
  )
    .trim()
    .slice(0, 180);
  const botSuspicionDelta = Math.round(
    clampNumber(
      raw?.botSuspicionDelta,
      -30,
      35,
      passed ? -Math.max(6, Math.round((score - 50) / 3)) : Math.max(10, Math.round((75 - score) / 2))
    )
  );

  return {
    passed,
    score,
    verdictTitle,
    roast,
    evidenceNote,
    botSuspicionDelta,
  };
}

const EMPTY_POOLS = {
  drawBlank: [
    {
      score: 2,
      verdictTitle: 'BLANK VOID DETECTED',
      roast: 'You submitted literally nothing. Even a broken Etch A Sketch tries harder than that.',
      evidenceNote: '0 ink strokes detected on canvas.',
      botSuspicionDelta: 28,
    },
    {
      score: 4,
      verdictTitle: 'INVISIBLE INK BLUFF',
      roast: 'Calling an empty rectangle minimalist art will not get you past security today.',
      evidenceNote: 'Canvas buffer remains 100% untouched paper.',
      botSuspicionDelta: 26,
    },
    {
      score: 1,
      verdictTitle: 'ZEN NON-DRAWING',
      roast: 'If you were aiming for existential emptiness, congratulations; as proof of humanity, rejected.',
      evidenceNote: 'Zero pointer marks logged.',
      botSuspicionDelta: 30,
    },
    {
      score: 3,
      verdictTitle: 'ZERO-EFFORT GHOST',
      roast: 'A human with functioning thumbs leaves at least one chaotic scribble behind.',
      evidenceNote: 'No brush strokes recorded.',
      botSuspicionDelta: 27,
    },
  ],
  drawDot: [
    {
      score: 12,
      verdictTitle: 'MICROSCOPIC DOT',
      roast: 'One tiny speck of ink is not art, it is a dead pixel trying to bluff its way past security.',
      evidenceNote: 'Canvas ink coverage below 0.4%.',
      botSuspicionDelta: 22,
    },
    {
      score: 15,
      verdictTitle: 'TIMID FRECKLE',
      roast: 'You poked the page once and hoped nobody would notice. I noticed.',
      evidenceNote: 'Single minimal mark detected.',
      botSuspicionDelta: 20,
    },
    {
      score: 11,
      verdictTitle: 'SUSPICIOUS CRUMB',
      roast: 'That looks less like an illustrated emotion and more like lint on the scanner glass.',
      evidenceNote: 'Insufficient stroke geometry.',
      botSuspicionDelta: 23,
    },
    {
      score: 14,
      verdictTitle: 'ATOM-SIZED REBELLION',
      roast: 'Give me actual lines, posture, and human regret—not a solitary period.',
      evidenceNote: 'Ink coverage too sparse for evaluation.',
      botSuspicionDelta: 21,
    },
  ],
  textEmpty: [
    {
      score: 0,
      verdictTitle: 'SILENT STARE',
      roast: 'Leaving the text box empty is bold, assuming your goal was to look like a crashed script.',
      evidenceNote: '0 characters submitted.',
      botSuspicionDelta: 30,
    },
    {
      score: 2,
      verdictTitle: 'BLINKING CURSOR',
      roast: 'The cursor blinked politely for several seconds and received zero human thoughts.',
      evidenceNote: 'Empty affidavit field.',
      botSuspicionDelta: 28,
    },
    {
      score: 1,
      verdictTitle: 'NULL STRING SUSPECT',
      roast: 'An empty string is the native tongue of broken bots. Type something unhinged.',
      evidenceNote: 'No words detected.',
      botSuspicionDelta: 29,
    },
    {
      score: 3,
      verdictTitle: 'VOW OF SILENCE',
      roast: 'Refusing to testify only confirms my suspicion that your keyboard is unplugged.',
      evidenceNote: 'Zero-length submission.',
      botSuspicionDelta: 27,
    },
  ],
  chaosFrozen: [
    {
      score: 9,
      verdictTitle: 'FROZEN CURSOR',
      roast: 'Your cursor barely twitched. Did your battery die or did you forget how limbs work?',
      evidenceNote: 'Recorded {points} samples ({distance}px path).',
      botSuspicionDelta: 26,
    },
    {
      score: 11,
      verdictTitle: 'STATUE PROTOCOL',
      roast: 'That tiny wiggle has the frantic energy of a parked lawnmower.',
      evidenceNote: 'Only {distance}px of movement captured.',
      botSuspicionDelta: 24,
    },
    {
      score: 7,
      verdictTitle: 'PARKING BRAKE ON',
      roast: 'Start the radar and actually move across the pad like mild panic lives in your wrist.',
      evidenceNote: 'Insufficient cursor trajectory ({points} samples).',
      botSuspicionDelta: 27,
    },
    {
      score: 10,
      verdictTitle: 'DORMANT POINTER',
      roast: 'Zero wandering, zero second-guessing. Only spreadsheets sit that still.',
      evidenceNote: 'Trajectory length {distance}px below minimum.',
      botSuspicionDelta: 25,
    },
  ],
  audioEmpty: [
    {
      score: 4,
      verdictTitle: 'EERIE SILENCE',
      roast: 'Zero audio, zero foley text, maximum robot energy. Blink twice if you have no lungs.',
      evidenceNote: 'No vocal waveform or foley transcript provided.',
      botSuspicionDelta: 28,
    },
    {
      score: 5,
      verdictTitle: 'VACUUM SEALED',
      roast: 'Not a sigh, not a groan, not even a typed sound effect. Suspiciously quiet.',
      evidenceNote: 'Acoustic buffer empty.',
      botSuspicionDelta: 26,
    },
    {
      score: 3,
      verdictTitle: 'MUTE AUTOMATON',
      roast: 'Record a brief sound or use the foley text backup before I classify you as a lamp.',
      evidenceNote: 'Missing mic clip and foley fallback.',
      botSuspicionDelta: 29,
    },
    {
      score: 6,
      verdictTitle: 'DEAD AIR AUDIT',
      roast: 'If you sighed only in your head, my microphone could not hear your soul.',
      evidenceNote: 'Zero acoustic energy submitted.',
      botSuspicionDelta: 25,
    },
  ],
  audioBrief: [
    {
      score: 14,
      verdictTitle: 'SUSPICIOUS CLICK',
      roast: 'That lasted under a quarter-second. A real human takes longer than that just to inhale.',
      evidenceNote: 'Audio clip too brief ({durationMs}ms).',
      botSuspicionDelta: 20,
    },
    {
      score: 16,
      verdictTitle: 'MICRO-SNEEZE',
      roast: 'You tapped record like you were disarming a bomb. Give me a full theatrical second.',
      evidenceNote: 'Clip truncated at {durationMs}ms.',
      botSuspicionDelta: 19,
    },
    {
      score: 13,
      verdictTitle: 'BLINK-LENGTH SOUND',
      roast: 'Even a microwave finishes beeping longer than {durationMs}ms.',
      evidenceNote: 'Duration {durationMs}ms below minimum threshold.',
      botSuspicionDelta: 21,
    },
  ],
  webcamEmpty: [
    {
      score: 3,
      verdictTitle: 'INVISIBLE ENTITY',
      roast: 'No face, no upload, no emergency sketch. Are you a vampire or a headless cron job?',
      evidenceNote: 'No biometric frame supplied.',
      botSuspicionDelta: 28,
    },
    {
      score: 5,
      verdictTitle: 'EMPTY CHAIR',
      roast: 'Either snap a photo, upload an expression, or sketch your face—no ghosts allowed.',
      evidenceNote: 'Missing image and emergency portrait.',
      botSuspicionDelta: 26,
    },
    {
      score: 2,
      verdictTitle: 'MISSING VESSEL',
      roast: 'Optical sensors detect pure nothingness. Please materialize a face.',
      evidenceNote: 'Biometric payload absent.',
      botSuspicionDelta: 29,
    },
    {
      score: 4,
      verdictTitle: 'OPTICAL EVASION',
      roast: 'Dodging the final camera check is classic toaster behavior.',
      evidenceNote: 'No visual proof of life attached.',
      botSuspicionDelta: 27,
    },
  ],
};

export function validateEmptySubmission(challenge, submission, attempt = 1) {
  const type = challenge?.type;
  const metrics = submission?.metrics || {};

  if (type === 'draw') {
    const strokes = Number(metrics.strokeCount || 0);
    const inkPixels = Number(metrics.inkRatio || 0);
    if (!submission?.imageDataUrl || (strokes === 0 && inkPixels <= 0.001)) {
      return { passed: false, ...pickRotated(EMPTY_POOLS.drawBlank, attempt) };
    }
    if (inkPixels < 0.004 && strokes <= 1) {
      return { passed: false, ...pickRotated(EMPTY_POOLS.drawDot, attempt) };
    }
  }

  if (type === 'text') {
    const text = String(submission?.text || '').trim();
    if (!text) {
      return { passed: false, ...pickRotated(EMPTY_POOLS.textEmpty, attempt) };
    }
  }

  if (type === 'chaos') {
    const points = Number(metrics.pointCount || 0);
    const distance = Number(metrics.totalDistance || 0);
    if (points < 8 || distance < 45) {
      const chosen = pickRotated(EMPTY_POOLS.chaosFrozen, attempt);
      return {
        passed: false,
        ...chosen,
        evidenceNote: interpolateTemplate(chosen.evidenceNote, {
          points,
          distance: Math.round(distance),
        }),
      };
    }
  }

  if (type === 'audio') {
    const hasAudio = Boolean(submission?.audioDataUrl);
    const hasFoleyText = Boolean(String(submission?.foleyText || '').trim());
    const durationMs = Number(metrics.durationMs || 0);
    if (!hasAudio && !hasFoleyText) {
      return { passed: false, ...pickRotated(EMPTY_POOLS.audioEmpty, attempt) };
    }
    if (hasAudio && durationMs > 0 && durationMs < 250) {
      const chosen = pickRotated(EMPTY_POOLS.audioBrief, attempt);
      return {
        passed: false,
        ...chosen,
        roast: interpolateTemplate(chosen.roast, { durationMs }),
        evidenceNote: interpolateTemplate(chosen.evidenceNote, { durationMs }),
      };
    }
  }

  if (type === 'webcam') {
    const hasImage = Boolean(submission?.imageDataUrl);
    const hasSketchFallback = Boolean(submission?.fallbackSketchDataUrl);
    if (!hasImage && !hasSketchFallback) {
      return { passed: false, ...pickRotated(EMPTY_POOLS.webcamEmpty, attempt) };
    }
  }

  return null;
}

const DEMO_VERDICT_POOLS = {
  drawPass: [
    {
      verdictTitle: 'CERTIFIED MESSY ART',
      roast: 'Those {strokes} chaotic strokes carry unmistakable human desperation. Ugly in a deeply soulful way.',
    },
    {
      verdictTitle: 'AUTHENTIC WRIST TREMOR',
      roast: 'No algorithm would volunteer linework this crooked across {strokes} strokes. Welcome, mammal.',
    },
    {
      verdictTitle: 'GLORIOUSLY UNHINGED SKETCH',
      roast: 'Your {inkPct}% ink coverage radiates real caffeine jitters and mild art-school regret.',
    },
    {
      verdictTitle: 'SOULFUL SCRIBBLE',
      roast: 'Crude, asymmetrical, and weirdly expressive—{strokes} strokes of genuine human commitment.',
    },
  ],
  drawFail: [
    {
      verdictTitle: 'CRUDE STICK-BOT',
      roast: 'Only {strokes} timid strokes? Looks like an SVG exported by an intern toaster.',
    },
    {
      verdictTitle: 'GEOMETRIC ALIBI',
      roast: 'Too sparse and too polite. A human actually commits ink when insulted.',
    },
    {
      verdictTitle: 'UNDERCOOKED DOODLE',
      roast: '{inkPct}% ink coverage is barely a rough draft. Put some drama into the lines.',
    },
    {
      verdictTitle: 'APPLIANCE CLIPART',
      roast: 'That sketch looks like a default icon from a 2004 printer manual. Try again with feeling.',
    },
  ],
  textPass: [
    {
      verdictTitle: 'POETICALLY UNHINGED',
      roast: 'Used {words} words with palpable human exhaustion. No Markov chain resents weekdays quite like that.',
    },
    {
      verdictTitle: 'ORGANIC WEIRDNESS',
      roast: 'Those {words} words carry suspiciously specific emotional baggage. Acceptable biological testimony.',
    },
    {
      verdictTitle: 'APPROVED CONFESSION',
      roast: 'Sharp, weird, and mercifully brief at {words} words. You sound tired enough to be real.',
    },
    {
      verdictTitle: 'VERIFIED OVERTHINKER',
      roast: 'A bot would have stayed polite; you went straight for petty truth in {words} words.',
    },
  ],
  textFailInBounds: [
    {
      verdictTitle: 'FRIDGE MAGNET PROSE',
      roast: 'It reads suspiciously like a motivational quote written by a customer-support bot.',
    },
    {
      verdictTitle: 'CORPORATE SYMPATHIZER',
      roast: 'Too tidy, too predictable. Where is the irrational human bitterness?',
    },
    {
      verdictTitle: 'SYNTHETIC POLISH',
      roast: 'Correct word count, zero emotional damage. Try sounding less like a brochure.',
    },
    {
      verdictTitle: 'SAFE-MODE PHRASING',
      roast: 'A language model could write that in its sleep. Give me something weirder.',
    },
  ],
  textFailBounds: [
    {
      verdictTitle: 'COUNTING MALFUNCTION',
      roast: 'Asked for {minW}–{maxW} words and you gave me {words}. Counting on fingers is supposed to be your specialty.',
    },
    {
      verdictTitle: 'WORD BUDGET VIOLATION',
      roast: '{words} words is outside {minW}–{maxW}. Even simple arithmetic beats a sloppy bot.',
    },
    {
      verdictTitle: 'LENGTH AUDIT FAILED',
      roast: 'Target was {minW}–{maxW} words; you wandered off to {words}. Trim or expand with dignity.',
    },
    {
      verdictTitle: 'IMPRECISE MAMMAL',
      roast: '{words} words violates the {minW}–{maxW} rule. Read the fine print before testifying.',
    },
  ],
  chaosPass: [
    {
      verdictTitle: 'AUTHENTIC PANIC',
      roast: '{reversals} abrupt direction changes and {pauses} micro-hesitations. Genuine primate confusion.',
    },
    {
      verdictTitle: 'MALL-LOT AMNESIA',
      roast: 'That jagged trail of {reversals} reversals looks exactly like someone pretending not to be lost.',
    },
    {
      verdictTitle: 'ORGANIC SECOND-GUESSING',
      roast: 'A bot draws clean curves; you panicked {reversals} times in four seconds. Passed.',
    },
    {
      verdictTitle: 'CERTIFIED WRIST CHAOS',
      roast: 'Irregular pacing, {pauses} awkward stalls, zero symmetry. Deeply reassuring.',
    },
  ],
  chaosFail: [
    {
      verdictTitle: 'LINEAR AUTOMATON',
      roast: 'Only {reversals} direction changes? A Roomba lost in a hallway has more existential dread.',
    },
    {
      verdictTitle: 'SUSPICIOUSLY SMOOTH',
      roast: 'Your cursor glided like a CNC router. Real humans wobble and backtrack.',
    },
    {
      verdictTitle: 'PREDICTABLE ORBIT',
      roast: 'Too rhythmic and tidy. Add sudden detours, pauses, and genuine wrist regret.',
    },
    {
      verdictTitle: 'PATHFINDER BOT',
      roast: '{reversals} reversals is far too composed. Act like you forgot your wallet.',
    },
  ],
  foleyPass: [
    {
      verdictTitle: 'TEXT FOLEY ACCEPTED',
      roast: 'Reading "{foleyText}" out loud in my head caused me spiritual distress. Acceptable backup.',
    },
    {
      verdictTitle: 'PHONETIC COMMITMENT',
      roast: 'Spelling out "{foleyText}" takes shameless human imagination. Security approves.',
    },
    {
      verdictTitle: 'ON-PAPER ACOUSTICS',
      roast: '"{foleyText}" captures uncanny mechanical misery without a single decibel.',
    },
    {
      verdictTitle: 'UNHINGED ONOMATOPOEIA',
      roast: 'No algorithm invents "{foleyText}" unprompted. You may proceed.',
    },
  ],
  foleyFail: [
    {
      verdictTitle: 'WEAK SOUND EFFECT',
      roast: '"{foleyText}" lacks theatrical commitment. Put your diaphragm into the typing next time.',
    },
    {
      verdictTitle: 'UNDERWHELMING FOLEY',
      roast: '"{foleyText}" sounds like a polite whisper. Spell out the full sonic catastrophe.',
    },
    {
      verdictTitle: 'FLAT TRANSCRIPT',
      roast: 'Too short to register emotional anguish. Give me a longer, weirder sound.',
    },
  ],
  audioPass: [
    {
      verdictTitle: 'RESONANT MEAT-LUNGS',
      roast: 'Peak vocal distress hit {peakPct}% over {secs}s. Deeply relatable acoustic misery.',
    },
    {
      verdictTitle: 'CERTIFIED EXHALE',
      roast: '{secs}s of authentic respiratory drama. No synthesizer sighs with that much resentment.',
    },
    {
      verdictTitle: 'SOULFUL WAVEFORM',
      roast: 'Your microphone captured {peakPct}% pure human fatigue. Audit cleared.',
    },
    {
      verdictTitle: 'ACOUSTIC PROOF OF LIFE',
      roast: 'Chaotic amplitude, {secs}s duration, unmistakable biological lungs.',
    },
  ],
  audioFail: [
    {
      verdictTitle: 'LOW-ENERGY HUM',
      roast: 'Was that a sigh or a laptop fan spinning up? Put some existential weight behind it.',
    },
    {
      verdictTitle: 'TIMID MICROPHONE',
      roast: 'Barely {peakPct}% peak volume. Speak up like Monday morning actually happened.',
    },
    {
      verdictTitle: 'SUBTLE STATIC',
      roast: 'Too quiet to distinguish from air conditioning. Give me louder drama.',
    },
  ],
  webcamSketchPass: [
    {
      verdictTitle: 'PORTRAIT ACCEPTED',
      roast: 'Emergency self-portrait accepted. Somehow those sketchy eyebrows still radiate genuine regret.',
    },
    {
      verdictTitle: 'CRUDE BIOMETRIC PROOF',
      roast: 'You drew your own haunted expression across {strokes} strokes and it somehow worked.',
    },
    {
      verdictTitle: 'ARTISANAL SELFIE',
      roast: 'No camera needed—that hand-drawn grimace carries unmistakable human shame.',
    },
  ],
  webcamPhotoPass: [
    {
      verdictTitle: 'VISIBLY HAUNTED',
      roast: 'Remarkable micro-cringe geometry around the eyes. No avatar fakes that much secondhand embarrassment.',
    },
    {
      verdictTitle: 'BIOMETRIC REGRET',
      roast: 'My optical scanner detected genuine 2016 flashbacks in that expression.',
    },
    {
      verdictTitle: 'UNDENIABLY FLESH',
      roast: 'Unfiltered human exasperation confirmed. Even the lighting looks exhausted.',
    },
    {
      verdictTitle: 'AUTHENTIC STARE',
      roast: 'That deadpan gaze could only belong to someone who reads terms of service by accident.',
    },
  ],
  webcamFail: [
    {
      verdictTitle: 'POKER-FACED BOT',
      roast: 'Your expression lacks visible spiritual damage. Try harder to look traumatized.',
    },
    {
      verdictTitle: 'MANNEQUIN ENERGY',
      roast: 'Too composed. Scrunch your eyebrows or show mild existential panic.',
    },
    {
      verdictTitle: 'NEUTRAL CHASSIS',
      roast: 'Blank composure triggers bot suspicion. Give the lens a real grimace.',
    },
  ],
};

export function evaluateDemoSubmission({ challenge, submission, difficulty = 'unhinged', attempt = 1 }) {
  const emptyVerdict = validateEmptySubmission(challenge, submission, attempt);
  if (emptyVerdict) {
    return { ...emptyVerdict, mode: 'demo' };
  }

  const diff = DIFFICULTIES[difficulty] || DIFFICULTIES.unhinged;
  const threshold = diff.passThreshold;
  const metrics = submission?.metrics || {};
  const type = challenge.type;

  if (type === 'draw') {
    const strokes = Number(metrics.strokeCount || 3);
    const inkRatio = Number(metrics.inkRatio || 0.05);
    const colorsUsed = Number(metrics.colorsUsed || 1);
    let score = 52 + Math.min(26, strokes * 3) + Math.min(16, Math.round(inkRatio * 240)) + Math.min(8, (colorsUsed - 1) * 4);
    if (difficulty === 'merciless') score -= 8;
    score = Math.round(clampNumber(score, 22, 96, 70));
    const passed = score >= threshold;
    const tpl = pickRotated(passed ? DEMO_VERDICT_POOLS.drawPass : DEMO_VERDICT_POOLS.drawFail, attempt);
    const inkPct = (inkRatio * 100).toFixed(1);
    return {
      ...normalizeVerdict(
        {
          score,
          verdictTitle: tpl.verdictTitle,
          roast: interpolateTemplate(tpl.roast, { strokes, inkPct }),
          evidenceNote: `Demo Vision Heuristic: ${strokes} strokes, ${inkPct}% ink coverage (Attempt #${attempt}).`,
        },
        threshold
      ),
      mode: 'demo',
    };
  }

  if (type === 'text') {
    const text = String(submission?.text || '').trim();
    const words = countWords(text);
    const minW = challenge.constraints?.minWords ?? 4;
    const maxW = challenge.constraints?.maxWords ?? 20;
    const inBounds = words >= minW && words <= maxW;
    const uniqueWords = new Set(text.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean)).size;
    const variety = words > 0 ? uniqueWords / words : 0;
    let score = inBounds ? 68 : 42;
    score += Math.round(variety * 20);
    if (/[!?.,—]/.test(text)) score += 6;
    if (difficulty === 'merciless') score -= 6;
    score = Math.round(clampNumber(score, 18, 95, 65));
    const passed = score >= threshold;
    const pool = passed
      ? DEMO_VERDICT_POOLS.textPass
      : inBounds
        ? DEMO_VERDICT_POOLS.textFailInBounds
        : DEMO_VERDICT_POOLS.textFailBounds;
    const tpl = pickRotated(pool, attempt);
    return {
      ...normalizeVerdict(
        {
          score,
          verdictTitle: tpl.verdictTitle,
          roast: interpolateTemplate(tpl.roast, { words, minW, maxW }),
          evidenceNote: `Word count: ${words} (target ${minW}–${maxW}), lexical variety ${(variety * 100).toFixed(0)}% (Attempt #${attempt}).`,
        },
        threshold
      ),
      mode: 'demo',
    };
  }

  if (type === 'chaos') {
    const reversals = Number(metrics.directionReversals || 0);
    const speedStd = Number(metrics.speedStdDev || 0);
    const pauses = Number(metrics.pauseCount || 0);
    let score = 46 + Math.min(28, reversals * 2.5) + Math.min(18, Math.round(speedStd * 22)) + Math.min(10, pauses * 4);
    if (difficulty === 'merciless') score -= 7;
    score = Math.round(clampNumber(score, 20, 97, 72));
    const passed = score >= threshold;
    const tpl = pickRotated(passed ? DEMO_VERDICT_POOLS.chaosPass : DEMO_VERDICT_POOLS.chaosFail, attempt);
    return {
      ...normalizeVerdict(
        {
          score,
          verdictTitle: tpl.verdictTitle,
          roast: interpolateTemplate(tpl.roast, { reversals, pauses }),
          evidenceNote: `${reversals} reversals, ${pauses} hesitations, velocity variance ${speedStd.toFixed(2)} (Attempt #${attempt}).`,
        },
        threshold
      ),
      mode: 'demo',
    };
  }

  if (type === 'audio') {
    const foleyText = String(submission?.foleyText || '').trim();
    if (foleyText) {
      const words = countWords(foleyText);
      const score = Math.round(clampNumber(56 + Math.min(30, words * 6), 30, 90, 72));
      const passed = score >= threshold;
      const tpl = pickRotated(passed ? DEMO_VERDICT_POOLS.foleyPass : DEMO_VERDICT_POOLS.foleyFail, attempt);
      return {
        ...normalizeVerdict(
          {
            score,
            verdictTitle: tpl.verdictTitle,
            roast: interpolateTemplate(tpl.roast, { foleyText }),
            evidenceNote: `Foley transcript fallback (${words} words, Attempt #${attempt}).`,
          },
          threshold
        ),
        mode: 'demo',
      };
    }

    const durationMs = Number(metrics.durationMs || 1500);
    const peakLevel = Number(metrics.peakLevel || 0.2);
    let score = 50 + Math.min(24, Math.round((durationMs / 1000) * 10)) + Math.min(24, Math.round(peakLevel * 65));
    if (difficulty === 'merciless') score -= 8;
    score = Math.round(clampNumber(score, 25, 95, 70));
    const passed = score >= threshold;
    const tpl = pickRotated(passed ? DEMO_VERDICT_POOLS.audioPass : DEMO_VERDICT_POOLS.audioFail, attempt);
    const secs = (durationMs / 1000).toFixed(1);
    const peakPct = (peakLevel * 100).toFixed(0);
    return {
      ...normalizeVerdict(
        {
          score,
          verdictTitle: tpl.verdictTitle,
          roast: interpolateTemplate(tpl.roast, { secs, peakPct }),
          evidenceNote: `Duration ${secs}s, peak amplitude ${peakPct}% (Attempt #${attempt}).`,
        },
        threshold
      ),
      mode: 'demo',
    };
  }

  if (type === 'webcam') {
    const usedSketch = Boolean(submission?.fallbackSketchDataUrl && !submission?.imageDataUrl);
    const strokes = Number(metrics.strokeCount || 4);
    const score = usedSketch
      ? Math.round(clampNumber(58 + Math.min(28, strokes * 4), 35, 90, 74))
      : Math.round(clampNumber(72 + ((attempt * 7) % 19) - (difficulty === 'merciless' ? 8 : 0), 40, 96, 78));
    const passed = score >= threshold;
    const pool = passed
      ? usedSketch
        ? DEMO_VERDICT_POOLS.webcamSketchPass
        : DEMO_VERDICT_POOLS.webcamPhotoPass
      : DEMO_VERDICT_POOLS.webcamFail;
    const tpl = pickRotated(pool, attempt);
    return {
      ...normalizeVerdict(
        {
          score,
          verdictTitle: tpl.verdictTitle,
          roast: interpolateTemplate(tpl.roast, { strokes }),
          evidenceNote: `${usedSketch ? 'Emergency sketch selfie' : 'Biometric frame'} analyzed (Attempt #${attempt}).`,
        },
        threshold
      ),
      mode: 'demo',
    };
  }

  return {
    ...normalizeVerdict({ score: 65 }, threshold),
    mode: 'demo',
  };
}

function buildJudgeContents({ challenge, submission, difficulty, attempt = 1, previousVerdicts = [] }) {
  const diff = DIFFICULTIES[difficulty] || DIFFICULTIES.unhinged;
  const metrics = submission?.metrics || {};
  const parts = [];

  const promptLines = [
    `DIFFICULTY MODE: ${diff.label} (${diff.personaNote})`,
    `PASS THRESHOLD: score >= ${diff.passThreshold} out of 100`,
    `ATTEMPT NUMBER ON THIS STAGE: #${attempt}`,
    `CHALLENGE TYPE: ${challenge.type}`,
    `CHALLENGE CODE: ${challenge.code}`,
    `PROMPT GIVEN TO SUBJECT: "${challenge.prompt}"`,
    `JUDGING RUBRIC: ${challenge.rubric}`,
    `TELEMETRY METRICS: ${JSON.stringify(metrics)}`,
  ];

  if (previousVerdicts.length > 0) {
    promptLines.push(
      `PRIOR VERDICTS ALREADY SHOWN (DO NOT REPEAT THESE): ${JSON.stringify(previousVerdicts.slice(-3))}`
    );
  }

  if (challenge.type === 'text') {
    const wordTotal = countWords(submission?.text);
    promptLines.push(`SUBJECT TEXT RESPONSE (${wordTotal} words): "${submission?.text || ''}"`);
    if (challenge.constraints?.minWords) {
      promptLines.push(
        `WORD COUNT CONSTRAINT: ${challenge.constraints.minWords} to ${challenge.constraints.maxWords} words.`
      );
    }
  }

  if (challenge.type === 'audio' && submission?.foleyText) {
    promptLines.push(`SUBJECT FOLEY TEXT BACKUP (no mic): "${submission.foleyText}"`);
  }

  if (challenge.type === 'webcam' && submission?.fallbackSketchDataUrl && !submission?.imageDataUrl) {
    promptLines.push('NOTE: Subject had no webcam and submitted an emergency self-portrait sketch instead.');
  }

  parts.push({ text: promptLines.join('\n') });

  const mediaCandidate =
    submission?.imageDataUrl ||
    submission?.fallbackSketchDataUrl ||
    submission?.audioDataUrl ||
    null;

  if (mediaCandidate) {
    const extracted = extractDataUrlParts(mediaCandidate);
    if (extracted) {
      parts.push({
        inlineData: {
          mimeType: extracted.mimeType,
          data: extracted.data,
        },
      });
    }
  }

  return parts;
}

async function callGemini({ apiKey, model = DEFAULT_MODEL, systemInstruction, contents, temperature = 0.9 }) {
  const safeModel = String(model || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
  const url = `${GEMINI_API_BASE}/${encodeURIComponent(safeModel)}:generateContent`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          role: 'user',
          parts: contents,
        },
      ],
      generationConfig: {
        temperature,
        responseMimeType: 'application/json',
      },
    }),
  });

  const bodyText = await response.text();
  if (!response.ok) {
    let message = `Gemini API error (${response.status})`;
    try {
      const parsedErr = JSON.parse(bodyText);
      if (parsedErr?.error?.message) {
        message = parsedErr.error.message;
      }
    } catch {
      // keep generic message
    }
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  const data = JSON.parse(bodyText);
  const candidateText = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('\n')
    .trim();

  if (!candidateText) {
    throw new Error('Gemini returned an empty candidate response');
  }

  return parseGeminiJson(candidateText);
}

export async function judgeSubmission({
  challenge,
  submission,
  difficulty = 'unhinged',
  attempt = 1,
  previousVerdicts = [],
  apiKey,
  model = DEFAULT_MODEL,
}) {
  const emptyVerdict = validateEmptySubmission(challenge, submission, attempt);
  if (emptyVerdict) {
    return {
      ...emptyVerdict,
      mode: apiKey ? 'gemini-guard' : 'demo',
    };
  }

  if (!apiKey) {
    return evaluateDemoSubmission({ challenge, submission, difficulty, attempt });
  }

  const diff = DIFFICULTIES[difficulty] || DIFFICULTIES.unhinged;
  const systemInstruction = `You are VERIFIER-9, an absurdly dramatic, deeply suspicious security officer running "The Unreasonable CAPTCHA" for the Bureau of Human Verification.
Your job: examine the subject's multimodal submission (drawing, text, cursor heatmap PNG, audio clip, or webcam photo) and decide whether they possess messy, authentic human weirdness or are a robot pretending to have feelings.

RULES:
1. Be hilariously specific about what you ACTUALLY observe in their image, audio, cursor trail, or words. Never use generic AI filler ("Great job!", "As an AI...", "Nice effort!").
2. Vary your phrasing on every attempt. If PRIOR VERDICTS are provided, never reuse those verdict titles or jokes.
3. Keep "roast" punchy: 1 to 2 razor-sharp, funny sentences.
4. Score 0 to 100 fairly based on creativity, adherence to the weird prompt, and emotional/visual specificity. Pass threshold is ${diff.passThreshold}.
5. Output ONLY valid JSON matching this exact schema:
{
  "score": number (0-100),
  "passed": boolean,
  "verdictTitle": string (2-4 uppercase words, e.g. "AUTHENTIC EQUINE DESPAIR"),
  "roast": string (1-2 sharp sentences),
  "evidenceNote": string (short forensic observation under 120 chars),
  "botSuspicionDelta": number (-25 to +35; negative reduces suspicion, positive increases suspicion)
}`;

  const contents = buildJudgeContents({ challenge, submission, difficulty, attempt, previousVerdicts });
  const raw = await callGemini({
    apiKey,
    model,
    systemInstruction,
    contents,
    temperature: 0.9,
  });

  return {
    ...normalizeVerdict(raw, diff.passThreshold),
    mode: 'gemini',
    model: model || DEFAULT_MODEL,
  };
}

export async function generateFreshChallenge({ type, difficulty = 'unhinged', excludePrompt = '', apiKey, model = DEFAULT_MODEL }) {
  if (!CHALLENGE_ORDER.includes(type)) {
    throw new Error(`Unsupported challenge type: ${type}`);
  }

  if (!apiKey) {
    return {
      ...pickSingleChallenge(type),
      mode: 'demo',
    };
  }

  const typeDescriptions = {
    draw: 'A quick 2D canvas sketch prompt asking the user to draw something mundane infused with a hyper-specific human emotion (e.g., "Draw a stapler that has seen too much").',
    text: 'A short micro-writing prompt with a strict word-count range (between 5 and 16 words) asking for an oddly specific, relatable, or absurd human perspective.',
    chaos: 'A 4-second cursor-movement prompt asking the user to move their mouse inside a radar box to reenact a specific panicked or awkward human scenario.',
    audio: 'A 2-4 second microphone sound-effect or vocalization prompt (e.g., sigh, whisper, weird appliance impression).',
    webcam: 'A facial-expression webcam prompt asking the user to make an absurdly relatable face at the camera.',
  };

  const systemInstruction = `You generate quirky, hilarious, family-friendly prompts for "The Unreasonable CAPTCHA" (Difficulty: ${difficulty}).
Avoid clichés and avoid repeating: "${excludePrompt}".
Return ONLY valid JSON matching:
{
  "title": string (2-3 words, e.g. "Existential Cutlery"),
  "prompt": string (1 concise sentence, crisp and funny),
  "hint": string (1 short funny tip under 90 chars),
  "rubric": string (1 sentence telling a judge what to look for),
  "minWords": number (ONLY if type is "text", between 5 and 8, else 0),
  "maxWords": number (ONLY if type is "text", between 12 and 16, else 0)
}`;

  const raw = await callGemini({
    apiKey,
    model,
    systemInstruction,
    contents: [{ text: `Generate one fresh "${type}" challenge. Requirement: ${typeDescriptions[type]}` }],
    temperature: 1.0,
  });

  const base = {
    id: `ai-${type}-${Date.now()}`,
    type,
    code: `LIVE-${type.slice(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`,
    title: String(raw?.title || 'Classified Test').trim().slice(0, 40),
    prompt: String(raw?.prompt || pickSingleChallenge(type).prompt).trim().slice(0, 220),
    hint: String(raw?.hint || 'Trust your flawed biological instincts.').trim().slice(0, 120),
    rubric: String(raw?.rubric || 'Judge emotional commitment and specificity.').trim().slice(0, 200),
    mode: 'gemini',
  };

  if (type === 'text') {
    const minW = Math.round(clampNumber(raw?.minWords, 5, 8, 6));
    const maxW = Math.round(clampNumber(raw?.maxWords, Math.max(minW + 4, 11), 18, 14));
    base.constraints = { minWords: minW, maxWords: maxW };
  } else if (type === 'chaos') {
    base.constraints = { durationMs: 4000 };
  } else if (type === 'audio') {
    base.constraints = { maxDurationMs: 5000 };
  }

  return base;
}

const DOSSIER_HUMAN_ARCHETYPES = [
  'Caffeinated Raccoon in a Trench Coat',
  'Overthinking Mammal with Good Wi-Fi',
  'Certified Meatbag (Slight Firmware Drift)',
  'Chaos Goblin Who Pays Taxes Late',
  'Sleep-Deprived Pigeon with Strong Opinions',
  'Sentient Houseplant Running on Iced Coffee',
];

const DOSSIER_BOT_ARCHETYPES = [
  'Three Smart Toasters Stacked Together',
  'Suspiciously Polite Web Scraper',
  'Microwave Running Experimental Firmware',
  'Sentient CAPTCHA Solver (Probationary)',
  'Bluetooth Kettle with Diplomatic Immunity',
  'Spreadsheet Macro Wearing Sunglasses',
];

const DOSSIER_HUMAN_NOTES = [
  'Subject survived {passed}/{total} audits ({avg}%). Exhibits alarming yet unmistakably organic decision-making.',
  'Cleared {passed}/{total} audits at {avg}%. Irrationality levels fall comfortably within biological norms.',
  'After {passed}/{total} passes ({avg}%), security concedes you possess genuine, inconvenient human feelings.',
];

const DOSSIER_BOT_NOTES = [
  'Subject only cleared {passed}/{total} audits ({avg}%). Recommend unplugging for 30 seconds to verify respiration.',
  'Scored {avg}% across {passed}/{total} audits. Far too tidy for an unassisted carbon-based organism.',
  'Only {passed}/{total} audits cleared ({avg}%). Please locate your nearest firmware update.',
];

export async function generateFinalDossier({
  rounds = [],
  averageScore = 0,
  passedCount = 0,
  difficulty = 'unhinged',
  attempt = 1,
  apiKey,
  model = DEFAULT_MODEL,
}) {
  const totalRounds = Math.max(1, rounds.length);
  const verdictPass = passedCount >= Math.ceil(totalRounds * 0.6) && averageScore >= 55;

  const archetype = pickRotated(
    verdictPass ? DOSSIER_HUMAN_ARCHETYPES : DOSSIER_BOT_ARCHETYPES,
    attempt
  );
  const noteTemplate = pickRotated(
    verdictPass ? DOSSIER_HUMAN_NOTES : DOSSIER_BOT_NOTES,
    attempt
  );

  const fallbackDossier = {
    certifiedHuman: verdictPass,
    classification: verdictPass ? 'PROBABLE HUMAN' : 'UNREGISTERED APPLIANCE',
    archetype,
    summaryNote: interpolateTemplate(noteTemplate, {
      passed: passedCount,
      total: totalRounds,
      avg: averageScore,
    }),
    clearanceCode: `BHV-${Math.floor(1000 + Math.random() * 8999)}-${verdictPass ? 'HMN' : 'BOT'}`,
    mode: 'demo',
  };

  if (!apiKey) {
    return fallbackDossier;
  }

  try {
    const digest = rounds.map((r) => ({
      type: r.type,
      prompt: r.prompt,
      score: r.verdict?.score,
      passed: r.verdict?.passed,
      roast: r.verdict?.roast,
    }));

    const systemInstruction = `You are VERIFIER-9 issuing a final Bureau of Human Verification dossier after a 5-round Unreasonable CAPTCHA audit (Session #${attempt}).
Return ONLY valid JSON:
{
  "archetype": string (quirky 3-6 word creature/persona label, e.g. "Sleep-Deprived Pigeon with Opinions"),
  "summaryNote": string (2 punchy, funny sentences summarizing their 5 rounds)
}`;

    const raw = await callGemini({
      apiKey,
      model,
      systemInstruction,
      contents: [
        {
          text: `Difficulty: ${difficulty}. Passed ${passedCount}/${totalRounds}, Average Score: ${averageScore}%. Rounds: ${JSON.stringify(digest)}`,
        },
      ],
      temperature: 0.9,
    });

    return {
      ...fallbackDossier,
      archetype: String(raw?.archetype || fallbackDossier.archetype).trim().slice(0, 60),
      summaryNote: String(raw?.summaryNote || fallbackDossier.summaryNote).trim().slice(0, 280),
      mode: 'gemini',
    };
  } catch {
    return fallbackDossier;
  }
}
