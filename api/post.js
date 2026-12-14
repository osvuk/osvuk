import { route, send, readFile, fail, SLUG_RE } from './_lib.js';

// GET /api/post?slug=... : the post as stored in the repository (fresh, not the deployed copy).
export default route(['GET'], async (req, res) => {
  const slug = String(req.query.slug || '');
  if (!SLUG_RE.test(slug)) throw fail(400, 'Непозната вест.');
  const text = await readFile(`content/posts/${slug}.json`);
  if (!text) throw fail(404, 'Вест није пронађена.');
  const post = JSON.parse(text);
  // an old WordPress post keeps its text in the static page: send it along so the editor can convert it
  if (post.legacy) post.html = await readFile(`site/${slug}/index.html`) || '';
  send(res, 200, post);
});
