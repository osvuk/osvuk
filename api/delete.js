import { route, send, commit, readFile, fail, SLUG_RE, UPLOAD_RE } from './_lib.js';

// POST /api/delete { slug }
export default route(['POST'], async (req, res, user) => {
  const slug = String((req.body || {}).slug || '');
  if (!SLUG_RE.test(slug)) throw fail(400, 'Непозната вест.');
  const text = await readFile(`content/posts/${slug}.json`);
  if (!text) throw fail(404, 'Вест није пронађена.');
  const p = JSON.parse(text);
  const changes = [{ path: `content/posts/${slug}.json`, delete: true }];
  if (p.legacy) {
    if (await readFile(`site/${slug}/index.html`)) changes.push({ path: `site/${slug}/index.html`, delete: true });
  } else {
    for (const f of [...(p.images || []).flatMap(i => [i.src, i.card]), ...(p.documents || []).map(d => d.src)])
      if (f && UPLOAD_RE.test('site' + f)) changes.push({ path: 'site' + f, delete: true });
  }
  await commit(`Админ (${user}): обрисана вест „${p.title}“`, changes);
  send(res, 200, { ok: true });
});
