/**
 * Curated challenge bank and dynamic challenge selection for The Unreasonable CAPTCHA.
 */

export const CHALLENGE_ORDER = ['draw', 'text', 'chaos', 'audio', 'webcam'];

export const DIFFICULTIES = {
  standard: {
    id: 'standard',
    label: 'Bureaucratic',
    passThreshold: 58,
    personaNote: 'Dry, suspicious civil-servant AI who treats mild weirdness as acceptable.',
  },
  unhinged: {
    id: 'unhinged',
    label: 'Unhinged',
    passThreshold: 64,
    personaNote: 'Dramatic, hyperspecific AI security officer obsessed with emotional authenticity.',
  },
  merciless: {
    id: 'merciless',
    label: 'Merciless',
    passThreshold: 74,
    personaNote: 'Ruthless cybernetic inquisitor convinced the user is three raccoons or a toaster.',
  },
};

export const CHALLENGE_BANK = {
  draw: [
    {
      id: 'draw-disappointed-horse',
      type: 'draw',
      code: 'EXHIBIT A-01',
      title: 'Equine Judgment',
      prompt: 'Draw a horse that looks deeply disappointed in your life choices.',
      hint: 'Robots draw generic horses. Humans draw judgmental eyebrows and slumped posture.',
      rubric: 'Look for a recognizable horse/equine silhouette AND a clearly miserable, judgmental, or disappointed facial expression/posture.',
    },
    {
      id: 'draw-existential-toaster',
      type: 'draw',
      code: 'EXHIBIT A-02',
      title: 'Appliance Crisis',
      prompt: 'Draw a toaster experiencing an existential midlife crisis.',
      hint: 'Needs toast, appliance geometry, and palpable dread.',
      rubric: 'Look for a toaster shape paired with visual cues of dread, tears, sweat drops, dark clouds, or questioning life.',
    },
    {
      id: 'draw-suspicious-duck',
      type: 'draw',
      code: 'EXHIBIT A-03',
      title: 'Waterfowl Espionage',
      prompt: 'Draw a duck that definitely knows your browser history.',
      hint: 'Side-eye and smugness count for 60% of the grade.',
      rubric: 'Look for a duck/bird with narrowed eyes, side-eye, trench coat, or smug/knowing expression.',
    },
    {
      id: 'draw-monday-chair',
      type: 'draw',
      code: 'EXHIBIT A-04',
      title: 'Ergonomic Despair',
      prompt: 'Draw a regular chair that feels emotionally exhausted by Mondays.',
      hint: 'No stick figures sitting in it—the CHAIR itself must suffer.',
      rubric: 'Look for a chair with drooping lines, tired eyes, slumped legs, or visual exhaustion.',
    },
  ],
  text: [
    {
      id: 'text-beige-tuesday',
      type: 'text',
      code: 'AFFIDAVIT B-09',
      title: 'Chromatic Weekday Proof',
      prompt: 'Explain why Tuesdays feel beige in 6 to 14 words.',
      hint: 'Must be 6–14 words. Corporate buzzwords trigger immediate bot suspicion.',
      constraints: { minWords: 6, maxWords: 14 },
      rubric: 'Reward poetic, relatable, oddly specific imagery about Tuesday mediocrity. Penalize generic AI clichés.',
    },
    {
      id: 'text-microwave-apology',
      type: 'text',
      code: 'AFFIDAVIT B-12',
      title: 'Thermal Regret',
      prompt: 'Write a 6 to 16 word apology note from a microwave that made the bowl lava-hot and the soup still frozen.',
      hint: 'Speak AS the microwave. Show false remorse.',
      constraints: { minWords: 6, maxWords: 16 },
      rubric: 'Must be written from the microwave perspective and reference the hot-bowl/cold-center betrayal concisely.',
    },
    {
      id: 'text-forgotten-room',
      type: 'text',
      code: 'AFFIDAVIT B-17',
      title: 'Threshold Amnesia',
      prompt: 'In 5 to 14 words, justify walking into a room and completely forgetting why.',
      hint: 'Give an absurdly human excuse.',
      constraints: { minWords: 5, maxWords: 14 },
      rubric: 'Reward quirky, self-aware, absurd human excuses rather than literal neurology definitions.',
    },
    {
      id: 'text-pigeon-crime',
      type: 'text',
      code: 'AFFIDAVIT B-22',
      title: 'Urban Avian Negotiation',
      prompt: 'Write a 6 to 15 word threat you would whisper to a pigeon eyeing your fries.',
      hint: 'Needs desperate human energy, not an action-movie monologue.',
      constraints: { minWords: 6, maxWords: 15 },
      rubric: 'Reward petty, weirdly specific threats directed at a bold pigeon.',
    },
  ],
  chaos: [
    {
      id: 'chaos-forgot-parked',
      type: 'chaos',
      code: 'TELEMETRY C-04',
      title: 'Organic Panic Path',
      prompt: 'Move your cursor inside the radar pad for 4 seconds like someone who forgot where they parked at the mall.',
      hint: 'Bots move in straight lines or neat circles. Humans hesitate, backtrack, and panic.',
      constraints: { durationMs: 4000 },
      rubric: 'Evaluate the rendered cursor trail image and telemetry for believable wandering, sudden direction reversals, pauses, and organic asymmetry.',
    },
    {
      id: 'chaos-avoid-eye-contact',
      type: 'chaos',
      code: 'TELEMETRY C-08',
      title: 'Social Evasion Trace',
      prompt: 'Wander the radar pad for 4 seconds like you spotted an acquaintance in a grocery aisle and are pretending not to see them.',
      hint: 'Include sudden fake detours and awkward lingering.',
      constraints: { durationMs: 4000 },
      rubric: 'Evaluate the rendered path and velocity variance for abrupt detours, hesitation clusters, and non-robotic irregularity.',
    },
    {
      id: 'chaos-wasp-defense',
      type: 'chaos',
      code: 'TELEMETRY C-11',
      title: 'Unexpected Wasp Protocol',
      prompt: 'Swipe through the radar pad for 4 seconds like a calm person who suddenly noticed a wasp near their ear.',
      hint: 'Start relatively chill, then erupt into erratic human flailing.',
      constraints: { durationMs: 4000 },
      rubric: 'Look for contrast between calm initial drift and chaotic high-speed erratic zigzagging.',
    },
  ],
  audio: [
    {
      id: 'audio-email-sigh',
      type: 'audio',
      code: 'SONIC D-03',
      title: 'Inbox Exhaustion',
      prompt: 'Sigh into your mic with the emotional weight of 47 unread "quick question" emails.',
      hint: 'Hold record for 1.5–4 seconds. No mic? Use the Foley Text Backup.',
      constraints: { maxDurationMs: 5000 },
      rubric: 'Listen for an authentic, weary human sigh or vocalized exhaustion—not silence or flat background hum.',
    },
    {
      id: 'audio-printer-fear',
      type: 'audio',
      code: 'SONIC D-07',
      title: 'Peripheral Distress',
      prompt: 'Make the exact sound an office printer makes when it senses you are already late.',
      hint: 'Mechanical groans, rhythmic jams, and betrayed beeps encouraged.',
      constraints: { maxDurationMs: 5000 },
      rubric: 'Reward creative vocal sound effects, erratic rhythm, or comedic mechanical impressions.',
    },
    {
      id: 'audio-stubbed-toe',
      type: 'audio',
      code: 'SONIC D-12',
      title: 'Silent Restraint',
      prompt: 'Record the sharp intake of breath of someone who just stubbed their toe in a quiet library.',
      hint: 'Dramatic gasp + suppressed agony.',
      constraints: { maxDurationMs: 5000 },
      rubric: 'Look for a sharp gasp, hiss, or comedic whispered reaction indicating restrained pain.',
    },
  ],
  webcam: [
    {
      id: 'webcam-2016-text',
      type: 'webcam',
      code: 'BIOMETRIC E-01',
      title: 'Retroactive Cringe',
      prompt: 'Look into the camera like you just remembered an embarrassing text you sent in 2016.',
      hint: 'Winces, wide eyes, or hand-over-mouth panic work well. Upload/Sketch backup available.',
      rubric: 'Look for expressive human facial emotion—grimace, cringe, widened eyes, or dramatic hand gesture.',
    },
    {
      id: 'webcam-we-need-to-talk',
      type: 'webcam',
      code: 'BIOMETRIC E-05',
      title: 'Premonition Face',
      prompt: 'Show the exact face you make when someone texts "hey, quick question" with no follow-up.',
      hint: 'Suspicion, dread, or soul leaving body.',
      rubric: 'Look for a clear facial reaction conveying suspicion, dread, or deadpan exhaustion.',
    },
    {
      id: 'webcam-fake-listening',
      type: 'webcam',
      code: 'BIOMETRIC E-09',
      title: 'Polite Dissociation',
      prompt: 'Hold the face of someone nodding politely while having zero idea what the other person just said.',
      hint: 'Tight smile + vacant eyes = peak humanity.',
      rubric: 'Look for a forced polite smile, raised eyebrows, or humorous deadpan expression.',
    },
  ],
};

export function pickRoundSet(excludeIds = []) {
  const excluded = new Set(excludeIds);
  return CHALLENGE_ORDER.map((type) => {
    const pool = CHALLENGE_BANK[type];
    const candidates = pool.filter((item) => !excluded.has(item.id));
    const source = candidates.length > 0 ? candidates : pool;
    const chosen = source[Math.floor(Math.random() * source.length)];
    return { ...chosen };
  });
}

export function pickSingleChallenge(type, excludeId = null) {
  const pool = CHALLENGE_BANK[type];
  if (!pool || pool.length === 0) {
    return null;
  }
  const candidates = pool.filter((item) => item.id !== excludeId);
  const source = candidates.length > 0 ? candidates : pool;
  return { ...source[Math.floor(Math.random() * source.length)] };
}

export function getChallengeById(id) {
  for (const type of CHALLENGE_ORDER) {
    const match = CHALLENGE_BANK[type].find((item) => item.id === id);
    if (match) return { ...match };
  }
  return null;
}
