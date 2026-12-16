import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from '../server.mjs';
import { CHALLENGE_ORDER, getChallengeById, pickRoundSet } from '../src/challenges.mjs';
import {
  evaluateDemoSubmission,
  extractDataUrlParts,
  generateFinalDossier,
  normalizeVerdict,
  parseGeminiJson,
  validateEmptySubmission,
} from '../src/gemini.mjs';

test('pickRoundSet returns all 5 distinct modalities in order', () => {
  const rounds = pickRoundSet();
  assert.equal(rounds.length, 5);
  assert.deepEqual(
    rounds.map((r) => r.type),
    CHALLENGE_ORDER
  );
  for (const r of rounds) {
    assert.ok(r.id && r.prompt && r.rubric);
  }
});

test('parseGeminiJson handles plain JSON, markdown fences, and extra surrounding prose', () => {
  const plain = parseGeminiJson('{"score": 81, "passed": true}');
  assert.equal(plain.score, 81);

  const fenced = parseGeminiJson('```json\n{"score": 44, "verdictTitle": "TOASTER"}\n```');
  assert.equal(fenced.score, 44);
  assert.equal(fenced.verdictTitle, 'TOASTER');

  const noisy = parseGeminiJson('Here is my verdict:\n{"score": 90, "passed": true}\nGood luck.');
  assert.equal(noisy.score, 90);

  assert.throws(() => parseGeminiJson('not json at all'));
});

test('normalizeVerdict clamps scores and enforces threshold consistently', () => {
  const high = normalizeVerdict({ score: 145, verdictTitle: '  Very Human  ' }, 64);
  assert.equal(high.score, 100);
  assert.equal(high.passed, true);
  assert.equal(high.verdictTitle, 'VERY HUMAN');

  const low = normalizeVerdict({ score: -12, passed: true }, 64);
  assert.equal(low.score, 0);
  assert.equal(low.passed, false);
});

test('extractDataUrlParts parses valid PNG/WebM data URLs and rejects invalid ones', () => {
  const png = extractDataUrlParts('data:image/png;base64,AAAA');
  assert.deepEqual(png, { mimeType: 'image/png', data: 'AAAA' });

  const webm = extractDataUrlParts('data:audio/webm;codecs=opus;base64,BBBB');
  assert.deepEqual(webm, { mimeType: 'audio/webm', data: 'BBBB' });

  assert.equal(extractDataUrlParts('https://example.com/foo.png'), null);
});

test('validateEmptySubmission catches blank drawings, empty text, and frozen cursors', () => {
  const drawChallenge = getChallengeById('draw-disappointed-horse');
  const blankDraw = validateEmptySubmission(drawChallenge, {
    imageDataUrl: null,
    metrics: { strokeCount: 0, inkRatio: 0 },
  });
  assert.equal(blankDraw.passed, false);
  assert.equal(blankDraw.verdictTitle, 'BLANK VOID DETECTED');

  const textChallenge = getChallengeById('text-beige-tuesday');
  const blankText = validateEmptySubmission(textChallenge, { text: '   ' });
  assert.equal(blankText.passed, false);
  assert.equal(blankText.verdictTitle, 'SILENT STARE');

  const chaosChallenge = getChallengeById('chaos-forgot-parked');
  const frozen = validateEmptySubmission(chaosChallenge, {
    metrics: { pointCount: 2, totalDistance: 10 },
  });
  assert.equal(frozen.passed, false);
  assert.equal(frozen.verdictTitle, 'FROZEN CURSOR');
});

test('evaluateDemoSubmission scores realistic inputs across all 5 modalities', () => {
  const drawVerdict = evaluateDemoSubmission({
    challenge: getChallengeById('draw-disappointed-horse'),
    submission: {
      imageDataUrl: 'data:image/png;base64,AAAA',
      metrics: { strokeCount: 9, inkRatio: 0.08, colorsUsed: 2 },
    },
  });
  assert.equal(drawVerdict.passed, true);
  assert.ok(drawVerdict.score >= 64);

  const textVerdict = evaluateDemoSubmission({
    challenge: getChallengeById('text-beige-tuesday'),
    submission: {
      text: 'Tuesdays smell like lukewarm oatmeal and forgotten calendar invites.',
    },
  });
  assert.equal(textVerdict.passed, true);

  const chaosVerdict = evaluateDemoSubmission({
    challenge: getChallengeById('chaos-forgot-parked'),
    submission: {
      imageDataUrl: 'data:image/png;base64,AAAA',
      metrics: {
        pointCount: 120,
        totalDistance: 940,
        directionReversals: 14,
        speedStdDev: 0.65,
        pauseCount: 3,
      },
    },
  });
  assert.equal(chaosVerdict.passed, true);

  const foleyVerdict = evaluateDemoSubmission({
    challenge: getChallengeById('audio-printer-fear'),
    submission: {
      foleyText: 'krrrrrk beep-beep WHIRRR paper-jam-of-despair',
      metrics: { durationMs: 0, peakLevel: 0 },
    },
  });
  assert.equal(foleyVerdict.passed, true);

  const webcamVerdict = evaluateDemoSubmission({
    challenge: getChallengeById('webcam-2016-text'),
    submission: {
      fallbackSketchDataUrl: 'data:image/png;base64,AAAA',
      metrics: { strokeCount: 7 },
    },
  });
  assert.equal(webcamVerdict.passed, true);
});

test('HTTP server serves static files and handles API endpoints cleanly', async (t) => {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.ok(health.defaultModel);

  const sessionRes = await fetch(`${baseUrl}/api/session`);
  assert.equal(sessionRes.status, 200);
  const session = await sessionRes.json();
  assert.equal(session.rounds.length, 5);

  const challengeRes = await fetch(`${baseUrl}/api/challenge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-demo-mode': 'true' },
    body: JSON.stringify({ type: 'text', excludeId: 'text-beige-tuesday' }),
  });
  assert.equal(challengeRes.status, 200);
  const chData = await challengeRes.json();
  assert.equal(chData.challenge.type, 'text');
  assert.notEqual(chData.challenge.id, 'text-beige-tuesday');

  const judgeRes = await fetch(`${baseUrl}/api/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-demo-mode': 'true' },
    body: JSON.stringify({
      challengeId: 'text-beige-tuesday',
      difficulty: 'unhinged',
      submission: {
        text: 'Tuesday is an unbuttered slice of toast waiting for Friday.',
      },
    }),
  });
  assert.equal(judgeRes.status, 200);
  const judged = await judgeRes.json();
  assert.equal(judged.verdict.passed, true);
  assert.equal(judged.verdict.mode, 'demo');

  const badJudgeRes = await fetch(`${baseUrl}/api/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ challengeId: 'non-existent' }),
  });
  assert.equal(badJudgeRes.status, 400);

  const dossierRes = await fetch(`${baseUrl}/api/dossier`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-demo-mode': 'true' },
    body: JSON.stringify({
      averageScore: 82,
      passedCount: 4,
      rounds: session.rounds.map((r) => ({ ...r, verdict: { score: 82, passed: true, roast: 'Weird.' } })),
    }),
  });
  assert.equal(dossierRes.status, 200);
  const dossierData = await dossierRes.json();
  assert.equal(dossierData.dossier.certifiedHuman, true);

  const htmlRes = await fetch(`${baseUrl}/`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.ok(html.includes('The Unreasonable CAPTCHA'));

  const fontRes = await fetch(`${baseUrl}/fonts/Newsreader/Newsreader%5Bopsz%2Cwght%5D.woff2`);
  assert.equal(fontRes.status, 200);
  assert.equal(fontRes.headers.get('content-type'), 'font/woff2');
});

test('feedback messages rotate across consecutive attempts in all stages and dossier', async () => {
  const drawChallenge = getChallengeById('draw-disappointed-horse');
  const emptyTitles = new Set();
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const v = validateEmptySubmission(drawChallenge, { imageDataUrl: null, metrics: { strokeCount: 0, inkRatio: 0 } }, attempt);
    emptyTitles.add(v.verdictTitle);
  }
  assert.equal(emptyTitles.size, 4);

  for (const [id, submission] of [
    ['draw-disappointed-horse', { imageDataUrl: 'data:image/png;base64,AAAA', metrics: { strokeCount: 9, inkRatio: 0.08, colorsUsed: 2 } }],
    ['text-beige-tuesday', { text: 'Tuesdays smell like lukewarm oatmeal and forgotten calendar invites.' }],
    ['chaos-forgot-parked', { imageDataUrl: 'data:image/png;base64,AAAA', metrics: { pointCount: 120, totalDistance: 940, directionReversals: 14, speedStdDev: 0.65, pauseCount: 3 } }],
    ['audio-printer-fear', { foleyText: 'krrrrrk beep-beep WHIRRR paper-jam-of-despair', metrics: { durationMs: 0, peakLevel: 0 } }],
    ['webcam-2016-text', { fallbackSketchDataUrl: 'data:image/png;base64,AAAA', metrics: { strokeCount: 7 } }],
  ]) {
    const ch = getChallengeById(id);
    const titles = new Set();
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const v = evaluateDemoSubmission({ challenge: ch, submission, attempt });
      titles.add(v.verdictTitle);
    }
    assert.equal(titles.size, 3, `Expected 3 distinct rotated titles for ${id}`);
  }

  const archetypes = new Set();
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const d = await generateFinalDossier({ averageScore: 80, passedCount: 4, rounds: [{}, {}, {}, {}, {}], attempt });
    archetypes.add(d.archetype);
  }
  assert.equal(archetypes.size, 4);
});
