const {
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
} = require('./_utils');

module.exports = async function handler(req, res) {
  const cfg = getConfig();
  const setup = getSetupStatus(cfg);

  if (req.method === 'GET') {
    const reqUrl = new URL(req.url, 'http://localhost');
    const action = reqUrl.searchParams.get('action');

    // Public live content endpoint so CMS edits appear immediately without a Vercel rebuild
    if (action === 'content') {
      if (!cfg.githubToken) {
        return sendJson(res, 404, { error: 'Live CMS token not configured' });
      }
      try {
        const fileObj = await githubFetch(
          `/repos/${cfg.owner}/${cfg.repo}/contents/content.json?ref=${encodeURIComponent(
            cfg.branch
          )}`,
          cfg
        );
        const content = JSON.parse(
          Buffer.from(fileObj.content, 'base64').toString('utf8')
        );
        return sendJson(res, 200, content, {
          'Cache-Control': 'public, max-age=5, s-maxage=5, stale-while-revalidate=30',
        });
      } catch (err) {
        return sendJson(res, 502, {
          error: `Unable to fetch live content: ${err.message}`,
        });
      }
    }

    const session = requireAuth(req, cfg);
    return sendJson(res, 200, {
      authenticated: Boolean(session),
      user: session
        ? {
            email: session.email,
            name: session.name || session.email,
            picture: session.picture || '',
          }
        : null,
      clientId: cfg.googleClientId || null,
      setup,
    });
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  if (!requireAjaxHeader(req)) {
    return sendJson(res, 403, { error: 'Forbidden request origin' });
  }

  let body;
  try {
    body = await readJsonBody(req, 64_000);
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Invalid JSON' });
  }

  if (body.action === 'logout') {
    return sendJson(
      res,
      200,
      { authenticated: false },
      { 'Set-Cookie': buildCookieHeader(req, '', 0) }
    );
  }

  if (body.action !== 'google' || typeof body.credential !== 'string') {
    return sendJson(res, 400, { error: 'Missing Google credential' });
  }

  if (!setup.googleClientId || !setup.adminEmail || !setup.sessionSecret) {
    return sendJson(res, 500, {
      error: 'Server environment variables are not fully configured yet.',
      setup,
    });
  }

  let tokenInfo;
  try {
    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(
        body.credential
      )}`
    );
    if (!verifyRes.ok) {
      return sendJson(res, 401, { error: 'Google token verification failed' });
    }
    tokenInfo = await verifyRes.json();
  } catch {
    return sendJson(res, 502, { error: 'Unable to reach Google verification' });
  }

  const validIssuer =
    tokenInfo.iss === 'https://accounts.google.com' ||
    tokenInfo.iss === 'accounts.google.com';
  const emailVerified =
    tokenInfo.email_verified === true || tokenInfo.email_verified === 'true';
  const notExpired = Number(tokenInfo.exp || 0) * 1000 > Date.now();
  const email = String(tokenInfo.email || '').trim().toLowerCase();

  if (
    tokenInfo.aud !== cfg.googleClientId ||
    !validIssuer ||
    !emailVerified ||
    !notExpired ||
    !email
  ) {
    return sendJson(res, 401, { error: 'Invalid or expired Google account token' });
  }

  if (!cfg.adminEmails.includes(email)) {
    return sendJson(res, 403, {
      error: `Access denied for ${email}. Only the authorized portfolio owner can sign in.`,
    });
  }

  const sessionPayload = {
    email,
    name: tokenInfo.name || email,
    picture: tokenInfo.picture || '',
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  };
  const cookieToken = signSession(sessionPayload, cfg.sessionSecret);

  return sendJson(
    res,
    200,
    {
      authenticated: true,
      user: {
        email: sessionPayload.email,
        name: sessionPayload.name,
        picture: sessionPayload.picture,
      },
    },
    { 'Set-Cookie': buildCookieHeader(req, cookieToken, SESSION_TTL_SECONDS) }
  );
};
