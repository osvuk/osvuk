// Admin: editing the site's fixed pages (Настава, Родитељи, Контакт…) and parts of the home page.
// Each page is split into parts (sections under an H2). A part is edited in a simple visual editor
// and saved on its own: every save is one change on the site, live in about a minute.
(function () {
	'use strict';
	var A = window.VKA;
	var $ = function (s, el) { return (el || document).querySelector(s); };
	var $$ = function (s, el) { return [].slice.call((el || document).querySelectorAll(s)); };
	var esc = A.esc, msg = A.msg;

	var PAGES = [
		{ slug: 'pocetna', title: 'Почетна', url: '/', desc: 'Увод, распоред звоњења, контакт, подножје' },
		{ slug: 'nastava', title: 'Настава', url: '/nastava/', desc: 'Распореди часова и звоњења, календар, уџбеници' },
		{ slug: 'roditelji', title: 'Родитељи', url: '/roditelji/', desc: 'Упис, ужина, боравак, отворена врата' },
		{ slug: 'kontakt', title: 'Контакт', url: '/kontakt/', desc: 'Адреса, телефони, е-пошта' },
		{ slug: 'o-skoli', title: 'О школи', url: '/o-skoli/', desc: 'Историјат, колектив, органи школе' },
		{ slug: 'dokumenta', title: 'Документа', url: '/dokumenta/', desc: 'Информатор, планови, правилници' },
		{ slug: 'skolski-zivot', title: 'Школски живот', url: '/skolski-zivot/', desc: 'Дан школе, прваци, матуранти, Erasmus+' }
	];
	var REGIONS = [
		{ id: 'hero-lead', label: 'Уводна реченица на врху', text: true },
		{ id: 'hero-facts', label: 'Адреса, телефон и е-пошта на врху' },
		{ id: 'zvono', label: 'Распоред звоњења' },
		{ id: 'projekti', label: 'Картица „Пројекти“' },
		{ id: 'kontakt-kartica', label: 'Картица „Контакт“' },
		{ id: 'footer-contact', label: 'Подножје: контакти (исто на свим страницама)' },
		{ id: 'footer-address', label: 'Подножје: адреса (исто на свим страницама)', text: true }
	];
	// link groups on the home page: the school changes text and where each link goes by picking from a list
	var LINK_GROUPS = [
		{ id: 'hero-buttons', label: 'Дугмад на врху', hint: 'Два дугмета испод уводне реченице. Прво је наранџасто, друго је оквир.', min: 2, max: 2, after: 'hero-lead' },
		{ id: 'quick', label: 'Плочице „Брзо до информација“', hint: 'Свака плочица има наслов, кратак опис, сличицу и место на које води. Може их бити од 1 до 9.', min: 1, max: 9, desc: true, look: true, after: 'hero-facts' },
		{ id: 'footer-links', label: 'Подножје: брзи линкови (исто на свим страницама)', hint: 'Линкови у подножју сваке странице. Линк на други сајт (нпр. Фејсбук) се отвара у новом прозору.', min: 0, max: 12, after: 'kontakt-kartica' }
	];
	var LOOKS = [
		['raspored', 'Сат (плава)'], ['zvono', 'Звоно (тиркизна)'], ['kalendar', 'Календар (љубичаста)'], ['upis', 'Оловка (наранџаста)'],
		['uzina', 'Јабука (зелена)'], ['dokumenta', 'Документ (индиго)'], ['vest', 'Новине (малина)'], ['kontakt', 'Коверат (црвена)'], ['projekti', 'Звезда (златна)']
	];
	var FULL = 1600, MAX_DOC = 3 * 1024 * 1024;
	var S = { page: null, sha: '', parts: [], lead: null, regions: {}, links: {}, targets: null, linkEdit: null, edit: null, pending: [], busy: false, snapshot: '', sel: null, range: null };
	var V = { pages: $('#view-pages'), page: $('#view-page'), section: $('#view-section') };
	var ed = $('#rte-wrap'), form = $('#section-form');

	// ---------- page list ----------
	$('#page-list').innerHTML = PAGES.map(function (p) {
		return '<li><button type="button" data-page="' + p.slug + '"><strong>' + esc(p.title) + '</strong><small>' + esc(p.desc) + '</small></button></li>';
	}).join('');
	$('#page-list').addEventListener('click', function (e) {
		var b = e.target.closest('[data-page]'); if (b) openPage(b.getAttribute('data-page'));
	});
	A.onPages = function () { A.show('pages'); };

	// ---------- one page ----------
	function pageInfo(slug) { return PAGES.filter(function (p) { return p.slug === slug; })[0]; }
	function openPage(slug, notice) {
		S.page = pageInfo(slug);
		A.show('page');
		$('#page-title').textContent = S.page.title;
		$('#page-open').href = S.page.url;
		msg($('#page-notice'), notice || '');
		$('#part-list').innerHTML = '';
		$('#add-part').hidden = true;
		msg($('#page-error'), '');
		msg($('#page-progress'), 'Учитавам страницу…');
		return A.api('page?slug=' + slug).then(function (r) { load(r); msg($('#page-progress'), ''); })
			.catch(function (x) { msg($('#page-progress'), ''); msg($('#page-error'), x.message); });
	}
	function load(r) {
		S.sha = r.sha;
		var doc = new DOMParser().parseFromString(r.html, 'text/html');
		S.parts = []; S.regions = {}; S.lead = null;
		if (S.page.slug === 'pocetna') {
			REGIONS.forEach(function (g) {
				var el = doc.querySelector('[data-edit="' + g.id + '"]');
				if (el) S.regions[g.id] = { tag: el.tagName.toLowerCase(), cls: el.getAttribute('class') || '', html: el.innerHTML };
			});
			var hp = doc.querySelector('[data-edit="hero-photo"] img');
			S.hero = hp ? { src: hp.getAttribute('src'), alt: hp.getAttribute('alt') || '' } : null;
			S.links = {};
			var text = function (el) { if (!el) return ''; var c = el.cloneNode(true); $$('.sr-only, svg', c).forEach(function (x) { x.remove(); }); return c.textContent.replace(/\s+/g, ' ').trim(); };
			LINK_GROUPS.forEach(function (g) {
				var box = doc.querySelector('[data-edit="' + g.id + '"]');
				if (!box) return;
				if (g.id === 'quick') S.links[g.id] = $$('li', box).map(function (li) {
					var a = $('a', li); return { label: text($('.quick__label', li)), desc: text($('.quick__desc', li)), href: a ? a.getAttribute('href') : '/', look: li.getAttribute('data-look') || 'raspored' };
				});
				else S.links[g.id] = $$('a', box).map(function (a) { return { label: text(a), href: a.getAttribute('href') }; });
			});
		} else {
			var lead = doc.querySelector('.page-head__lead');
			S.lead = lead ? lead.textContent.trim() : null;
			var prose = doc.querySelector('.prose[data-sections]'), cur = { intro: true, title: 'Увод (пре првог наслова)', nodes: [] };
			[].slice.call(prose.childNodes).forEach(function (n) {
				if (n.nodeType === 1 && n.tagName === 'H2' && n.id) { S.parts.push(cur); cur = { id: n.id, title: n.textContent.trim(), nodes: [] }; }
				else cur.nodes.push(n);
			});
			S.parts.push(cur);
			S.parts.forEach(function (p) { p.html = p.nodes.map(function (n) { return n.nodeType === 1 ? n.outerHTML : n.nodeType === 3 ? n.textContent : ''; }).join('').trim(); delete p.nodes; });
			if (S.parts[0].intro && !S.parts[0].html) S.parts.shift();
		}
		renderPage();
	}
	function renderPage() {
		var rows = [];
		if (S.page.slug === 'pocetna') {
			REGIONS.forEach(function (g) {
				if (S.regions[g.id]) rows.push('<li><span><strong>' + esc(g.label) + '</strong><small>' + esc(preview(S.regions[g.id].html)) + '</small></span><span class="a-part-btns"><button class="a-btn" type="button" data-region="' + g.id + '">Измени</button></span></li>');
				if (g.id === 'hero-facts' && S.hero) rows.push('<li><span><strong>Велика слика на врху</strong><small class="a-thumbrow"><img src="' + esc(S.hero.src) + '" alt="">' + esc(S.hero.alt || 'Фотографија') + '</small></span><span class="a-part-btns"><button class="a-btn" type="button" data-hero>Измени</button></span></li>');
				LINK_GROUPS.forEach(function (l) {
					if (l.after !== g.id || !S.links[l.id]) return;
					var sum = S.links[l.id].map(function (x) { return x.label; }).join(' · ') || '(нема линкова)';
					rows.push('<li><span><strong>' + esc(l.label) + '</strong><small>' + esc(sum) + '</small></span><span class="a-part-btns"><button class="a-btn" type="button" data-links="' + l.id + '">Измени</button></span></li>');
				});
			});
		} else {
			if (S.lead !== null) rows.push('<li><span><strong>Реченица испод наслова</strong><small>' + esc(S.lead) + '</small></span><span class="a-part-btns"><button class="a-btn" type="button" data-lead>Измени</button></span></li>');
			var n = S.parts.filter(function (p) { return !p.intro; }).length, k = 0;
			S.parts.forEach(function (p, i) {
				var movable = !p.intro;
				if (movable) k++;
				rows.push('<li><span><strong>' + esc(p.title) + '</strong><small>' + esc(preview(p.html)) + '</small></span><span class="a-part-btns">' +
					'<button class="a-btn" type="button" data-part="' + i + '">Измени</button>' +
					(movable ? '<button class="a-icon" type="button" data-up="' + i + '" aria-label="Помери горе"' + (k === 1 ? ' disabled' : '') + '>↑</button>' +
						'<button class="a-icon" type="button" data-down="' + i + '" aria-label="Помери доле"' + (k === n ? ' disabled' : '') + '>↓</button>' +
						'<button class="a-icon a-icon--danger" type="button" data-del-part="' + i + '" aria-label="Обриши део">×</button>' : '') +
					'</span></li>');
			});
		}
		$('#part-list').innerHTML = rows.join('');
		$('#add-part').hidden = S.page.slug === 'pocetna';
	}
	function preview(html) {
		var d = document.createElement('div'); d.innerHTML = html.replace(/<\/(td|th|li|p|summary|h3|h4)>/gi, ' </$1>');
		$$('script,style,svg,button', d).forEach(function (x) { x.remove(); });
		var t = d.textContent.replace(/\s+/g, ' ').trim();
		return t.length > 110 ? t.slice(0, 110) + '…' : t || '(слике / документи)';
	}

	$('#part-list').addEventListener('click', function (e) {
		var b = e.target.closest('button'); if (!b || S.busy) return;
		if (b.hasAttribute('data-part')) editPart(+b.getAttribute('data-part'));
		else if (b.hasAttribute('data-region')) editRegion(b.getAttribute('data-region'));
		else if (b.hasAttribute('data-links')) openLinks(b.getAttribute('data-links'));
		else if (b.hasAttribute('data-lead')) editLead();
		else if (b.hasAttribute('data-hero')) openHero();
		else if (b.hasAttribute('data-up') || b.hasAttribute('data-down')) move(+(b.getAttribute('data-up') || b.getAttribute('data-down')), b.hasAttribute('data-up') ? -1 : 1);
		else if (b.hasAttribute('data-del-part')) {
			var i = +b.getAttribute('data-del-part'), p = S.parts[i];
			A.confirmAsk('Да ли сигурно желите да обришете део „' + p.title + '“ са странице ' + S.page.title + '? Обрисаће се и његов текст и линкови ка документима.', 'Да, обриши', function () {
				var parts = S.parts.slice(); parts.splice(i, 1);
				savePage({ sections: sectionsPayload(parts) }, 'Део је обрисан.');
			});
		}
	});
	function move(i, dir) {
		var parts = S.parts.slice(), j = i + dir;
		if (!parts[j] || parts[j].intro) return;
		var t = parts[i]; parts[i] = parts[j]; parts[j] = t;
		savePage({ sections: sectionsPayload(parts) }, 'Редослед је сачуван.');
	}
	function sectionsPayload(parts, edited) {
		return parts.map(function (p) {
			var o = p.intro ? { intro: true } : { id: p.id, title: p.title };
			if (edited && edited.part === p) { o.title = edited.title; o.html = edited.html; }
			return o;
		}).filter(function (o) { return !o.intro || o.html !== undefined; });
	}
	$('#add-part').addEventListener('click', function () { if (!S.busy) editPart(-1); });
	$('#page-back').addEventListener('click', function () { if (!S.busy) A.show('pages'); });

	function savePage(body, notice) {
		S.busy = true;
		msg($('#page-error'), ''); msg($('#page-progress'), 'Чувам…');
		body.slug = S.page.slug; body.sha = S.sha; body.files = body.files || [];
		return A.api('page', body).then(function (r) {
			S.busy = false; msg($('#page-progress'), '');
			load(r);
			A.show('page');
			msg($('#page-notice'), (notice || 'Сачувано.') + ' На сајту ће бити за око минут.');
			return r;
		}).catch(function (x) { S.busy = false; msg($('#page-progress'), ''); throw x; });
	}

	// ---------- link groups (top buttons, quick tiles, footer links) ----------
	// Where a link goes is picked from a list of pages and their parts, so nobody has to type addresses.
	var lform = $('#links-form'), OTHER = '__other';
	function loadTargets() {
		var list = [{ group: 'Странице', items: [['/', 'Почетна'], ['/vesti/', 'Све вести'], ['/category/vesti/', 'Вести и обавештења'], ['/category/dogadjanja/', 'Догађаји']] }];
		var pages = PAGES.filter(function (p) { return p.slug !== 'pocetna'; });
		return Promise.all(pages.map(function (p) {
			return A.api('page?slug=' + p.slug).then(function (r) {
				var doc = new DOMParser().parseFromString(r.html, 'text/html');
				var items = [[p.url, p.title + ' (почетак странице)']];
				$$('.prose[data-sections] > h2[id]', doc).forEach(function (h) { items.push([p.url + '#' + h.id, p.title + ' → ' + h.textContent.trim()]); });
				return { group: p.title, items: items };
			}).catch(function () { return { group: p.title, items: [[p.url, p.title]] }; });
		})).then(function (groups) { S.targets = list.concat(groups); return S.targets; });
	}
	// same rule as the build (build.mjs, "links heal themselves"): the part whose title matches the link text
	function matchPart(page, label) {
		var GENERIC = ['распо', 'школс', 'школа', 'прво', 'први'];
		var stems = function (t) { return t.toLowerCase().split(/[^0-9a-zа-шђјљњћџčćšžđ]+/i).filter(function (w) { return w.length > 2; }).map(function (w) { return w.slice(0, 5); }); };
		var want = stems(label).filter(function (w) { return GENERIC.indexOf(w) < 0; });
		var total = want.reduce(function (t, w, i) { return t + (i ? 1 : 2); }, 0), best = null, bestScore = 0, tie = false;
		S.targets.forEach(function (g) { g.items.forEach(function (it) {
			if (it[0].split('#')[0] !== page || it[0].indexOf('#') < 0) return;
			var have = stems(it[1].split(' → ')[1] || '');
			var hit = want.reduce(function (t, w, i) { return t + (have.indexOf(w) >= 0 ? (i ? 1 : 2) : 0); }, 0), sc = total ? hit / total : 0;
			if (hit && sc > bestScore) { best = it; bestScore = sc; tie = false; } else if (hit && sc === bestScore) tie = true;
		}); });
		return best && bestScore >= 0.5 && !tie ? best : null;
	}
	function known(href) { return S.targets.some(function (g) { return g.items.some(function (i) { return i[0] === href; }); }); }
	function targetSelect(href) {
		var html = S.targets.map(function (g) {
			return '<optgroup label="' + esc(g.group) + '">' + g.items.map(function (i) { return '<option value="' + esc(i[0]) + '"' + (i[0] === href ? ' selected' : '') + '>' + esc(i[1]) + '</option>'; }).join('') + '</optgroup>';
		}).join('');
		return html + '<option value="' + OTHER + '"' + (known(href) ? '' : ' selected') + '>Други сајт или адреса (нпр. Фејсбук)…</option>';
	}
	function openLinks(id) {
		var g = LINK_GROUPS.filter(function (x) { return x.id === id; })[0];
		S.linkEdit = { g: g, items: S.links[id].map(function (x) { return Object.assign({}, x); }) };
		A.show('links');
		$('#links-h1').textContent = g.label;
		$('#links-hint').textContent = g.hint;
		msg($('.a-error', lform)); msg($('.a-progress', lform), 'Учитавам списак страница…');
		$('#links-list').innerHTML = ''; $('#links-add').hidden = true;
		loadTargets().then(function () {
			msg($('.a-progress', lform));
			// a link to a part that no longer exists points to the top of its page
			S.linkEdit.items.forEach(function (it) {
				if (known(it.href) || !/^\//.test(it.href)) return;
				var page = it.href.split('#')[0];
				if (!known(page)) return;
				var m = matchPart(page, it.label);
				it.href = m ? m[0] : page;
				it.note = 'Део на који је овај линк водио више не постоји' + (m ? ', па сада води на „' + m[1].split(' → ')[1] + '“.' : ', па сада води на почетак странице.') + ' Проверите да ли је то у реду.';
			});
			renderLinks();
			S.linkEdit.snapshot = JSON.stringify(readLinks(true));
		});
	}
	function renderLinks() {
		var g = S.linkEdit.g, items = S.linkEdit.items, n = items.length;
		$('#links-list').innerHTML = items.map(function (it, i) {
			var other = !known(it.href);
			return '<li class="a-linkrow" data-i="' + i + '">' +
				'<div class="a-linkrow__head"><strong>' + (g.id === 'hero-buttons' ? (i ? 'Друго дугме' : 'Прво дугме') : g.id === 'quick' ? 'Плочица ' + (i + 1) : 'Линк ' + (i + 1)) + '</strong>' +
				(g.min === g.max ? '' : '<span class="a-part-btns">' +
					'<button class="a-icon" type="button" data-lup="' + i + '" aria-label="Помери горе"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
					'<button class="a-icon" type="button" data-ldown="' + i + '" aria-label="Помери доле"' + (i === n - 1 ? ' disabled' : '') + '>↓</button>' +
					'<button class="a-icon a-icon--danger" type="button" data-ldel="' + i + '" aria-label="Обриши"' + (n <= g.min ? ' disabled' : '') + '>×</button></span>') + '</div>' +
				'<label>' + (g.id === 'quick' ? 'Наслов' : 'Текст') + '<input name="label" maxlength="60" value="' + esc(it.label) + '"></label>' +
				(g.desc ? '<label>Кратак опис<input name="desc" maxlength="120" value="' + esc(it.desc || '') + '"></label>' : '') +
				'<label>Води на<select name="target">' + targetSelect(it.href) + '</select></label>' +
				'<label class="a-other"' + (other ? '' : ' hidden') + '>Адреса (почиње са https://)<input name="url" inputmode="url" placeholder="https://www.facebook.com/…" value="' + (other ? esc(it.href) : '') + '"></label>' +
				(it.note ? '<p class="a-hint a-warn">' + esc(it.note) + '</p>' : '') +
				(g.look ? '<label>Сличица и боја<select name="look">' + LOOKS.map(function (l) { return '<option value="' + l[0] + '"' + (l[0] === it.look ? ' selected' : '') + '>' + l[1] + '</option>'; }).join('') + '</select></label>' : '') +
				'</li>';
		}).join('');
		$('#links-add').hidden = n >= g.max;
		$('#links-add').textContent = g.id === 'quick' ? '+ Нова плочица' : '+ Нови линк';
	}
	function readLinks(raw) {
		return $$('.a-linkrow', lform).map(function (li) {
			var t = $('[name=target]', li).value, o = { label: $('[name=label]', li).value.trim(), href: t === OTHER ? $('[name=url]', li).value.trim() : t };
			if ($('[name=desc]', li)) o.desc = $('[name=desc]', li).value.trim();
			if ($('[name=look]', li)) o.look = $('[name=look]', li).value;
			if (!raw && o.href && t === OTHER && !/^(https?:|mailto:|tel:|\/)/i.test(o.href)) o.href = 'https://' + o.href;
			return o;
		});
	}
	function syncLinks() { S.linkEdit.items = readLinks(true).map(function (o, i) { o.note = S.linkEdit.items[i] && S.linkEdit.items[i].note; return o; }); }
	A.dirtyChecks.push(function () { return !$('#view-links').hidden && S.linkEdit && S.linkEdit.snapshot && JSON.stringify(readLinks(true)) !== S.linkEdit.snapshot; });
	lform.addEventListener('change', function (e) {
		if (e.target.name !== 'target') return;
		var li = e.target.closest('.a-linkrow'), box = $('.a-other', li);
		box.hidden = e.target.value !== OTHER;
		if (!box.hidden) $('[name=url]', li).focus();
	});
	lform.addEventListener('click', function (e) {
		var b = e.target.closest('button'); if (!b || S.busy) return;
		var i;
		if (b.hasAttribute('data-lup') || b.hasAttribute('data-ldown')) {
			syncLinks(); i = +(b.getAttribute('data-lup') || b.getAttribute('data-ldown'));
			var j = i + (b.hasAttribute('data-lup') ? -1 : 1), it = S.linkEdit.items;
			if (!it[j]) return; var t = it[i]; it[i] = it[j]; it[j] = t; renderLinks();
		} else if (b.hasAttribute('data-ldel')) {
			syncLinks(); S.linkEdit.items.splice(+b.getAttribute('data-ldel'), 1); renderLinks();
		}
	});
	$('#links-add').addEventListener('click', function () {
		syncLinks();
		S.linkEdit.items.push({ label: '', desc: '', href: '/', look: LOOKS[S.linkEdit.items.length % LOOKS.length][0] });
		renderLinks();
		var rows = $$('.a-linkrow', lform); $('[name=label]', rows[rows.length - 1]).focus();
	});
	function leaveLinks() {
		if (S.busy) return;
		if (S.linkEdit.snapshot && JSON.stringify(readLinks(true)) !== S.linkEdit.snapshot && !window.confirm('Измене нису сачуване. Да ли желите да изађете?')) return;
		A.show('page');
	}
	$('#links-back').addEventListener('click', leaveLinks);
	$('#links-cancel').addEventListener('click', leaveLinks);
	lform.addEventListener('submit', function (e) {
		e.preventDefault();
		if (S.busy || !S.targets) return;
		var err = $('.a-error', lform); msg(err);
		var items = readLinks(), rows = $$('.a-linkrow', lform);
		for (var i = 0; i < items.length; i++) {
			if (!items[i].label) { msg(err, 'Упишите текст за ' + (i + 1) + '. ставку.'); $('[name=label]', rows[i]).focus(); return; }
			if (!/^(https?:\/\/[^\s]+\.[^\s]+|mailto:\S+|tel:\S+|\/\S*)$/i.test(items[i].href)) { msg(err, 'Адреса у ' + (i + 1) + '. ставци није исправна. Пример: https://www.facebook.com/…'); $('[name=url]', rows[i]).focus(); return; }
		}
		var body = { links: {} }; body.links[S.linkEdit.g.id] = items;
		S.busy = true; $$('button, input, select', lform).forEach(function (el) { el.disabled = true; }); msg($('.a-progress', lform), 'Чувам…');
		var done = function () { S.busy = false; $$('button, input, select', lform).forEach(function (el) { el.disabled = false; }); msg($('.a-progress', lform)); };
		savePage(body, 'Линкови су сачувани.').then(done).catch(function (x) {
			done(); A.show('links');
			if (/међувремену/.test(x.message)) {
				A.api('page?slug=' + S.page.slug).then(function (r) { var keep = readLinks(true); load(r); A.show('links'); S.linkEdit.items = keep; renderLinks(); msg(err, 'Неко је у међувремену мењао почетну страницу. Учитао сам најновију верзију; ваше измене су и даље ту. Кликните „Сачувај“ поново.'); });
			} else msg(err, x.message);
		});
	});

	// ---------- big photo at the top of the home page ----------
	// The school only picks a photo (and says what is on it); size, crop and markup are done here and on the server.
	var hform = $('#hero-form'), HERO_BIG = 2400, HERO_SMALL = 1200;
	function openHero() {
		S.heroEdit = { src: S.hero.src, alt: S.hero.alt, up: null };
		A.show('hero');
		$('#hero-img').src = S.hero.src; hform.alt.value = S.hero.alt;
		msg($('#hero-warn')); msg($('.a-error', hform)); msg($('.a-progress', hform));
		S.heroEdit.snapshot = heroState();
	}
	function heroState() { return JSON.stringify([S.heroEdit.up ? S.heroEdit.up.big : S.heroEdit.src, hform.alt.value.trim()]); }
	function heroBusy(on, text) { S.busy = on; $$('button, input', hform).forEach(function (el) { el.disabled = on; }); msg($('.a-progress', hform), on ? text : ''); }
	A.dirtyChecks.push(function () { return !$('#view-hero').hidden && S.heroEdit && heroState() !== S.heroEdit.snapshot; });
	function leaveHero() {
		if (S.busy) return;
		if (heroState() !== S.heroEdit.snapshot && !window.confirm('Измене нису сачуване. Да ли желите да изађете?')) return;
		A.show('page');
	}
	$('#hero-back').addEventListener('click', leaveHero);
	$('#hero-cancel').addEventListener('click', leaveHero);
	$('#hero-pick').addEventListener('click', function () {
		if (S.busy) return;
		pickFile('image/*', function (file) {
			var err = $('.a-error', hform); msg(err); msg($('#hero-warn'));
			heroBusy(true, 'Припремам слику…');
			A.loadImage(file).then(function (src) {
				if (Math.max(src.width, src.height) < 1000) throw new Error('Ова слика је премала (' + src.width + ' × ' + src.height + ' пиксела) и била би мутна. Изаберите већу фотографију, најмање 1200 пиксела ширине.');
				var portrait = src.height > src.width;
				return Promise.all([A.resized(src, HERO_BIG), A.resized(src, HERO_SMALL)]).then(function (r) {
					var base = uploadPath('naslovna-' + file.name.replace(/\.[^.]+$/, ''), 'jpg'), small = base.replace(/\.jpg$/, '-1200.jpg');
					msg($('.a-progress', hform), 'Шаљем слику…');
					var up = function (blob) { return A.toBase64(blob).then(function (data) { return A.api('upload', { data: data }); }); };
					return Promise.all([up(r[0].blob), up(r[1].blob)]).then(function (s2) {
						S.heroEdit.up = { big: base, small: small, width: r[0].width, height: r[0].height, files: [{ path: 'site' + base, sha: s2[0].sha }, { path: 'site' + small, sha: s2[1].sha }] };
						$('#hero-img').src = URL.createObjectURL(r[1].blob);
						if (portrait) msg($('#hero-warn'), 'Ова фотографија је усправна, па ће на сајту остати само њена средина (као на прегледу). Положена фотографија изгледа боље.');
						if (hform.alt.value.trim() === S.hero.alt) { hform.alt.value = ''; hform.alt.focus(); }
					});
				});
			}).then(function () { heroBusy(false); }).catch(function (x) { heroBusy(false); msg(err, x.message); });
		});
	});
	hform.addEventListener('submit', function (e) {
		e.preventDefault();
		if (S.busy) return;
		var err = $('.a-error', hform), h = S.heroEdit, alt = hform.alt.value.trim();
		msg(err);
		if (!alt) { msg(err, 'Укратко напишите шта је на слици (нпр. „Ученици у школском дворишту“).'); hform.alt.focus(); return; }
		var body = { hero: h.up ? { src: h.up.big, small: h.up.small, width: h.up.width, height: h.up.height, alt: alt } : { alt: alt }, files: h.up ? h.up.files : [] };
		heroBusy(true, 'Чувам…');
		savePage(body, 'Слика је сачувана.').then(function () { heroBusy(false); }).catch(function (x) {
			heroBusy(false); A.show('hero');
			if (!/међувремену/.test(x.message)) { msg(err, x.message); return; }
			A.api('page?slug=' + S.page.slug).then(function (r) { var keep = S.heroEdit; load(r); A.show('hero'); S.heroEdit = keep; msg(err, 'Неко је у међувремену мењао почетну страницу. Учитао сам најновију верзију; ваша слика је и даље ту. Кликните „Сачувај“ поново.'); });
		});
	});

	// ---------- editor view ----------
	function openEditor(opts) {
		S.edit = opts; S.pending = []; S.sel = null; S.range = null;
		A.show('section');
		$('#section-h1').textContent = opts.heading;
		$('#section-title-row').hidden = !opts.hasTitle;
		form.title.value = opts.title || '';
		var textMode = !!opts.text;
		$('#rte-tools').hidden = textMode; ed.hidden = textMode; $('#plain-row').hidden = !textMode;
		// home regions: text only (bold, italic, link); nothing can be added there
		var fixed = opts.kind === 'region';
		$$('#rte-tools [data-cmd]').forEach(function (b) { b.hidden = fixed && !/^(bold|italic|link)$/.test(b.getAttribute('data-cmd')); });
		$('#rte-hint').textContent = fixed ? 'Овде може да се мења само текст. Слике и документи се додају у вестима.' : 'Додирните текст да га мењате. Додирните слику или документ да бисте их заменили, померили или обрисали.';
		$('#rte-ctx').hidden = true;
		msg($('.a-error', form)); msg($('.a-progress', form));
		if (textMode) { form.plain.value = opts.value || ''; }
		else {
			ed.innerHTML = '';
			var box = document.createElement(opts.tag || 'div');
			box.className = (opts.cls || 'prose') + ' a-rte';
			box.id = 'rte';
			box.setAttribute('contenteditable', 'true');
			box.innerHTML = opts.html || '<p class="wp-block-paragraph"><br></p>';
			ed.appendChild(box);
			prepare(box);
		}
		S.snapshot = current();
		if (opts.hasTitle && !opts.title) form.title.focus();
	}
	function rte() { return $('#rte'); }
	function current() { return S.edit && S.edit.text ? form.plain.value : JSON.stringify([form.title.value, rte() ? serialize(rte()) : '']); }
	A.dirtyChecks.push(function () { return !V.section.hidden && S.edit && current() !== S.snapshot; });

	function editPart(i) {
		var p = i >= 0 ? S.parts[i] : null;
		openEditor({ kind: 'part', part: p, heading: p ? (p.intro ? 'Увод странице' : 'Измена дела') : 'Нови део странице', hasTitle: !p || !p.intro, title: p ? (p.intro ? '' : p.title) : '', html: p ? p.html : '' });
	}
	function editRegion(id) {
		var g = REGIONS.filter(function (x) { return x.id === id; })[0], r = S.regions[id];
		if (g.text) {
			var d = document.createElement('div'); d.innerHTML = r.html.replace(/<br\s*\/?>/gi, '\n');
			openEditor({ kind: 'region', id: id, heading: g.label, text: true, value: d.textContent.trim() });
		} else openEditor({ kind: 'region', id: id, heading: g.label, tag: r.tag, cls: r.cls, html: r.html });
	}
	function editLead() { openEditor({ kind: 'lead', heading: 'Реченица испод наслова', text: true, value: S.lead }); }

	$('#section-cancel').addEventListener('click', leave);
	$('#section-back').addEventListener('click', leave);
	function leave() {
		if (S.busy) return;
		if (current() !== S.snapshot && !window.confirm('Измене нису сачуване. Да ли желите да изађете?')) return;
		A.show('page');
	}

	form.addEventListener('submit', function (e) {
		e.preventDefault();
		if (S.busy) return;
		var err = $('.a-error', form); msg(err);
		var o = S.edit, body = { files: S.pending.map(function (f) { return { path: f.path, sha: f.sha }; }) };
		if (o.kind === 'lead') body.lead = form.plain.value.trim();
		else if (o.kind === 'region') {
			body.regions = {};
			body.regions[o.id] = o.text ? esc(form.plain.value.trim()).replace(/\n/g, '<br>') : serialize(rte());
		} else {
			var title = form.title.value.trim();
			if (o.hasTitle && !title) { msg(err, 'Унесите наслов дела.'); form.title.focus(); return; }
			var html = serialize(rte());
			if (o.part) body.sections = sectionsPayload(S.parts, { part: o.part, title: title || o.part.title, html: html });
			else {
				var parts = sectionsPayload(S.parts);
				parts.push({ id: uniqueId(A.slugify(title)), title: title, html: html });
				body.sections = parts;
			}
		}
		setBusy(true, 'Чувам…');
		savePage(body, 'Сачувано.').then(function () { setBusy(false); S.snapshot = current(); })
			.catch(function (x) {
				setBusy(false); A.show('section');
				if (!/међувремену/.test(x.message)) { msg(err, x.message); return; }
				// someone saved this page meanwhile: take the fresh version, keep what is in the editor
				A.api('page?slug=' + S.page.slug).then(function (r) {
					var old = o.part;
					load(r); A.show('section');
					if (old) o.part = S.parts.filter(function (p) { return old.intro ? p.intro : p.id === old.id; })[0] || null;
					msg(err, 'Неко је у међувремену мењао ову страницу. Учитао сам најновију верзију; ваше измене у овом делу су и даље ту. Кликните „Сачувај“ поново.');
				}).catch(function (y) { msg(err, y.message); });
			});
	});
	function uniqueId(base) {
		var taken = {}; S.parts.forEach(function (p) { if (p.id) taken[p.id] = 1; });
		base = (base || 'deo').slice(0, 50).replace(/-+$/, '') || 'deo';
		var s = base, n = 2; while (taken[s]) s = base + '-' + n++;
		return s;
	}
	function setBusy(on, text) {
		S.busy = on;
		$$('button, input, textarea', form).forEach(function (el) { el.disabled = on; });
		if (rte()) rte().setAttribute('contenteditable', on ? 'false' : 'true');
		msg($('.a-progress', form), on ? text : '');
	}

	// ---------- visual editor ----------
	var LOCKED = 'figure.wp-block-image, figure.wp-block-gallery, div.wp-block-file, .wp-lightbox-container, h2.card__title';
	function prepare(box) {
		try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (x) { }
		$$('details', box).forEach(function (d) { d.open = true; });
		$$(LOCKED, box).forEach(function (el) { el.setAttribute('contenteditable', 'false'); });
		$$('a', box).forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); }); });
	}
	function isLocked(el) { return el && el.closest && el.closest(LOCKED); }

	// keep summaries from folding the content while typing
	ed.addEventListener('click', function (e) {
		if (e.target.closest('summary')) e.preventDefault();
		if (e.target.closest('a')) e.preventDefault();
		var block = e.target.closest('figure.wp-block-image, figure.wp-block-gallery, div.wp-block-file');
		select(block && rte().contains(block) ? block : null);
		updateCtx();
	});
	ed.addEventListener('keydown', function (e) {
		if ((e.key === ' ' || e.key === 'Enter') && caretIn('summary')) {
			e.preventDefault();
			if (e.key === ' ') document.execCommand('insertText', false, ' ');
		}
	});
	ed.addEventListener('drop', function (e) { if (S.edit && S.edit.kind === 'region') e.preventDefault(); });
	ed.addEventListener('paste', function (e) {
		var t = (e.clipboardData || window.clipboardData).getData('text/plain');
		e.preventDefault();
		var lines = t.replace(/\r/g, '').split(/\n{2,}/);
		if (lines.length < 2) { document.execCommand('insertText', false, t); return; }
		document.execCommand('insertHTML', false, lines.map(function (l) { return '<p class="wp-block-paragraph">' + esc(l).replace(/\n/g, '<br>') + '</p>'; }).join(''));
	});
	document.addEventListener('selectionchange', function () {
		if (V.section.hidden || !rte()) return;
		var r = range(); if (r) S.range = r;
		updateCtx();
	});
	function range() {
		var s = window.getSelection();
		if (!s.rangeCount) return null;
		var r = s.getRangeAt(0);
		return rte() && rte().contains(r.commonAncestorContainer) ? r : null;
	}
	function caretNode() {
		var r = range() || S.range; if (!r) return null;
		var n = r.startContainer; return n.nodeType === 1 ? n : n.parentNode;
	}
	function caretIn(sel) { var n = caretNode(); return n && n.closest(sel) && rte().contains(n.closest(sel)) ? n.closest(sel) : null; }
	function restore() {
		rte().focus();
		if (S.range && rte().contains(S.range.commonAncestorContainer)) { var s = window.getSelection(); s.removeAllRanges(); s.addRange(S.range); }
	}
	function select(block) {
		if (S.sel) S.sel.classList.remove('a-sel');
		S.sel = block; if (block) block.classList.add('a-sel');
	}

	// context bar: what can be done where the cursor is
	function updateCtx() {
		var bar = $('#rte-ctx'), html = [];
		if (S.sel) {
			if (S.sel.matches('div.wp-block-file')) {
				var a = S.sel.querySelector('a');
				html.push('<span class="a-ctx-l">Документ: ' + esc(a ? a.textContent : '') + '</span>',
					btn('rename-file', 'Преименуј'), btn('replace-file', 'Замени фајл'));
			} else if (S.sel.matches('figure.wp-block-gallery')) html.push('<span class="a-ctx-l">Галерија слика</span>');
			else html.push('<span class="a-ctx-l">Слика</span>', btn('replace-img', 'Замени слику'));
			html.push(btn('block-up', '↑'), btn('block-down', '↓'), btn('block-del', 'Обриши', true));
		} else {
			var a2 = caretIn('a');
			if (a2) html.push('<span class="a-ctx-l">Линк: ' + esc(a2.getAttribute('href') || '') + '</span>', btn('link-edit', 'Промени адресу'), btn('link-file', 'Повежи са фајлом'), btn('link-remove', 'Уклони линк'));
			if (caretIn('td, th')) html.push('<span class="a-ctx-l">Табела</span>', btn('row-add', '+ Ред испод'), btn('row-del', '− Обриши ред'));
			if (caretIn('details')) html.push('<span class="a-ctx-l">Падајући део</span>', btn('details-del', 'Обриши падајући део', true));
		}
		bar.innerHTML = html.join('');
		bar.hidden = !html.length;
	}
	function btn(cmd, label, danger) { return '<button type="button" class="a-tool' + (danger ? ' a-tool--danger' : '') + '" data-cmd="' + cmd + '">' + label + '</button>'; }

	// toolbar + context buttons keep the text selection
	[$('#rte-tools'), $('#rte-ctx')].forEach(function (bar) {
		bar.addEventListener('mousedown', function (e) { if (e.target.closest('button')) e.preventDefault(); });
		bar.addEventListener('click', function (e) {
			var b = e.target.closest('[data-cmd]'); if (!b || S.busy) return;
			run(b.getAttribute('data-cmd'));
		});
	});

	function topBlock(n) {
		// the block (paragraph, table, list…) that holds n, directly inside the editor or a <details>
		while (n && n.parentNode && n.parentNode !== rte() && !(n.parentNode.tagName === 'DETAILS' && n.tagName !== 'SUMMARY')) n = n.parentNode;
		return n && n.parentNode ? n : null;
	}
	function insertBlock(el) {
		var at = S.sel || topBlock(caretNode());
		if (at && rte().contains(at)) at.parentNode.insertBefore(el, at.nextSibling);
		else rte().appendChild(el);
		if (!el.nextSibling) { var p = document.createElement('p'); p.className = 'wp-block-paragraph'; p.innerHTML = '<br>'; el.parentNode.appendChild(p); }
		return el;
	}

	function run(cmd) {
		var r = range();
		switch (cmd) {
			case 'bold': case 'italic': restore(); document.execCommand(cmd); break;
			case 'h3': restore(); document.execCommand('formatBlock', false, caretIn('h3') ? 'p' : 'h3'); break;
			case 'ul': restore(); document.execCommand('insertUnorderedList'); break;
			case 'ol': restore(); document.execCommand('insertOrderedList'); break;
			case 'link': {
				restore();
				var sel = window.getSelection(), text = sel.toString();
				var url = window.prompt('Адреса линка (нпр. https://… или е-пошта):', 'https://');
				if (!url || url === 'https://') break;
				url = normUrl(url);
				if (text) document.execCommand('createLink', false, url);
				else {
					var label = window.prompt('Текст линка:', url.replace(/^mailto:|^tel:/, ''));
					if (label) document.execCommand('insertHTML', false, '<a href="' + esc(url) + '">' + esc(label) + '</a>');
				}
				break;
			}
			case 'details': {
				var d = document.createElement('details');
				d.className = 'wp-block-details is-layout-flow wp-block-details-is-layout-flow'; d.open = true;
				d.innerHTML = '<summary>Наслов падајућег дела</summary><p class="wp-block-paragraph">Текст…</p>';
				insertBlock(d); selectText(d.querySelector('summary'));
				break;
			}
			case 'add-doc': pickFile('.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx', function (f) { uploadDoc(f, function (path, title) {
				var div = document.createElement('div'); div.className = 'wp-block-file'; div.setAttribute('contenteditable', 'false');
				div.innerHTML = '<a href="' + esc(path) + '">' + esc(title) + '</a><a href="' + esc(path) + '" class="wp-block-file__button wp-element-button" download>Преузми</a>';
				insertBlock(div); select(div); updateCtx();
			}); }); break;
			case 'add-img': pickFile('image/*', function (f) { uploadImage(f, function (fig) { insertBlock(fig); select(fig); updateCtx(); }); }); break;
			case 'rename-file': {
				var a = S.sel.querySelector('a'), t = window.prompt('Назив документа:', a.textContent);
				if (t && t.trim()) a.textContent = t.trim();
				updateCtx(); break;
			}
			case 'replace-file': {
				var blk = S.sel;
				pickFile('.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx', function (f) { uploadDoc(f, function (path, title) {
					$$('a', blk).forEach(function (x) { x.setAttribute('href', path); });
					var first = blk.querySelector('a'); if (first) first.textContent = title;
					var next = blk.nextElementSibling;
					if (next && next.classList.contains('doc-read') && window.confirm('Испод документа је линк „Прочитај на сајту“ ка старој верзији. Да га уклоним?')) next.remove();
					updateCtx();
				}, blk.querySelector('a').textContent.replace(/\s*\((PDF|DOCX?|XLSX?)\)\s*$/i, '')); }); break;
			}
			case 'replace-img': {
				var old = S.sel;
				pickFile('image/*', function (f) { uploadImage(f, function (fig) { old.parentNode.replaceChild(fig, old); select(fig); updateCtx(); }); }); break;
			}
			case 'block-up': case 'block-down': {
				var b = S.sel, sib = cmd === 'block-up' ? prevEl(b) : nextEl(b);
				if (sib) { if (cmd === 'block-up') b.parentNode.insertBefore(b, sib); else b.parentNode.insertBefore(b, sib.nextSibling); b.scrollIntoView({ block: 'nearest' }); }
				break;
			}
			case 'block-del': { var x = S.sel; select(null); x.remove(); updateCtx(); break; }
			case 'link-edit': {
				var la = caretIn('a'), u = window.prompt('Нова адреса линка:', la.getAttribute('href'));
				if (u) la.setAttribute('href', normUrl(u));
				updateCtx(); break;
			}
			case 'link-file': {
				var lb = caretIn('a');
				pickFile('.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,image/*', function (f) { uploadDoc(f, function (path) { lb.setAttribute('href', path); updateCtx(); }, lb.textContent, true); }); break;
			}
			case 'link-remove': { var lc = caretIn('a'); selectNode(lc); document.execCommand('unlink'); updateCtx(); break; }
			case 'row-add': {
				var tr = caretIn('td, th').closest('tr'), copy = tr.cloneNode(true);
				$$('td, th', copy).forEach(function (c) { c.innerHTML = '<br>'; });
				tr.parentNode.insertBefore(copy, tr.nextSibling);
				selectText(copy.querySelector('td, th')); break;
			}
			case 'row-del': {
				var tr2 = caretIn('td, th').closest('tr');
				if (tr2.parentNode.rows.length < 2 && tr2.closest('table').rows.length < 2) break;
				tr2.remove(); updateCtx(); break;
			}
			case 'details-del': {
				var dd = caretIn('details');
				if (window.confirm('Обрисати цео падајући део „' + dd.querySelector('summary').textContent.trim() + '“?')) dd.remove();
				updateCtx(); break;
			}
		}
		void r;
	}
	function prevEl(n) { n = n.previousSibling; while (n && n.nodeType !== 1) n = n.previousSibling; return n; }
	function nextEl(n) { n = n.nextSibling; while (n && n.nodeType !== 1) n = n.nextSibling; return n; }
	function selectText(el) { if (!el) return; var r = document.createRange(); r.selectNodeContents(el); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); rte().focus(); }
	function selectNode(el) { var r = document.createRange(); r.selectNode(el); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); }
	function normUrl(u) {
		u = u.trim();
		if (/^[^\s@\/]+@[^\s@\/]+\.[a-z]{2,}$/i.test(u)) return 'mailto:' + u;
		if (/^[+0-9][0-9\s\/-]{5,}$/.test(u)) return 'tel:' + telDigits(u);
		if (/^www\./i.test(u)) return 'https://' + u;
		return u;
	}
	function telDigits(t) { var d = t.replace(/[^\d+]/g, ''); return d.charAt(0) === '0' ? '+381' + d.slice(1) : d; }

	// ---------- files ----------
	var picker = $('#rte-file');
	function pickFile(accept, cb) {
		picker.accept = accept; picker.value = '';
		picker.onchange = function () { var f = picker.files[0]; picker.value = ''; if (f) cb(f); };
		picker.click();
	}
	function uploadPath(name, ext) {
		var d = new Date(), stamp = Date.now().toString(36);
		return '/uploads/' + d.getFullYear() + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + A.slugify(name).slice(0, 60) + '-' + stamp + '.' + ext;
	}
	function send(blob, path) {
		setBusy(true, 'Шаљем фајл…');
		return A.toBase64(blob).then(function (data) { return A.api('upload', { data: data }); }).then(function (r) {
			S.pending.push({ path: 'site' + path, sha: r.sha });
			setBusy(false);
			return path;
		}).catch(function (x) { setBusy(false); msg($('.a-error', form), x.message); throw x; });
	}
	function uploadDoc(file, cb, defTitle, noTitle) {
		if (file.size > MAX_DOC) { msg($('.a-error', form), 'Фајл „' + file.name + '“ је превелик (највише 3 MB).'); return; }
		var ext = (file.name.match(/\.([a-z0-9]+)$/i) || [, 'pdf'])[1].toLowerCase();
		if (!/^(pdf|docx?|xlsx?|pptx?|jpe?g|png|webp)$/.test(ext)) { msg($('.a-error', form), 'Ова врста фајла није подржана.'); return; }
		var base = file.name.replace(/\.[^.]+$/, '');
		var title = noTitle ? '' : window.prompt('Назив документа (овако ће писати на сајту):', defTitle || base.replace(/[_-]+/g, ' '));
		if (!noTitle && title === null) return;
		send(file, uploadPath(base, ext)).then(function (path) { cb(path, (title || base).trim() + (noTitle ? '' : ' (' + ext.toUpperCase() + ')')); }).catch(function () { });
	}
	function uploadImage(file, cb) {
		setBusy(true, 'Припремам слику…');
		A.loadImage(file).then(function (src) { return A.resized(src, FULL); }).then(function (r) {
			return send(r.blob, uploadPath(file.name.replace(/\.[^.]+$/, ''), 'jpg')).then(function (path) {
				var fig = document.createElement('figure');
				fig.className = 'wp-block-image size-large'; fig.setAttribute('contenteditable', 'false');
				var img = document.createElement('img');
				img.src = URL.createObjectURL(r.blob); img.setAttribute('data-a-upload', path);
				img.width = r.width; img.height = r.height; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
				fig.appendChild(img); cb(fig);
			});
		}).catch(function (x) { setBusy(false); msg($('.a-error', form), x.message); });
	}

	// ---------- editor -> clean HTML ----------
	function serialize(box) {
		var c = box.cloneNode(true);
		$$('[contenteditable]', c).forEach(function (el) { el.removeAttribute('contenteditable'); });
		$$('details', c).forEach(function (d) { d.removeAttribute('open'); });
		$$('.a-sel', c).forEach(function (el) { el.classList.remove('a-sel'); if (!el.className) el.removeAttribute('class'); });
		$$('img[data-a-upload]', c).forEach(function (im) { im.setAttribute('src', im.getAttribute('data-a-upload')); im.removeAttribute('data-a-upload'); });
		$$('a[href^="tel:"]', c).forEach(function (a) { var d = telDigits(a.textContent); if (d.replace(/\D/g, '').length >= 6) a.setAttribute('href', 'tel:' + d); });
		$$('a[href^="mailto:"]', c).forEach(function (a) { var t = a.textContent.trim(); if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(t)) a.setAttribute('href', 'mailto:' + t); });
		$$('a', c).forEach(function (a) { if (!a.textContent.trim() && !a.querySelector('img')) a.replaceWith.apply(a, [].slice.call(a.childNodes)); });
		var prose = box.classList.contains('prose');
		if (prose) {
			[].slice.call(c.childNodes).forEach(function (n) {
				if (n.nodeType === 3 && n.textContent.trim()) { var p = document.createElement('p'); n.parentNode.insertBefore(p, n); p.appendChild(n); }
				else if (n.nodeType === 1 && n.tagName === 'DIV' && !n.className) { var p2 = document.createElement('p'); p2.innerHTML = n.innerHTML; n.replaceWith(p2); }
			});
			$$('p', c).forEach(function (p) {
				if (!p.className) p.className = 'wp-block-paragraph';
				if (!p.textContent.trim() && !p.querySelector('img,a')) p.remove();
			});
			$$('ul, ol', c).forEach(function (l) { if (!l.className) l.className = 'wp-block-list'; });
			$$('h3, h4', c).forEach(function (h) { if (!h.className) h.className = 'wp-block-heading'; });
			$$('span', c).forEach(function (s) { if (!s.attributes.length) s.replaceWith.apply(s, [].slice.call(s.childNodes)); });
		}
		return prose ? c.innerHTML.trim() : c.innerHTML;
	}
})();
