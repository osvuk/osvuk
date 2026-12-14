import { route, send, commit, readFile, fail, SLUG_RE, UPLOAD_RE } from './_lib.js';

const CATS = { vesti: 'Вести', dogadjanja: 'Догађаји' };
const str = (v, max) => String(v ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
// files from the old WordPress site: may be kept in a post, never deleted from here
const LEGACY_RE = /^\/wp-content\/uploads\/\d{4}\/\d{2}\/[a-z0-9][a-z0-9._-]*\.(jpe?g|png|webp|gif|pdf|docx?|xlsx?|pptx?)$/i;
const isUpload = src => typeof src === 'string' && (UPLOAD_RE.test('site' + src) || LEGACY_RE.test(src));

// POST /api/save { post, isNew, files: [{ path, sha }], remove: [path] }
export default route(['POST'], async (req, res, user) => {
  const { post: p = {}, isNew, files = [], remove = [] } = req.body || {};
  const slug = String(p.slug || '');
  if (!SLUG_RE.test(slug) || slug.length > 90) throw fail(400, 'Адреса вести није исправна.');
  const title = str(p.title, 200);
  if (!title) throw fail(400, 'Унесите наслов.');
  const date = String(p.date || '');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2}|Z)$/.test(date)) throw fail(400, 'Датум није исправан.');
  const categorySlug = CATS[p.categorySlug] ? p.categorySlug : 'vesti';

  const path = `content/posts/${slug}.json`;
  const existing = await readFile(path);
  if (isNew && existing) throw fail(409, 'Вест са том адресом већ постоји.');
  if (!isNew && !existing) throw fail(404, 'Вест није пронађена.');
  // an old WordPress post is converted on its first save: from then on it is built from this JSON
  // like any admin post, so its static page goes away
  const wasLegacy = !!(existing && JSON.parse(existing).legacy);
  if (isNew && await readFile(`site/${slug}/index.html`)) throw fail(409, 'Страница са том адресом већ постоји.');

  const images = (Array.isArray(p.images) ? p.images : []).slice(0, 60).filter(im => isUpload(im.src)).map(im => ({
    src: im.src, ...(isUpload(im.card) ? { card: im.card } : {}),
    width: Math.round(+im.width) || undefined, height: Math.round(+im.height) || undefined, alt: str(im.alt, 200) || undefined,
  }));
  const documents = (Array.isArray(p.documents) ? p.documents : []).slice(0, 30).filter(d => isUpload(d.src))
    .map(d => ({ src: d.src, title: str(d.title, 200) || d.src.split('/').pop() }));

  const out = { slug, title, date, categorySlug, category: CATS[categorySlug], body: str(p.body, 50000), images, documents, author: user };
  for (const f of files) if (!UPLOAD_RE.test(f.path) || !/^[0-9a-f]{40}$/.test(f.sha)) throw fail(400, 'Фајл није исправан.');
  const removals = remove.filter(r => UPLOAD_RE.test(r));

  await commit(`Админ (${user}): ${isNew ? 'нова вест' : 'измена'} „${title}“`, [
    { path, content: JSON.stringify(out, null, 2) + '\n' },
    ...files.map(f => ({ path: f.path, sha: f.sha })),
    ...removals.map(r => ({ path: r, delete: true })),
    ...(wasLegacy ? [{ path: `site/${slug}/index.html`, delete: true }] : []),
  ]);
  send(res, 200, { ok: true, slug });
});
