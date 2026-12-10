// HTML helpers for editing site pages from the admin (files starting with _ are not routes).
// No DOM on the server: a small tokenizer that keeps a whitelist of tags/attributes and
// always returns balanced markup, so an edit cannot break the page layout around it.

const VOID = new Set(['br', 'img', 'hr']);
const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'template', 'noscript', 'textarea', 'select', 'head', 'title', 'meta', 'link', 'form', 'input']);
const GLOBAL = ['class', 'id', 'aria-label', 'aria-describedby', 'aria-haspopup', 'aria-hidden', 'role', 'tabindex', 'title'];
const TAGS = {
  p: [], br: [], strong: [], b: [], em: [], i: [], u: [], s: [], sub: [], sup: [], small: [], span: [], mark: [],
  a: ['href', 'download', 'target', 'rel'],
  ul: [], ol: ['start', 'reversed'], li: [],
  h2: [], h3: [], h4: [], h5: [],
  blockquote: [], hr: [], div: [], figure: [], figcaption: [],
  img: ['src', 'alt', 'width', 'height', 'loading', 'decoding', 'srcset', 'sizes', 'fetchpriority'],
  table: [], thead: [], tbody: [], tfoot: [], tr: [], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan', 'scope'],
  details: [], summary: [],
  button: ['type'],
  svg: ['xmlns', 'width', 'height', 'fill', 'viewbox', 'stroke', 'stroke-width', 'aria-hidden', 'focusable'],
  path: ['d', 'fill', 'stroke', 'stroke-width', 'fill-rule', 'clip-rule'],
  rect: ['x', 'y', 'width', 'height', 'rx', 'ry', 'fill', 'stroke'],
  circle: ['cx', 'cy', 'r', 'fill', 'stroke'],
  line: ['x1', 'y1', 'x2', 'y2', 'stroke'],
  polyline: ['points', 'fill', 'stroke'],
};
const TAG_RE = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
const ATTR_RE = /([^\s=\/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

export function decodeEntities(s) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’' };
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
    return named[e.toLowerCase()] ?? m;
  });
}
export const escText = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = s => String(s).replace(/"/g, '&quot;').replace(/</g, '&lt;');

function safeUrl(v, isSrc) {
  const plain = decodeEntities(v).replace(/[\u0000- \u007f]+/g, '').toLowerCase();
  const scheme = plain.match(/^([a-z][a-z0-9+.-]*):/);
  if (!scheme) return true; // relative, /path, #anchor, ?query
  return isSrc ? ['http', 'https'].includes(scheme[1]) : ['http', 'https', 'mailto', 'tel'].includes(scheme[1]);
}

function cleanAttrs(tag, raw) {
  const allowed = TAGS[tag];
  const out = [];
  let m;
  ATTR_RE.lastIndex = 0;
  while ((m = ATTR_RE.exec(raw))) {
    const name = m[1].toLowerCase();
    let value = m[2] ?? m[3] ?? m[4];
    if (name.startsWith('on') || name === 'style' || name === 'contenteditable' || name === 'open' || name === 'draggable' || name === 'spellcheck') continue;
    const ok = GLOBAL.includes(name) || allowed.includes(name) ||
      (name.startsWith('data-wp-') && ['figure', 'img', 'button', 'div', 'span'].includes(tag)) ||
      (name === 'data-id' && tag === 'img');
    if (!ok) continue;
    if (name.startsWith('data-a-')) continue; // editor-only markers
    if ((name === 'href') && value !== undefined && !safeUrl(value, false)) continue;
    if ((name === 'src' || name === 'srcset') && value !== undefined && !safeUrl(value, true)) continue;
    if (name === 'target') value = '_blank';
    if (name === 'class' && value !== undefined) { value = value.split(/\s+/).filter(c => c && !c.startsWith('a-')).join(' '); if (!value) continue; }
    out.push(value === undefined ? ` ${tag === 'svg' && name === 'viewbox' ? 'viewBox' : name}` : ` ${tag === 'svg' && name === 'viewbox' ? 'viewBox' : name}="${escAttr(value)}"`);
  }
  if (tag === 'a' && /\starget=/.test(out.join(''))) out.push(' rel="noopener"');
  return out.join('');
}

// opts.h2: 'h3' converts h2 to h3 (inside a page section, h2 starts a new section)
export function sanitize(html, opts = {}) {
  const out = [];
  const stack = [];
  let dropDepth = 0, dropTag = null, last = 0, m;
  const text = t => { if (!dropDepth) out.push(t.replace(/</g, '&lt;')); };
  TAG_RE.lastIndex = 0;
  html = String(html ?? '');
  while ((m = TAG_RE.exec(html))) {
    text(html.slice(last, m.index));
    last = TAG_RE.lastIndex;
    if (m[0].startsWith('<!--')) continue;
    const closing = m[1] === '/';
    let tag = m[2].toLowerCase();
    if (dropDepth) {
      if (tag === dropTag) dropDepth += closing ? -1 : (/\/\s*$/.test(m[3]) ? 0 : 1);
      continue;
    }
    if (DROP_WITH_CONTENT.has(tag)) { if (!closing && !/\/\s*$/.test(m[3]) && !VOID.has(tag) && !['meta', 'link', 'input'].includes(tag)) { dropDepth = 1; dropTag = tag; } continue; }
    if (tag === 'h2' && opts.h2 === 'h3') tag = 'h3';
    if (tag === 'b') tag = 'strong';
    if (tag === 'i') tag = 'em';
    if (!TAGS[tag]) continue; // unknown tag: keep its text, drop the tag
    if (closing) {
      if (VOID.has(tag)) continue;
      const at = stack.lastIndexOf(tag);
      if (at === -1) continue;
      while (stack.length > at) out.push(`</${stack.pop()}>`);
      continue;
    }
    out.push(`<${tag}${cleanAttrs(tag, m[3])}>`);
    if (!VOID.has(tag) && !/\/\s*$/.test(m[3])) stack.push(tag);
    else if (!VOID.has(tag)) out.push(`</${tag}>`);
  }
  text(html.slice(last));
  while (stack.length) out.push(`</${stack.pop()}>`);
  return out.join('');
}

// Finds the element whose start tag begins at `start`; returns indexes of its inner content.
export function elementAt(html, start) {
  const open = html.slice(start).match(/^<([a-zA-Z][a-zA-Z0-9]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>/);
  if (!open) return null;
  const tag = open[1].toLowerCase();
  const re = new RegExp(`<!--[\\s\\S]*?-->|<(/?)${tag}\\b(?:[^>"']|"[^"]*"|'[^']*')*>`, 'gi');
  re.lastIndex = start + open[0].length;
  let depth = 1, m;
  while ((m = re.exec(html))) {
    if (m[0].startsWith('<!--')) continue;
    if (m[1]) depth--; else if (!/\/>$/.test(m[0])) depth++;
    if (depth === 0) return { start, innerStart: start + open[0].length, innerEnd: m.index, end: re.lastIndex, tag };
  }
  return null;
}

// Page structure: lead + sections inside <div class="prose" data-sections>.
const H2_RE = /<h2\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g;
export function splitPage(html) {
  const at = html.indexOf('<div class="prose" data-sections>');
  if (at === -1) return null;
  const el = elementAt(html, at);
  const inner = html.slice(el.innerStart, el.innerEnd);
  const heads = [...inner.matchAll(H2_RE)];
  const sections = heads.map((h, k) => ({
    id: h[1], head: h[0], titleHtml: h[2], title: decodeEntities(h[2].replace(/<[^>]*>/g, '')).trim(),
    body: inner.slice(h.index + h[0].length, k + 1 < heads.length ? heads[k + 1].index : inner.length),
  }));
  const intro = inner.slice(0, heads.length ? heads[0].index : inner.length);
  return { el, intro, sections };
}
