const {
  getConfig,
  sendJson,
  requireAuth,
  requireAjaxHeader,
  readJsonBody,
  githubFetch,
  isSafeImagePath,
} = require('./_utils');

function getMimeType(path) {
  const lower = path.toLowerCase();
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.png')) return 'image/png';
  return 'image/jpeg';
}

module.exports = async function handler(req, res) {
  const cfg = getConfig();

  // Public read fallback for newly uploaded CMS images not yet in static build
  if (req.method === 'GET') {
    const reqUrl = new URL(req.url, 'http://localhost');
    const imgPath = (reqUrl.searchParams.get('path') || '').replace(/^\/+/, '');
    if (!isSafeImagePath(imgPath)) {
      return sendJson(res, 400, { error: 'Invalid image path' });
    }
    if (!cfg.githubToken) {
      return sendJson(res, 404, { error: 'Media proxy not configured' });
    }
    try {
      const ghUrl = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${imgPath}?ref=${encodeURIComponent(
        cfg.branch
      )}`;
      const ghRes = await fetch(ghUrl, {
        headers: {
          Accept: 'application/vnd.github.raw+json',
          Authorization: `Bearer ${cfg.githubToken}`,
          'User-Agent': 'OAT-Photography-CMS',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      });
      if (!ghRes.ok) {
        return sendJson(res, ghRes.status === 404 ? 404 : 502, {
          error: 'Image not found',
        });
      }
      const buf = Buffer.from(await ghRes.arrayBuffer());
      res.statusCode = 200;
      res.setHeader('Content-Type', getMimeType(imgPath));
      res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
      res.end(buf);
      return;
    } catch (err) {
      return sendJson(res, 502, { error: `Failed to fetch image: ${err.message}` });
    }
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }
  if (!requireAjaxHeader(req)) {
    return sendJson(res, 403, { error: 'Forbidden request origin' });
  }

  const session = requireAuth(req, cfg);
  if (!session) {
    return sendJson(res, 401, { error: 'Authentication required' });
  }
  if (!cfg.githubToken) {
    return sendJson(res, 500, { error: 'GITHUB_TOKEN is not configured' });
  }

  let body;
  try {
    body = await readJsonBody(req, 4_200_000);
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Upload payload too large' });
  }

  const { path, contentBase64 } = body;
  if (!isSafeImagePath(path)) {
    return sendJson(res, 400, {
      error:
        'Invalid image path. Must be inside images/ (weddings, editorial, convocation, studio, portraits) with a .webp, .jpg, .jpeg, or .png extension.',
    });
  }
  if (typeof contentBase64 !== 'string' || !contentBase64.length) {
    return sendJson(res, 400, { error: 'Missing image binary content' });
  }

  // Strip optional data URL prefix if client sent one
  const cleanBase64 = contentBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');

  try {
    const blob = await githubFetch(
      `/repos/${cfg.owner}/${cfg.repo}/git/blobs`,
      cfg,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: cleanBase64,
          encoding: 'base64',
        }),
      }
    );
    return sendJson(res, 200, { path, sha: blob.sha });
  } catch (err) {
    return sendJson(res, 502, {
      error: `Failed to upload image blob: ${err.message}`,
    });
  }
};
