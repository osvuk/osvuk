// One-off: build content/posts/*.json for the posts exported from WordPress.
import fs from 'node:fs'; import path from 'node:path';
const SITE = 'site', OUT = 'content/posts';
const decode = s => s.replace(/&#8220;/g, '“').replace(/&#8221;/g, '”').replace(/&#8216;/g, '‘').replace(/&#8211;/g, '–').replace(/&#8230;|&hellip;/g, '…').replace(/&#8217;/g, '’').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;/g, "'");
const pages = ['vesti/index.html', ...fs.readdirSync(`${SITE}/vesti/page`).map(n => `vesti/page/${n}/index.html`)];
const posts = {};
for (const p of pages) {
  const t = fs.readFileSync(`${SITE}/${p}`, 'utf8');
  for (const m of t.matchAll(/<li class="post-card">([\s\S]*?)<\/li>/g)) {
    const c = m[1];
    const slug = c.match(/<a href="\/([^"]+)\/">/)[1];
    const im = c.match(/<img width="(\d+)" height="(\d+)" src="([^"]+)"/);
    const img = im ? im[3] : null;
    posts[slug] = {
      slug,
      title: decode(c.match(/<h2>([\s\S]*?)<\/h2>/)[1].trim()),
      date: c.match(/<time datetime="([^"]+)"/)[1],
      category: decode(c.match(/<span class="meta__cat">([^<]+)<\/span>/)[1]),
      excerpt: decode((c.match(/<p>([\s\S]*?)(<\/p>|\s*<\/a>)/) || [, ''])[1].trim()),
      image: img, imageSize: im ? [+im[1], +im[2]] : undefined, legacy: true,
    };
  }
}
// category slugs from the post pages
for (const s of Object.keys(posts)) {
  const t = fs.readFileSync(`${SITE}/${s}/index.html`, 'utf8');
  const cat = t.match(/<a class="meta__cat" href="\/category\/([^/]+)\/">/);
  posts[s].categorySlug = cat ? cat[1] : null;
  const th = t.match(/news-list__img"><img[^>]*src="([^"]+)"/); // not reliable for self; derive thumb below
  const img = posts[s].image;
  if (img) { const thumb = img.replace(/-\d+x\d+(\.\w+)$/, '-240x180$1'); if (fs.existsSync(SITE + thumb)) { posts[s].thumb = thumb; posts[s].thumbSize = [240, 180]; } else { posts[s].thumb = img; posts[s].thumbSize = posts[s].imageSize; } }
}
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
for (const p of Object.values(posts)) fs.writeFileSync(path.join(OUT, p.slug + '.json'), JSON.stringify(p, null, 2) + '\n');
console.log(Object.keys(posts).length, 'posts', [...new Set(Object.values(posts).map(p => p.category + '/' + p.categorySlug))]);
