// Home page link groups the school edits in the admin without touching any code:
//   hero-buttons  the two buttons at the top (text + where it goes)
//   quick         the "Брзо до информација" tiles (title, short text, where it goes, picture)
//   footer-links  the footer "Брзи линкови" list (same on every page; build.mjs copies it)
import { elementAt, escText } from './_html.js';
import { fail } from './_lib.js';

const ICON = d => `<svg class="icon " viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
// pictures a tile can have: the colour and drawing come from style.css (data-look), the small icon from here
export const LOOKS = {
  raspored: ICON('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'),
  zvono: ICON('<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
  kalendar: ICON('<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  upis: ICON('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  uzina: ICON('<path d="M12 7.5c-1.2-1.6-3.3-2.2-5.2-1.3C3.9 7.6 4 12.3 6 16c1.2 2.2 3 3.8 4.6 3 .9-.4 1.9-.4 2.8 0 1.6.8 3.4-.8 4.6-3 2-3.7 2.1-8.4-.8-9.8-1.9-.9-4-.3-5.2 1.3z"/><path d="M12 7.5c0-2 1-3.5 3-4.5"/>'),
  dokumenta: ICON('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
  vest: ICON('<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M7.5 8.5h9M7.5 12h9M7.5 15.5h5"/>'),
  kontakt: ICON('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>'),
  projekti: ICON('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>'),
};
const EXT_ICON = ICON('<path d="M7 17L17 7M9 7h8v8"/>').replace('class="icon "', 'class="icon icon-ext"');
const ARROW = ICON('<path d="M5 12h14M13 6l6 6-6 6"/>');

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const isExternal = href => /^https?:\/\//i.test(href);
export function checkHref(v) {
  const href = clean(v, 500);
  if (/^\/[^\s"'<>\\]*$/.test(href) || /^https?:\/\/[^\s"'<>\\]+$/i.test(href) || /^mailto:[^\s"'<>\\]+$/i.test(href) || /^tel:\+?[0-9 ()/-]+$/i.test(href)) return href;
  throw fail(400, 'Адреса линка није исправна: ' + (href || '(празно)'));
}
const attrs = href => `href="${escText(href)}"` + (isExternal(href) ? ' target="_blank" rel="noopener"' : '');
const extNote = href => isExternal(href) ? EXT_ICON + '<span class="sr-only"> (отвара се у новом прозору)</span>' : '';

// replace the inside of the element marked data-edit="id"
function replaceInner(html, id, fn) {
  const at = html.indexOf(`data-edit="${id}"`);
  if (at === -1) throw fail(400, 'Непознат део странице.');
  const el = elementAt(html, html.lastIndexOf('<', at));
  return html.slice(0, el.innerStart) + fn(html.slice(el.innerStart, el.innerEnd)) + html.slice(el.innerEnd);
}

export function applyLinks(html, id, items, nl) {
  if (!Array.isArray(items)) throw fail(400, 'Подаци за линкове нису исправни.');
  if (id === 'hero-buttons') {
    if (items.length !== 2) throw fail(400, 'На врху морају бити два дугмета.');
    return replaceInner(html, id, inner => {
      const ind = (inner.match(/\n([\t ]*)</) || [, '\t\t\t\t\t'])[1], end = (inner.match(/\n([\t ]*)$/) || [, ''])[1];
      return items.map((it, i) => {
        const label = clean(it.label, 60); if (!label) throw fail(400, 'Свако дугме мора да има текст.');
        const href = checkHref(it.href);
        return nl + ind + `<a class="btn ${i ? 'btn--secondary' : 'btn--primary'}" ${attrs(href)}>${escText(label)}</a>`;
      }).join('') + nl + end;
    });
  }
  if (id === 'quick') {
    if (!items.length || items.length > 9) throw fail(400, 'Плочица мора бити између 1 и 9.');
    return replaceInner(html, id, inner => {
      const ind = (inner.match(/\n([\t ]*)<li/) || [, '\t\t\t\t\t'])[1], end = (inner.match(/\n([\t ]*)$/) || [, '\t\t\t'])[1];
      return items.map(it => {
        const label = clean(it.label, 60); if (!label) throw fail(400, 'Свака плочица мора да има наслов.');
        const desc = clean(it.desc, 120), href = checkHref(it.href);
        const look = LOOKS[it.look] ? it.look : 'raspored';
        return nl + ind + `<li data-look="${look}">` + nl + ind + '\t' + `<a ${attrs(href)}>` + nl + ind + '\t\t' +
          `<span class="quick__banner"><span class="quick__label">${escText(label)}</span></span>` + nl + ind + '\t\t' +
          `<span class="quick__body"><span class="quick__desc">${escText(desc)}${isExternal(href) ? '<span class="sr-only"> (отвара се у новом прозору)</span>' : ''}</span><span class="quick__icon">${LOOKS[look]}</span><span class="quick__arrow" aria-hidden="true">${ARROW}</span></span>` +
          nl + ind + '\t' + '</a>' + nl + ind + '</li>';
      }).join('') + nl + end;
    });
  }
  if (id === 'footer-links') {
    if (items.length > 12) throw fail(400, 'Највише 12 линкова у подножју.');
    return replaceInner(html, id, () => items.map((it, i) => {
      const label = clean(it.label, 60); if (!label) throw fail(400, 'Сваки линк мора да има текст.');
      const href = checkHref(it.href);
      return (i ? nl : '') + `<li class="menu-item"><a ${attrs(href)}>${escText(label)}${extNote(href)}</a></li>`;
    }).join('') + nl);
  }
  throw fail(400, 'Непознат део странице.');
}
