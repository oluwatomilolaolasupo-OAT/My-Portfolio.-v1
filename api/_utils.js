const crypto = require('crypto');

const DEFAULT_REPO = 'oluwatomilolaolasupo-OAT/My-Portfolio.-v1';
const DEFAULT_BRANCH = 'main';
const COOKIE_NAME = 'oat_cms_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getConfig() {
  const repoFull = (process.env.GITHUB_REPO || DEFAULT_REPO).trim();
  const [owner, repo] = repoFull.split('/');
  return {
    googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
    adminEmails: (process.env.ADMIN_EMAIL || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
    githubToken: (process.env.GITHUB_TOKEN || '').trim(),
    sessionSecret: (process.env.SESSION_SECRET || '').trim(),
    owner,
    repo,
    branch: (process.env.GITHUB_BRANCH || DEFAULT_BRANCH).trim(),
  };
}

function getSetupStatus(cfg = getConfig()) {
  return {
    googleClientId: Boolean(cfg.googleClientId),
    adminEmail: cfg.adminEmails.length > 0,
    githubToken: Boolean(cfg.githubToken),
    sessionSecret: cfg.sessionSecret.length >= 16,
  };
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(JSON.stringify(data));
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64').toString('utf8');
}

function signSession(payload, secret) {
  const data = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return `${data}.${sig}`;
}

function verifySession(token, secret) {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(data));
    if (!payload.exp || Date.now() > payload.exp) return null;
    if (!payload.email) return null;
    return payload;
  } catch {
    return null;
  }
}

function buildCookieHeader(req, value, maxAgeSeconds) {
  const isHttps =
    req.headers['x-forwarded-proto'] === 'https' || Boolean(process.env.VERCEL);
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

function requireAuth(req, cfg = getConfig()) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  const session = verifySession(token, cfg.sessionSecret);
  if (!session) return null;
  if (!cfg.adminEmails.includes(String(session.email).toLowerCase())) {
    return null;
  }
  return session;
}

function requireAjaxHeader(req) {
  return req.headers['x-requested-with'] === 'OAT-Admin';
}

async function readJsonBody(req, maxBytes = 4_200_000) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body);
  }
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

async function githubFetch(path, cfg, options = {}) {
  const url = `https://api.github.com${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${cfg.githubToken}`,
      'User-Agent': 'OAT-Photography-CMS',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GitHub API ${res.status}: ${errText}`);
  }
  return res.json();
}

const SAFE_IMAGE_PATH_RE =
  /^images\/(?:(weddings|editorial|convocation|studio|portraits)\/)?[a-zA-Z0-9._-]+\.(?:webp|png|jpg|jpeg)$/i;

function isSafeImagePath(path) {
  if (typeof path !== 'string') return false;
  if (path.includes('..') || path.includes('\\') || path.startsWith('/')) {
    return false;
  }
  return SAFE_IMAGE_PATH_RE.test(path);
}

module.exports = {
  SESSION_TTL_SECONDS,
  getConfig,
  getSetupStatus,
  sendJson,
  signSession,
  buildCookieHeader,
  requireAuth,
  requireAjaxHeader,
  readJsonBody,
  githubFetch,
  isSafeImagePath,
};
