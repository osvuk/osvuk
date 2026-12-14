// Lets a visitor override the system light/dark mode with <html data-theme="light|dark">.
// Every @media block that tests prefers-color-scheme is written twice:
//   1. as before (follows the system), but only while no opposite choice is set;
//   2. without the colour-scheme test, only while that theme is chosen.
// Selectors are scoped with :where(), so specificity and source order stay the same.

const NOT = { dark: ':not([data-theme="light"])', light: ':not([data-theme="dark"])' };
const ON = { dark: '[data-theme="dark"]', light: '[data-theme="light"]' };

// split CSS text into top-level items: { pre, body } for blocks, { text } for statements
function items(css) {
  const out = [];
  let i = 0, start = 0, depth = 0, open = -1;
  while (i < css.length) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') { const e = css.indexOf('*/', i + 2); i = e < 0 ? css.length : e + 2; continue; }
    if (c === '"' || c === "'") { i++; while (i < css.length && css[i] !== c) { if (css[i] === '\\') i++; i++; } i++; continue; }
    if (c === '{') { if (depth === 0) open = i; depth++; }
    else if (c === '}') {
      depth--;
      if (depth === 0) { out.push({ pre: css.slice(start, open), body: css.slice(open + 1, i) }); start = i + 1; }
    } else if (c === ';' && depth === 0) { out.push({ text: css.slice(start, i + 1) }); start = i + 1; }
    i++;
  }
  if (start < css.length) out.push({ text: css.slice(start) });
  return out;
}

function splitList(sel) {
  const parts = []; let d = 0, s = 0;
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i];
    if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--;
    else if (c === ',' && d === 0) { parts.push(sel.slice(s, i)); s = i + 1; }
  }
  parts.push(sel.slice(s));
  return parts;
}

function scopeSelector(sel, cond) {
  return splitList(sel).map(raw => {
    const lead = raw.match(/^\s*/)[0], s = raw.trim();
    if (!s) return raw;
    let m;
    if ((m = s.match(/^:root(?![\w-])/))) return `${lead}:root:where(${cond})${s.slice(5)}`;
    if ((m = s.match(/^html(?![\w-])/))) return `${lead}html:where(${cond})${s.slice(4)}`;
    if (s.startsWith('::view-transition')) return `${lead}:root:where(${cond})${s}`;
    return `${lead}:where(html${cond}) ${s}`;
  }).join(',');
}

// scope every style rule inside a block body (recursing into nested @media/@supports)
function scopeBody(body, cond) {
  return items(body).map(it => {
    if (it.text !== undefined) return it.text;
    const pre = it.pre, head = pre.trim();
    if (/^@(media|supports|layer|container)\b/i.test(head)) return `${pre}{${scopeBody(it.body, cond)}}`;
    if (head.startsWith('@')) return `${pre}{${it.body}}`; // keyframes, font-face…
    // keep leading comments/whitespace as they are
    const cm = pre.match(/^((?:\s|\/\*[\s\S]*?\*\/)*)([\s\S]*)$/);
    return `${cm[1]}${scopeSelector(cm[2], cond)}{${it.body}}`;
  }).join('');
}

const SCHEME = /\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/i;

function transform(css) {
  return items(css).map(it => {
    if (it.text !== undefined) return it.text;
    const cm = it.pre.match(/^((?:\s|\/\*[\s\S]*?\*\/)*)([\s\S]*)$/);
    const lead = cm[1], head = cm[2];
    const m = head.match(/^@media\s+([\s\S]*?)\s*$/i);
    if (!m || !SCHEME.test(m[1])) {
      if (/^@(media|supports|layer)\b/i.test(head)) return `${it.pre}{${transform(it.body)}}`;
      return `${it.pre}{${it.body}}`;
    }
    const query = m[1];
    if (query.includes(',')) throw new Error('theme-css: comma media list not supported: ' + query);
    const mode = query.match(SCHEME)[1].toLowerCase();
    const rest = query.replace(SCHEME, '').replace(/^\s*and\s+/i, '').replace(/\s+and\s*$/i, '').replace(/\s+and\s+and\s+/i, ' and ').trim();
    const sys = `${lead}@media ${query} {${scopeBody(it.body, NOT[mode])}}`;
    const forcedBody = scopeBody(it.body, ON[mode]);
    const forced = rest ? `\n@media ${rest} {${forcedBody}}` : `\n${forcedBody}`;
    return sys + forced;
  }).join('');
}

export default transform;
