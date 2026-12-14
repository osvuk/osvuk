// Builds the site into dist/: copies site/, renders posts added through the
// admin, and regenerates every list of posts (news pages, categories, home,
// "latest news" boxes, older/newer links, sitemap).
import fs from 'node:fs';
import path from 'node:path';

const SRC = 'site', OUT = 'dist', POSTS = 'content/posts';
const SITE_URL = 'https://www.osvukbac.rs';
const PER_PAGE = 12;
const CATEGORIES = { vesti: 'Вести', dogadjanja: 'Догађаји' };
const MONTHS = ['јануар', 'фебруар', 'март', 'април', 'мај', 'јун', 'јул', 'август', 'септембар', 'октобар', 'новембар', 'децембар'];

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const read = f => fs.readFileSync(f, 'utf8');
const write = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const dateLabel = iso => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return `${d}. ${MONTHS[m - 1]} ${y}.`; };
const meta = p => `<div class="meta"><time datetime="${esc(p.date)}">${dateLabel(p.date)}</time><span class="meta__cat">${esc(p.category)}</span></div>`;
const ICON_DOC = '<span class="placeholder-img"><svg class="icon " viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M7.5 8.5h9M7.5 12h9M7.5 15.5h5"/></svg></span>';
const ARROW_R = '<svg class="icon " viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const ARROW_L = '<svg class="icon " viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
const img = (src, w, h, cls = '') => `<img width="${w}" height="${h}" src="${esc(src)}" class="${cls}" alt="" loading="lazy" decoding="async" />`;

// ---------- load posts ----------
const posts = fs.readdirSync(POSTS).filter(f => f.endsWith('.json'))
  .map(f => JSON.parse(read(path.join(POSTS, f))))
  .filter(p => !p.draft)
  .sort((a, b) => new Date(b.date) - new Date(a.date));
for (const p of posts) {
  p.categorySlug ||= 'vesti';
  p.category ||= CATEGORIES[p.categorySlug];
  if (!p.legacy) {
    const first = (p.images || [])[0];
    p.image ||= first ? first.card || first.src : null;
    p.thumb ||= p.image;
    p.excerpt ||= excerptOf(p.body || '');
  }
}
function excerptOf(text) {
  // plain text for cards: drop the simple markup the editor allows (## headings, lists, tables, **bold**, [link](url))
  const plain = text.replace(/^#{2,3} +/gm, '').replace(/^(?:- |\d+\. )/gm, '').replace(/^\|.*\|$/gm, '')
    .replace(/\*\*([^*\n]+?)\*\*/g, '$1').replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, '$1');
  const t = plain.replace(/\s+/g, ' ').trim();
  return t.length <= 200 ? t : t.slice(0, 200).replace(/\s+\S*$/, '') + '…';
}

// ---------- copy static site ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(SRC, OUT, { recursive: true });
// drop generated listing pages; they are rebuilt below
for (const d of ['vesti/page', 'category/vesti/page', 'category/dogadjanja/page']) fs.rmSync(path.join(OUT, d), { recursive: true, force: true });

// ---------- shared fragments ----------
const card = p => `
					<li class="post-card">
						<a href="/${p.slug}/">
							<div class="post-card__img">${p.image ? img(p.image, ...(p.imageSize || [720, 450]), 'attachment-vk-card size-vk-card wp-post-image') : ICON_DOC}</div>
							${meta(p)}							<h2>${esc(p.title)}</h2>
							<p>${esc(p.excerpt)}</p>
						</a>
					</li>`;
const listItem = (p, h = 'h3') => `
								<li>
									<a href="/${p.slug}/">
										<span class="news-list__img">${p.thumb ? img(p.thumb, ...(p.thumbSize || [240, 180]), 'attachment-vk-thumb size-vk-thumb wp-post-image') : ICON_DOC}</span>
										<span>
											${meta(p)}											<${h}>${esc(p.title)}</${h}>
										</span>
									</a>
								</li>`;

function pagination(base, page, total) {
  if (total < 2) return '';
  const url = n => n === 1 ? base : `${base}page/${n}/`;
  const shown = [...new Set([1, page - 1, page, page + 1, total])].filter(n => n >= 1 && n <= total).sort((a, b) => a - b);
  let out = [], last = 0;
  if (page > 1) out.push(`<a class="prev page-numbers" href="${url(page - 1)}"><span class="sr-only">Претходна страна</span>${ARROW_L}</a>`);
  for (const n of shown) {
    if (n - last > 1) out.push('<span class="page-numbers dots">&hellip;</span>');
    out.push(n === page ? `<span aria-current="page" class="page-numbers current">${n}</span>` : `<a class="page-numbers" href="${url(n)}">${n}</a>`);
    last = n;
  }
  if (page < total) out.push(`<a class="next page-numbers" href="${url(page + 1)}"><span class="sr-only">Следећа страна</span>${ARROW_R}</a>`);
  return `<nav class="navigation pagination" aria-label="Странице">
		<h2 class="screen-reader-text">Странице</h2>
		<div class="nav-links">${out.join('\n')}</div>
	</nav>`;
}

// ---------- listing pages ----------
// listing titles/descriptions: each list gets its own, so Google does not see /vesti/ and /category/vesti/ as the same page
const LIST_META = {
  '/vesti/': ['Све вести', 'Све вести и догађаји Основне школе „Вук Караџић“ у Бачу, од најновијих ка старијим.'],
  '/category/vesti/': ['Вести и обавештења', 'Обавештења Основне школе „Вук Караџић“ у Бачу: упис, распореди, такмичења, уџбеници и друге вести.'],
  '/category/dogadjanja/': ['Догађаји', 'Приредбе, излети, акције, прославе и такмичења у Основној школи „Вук Караџић“ у Бачу.'],
};
function buildListing(base, list, templateFile) {
  let tpl = read(path.join(SRC, templateFile));
  const [lt, ld] = LIST_META[base] || [];
  if (lt) tpl = tpl.replace(/<title>[\s\S]*?(&#8211; ОШ[^<]*<\/title>)/, `<title>${lt} $1`)
    .replace(/(<meta property="og:title" content=")[^"]*?( – [^"]*")/, `$1${lt}$2`);
  if (ld) tpl = tpl.replace(/(<meta name="description" content=")[^"]*"/, `$1${ld}"`).replace(/(<meta property="og:description" content=")[^"]*"/, `$1${ld}"`);
  // every list page names itself as the original (page 2 is its own page, not a copy of page 1)
  if (!/rel="canonical"/.test(tpl)) tpl = tpl.replace('</head>', `<link rel="canonical" href="${SITE_URL}${base}" />\n</head>`);
  const total = Math.max(1, Math.ceil(list.length / PER_PAGE));
  for (let page = 1; page <= total; page++) {
    const items = list.slice((page - 1) * PER_PAGE, page * PER_PAGE);
    let html = tpl.replace(/<ul class="cards">[\s\S]*?<\/ul>/, `<ul class="cards">${items.map(card).join('')}\n					</ul>`);
    html = html.replace(/<nav class="navigation pagination"[\s\S]*?<\/nav>/, pagination(base, page, total));
    if (page > 1) {
      const pageUrl = `${base}page/${page}/`;
      html = html.replace(' current-menu-item menu-item-833"><a href="/vesti/" aria-current="page">', ' menu-item-833"><a href="/vesti/">')
        .replace(/<body class="([a-z]+) /, `<body class="$1 paged `).replace(/ wp-theme-os-vuk-karadzic"/, ` paged-${page} wp-theme-os-vuk-karadzic"`)
        .replace(/<title>([\s\S]*?) &#8211; /, `<title>$1 &#8211; Страна ${page} &#8211; `)
        .replace(/(<meta property="og:title" content="[^"–]*?) – /, `$1 – Страна ${page} – `)
        .replace(/(<meta property="og:url" content=")[^"]*"/, `$1${SITE_URL}${pageUrl}"`)
        .replace(/(<link rel="canonical" href=")[^"]*"/, `$1${SITE_URL}${pageUrl}"`)
        .replace(/(<meta property="og:image" content=")[^"]*"/, `$1${SITE_URL}/wp-content/themes/os-vuk-karadzic/assets/img/drustvene-mreze.jpg"`);
      write(path.join(OUT, pageUrl, 'index.html'), html);
    } else {
      write(path.join(OUT, base, 'index.html'), html);
    }
  }
}
buildListing('/vesti/', posts, 'vesti/index.html');
for (const slug of Object.keys(CATEGORIES)) buildListing(`/category/${slug}/`, posts.filter(p => p.categorySlug === slug), `category/${slug}/index.html`);

// ---------- home page: latest news ----------
{
  const [f, ...rest] = posts;
  const feature = f.image
    ? `<a class="news-feature" href="/${f.slug}/">
					<div class="news-feature__img">${img(f.image, ...(f.imageSize || [720, 450]), 'attachment-vk-card size-vk-card wp-post-image')}</div>
					${meta(f)}					<h3>${esc(f.title)}</h3>
					<p>${esc(f.excerpt)}</p>
					<span class="link-arrow">Прочитај вест ${ARROW_R}</span>				</a>`
    : `<a class="news-feature news-feature--text" href="/${f.slug}/">
					${meta(f)}					<h3>${esc(f.title)}</h3>
					<p>${esc(f.excerpt)}</p>
					<span class="link-arrow">Прочитај вест ${ARROW_R}</span>				</a>`;
  const homeFile = path.join(OUT, 'index.html');
  const html = read(homeFile).replace(/<div class="news-home">[\s\S]*?<ul class="news-list">[\s\S]*?<\/ul>/,
    `<div class="news-home">\n\t\t\t\t${feature}\n\t\t\t\t<ul class="news-list">${rest.slice(0, 4).map(p => listItem(p)).join('')}\n\t\t\t\t</ul>`);
  write(homeFile, html);
}

// ---------- post pages ----------
const postTpl = read('templates/post.html');
const aside = self => `<aside class="article__aside" aria-labelledby="more-news">
											<h2 class="aside-title" id="more-news">Најновије вести</h2>
						<ul class="news-list news-list--compact">${posts.filter(p => p.slug !== self).slice(0, 4).map(p => listItem(p)).join('')}
													</ul>
											<div class="aside-cats">
						<a class="chip" href="/vesti/">Све вести</a>
${Object.entries(CATEGORIES).map(([s, n]) => `													<a class="chip" href="/category/${s}/">${n}</a>`).join('\n')}
											</div>
				</aside>`;
const postNav = i => {
  const older = posts[i + 1], newer = posts[i - 1];
  return `<nav class="post-nav" aria-label="Друге вести">
${older ? `															<a class="prev" href="/${older.slug}/"><span>← Старија вест</span><strong>${esc(older.title)}</strong></a>` : ''}
${newer ? `															<a class="next" href="/${newer.slug}/"><span>Новија вест →</span><strong>${esc(newer.title)}</strong></a>` : ''}
													</nav>`;
};
function linkify(s) {
  return s.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1">$1</a>');
}
// inline markup: [text](url), **bold**, bare links
function inline(raw) {
  const links = [];
  let s = esc(raw).replace(/\[([^\]\n]+)\]\(((?:https?:\/\/|\/|mailto:|tel:)[^\s)]*)\)/g, (m, t, u) => {
    links.push(`<a href="${u}">${t}</a>`); return `\u0000${links.length - 1}\u0000`;
  });
  s = linkify(s).replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
  return s.replace(/\u0000(\d+)\u0000/g, (m, i) => links[i].replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>'));
}
// one block of text (blocks are split by an empty line)
function block(t) {
  const lines = t.split('\n').map(l => l.trim()).filter(Boolean);
  const h = lines[0].match(/^(#{2,3}) +(.+)$/);
  if (h) {
    const tag = h[1].length === 2 ? 'h2' : 'h3';
    return [`<${tag} class="wp-block-heading">${inline(h[2])}</${tag}>`, ...(lines.length > 1 ? [block(lines.slice(1).join('\n'))] : [])].join('\n\n');
  }
  if (lines.every(l => /^- /.test(l))) return `<ul class="wp-block-list">${lines.map(l => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`;
  if (lines.every(l => /^\d+\. /.test(l))) return `<ol class="wp-block-list">${lines.map(l => `<li>${inline(l.replace(/^\d+\. /, ''))}</li>`).join('')}</ol>`;
  if (lines.every(l => /^\|.*\|$/.test(l))) {
    const rows = lines.filter(l => !/^\|[\s:|-]+\|$/.test(l)).map(l => l.slice(1, -1).split('|').map(c => `<td>${inline(c.trim())}</td>`).join(''));
    return `<figure class="wp-block-table"><table><tbody>${rows.map(r => `<tr>${r}</tr>`).join('')}</tbody></table></figure>`;
  }
  return `<p class="wp-block-paragraph">${inline(lines.join('\n')).replace(/\n/g, '<br>')}</p>`;
}
function renderBody(p) {
  const paras = (p.body || '').replace(/\r\n/g, '\n').split(/\n\s*\n/).map(t => t.trim()).filter(Boolean).map(block);
  const imgs = p.images || [];
  let gallery = '';
  if (imgs.length === 1) {
    const im = imgs[0];
    gallery = `<figure class="wp-block-image size-large"><a href="${esc(im.src)}"><img src="${esc(im.src)}" width="${im.width || ''}" height="${im.height || ''}" alt="${esc(im.alt || '')}" decoding="async" /></a></figure>`;
  } else if (imgs.length > 1) {
    gallery = `<figure class="wp-block-gallery has-nested-images columns-default is-cropped wp-block-gallery-is-layout-flex is-layout-flex">\n` +
      imgs.map((im, k) => `<figure class="wp-block-image size-large"><a href="${esc(im.src)}"><img src="${esc(im.card || im.src)}" width="${im.width || ''}" height="${im.height || ''}" alt="${esc(im.alt || '')}"${k > 1 ? ' loading="lazy"' : ''} decoding="async" /></a></figure>`).join('\n') +
      `\n</figure>`;
  }
  const docs = (p.documents || []).map(d => `<div class="wp-block-file"><a href="${esc(d.src)}">${esc(d.title || path.basename(d.src))}</a></div>`).join('\n');
  return [...paras, gallery, docs].filter(Boolean).join('\n\n');
}
posts.forEach((p, i) => {
  const file = path.join(OUT, p.slug, 'index.html');
  let html;
  if (p.legacy) {
    if (!fs.existsSync(file)) return;
    html = read(file);
  } else {
    const desc = esc(p.excerpt).slice(0, 300);
    const ogImg = SITE_URL + (p.image || '/wp-content/themes/os-vuk-karadzic/assets/img/drustvene-mreze.jpg');
    html = postTpl
      .replaceAll('{{TITLE}}', esc(p.title))
      .replaceAll('{{DESCRIPTION}}', desc)
      .replaceAll('{{URL}}', `${SITE_URL}/${p.slug}/`)
      .replaceAll('{{OG_IMAGE}}', esc(ogImg))
      .replaceAll('{{CATEGORY_SLUG}}', p.categorySlug)
      .replaceAll('{{CATEGORY}}', esc(p.category))
      .replaceAll('{{DATE}}', esc(p.date))
      .replaceAll('{{DATE_LABEL}}', dateLabel(p.date))
      .replace('{{BODY}}', () => renderBody(p));
  }
  html = html.replace(/<aside class="article__aside"[\s\S]*?<\/aside>/, () => aside(p.slug))
    .replace(/<nav class="post-nav"[\s\S]*?<\/nav>/, () => postNav(i));
  write(file, html);
});

// ---------- sitemap ----------
{
  const urls = new Set();
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!['wp-content', 'wp-includes', 'uploads', 'admin'].includes(e.name)) walk(p); }
      else if (e.name === 'index.html') {
        const u = '/' + path.relative(OUT, d).split(path.sep).join('/');
        if (!/\/page\/\d+$/.test(u)) urls.add(u === '/' ? '/' : u + '/');
      }
    }
  };
  walk(OUT);
  // last change: a post's own date
  const lastmod = Object.fromEntries(posts.map(p => [`/${p.slug}/`, p.date.slice(0, 10)]));
  // pages and lists: the day of this build (the site is rebuilt on every change)
  const today = new Date().toISOString().slice(0, 10);
  for (const u of urls) if (!lastmod[u]) lastmod[u] = today;
  const list = [...urls].sort((a, b) => (a !== '/') - (b !== '/') || a.split('/').length - b.split('/').length || a.localeCompare(b));
  write(path.join(OUT, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    list.map(u => { const m = lastmod[u]; return `  <url><loc>${SITE_URL}${u}</loc>${m ? `<lastmod>${m}</lastmod>` : ''}</url>\n`; }).join('') + '</urlset>\n');
}

// ---------- footer: the admin edits it on the home page, every page gets the same ----------
{
  const home = read(path.join(OUT, 'index.html'));
  const contact = (home.match(/<ul class="footer-contact"[^>]*>([\s\S]*?)<\/ul>/) || [])[1];
  const address = (home.match(/<p data-edit="footer-address">([\s\S]*?)<\/p>/) || [])[1];
  const LINKS_RE = /(<ul id="menu-%d0%bf%d0%be%d0%b4[^"]*" class="menu"[^>]*>)([\s\S]*?)(<\/ul>)/;
  const links = (home.match(LINKS_RE) || [])[2];
  let n = 0;
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!['wp-content', 'wp-includes', 'uploads', 'admin'].includes(e.name)) walk(p); continue; }
      if (!e.name.endsWith('.html') || p === path.join(OUT, 'index.html')) continue;
      const before = read(p);
      let html = before;
      if (contact !== undefined) html = html.replace(/(<ul class="footer-contact"[^>]*>)[\s\S]*?(<\/ul>)/, (m, a, z) => a + contact + z);
      if (address !== undefined) html = html.replace(/(<div class="footer-brand">[\s\S]*?<\/strong>\s*<p)[^>]*>[\s\S]*?(<\/p>)/, (m, a, z) => a + '>' + address + z);
      if (links !== undefined) {
        // the footer links come from the home page (the admin edits them there); the link to this page is marked as current
        const url = '/' + path.relative(OUT, path.dirname(p)).split(path.sep).join('/') + '/';
        html = html.replace(LINKS_RE, (m, a, x, z) => a + links.replace(`<a href="${url}">`, `<a href="${url}" aria-current="page">`) + z);
      }
      if (html !== before) { fs.writeFileSync(p, html); n++; }
    }
  };
  walk(OUT);
  if (n) console.log(`Footer updated on ${n} pages`);
}

// ---------- links to a part of a page heal themselves ----------
// Home tiles, the footer and other pages link to parts of pages (/nastava/#rasporedi-1-4). The school edits and deletes
// those parts in the admin, and a part added again gets a new id from its title. So every build checks each such link:
// if the id is gone, it points to the part whose title matches the link text (e.g. "Школска ужина"), otherwise to the
// top of the page. Nobody has to fix links by hand.
{
  const pageIds = new Map();
  const headsOf = u => {
    if (pageIds.has(u)) return pageIds.get(u);
    const f = path.join(OUT, u, 'index.html');
    let r = null;
    if (fs.existsSync(f)) {
      const h = read(f);
      r = { ids: new Set([...h.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])),
        heads: [...h.matchAll(/<h2\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g)].map(m => ({ id: m[1], text: m[2].replace(/<[^>]*>/g, '') })) };
    }
    pageIds.set(u, r);
    return r;
  };
  const GENERIC = ['распо', 'школс', 'школа', 'прво', 'први'];
  const stems = t => t.toLowerCase().replace(/&[a-z]+;|&#\d+;/g, ' ').split(/[^\p{L}\p{N}]+/u)
    .filter(w => w.length > 2).map(w => w.slice(0, 5));
  let healed = 0;
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!['wp-content', 'wp-includes', 'uploads', 'admin'].includes(e.name)) walk(p); continue; }
      if (!e.name.endsWith('.html')) continue;
      const before = read(p);
      const html = before.replace(/(<a\b[^>]*\bhref=")(\/[^"#]*)#([^"]+)("[^>]*>)([\s\S]*?)(<\/a>)/g, (m, a, u, hash, b, inner, z) => {
        const pg = headsOf(u);
        if (!pg || pg.ids.has(hash)) return m;
        // the tile's title, not its description; the first word counts double ("Ужина и боравак" → ужина first)
        const label = (inner.match(/class="quick__label"[^>]*>([\s\S]*?)<\//) || [, inner])[1];
        const want = stems(label.replace(/<[^>]*>/g, ' ')).filter(w => !GENERIC.includes(w));
        const weight = i => (i === 0 ? 2 : 1), total = want.reduce((t, w, i) => t + weight(i), 0);
        let best = null, bestScore = 0, tie = false;
        for (const hd of pg.heads) {
          const have = new Set(stems(hd.text));
          const hit = want.reduce((t, w, i) => t + (have.has(w) ? weight(i) : 0), 0);
          const score = total ? hit / total : 0;
          if (hit && score > bestScore) { best = hd; bestScore = score; tie = false; } else if (hit && score === bestScore) tie = true;
        }
        healed++;
        return a + u + (best && bestScore >= 0.5 && !tie ? '#' + best.id : '') + b + inner + z;
      });
      if (html !== before) fs.writeFileSync(p, html);
    }
  };
  walk(OUT);
  if (healed) console.log(`Healed ${healed} links to parts of pages that no longer exist`);
}

// ---------- light/dark switch: the visitor can override the system theme (choice kept in localStorage) ----------
{
  const { default: themeCss } = await import('./tools/theme-css.mjs');
  const cssFile = path.join(OUT, 'wp-content/themes/os-vuk-karadzic/style.css');
  fs.writeFileSync(cssFile, themeCss(read(cssFile)));
  // also marks the page as loading: no transitions until site.js runs (WebKit/Brave on iPhone otherwise faded every
  // colour in from the browser's default link blue/visited purple while the page was loading)
  const HEAD = `<script>document.documentElement.classList.add('preload');try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>`;
  const SUN = '<svg class="icon " viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>';
  const MOON = '<svg class="icon " viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  const SWITCH = `<span class="theme-switch" role="group" aria-label="Изглед сајта"><button type="button" data-set-theme="light" aria-pressed="false" title="Светла тема">${SUN}<span class="sr-only">Светла тема</span></button><button type="button" data-set-theme="dark" aria-pressed="false" title="Тамна тема">${MOON}<span class="sr-only">Тамна тема</span></button></span>`;
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!['wp-content', 'wp-includes', 'uploads', 'admin'].includes(e.name)) walk(p); continue; }
      if (!e.name.endsWith('.html')) continue;
      const before = read(p);
      let html = before;
      if (!html.includes("localStorage.getItem('theme')")) html = html.replace(/<meta charset=["']?UTF-8["']?\s*\/?>/i, m => m + '\n\t' + HEAD);
      if (!html.includes('class="theme-switch"')) html = html.replace(/(<div class="footer-bottom">\s*<span>[\s\S]*?<\/span>\s*)<span>/, (m, a) => a + '<span class="footer-end">' + SWITCH);
      if (html !== before) fs.writeFileSync(p, html);
    }
  };
  walk(OUT);
}

// ---------- cache busting: theme CSS/JS URLs carry a hash of their content, so a new deploy is never hidden by an old cached file ----------
{
  const crypto = await import('node:crypto');
  const theme = path.join(OUT, 'wp-content/themes/os-vuk-karadzic');
  const hashOf = f => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 10);
  const css = hashOf(path.join(theme, 'style.css')), js = hashOf(path.join(theme, 'assets/js/site.js'));
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!['wp-content', 'wp-includes', 'uploads'].includes(e.name)) walk(p); continue; }
      if (!e.name.endsWith('.html')) continue;
      const before = read(p);
      const html = before.replace(/(os-vuk-karadzic\/style\.css)\?ver=[^'"]*/g, `$1?ver=${css}`)
        .replace(/(os-vuk-karadzic\/assets\/js\/site\.js)\?ver=[^'"]*/g, `$1?ver=${js}`);
      if (html !== before) fs.writeFileSync(p, html);
    }
  };
  walk(OUT);
  // the admin page loads its own files: give them a content hash too
  const adminDir = path.join(OUT, 'admin'), adminHtml = path.join(adminDir, 'index.html');
  if (fs.existsSync(adminHtml)) {
    let h = read(adminHtml);
    for (const f of ['admin.css', 'admin.js', 'pages.js']) if (fs.existsSync(path.join(adminDir, f))) h = h.replace(new RegExp(`(["'/])${f.replace('.', '\\.')}(\\?v=[^"']*)?(["'])`), `$1${f}?v=${hashOf(path.join(adminDir, f))}$3`);
    fs.writeFileSync(adminHtml, h);
  }
}

// ---------- list for the admin ----------
write(path.join(OUT, 'admin', 'posts.json'), JSON.stringify(posts.map(p => ({
  slug: p.slug, title: p.title, date: p.date, category: p.category, legacy: !!p.legacy, image: p.thumb || p.image || null,
}))));

console.log(`Built ${posts.length} posts (${posts.filter(p => !p.legacy).length} from admin) into ${OUT}/`);
