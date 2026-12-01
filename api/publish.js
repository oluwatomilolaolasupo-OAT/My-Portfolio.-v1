const {
  getConfig,
  sendJson,
  requireAuth,
  requireAjaxHeader,
  readJsonBody,
  githubFetch,
  isSafeImagePath,
} = require('./_utils');

function isValidContentShape(content) {
  if (!content || typeof content !== 'object' || Array.isArray(content)) {
    return false;
  }
  const requiredKeys = ['hero', 'portfolio', 'verticals', 'testimonials', 'about', 'contact'];
  return requiredKeys.every((k) => k in content);
}

module.exports = async function handler(req, res) {
  const cfg = getConfig();
  const session = requireAuth(req, cfg);
  if (!session) {
    return sendJson(res, 401, { error: 'Authentication required' });
  }
  if (!cfg.githubToken) {
    return sendJson(res, 500, { error: 'GITHUB_TOKEN is not configured' });
  }

  if (req.method === 'GET') {
    try {
      const fileObj = await githubFetch(
        `/repos/${cfg.owner}/${cfg.repo}/contents/content.json?ref=${encodeURIComponent(
          cfg.branch
        )}`,
        cfg
      );
      const rawJson = Buffer.from(fileObj.content, 'base64').toString('utf8');
      const content = JSON.parse(rawJson);
      return sendJson(res, 200, {
        content,
        sha: fileObj.sha,
        repo: `${cfg.owner}/${cfg.repo}`,
        branch: cfg.branch,
      });
    } catch (err) {
      return sendJson(res, 502, {
        error: `Failed to load content.json from GitHub: ${err.message}`,
      });
    }
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }
  if (!requireAjaxHeader(req)) {
    return sendJson(res, 403, { error: 'Forbidden request origin' });
  }

  let body;
  try {
    body = await readJsonBody(req, 1_500_000);
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Invalid JSON' });
  }

  const { content, blobs = [], commitMessage } = body;
  if (!isValidContentShape(content)) {
    return sendJson(res, 400, { error: 'Invalid portfolio content structure' });
  }
  if (!Array.isArray(blobs)) {
    return sendJson(res, 400, { error: 'blobs must be an array' });
  }
  for (const item of blobs) {
    if (
      !item ||
      !isSafeImagePath(item.path) ||
      typeof item.sha !== 'string' ||
      !/^[a-f0-9]{40}$/i.test(item.sha)
    ) {
      return sendJson(res, 400, { error: `Invalid blob entry: ${item && item.path}` });
    }
  }

  try {
    // 1. Get latest branch head commit & base tree
    const ref = await githubFetch(
      `/repos/${cfg.owner}/${cfg.repo}/git/ref/heads/${encodeURIComponent(cfg.branch)}`,
      cfg
    );
    const headSha = ref.object.sha;

    const headCommit = await githubFetch(
      `/repos/${cfg.owner}/${cfg.repo}/git/commits/${headSha}`,
      cfg
    );
    const baseTreeSha = headCommit.tree.sha;

    // 2. Create blob for formatted content.json
    const formattedJson = JSON.stringify(content, null, 2) + '\n';
    const contentBlob = await githubFetch(
      `/repos/${cfg.owner}/${cfg.repo}/git/blobs`,
      cfg,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: formattedJson,
          encoding: 'utf-8',
        }),
      }
    );

    // 3. Build tree entries (content.json + uploaded image blobs)
    const treeEntries = [
      {
        path: 'content.json',
        mode: '100644',
        type: 'blob',
        sha: contentBlob.sha,
      },
      ...blobs.map((b) => ({
        path: b.path,
        mode: '100644',
        type: 'blob',
        sha: b.sha,
      })),
    ];

    const newTree = await githubFetch(
      `/repos/${cfg.owner}/${cfg.repo}/git/trees`,
      cfg,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base_tree: baseTreeSha,
          tree: treeEntries,
        }),
      }
    );

    // 4. Create atomic commit
    const safeMsg =
      typeof commitMessage === 'string' && commitMessage.trim()
        ? commitMessage.trim().slice(0, 120)
        : `cms: update portfolio content by ${session.email}`;

    const newCommit = await githubFetch(
      `/repos/${cfg.owner}/${cfg.repo}/git/commits`,
      cfg,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: safeMsg,
          tree: newTree.sha,
          parents: [headSha],
        }),
      }
    );

    // 5. Update branch reference
    await githubFetch(
      `/repos/${cfg.owner}/${cfg.repo}/git/refs/heads/${encodeURIComponent(cfg.branch)}`,
      cfg,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sha: newCommit.sha }),
      }
    );

    return sendJson(res, 200, {
      ok: true,
      commitSha: newCommit.sha,
      commitUrl: `https://github.com/${cfg.owner}/${cfg.repo}/commit/${newCommit.sha}`,
    });
  } catch (err) {
    return sendJson(res, 502, {
      error: `Failed to publish changes to GitHub: ${err.message}`,
    });
  }
};
