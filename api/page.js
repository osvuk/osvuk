import { route, send, commit, readFileMeta, blobSha, fail, UPLOAD_RE } from './_lib.js';
import { sanitize, splitPage, elementAt, escText } from './_html.js';
import { applyLinks } from './_links.js';

// Pages the school can edit. Home has fixed regions (data-edit="…"); the others have a lead and sections.
const PAGES = {
  pocetna: { file: 'site/index.html', title: 'Почетна' },
  nastava: { file: 'site/nastava/index.html', title: 'Настава' },
  roditelji: { file: 'site/roditelji/index.html', title: 'Родитељи' },
  kontakt: { file: 'site/kontakt/index.html', title: 'Контакт' },
  'o-skoli': { file: 'site/o-skoli/index.html', title: 'О школи' },
  dokumenta: { file: 'site/dokumenta/index.html', title: 'Документа' },
  'skolski-zivot': { file: 'site/skolski-zivot/index.html', title: 'Школски живот' },
};
const LINK_NAMES = { 'hero-buttons': 'дугмад на врху', quick: 'плочице', 'footer-links': 'линкови у подножју' };
const INLINE = new Set(['b', 'strong', 'i', 'em', 'br', 'a']);
const tagsOf = h => new Set([...h.matchAll(/<([a-z][a-z0-9]*)\b/gi)].map(m => m[1].toLowerCase()));
const PHOTO_RE = /^site\/uploads\/\d{4}\/\d{2}\/[a-z0-9][a-z0-9._-]*\.(jpg|jpeg|png|webp)$/;
const escAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ID_RE = /^[a-z0-9][a-z0-9-]{0,60}$/;
const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// GET  /api/page?slug=nastava  -> { slug, sha, html }  (fresh from the repository)
// POST /api/page { slug, sha, links?: { id: [{ label, href, desc?, look? }] }, lead?, sections?: [{ id, title, html? , intro? }], regions?: { id: html }, files: [{ path, sha }] }
export default route(['GET', 'POST'], async (req, res, user) => {
  const slug = String((req.method === 'GET' ? req.query.slug : (req.body || {}).slug) || '');
  const page = PAGES[slug];
  if (!page) throw fail(400, 'Непозната страница.');
  const cur = await readFileMeta(page.file);
  if (!cur) throw fail(404, 'Страница није пронађена.');
  if (req.method === 'GET') return send(res, 200, { slug, sha: cur.sha, html: cur.text });

  const b = req.body || {};
  if (b.sha !== cur.sha) throw fail(409, 'Неко је у међувремену мењао ову страницу. Учитајте је поново (дугме Назад), па поновите измену.');
  const nl = cur.text.includes('\r\n') ? '\r\n' : '\n';
  const fixNl = s => s.replace(/\r?\n/g, nl);
  let html = cur.text;
  const changed = [];

  // home page regions
  if (b.regions && typeof b.regions === 'object') {
    for (const [id, value] of Object.entries(b.regions)) {
      if (!ID_RE.test(id)) throw fail(400, 'Непознат део странице.');
      const at = html.indexOf(`data-edit="${id}"`);
      if (at === -1) throw fail(400, 'Непознат део странице.');
      const el = elementAt(html, html.lastIndexOf('<', at));
      const clean = sanitize(value);
      // home regions are fixed: only the text in them changes. Nothing new (photo, document, list…) may be added.
      const had = tagsOf(html.slice(el.innerStart, el.innerEnd));
      const extra = [...tagsOf(clean)].filter(t => !had.has(t) && !INLINE.has(t));
      if (extra.length) throw fail(400, 'На почетној страници у овом делу може да се мења само текст. Слике, документи и нови блокови се ту не додају (слике иду у вести).');
      html = html.slice(0, el.innerStart) + fixNl(clean) + html.slice(el.innerEnd);
      changed.push(id);
    }
  }

  // home page big photo: the admin sends the uploaded paths (or only a new description); the markup is made here
  if (b.hero && typeof b.hero === 'object') {
    if (slug !== 'pocetna') throw fail(400, 'Непознат део странице.');
    const at = html.indexOf('data-edit="hero-photo"');
    if (at === -1) throw fail(400, 'Непознат део странице.');
    const el = elementAt(html, html.lastIndexOf('<', at));
    const inner = html.slice(el.innerStart, el.innerEnd);
    const alt = str(b.hero.alt, 150);
    if (!alt) throw fail(400, 'Укратко напишите шта је на слици.');
    let img;
    if (b.hero.src) {
      const big = String(b.hero.src), small = String(b.hero.small || b.hero.src);
      const sent = new Set((Array.isArray(b.files) ? b.files : []).map(f => String(f.path)));
      if (![big, small].every(p => PHOTO_RE.test('site' + p) && sent.has('site' + p))) throw fail(400, 'Слика није исправна. Изаберите је поново.');
      const w = Math.max(1, Math.min(6000, Math.round(+b.hero.width) || 1600)), h = Math.max(1, Math.min(6000, Math.round(+b.hero.height) || 700));
      img = `<img src="${big}" srcset="${small} 1200w, ${big} ${w}w" sizes="(min-width: 1280px) 1200px, 100vw" alt="${escAttr(alt)}" width="${w}" height="${h}" fetchpriority="high">`;
    } else {
      if (!/<img\b[^>]*\balt="[^"]*"/.test(inner)) throw fail(400, 'Слика није исправна. Изаберите је поново.');
      img = inner.replace(/(<img\b[^>]*\balt=")[^"]*(")/, (m, a, z) => a + escAttr(alt) + z);
    }
    html = html.slice(0, el.innerStart) + img + html.slice(el.innerEnd);
    changed.push('велика слика');
  }

  // home page link groups: top buttons, quick tiles, footer links
  if (b.links && typeof b.links === 'object') {
    if (slug !== 'pocetna') throw fail(400, 'Непознат део странице.');
    for (const [id, items] of Object.entries(b.links)) { html = applyLinks(html, id, items, nl); changed.push(LINK_NAMES[id] || id); }
  }

  // lead under the page title
  if (typeof b.lead === 'string') {
    const lead = escText(str(b.lead, 400));
    if (!/<p class="page-head__lead">[\s\S]*?<\/p>/.test(html)) throw fail(400, 'Ова страница нема уводни текст.');
    html = html.replace(/(<p class="page-head__lead">)[\s\S]*?(<\/p>)/, (m, a, z) => a + lead + z);
    changed.push('увод');
  }

  // sections
  if (Array.isArray(b.sections)) {
    const parts = splitPage(html);
    if (!parts) throw fail(400, 'Ова страница нема делове за измену.');
    const old = Object.fromEntries(parts.sections.map(s => [s.id, s]));
    const seen = new Set();
    let intro = parts.intro;
    const out = [];
    for (const s of b.sections.slice(0, 80)) {
      if (s.intro) { if (typeof s.html === 'string') { intro = nl + nl + fixNl(sanitize(s.html, { h2: 'h3' })) + nl + nl; changed.push('увод'); } continue; }
      const id = String(s.id || '');
      if (!ID_RE.test(id) || seen.has(id)) throw fail(400, 'Наслов дела није исправан.');
      seen.add(id);
      const title = str(s.title, 150);
      if (!title) throw fail(400, 'Сваки део мора да има наслов.');
      const o = old[id];
      if (!o && typeof s.html !== 'string') throw fail(400, 'Део странице није пронађен. Учитајте страницу поново.');
      const head = o && o.title === title ? o.head : `<h2 class="wp-block-heading" id="${id}">${escText(title)}</h2>`;
      const body = typeof s.html === 'string' ? nl + nl + nl + nl + fixNl(sanitize(s.html, { h2: 'h3' })) + nl + nl + nl + nl : o.body;
      if (!o || o.title !== title || typeof s.html === 'string') changed.push(title);
      out.push({ id, title, head, body });
    }
    for (const id of Object.keys(old)) if (!seen.has(id)) changed.push('обрисан „' + old[id].title + '“');
    const newInner = intro + out.map(s => s.head + s.body).join('');
    html = html.slice(0, parts.el.innerStart) + newInner + html.slice(parts.el.innerEnd);
    // "On this page" list follows the sections
    const navAt = html.indexOf('<nav class="section-nav"');
    if (navAt !== -1) {
      const ulAt = html.indexOf('<ul>', navAt);
      const ul = elementAt(html, ulAt);
      const indent = (html.slice(ul.innerStart, ul.innerEnd).match(/\n([\t ]*)<li>/) || [, '\t\t\t\t\t\t\t\t'])[1];
      const ulEnd = (html.slice(ul.innerStart, ul.innerEnd).match(/\n([\t ]*)$/) || [, ''])[1];
      html = html.slice(0, ul.innerStart) + out.map(s => nl + indent + `<li><a href="#${s.id}">${escText(s.title)}</a></li>`).join('') + nl + ulEnd + html.slice(ul.innerEnd);
    }
  }

  const files = Array.isArray(b.files) ? b.files : [];
  for (const f of files) if (!UPLOAD_RE.test(f.path) || !/^[0-9a-f]{40}$/.test(f.sha)) throw fail(400, 'Фајл није исправан.');
  if (html === cur.text && !files.length) return send(res, 200, { ok: true, sha: cur.sha, html, unchanged: true });

  const what = [...new Set(changed)].slice(0, 4).join(', ');
  await commit(`Админ (${user}): страница ${page.title}${what ? ' — ' + what : ''}`, [
    { path: page.file, content: html },
    ...files.map(f => ({ path: f.path, sha: f.sha })),
  ]);
  send(res, 200, { ok: true, sha: blobSha(html), html });
});
