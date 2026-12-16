import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  CHALLENGE_ORDER,
  DIFFICULTIES,
  getChallengeById,
  pickRoundSet,
  pickSingleChallenge,
} from './src/challenges.mjs';
import {
  DEFAULT_MODEL,
  generateFinalDossier,
  generateFreshChallenge,
  judgeSubmission,
  loadDotEnv,
} from './src/gemini.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY_BYTES = 8 * 1024 * 1024; // 8 MB for webcam/audio/canvas payloads

loadDotEnv(path.join(__dirname, '.env'));

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let totalBytes = 0;
    const chunks = [];

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        const err = new Error('Payload too large (max 8 MB)');
        err.status = 413;
        req.destroy(err);
        reject(err);
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Invalid JSON request body');
        err.status = 400;
        reject(err);
      }
    });

    req.on('error', (err) => {
      reject(err);
    });
  });
}

function resolveApiConfig(req, body = {}) {
  const headerKey = typeof req.headers['x-gemini-api-key'] === 'string'
    ? req.headers['x-gemini-api-key'].trim()
    : '';
  const headerModel = typeof req.headers['x-gemini-model'] === 'string'
    ? req.headers['x-gemini-model'].trim()
    : '';
  const forceDemo = req.headers['x-demo-mode'] === 'true' || body.forceDemo === true;

  const envKey = String(process.env.GEMINI_API_KEY || '').trim();
  const apiKey = forceDemo ? '' : headerKey || envKey;
  const model = headerModel || body.model || String(process.env.GEMINI_MODEL || '').trim() || DEFAULT_MODEL;

  return { apiKey, model, forceDemo };
}

async function serveStaticFile(pathname, res) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendJson(res, 400, { error: 'Invalid URL path' });
    return;
  }
  const cleanPath = decodedPath === '/' ? '/index.html' : decodedPath;
  const resolved = path.resolve(PUBLIC_DIR, `.${cleanPath}`);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: 'Forbidden' });
    return;
  }

  try {
    const stat = await fs.stat(resolved);
    if (!stat.isFile()) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const data = await fs.readFile(resolved);
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  } catch {
    sendJson(res, 404, { error: 'Not found' });
  }
}

export function createAppServer() {
  return http.createServer(async (req, res) => {
    try {
      const parsedUrl = new URL(req.url || '/', 'http://localhost');
      const pathname = parsedUrl.pathname;

      if (req.method === 'GET' && pathname === '/api/health') {
        const hasServerKey = Boolean(String(process.env.GEMINI_API_KEY || '').trim());
        sendJson(res, 200, {
          ok: true,
          hasServerKey,
          defaultModel: String(process.env.GEMINI_MODEL || '').trim() || DEFAULT_MODEL,
          difficulties: DIFFICULTIES,
          challengeTypes: CHALLENGE_ORDER,
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/session') {
        const excludeParam = parsedUrl.searchParams.get('exclude') || '';
        const excludeIds = excludeParam
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const rounds = pickRoundSet(excludeIds);
        sendJson(res, 200, {
          rounds,
          difficulties: DIFFICULTIES,
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/challenge') {
        const body = await readJsonBody(req);
        const type = body?.type;
        if (!CHALLENGE_ORDER.includes(type)) {
          sendJson(res, 400, { error: `Invalid challenge type. Expected one of: ${CHALLENGE_ORDER.join(', ')}` });
          return;
        }
        const { apiKey, model } = resolveApiConfig(req, body);
        if (!apiKey) {
          const picked = pickSingleChallenge(type, body?.excludeId || null);
          sendJson(res, 200, { challenge: { ...picked, mode: 'demo' } });
          return;
        }
        const challenge = await generateFreshChallenge({
          type,
          difficulty: body?.difficulty || 'unhinged',
          excludePrompt: body?.excludePrompt || '',
          apiKey,
          model,
        });
        sendJson(res, 200, { challenge });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/judge') {
        const body = await readJsonBody(req);
        const challenge = body?.challenge?.type
          ? body.challenge
          : getChallengeById(body?.challengeId);

        if (!challenge || !CHALLENGE_ORDER.includes(challenge.type)) {
          sendJson(res, 400, { error: 'Missing or invalid challenge payload' });
          return;
        }

        const { apiKey, model } = resolveApiConfig(req, body);
        const verdict = await judgeSubmission({
          challenge,
          submission: body?.submission || {},
          difficulty: body?.difficulty || 'unhinged',
          attempt: Number(body?.attempt || 1),
          previousVerdicts: Array.isArray(body?.previousVerdicts) ? body.previousVerdicts : [],
          apiKey,
          model,
        });
        sendJson(res, 200, { verdict });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/dossier') {
        const body = await readJsonBody(req);
        const { apiKey, model } = resolveApiConfig(req, body);
        const dossier = await generateFinalDossier({
          rounds: Array.isArray(body?.rounds) ? body.rounds : [],
          averageScore: Number(body?.averageScore || 0),
          passedCount: Number(body?.passedCount || 0),
          difficulty: body?.difficulty || 'unhinged',
          attempt: Number(body?.attempt || 1),
          apiKey,
          model,
        });
        sendJson(res, 200, { dossier });
        return;
      }

      if (req.method === 'GET') {
        await serveStaticFile(pathname, res);
        return;
      }

      sendJson(res, 405, { error: 'Method not allowed' });
    } catch (err) {
      const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 502;
      sendJson(res, status, {
        error: err?.message || 'Internal server error',
        status,
      });
    }
  });
}

const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  const port = Number(process.env.PORT || 3000);
  const server = createAppServer();
  server.listen(port, () => {
    console.log(`The Unreasonable CAPTCHA running at http://localhost:${port}`);
    const hasKey = Boolean(String(process.env.GEMINI_API_KEY || '').trim());
    console.log(
      hasKey
        ? `Gemini Live Mode enabled (model: ${process.env.GEMINI_MODEL || DEFAULT_MODEL})`
        : 'Running in Demo Judge Mode (add GEMINI_API_KEY in .env or Settings drawer for Live Gemini)'
    );
  });
}
