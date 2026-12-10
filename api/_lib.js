// Shared helpers for the admin API (files starting with _ are not routes).
import crypto from 'node:crypto';

// Repo the admin writes to: explicit env, else the repo this deployment was built from
// (Vercel system env), so moving the repo to another account needs no config change.
const E = process.env;
const REPO = E.GITHUB_REPO || (E.VERCEL_GIT_REPO_OWNER && E.VERCEL_GIT_REPO_SLUG ? E.VERCEL_GIT_REPO_OWNER + '/' + E.VERCEL_GIT_REPO_SLUG : 'srdjancul/osvuk');
const BRANCH = process.env.GITHUB_BRANCH || 'main';
const COOKIE = 'vk_admin';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const UPLOAD_RE = /^site\/uploads\/\d{4}\/\d{2}\/[a-z0-9][a-z0-9._-]*\.(jpg|jpeg|png|webp|pdf|docx?|xlsx?|pptx?)$/;

// ---------- users & sessions ----------
// ADMIN_USERS = "name:salt:hash,name2:salt:hash" (scrypt, hex). Make one with tools/make-user.mjs.
function users() {
  return Object.fromEntries((process.env.ADMIN_USERS || '').split(',').map(s => s.trim()).filter(Boolean)
    .map(s => { const [name, salt, hash] = s.split(':'); return [name.toLowerCase(), { salt, hash }]; }));
}
export function checkPassword(name, password) {
  const u = users()[String(name || '').trim().toLowerCase()];
  if (!u || !password) return false;
  const got = crypto.scryptSync(String(password), u.salt, 32);
  const want = Buffer.from(u.hash, 'hex');
  return want.length === got.length && crypto.timingSafeEqual(got, want);
}
function sign(value) {
  return crypto.createHmac('sha256', process.env.SESSION_SECRET || '').update(value).digest('base64url');
}
export function sessionCookie(name) {
  const payload = Buffer.from(JSON.stringify({ u: name.toLowerCase(), e: Date.now() + MAX_AGE * 1000 })).toString('base64url');
  return `${COOKIE}=${payload}.${sign(payload)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${MAX_AGE}`;
}
export const clearCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
export function currentUser(req) {
  if (!process.env.SESSION_SECRET) return null;
  const m = (req.headers.cookie || '').match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`));
  if (!m) return null;
  const [payload, sig] = m[1].split('.');
  if (!payload || !sig) return null;
  const good = sign(payload);
  if (good.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (s.e < Date.now() || !users()[s.u]) return null;
    return s.u;
  } catch { return null; }
}

// Wraps a handler: JSON in/out, method check, login check, errors in Serbian.
export function route(methods, handler, { auth = true } = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (!methods.includes(req.method)) return send(res, 405, { error: 'Метод није дозвољен.' });
      if (req.method !== 'GET' && !String(req.headers['content-type'] || '').startsWith('application/json'))
        return send(res, 415, { error: 'Погрешан захтев.' });
      const user = currentUser(req);
      if (auth && !user) return send(res, 401, { error: 'Нисте пријављени.' });
      await handler(req, res, user);
    } catch (e) {
      console.error(e);
      send(res, e.status || 500, { error: e.public || 'Дошло је до грешке. Покушајте поново за минут.' });
    }
  };
}
export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}
export function fail(status, message) { const e = new Error(message); e.status = status; e.public = message; return e; }

// ---------- GitHub ----------
async function gh(path, opts = {}) {
  if (!process.env.GITHUB_TOKEN) throw fail(500, 'Админ још није повезан са GitHub-ом (недостаје токен).');
  const r = await fetch(`${process.env.GITHUB_API || 'https://api.github.com'}/repos/${REPO}${path}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (r.status === 404 && opts.allow404) return null;
  if (!r.ok) {
    const text = await r.text();
    console.error('GitHub', r.status, path, text.slice(0, 500));
    const e = fail(r.status === 422 || r.status === 409 ? 409 : 502, 'GitHub није прихватио измену. Покушајте поново.');
    e.ghStatus = r.status;
    throw e;
  }
  return r.json();
}
export async function readFile(path) {
  const f = await gh(`/contents/${encodeURI(path)}?ref=${BRANCH}`, { allow404: true });
  return f ? Buffer.from(f.content, 'base64').toString('utf8') : null;
}
export async function readFileMeta(path) {
  const f = await gh(`/contents/${encodeURI(path)}?ref=${BRANCH}`, { allow404: true });
  if (!f) return null;
  // the contents API leaves out the content of files over 1 MB: fetch the blob instead
  const b64 = f.content || (await gh(`/git/blobs/${f.sha}`)).content;
  return { text: Buffer.from(b64, 'base64').toString('utf8'), sha: f.sha };
}
// git blob id of a text, to tell the browser which version it now has
export function blobSha(text) {
  const buf = Buffer.from(text, 'utf8');
  return crypto.createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf])).digest('hex');
}
export async function listDir(path) {
  const d = await gh(`/contents/${encodeURI(path)}?ref=${BRANCH}`, { allow404: true });
  return Array.isArray(d) ? d.map(x => x.path) : [];
}
export async function createBlob(base64) {
  const b = await gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: base64, encoding: 'base64' }) });
  return b.sha;
}
// changes: [{ path, content } | { path, sha } | { path, delete: true }]
export async function commit(message, changes) {
  // GitHub rejects deleting a path that does not exist, so drop those first
  const checked = [];
  for (const c of changes) {
    if (c.delete && !(await gh(`/contents/${encodeURI(c.path)}?ref=${BRANCH}`, { allow404: true }))) continue;
    checked.push(c);
  }
  changes = checked;
  for (let attempt = 0; attempt < 3; attempt++) {
    const ref = await gh(`/git/ref/heads/${BRANCH}`);
    const parent = await gh(`/git/commits/${ref.object.sha}`);
    const tree = changes.map(c => c.delete
      ? { path: c.path, mode: '100644', type: 'blob', sha: null }
      : c.sha ? { path: c.path, mode: '100644', type: 'blob', sha: c.sha }
        : { path: c.path, mode: '100644', type: 'blob', content: c.content });
    const newTree = await gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: parent.tree.sha, tree }) });
    const c = await gh('/git/commits', { method: 'POST', body: JSON.stringify({ message, tree: newTree.sha, parents: [ref.object.sha] }) });
    try {
      await gh(`/git/refs/heads/${BRANCH}`, { method: 'PATCH', body: JSON.stringify({ sha: c.sha, force: false }) });
      return c.sha;
    } catch (e) {
      if (e.ghStatus !== 422 && e.ghStatus !== 409) throw e; // someone else committed meanwhile: retry on top
    }
  }
  throw fail(409, 'Неко други је управо мењао сајт. Покушајте поново.');
}
