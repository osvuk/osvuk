(function () {
	'use strict';

	var $ = function (s, el) { return (el || document).querySelector(s); };
	var views = { login: $('#view-login'), list: $('#view-list'), edit: $('#view-edit'), pages: $('#view-pages'), page: $('#view-page'), section: $('#view-section'), links: $('#view-links'), hero: $('#view-hero') };
	var state = { posts: [], editing: null, images: [], docs: [], removed: [], busy: false, deleted: {} };
	var FULL = 1600, CARD = 720, QUALITY = 0.82, MAX_DOC = 3 * 1024 * 1024;

	function show(name) {
		Object.keys(views).forEach(function (k) { views[k].hidden = k !== name; });
		$('#logout').hidden = name === 'login';
		$('#tabs').hidden = name === 'login';
		var onPages = name === 'pages' || name === 'page' || name === 'section' || name === 'links' || name === 'hero';
		$('#tab-news').setAttribute('aria-current', onPages ? 'false' : 'page');
		$('#tab-pages').setAttribute('aria-current', onPages ? 'page' : 'false');
		window.scrollTo(0, 0);
	}
	function api(path, body) {
		// trailing slash: vercel.json has trailingSlash, so /api/x would 308 first
		var url = '/api/' + path.replace(/^([^?]+)/, '$1/');
		return fetch(url, body === undefined ? { credentials: 'same-origin' } : {
			method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
		}).then(function (r) {
			return r.json().catch(function () { return {}; }).then(function (data) {
				if (r.status === 401 && path !== 'login') { show('login'); }
				if (!r.ok) throw new Error(data.error || 'Грешка (' + r.status + ').');
				return data;
			});
		});
	}
	function msg(el, text) { el.textContent = text || ''; el.hidden = !text; }
	function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; }
	var MONTHS = ['јан', 'феб', 'мар', 'апр', 'мај', 'јун', 'јул', 'авг', 'сеп', 'окт', 'нов', 'дец'];
	function shortDate(iso) { var d = iso.slice(0, 10).split('-'); return +d[2] + '. ' + MONTHS[+d[1] - 1] + ' ' + d[0] + '.'; }

	// ---------- slug: Serbian Cyrillic/Latin -> ascii ----------
	var MAP = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'dj', е: 'e', ж: 'z', з: 'z', и: 'i', ј: 'j', к: 'k', л: 'l', љ: 'lj', м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ћ: 'c', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'c', џ: 'dz', ш: 's', š: 's', đ: 'dj', č: 'c', ć: 'c', ž: 'z' };
	function slugify(s) {
		return s.toLowerCase().split('').map(function (c) { return MAP[c] !== undefined ? MAP[c] : c; }).join('')
			.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '') || 'vest';
	}
	function uniqueSlug(base) {
		var taken = {}; state.posts.forEach(function (p) { taken[p.slug] = 1; });
		['vesti', 'kontakt', 'roditelji', 'nastava', 'dokumenta', 'o-skoli', 'skolski-zivot', 'category', 'admin', 'api', 'uploads', 'wp-content', 'wp-includes'].forEach(function (s) { taken[s] = 1; });
		var s = base, n = 2;
		while (taken[s]) s = base + '-' + n++;
		return s;
	}

	// ---------- login ----------
	$('#login-form').addEventListener('submit', function (e) {
		e.preventDefault();
		var f = e.target, err = $('.a-error', f), btn = $('button', f);
		msg(err); btn.disabled = true;
		api('login', { user: f.user.value, password: f.password.value })
			.then(function () { f.password.value = ''; loadList(); })
			.catch(function (x) { msg(err, x.message); })
			.then(function () { btn.disabled = false; });
	});
	$('#logout').addEventListener('click', function () { api('logout', {}).then(function () { show('login'); }); });

	// ---------- list ----------
	function loadList(notice) {
		show('list');
		msg($('#list-notice'), notice);
		return fetch('/admin/posts.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (posts) {
			state.posts = posts.filter(function (p) { return !state.deleted[p.slug]; });
			renderList();
		});
	}
	function renderList() {
		var q = $('#search').value.trim().toLowerCase();
		$('#post-list').innerHTML = state.posts.filter(function (p) { return !q || p.title.toLowerCase().indexOf(q) !== -1; }).map(function (p) {
			return '<li>' + (p.image ? '<img src="' + esc(p.image) + '" alt="" loading="lazy">' : '<span class="a-ph"></span>') +
				'<span><strong>' + esc(p.title) + '</strong><small>' + shortDate(p.date) + ' · ' + esc(p.category) + (p.legacy ? ' · стара вест' : '') + '</small></span>' +
				'<span><button class="a-btn" data-edit="' + esc(p.slug) + '" type="button">Измени</button></span></li>';
		}).join('');
	}
	$('#search').addEventListener('input', renderList);
	$('#post-list').addEventListener('click', function (e) {
		var ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
		if (ed) openEditor(ed.getAttribute('data-edit'));
		if (del) {
			var p = state.posts.filter(function (x) { return x.slug === del.getAttribute('data-del'); })[0];
			confirmDelete(p.slug, p.title);
		}
	});
	$('#new-post').addEventListener('click', function () { openEditor(null); });
	$('#back').addEventListener('click', function () {
		if (state.busy) return;
		if (dirty() && !window.confirm('Измене нису сачуване. Да ли желите да изађете?')) return;
		loadList();
	});

	// ---------- editor ----------
	var form = $('#edit-form'), snapshot = '';
	function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
	function dirty() { return !views.edit.hidden && formState() !== snapshot; }
	function formState() { return JSON.stringify([form.title.value, form.categorySlug.value, form.date.value, form.body.value, state.images.length, state.docs.map(function (d) { return d.title; })]); }

	function openEditor(slug) {
		state.editing = null; state.images = []; state.docs = []; state.removed = [];
		form.reset(); form.date.value = today(); $('#legacy-note').hidden = true;
		msg($('.a-error', form)); msg($('.a-progress', form));
		$('#edit-title').textContent = slug ? 'Измена вести' : 'Нова вест';
		$('#delete').hidden = !slug;
		$('#save').textContent = slug ? 'Сачувај измене' : 'Објави';
		show('edit');
		if (!slug) { renderMedia(); snapshot = formState(); form.title.focus(); return; }
		setBusy(true, 'Учитавам вест…');
		api('post?slug=' + encodeURIComponent(slug)).then(function (p) {
			if (p.legacy) { var c = fromLegacy(p); p.body = c.body; p.images = c.images; p.documents = c.documents; }
			$('#legacy-note').hidden = !p.legacy;
			state.editing = p;
			form.title.value = p.title; form.categorySlug.value = p.categorySlug || 'vesti';
			form.date.value = p.date.slice(0, 10); form.body.value = p.body || '';
			state.images = (p.images || []).map(function (im) { return { saved: im, preview: im.card || im.src }; });
			state.docs = (p.documents || []).map(function (d) { return { saved: d, title: d.title }; });
			renderMedia(); snapshot = formState(); setBusy(false);
		}).catch(function (x) { setBusy(false); msg($('.a-error', form), x.message); });
	}

	// ---------- old WordPress post -> text with simple markup + photos ----------
	// The old post lives in a static page; read its text block and turn it into what the editor uses.
	function fromLegacy(p) {
		var doc = new DOMParser().parseFromString(p.html || '', 'text/html');
		var prose = doc.querySelector('.article .prose') || doc.querySelector('.prose');
		var blocks = [], images = [], documents = [], seen = {};
		var base = function (src) { return src.replace(/-\d+x\d+(\.\w+)$/, '$1'); };
		function addImg(img) {
			var src = img.getAttribute('src') || '';
			if (!/^\/wp-content\/uploads\//.test(src) || seen[base(src)]) return;
			seen[base(src)] = 1;
			images.push({ src: src, card: src, width: +img.getAttribute('width') || undefined, height: +img.getAttribute('height') || undefined, alt: img.getAttribute('alt') || undefined });
		}
		function wrap(text, mark) {
			return text.split('\n').map(function (line) {
				var m = line.match(/^(\s*)([\s\S]*?)(\s*)$/);
				return m[2] ? m[1] + mark + m[2] + mark + m[3] : line;
			}).join('\n');
		}
		function inl(node) {
			var out = '';
			[].forEach.call(node.childNodes, function (n) {
				if (n.nodeType === 3) { out += n.nodeValue.replace(/\s+/g, ' '); return; }
				if (n.nodeType !== 1) return;
				var tag = n.tagName.toUpperCase();
				if (tag === 'BR') { out += '\n'; return; }
				if (tag === 'IMG') { addImg(n); return; }
				if (tag === 'BUTTON' || tag === 'SVG' || tag === 'SCRIPT' || tag === 'STYLE') return;
				var inner = inl(n);
				if (tag === 'STRONG' || tag === 'B') { out += wrap(inner, '**'); return; }
				if (tag === 'A') {
					var href = (n.getAttribute('href') || '').trim(), text = inner.replace(/\s+/g, ' ').trim();
					if (!href || /^#/.test(href)) out += inner;
					else if (text === href || !text) out += href;
					else out += '[' + text.replace(/[\[\]]/g, '') + '](' + href.replace(/\s/g, '%20').replace(/\)/g, '%29') + ')';
					return;
				}
				out += inner;
			});
			return out;
		}
		var clean = function (t) { return t.split('\n').map(function (l) { return l.trim(); }).join('\n').replace(/\n{2,}/g, '\n').trim(); };
		var flat = function (t) { return clean(t).replace(/\n/g, ' '); };
		function walk(el) {
			[].forEach.call(el.children, function (n) {
				var tag = n.tagName.toUpperCase(), t;
				if (tag === 'P') { t = clean(inl(n)); if (t) blocks.push(t); }
				else if (tag === 'H1' || tag === 'H2') { t = flat(inl(n)); if (t) blocks.push('## ' + t); }
				else if (/^H[3-6]$/.test(tag)) { t = flat(inl(n)); if (t) blocks.push('### ' + t); }
				else if (tag === 'UL' || tag === 'OL') {
					var items = [].map.call(n.querySelectorAll('li'), function (li, i) { return (tag === 'OL' ? (i + 1) + '. ' : '- ') + flat(inl(li)); });
					if (items.length) blocks.push(items.join('\n'));
				}
				else if (n.querySelector('table') || tag === 'TABLE') {
					var rows = [].map.call(n.querySelectorAll('tr'), function (tr) {
						return '| ' + [].map.call(tr.children, function (td) { return flat(inl(td)).replace(/\|/g, '/'); }).join(' | ') + ' |';
					});
					if (rows.length) blocks.push(rows.join('\n'));
				}
				else if (n.classList.contains('wp-block-file')) {
					var a = n.querySelector('a[href]');
					if (a) documents.push({ src: a.getAttribute('href'), title: flat(a.textContent) || a.getAttribute('href').split('/').pop() });
				}
				else if (tag === 'FIGURE' || n.querySelector('img')) { [].forEach.call(n.querySelectorAll('img'), addImg); }
				else if (tag === 'DIV' || tag === 'SECTION') walk(n);
				else { t = clean(inl(n)); if (t) blocks.push(t); }
			});
		}
		if (prose) walk(prose);
		// the old cover photo: keep it as the first photo so the card on the site stays the same
		if (p.cover) {
			var at = -1;
			images.forEach(function (im, i) { if (base(im.src) === base(p.cover.src)) at = i; });
			var cover = at === -1 ? { src: p.cover.src, card: p.cover.card, width: p.cover.width, height: p.cover.height } : images.splice(at, 1)[0];
			cover.card = p.cover.card;
			images.unshift(cover);
		}
		return {
			body: blocks.join('\n\n'),
			images: images,
			documents: documents
		};
	}

	function renderMedia() {
		$('#images').innerHTML = state.images.map(function (im, i) {
			return '<li><img src="' + esc(im.preview) + '" alt="">' + (i === 0 ? '<span class="a-first">Насловна</span>' : '<button class="a-left" type="button" data-first="' + i + '" aria-label="Постави као насловну">★</button>') +
				'<button type="button" data-rm-img="' + i + '" aria-label="Уклони слику">×</button></li>';
		}).join('');
		$('#docs').innerHTML = state.docs.map(function (d, i) {
			return '<li><input value="' + esc(d.title) + '" data-doc-title="' + i + '" aria-label="Назив документа"><button class="a-btn a-btn--danger" type="button" data-rm-doc="' + i + '">Уклони</button></li>';
		}).join('');
	}
	$('#images').addEventListener('click', function (e) {
		var rm = e.target.closest('[data-rm-img]'), first = e.target.closest('[data-first]');
		if (rm) { var im = state.images.splice(+rm.getAttribute('data-rm-img'), 1)[0]; if (im.saved) state.removed.push(im.saved.src, im.saved.card); renderMedia(); }
		if (first) { var i = +first.getAttribute('data-first'); state.images.unshift(state.images.splice(i, 1)[0]); renderMedia(); }
	});
	$('#docs').addEventListener('click', function (e) {
		var rm = e.target.closest('[data-rm-doc]');
		if (rm) { var d = state.docs.splice(+rm.getAttribute('data-rm-doc'), 1)[0]; if (d.saved) state.removed.push(d.saved.src); renderMedia(); }
	});
	$('#docs').addEventListener('input', function (e) {
		var t = e.target.getAttribute('data-doc-title'); if (t !== null) state.docs[+t].title = e.target.value;
	});

	// images: resize on the phone before sending
	function loadImage(file) {
		if (window.createImageBitmap) {
			return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return viaImg(file); });
		}
		return viaImg(file);
	}
	function viaImg(file) {
		return new Promise(function (ok, bad) {
			var img = new Image(); img.onload = function () { ok(img); }; img.onerror = function () { bad(new Error('Слика „' + file.name + '“ не може да се отвори. Пробајте JPG или PNG.')); };
			img.src = URL.createObjectURL(file);
		});
	}
	function resized(src, max) {
		var w = src.width, h = src.height, k = Math.min(1, max / Math.max(w, h));
		var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
		var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(src, 0, 0, c.width, c.height);
		return new Promise(function (ok) { c.toBlob(function (b) { ok({ blob: b, width: c.width, height: c.height }); }, 'image/jpeg', QUALITY); });
	}
	$('#add-images').addEventListener('change', function (e) {
		var files = [].slice.call(e.target.files); e.target.value = '';
		if (!files.length) return;
		setBusy(true, 'Припремам слике…');
		files.reduce(function (chain, file) {
			return chain.then(function () {
				return loadImage(file).then(function (src) {
					return Promise.all([resized(src, FULL), resized(src, CARD)]).then(function (r) {
						state.images.push({ full: r[0], card: r[1], preview: URL.createObjectURL(r[1].blob) });
						renderMedia();
					});
				});
			});
		}, Promise.resolve()).catch(function (x) { msg($('.a-error', form), x.message); }).then(function () { setBusy(false); });
	});
	$('#add-docs').addEventListener('change', function (e) {
		[].slice.call(e.target.files).forEach(function (file) {
			if (file.size > MAX_DOC) { msg($('.a-error', form), 'Документ „' + file.name + '“ је превелик (највише 3 MB).'); return; }
			state.docs.push({ file: file, title: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') });
		});
		e.target.value = ''; renderMedia();
	});

	function toBase64(blob) {
		return new Promise(function (ok, bad) {
			var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1]); }; r.onerror = bad; r.readAsDataURL(blob);
		});
	}
	function upload(blob, path, files, label) {
		setBusy(true, label);
		return toBase64(blob).then(function (data) { return api('upload', { data: data }); })
			.then(function (r) { files.push({ path: 'site' + path, sha: r.sha }); return path; });
	}
	function setBusy(on, text) {
		state.busy = on;
		[].forEach.call(form.querySelectorAll('button, input, select, textarea'), function (el) { el.disabled = on; });
		msg($('.a-progress', form), on ? text : '');
	}

	form.addEventListener('submit', function (e) {
		e.preventDefault();
		if (state.busy) return;
		var err = $('.a-error', form); msg(err);
		var title = form.title.value.trim();
		if (!title) { msg(err, 'Унесите наслов.'); return; }
		var isNew = !state.editing;
		var slug = isNew ? uniqueSlug(slugify(title)) : state.editing.slug;
		var d = form.date.value, now = new Date();
		var off = -now.getTimezoneOffset(), sign = off >= 0 ? '+' : '-', oa = Math.abs(off);
		var time = isNew || state.editing.date.slice(0, 10) !== d ? String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') : state.editing.date.slice(11, 16);
		var date = d + 'T' + time + ':00' + sign + String(Math.floor(oa / 60)).padStart(2, '0') + ':' + String(oa % 60).padStart(2, '0');
		if (!isNew && state.editing.date.slice(0, 10) === d) date = state.editing.date; // same day: keep the stored time and zone
		var dir = '/uploads/' + d.slice(0, 4) + '/' + d.slice(5, 7) + '/';
		var files = [], stamp = Date.now().toString(36);
		var images = [], documents = [];
		var total = state.images.filter(function (i) { return !i.saved; }).length + state.docs.filter(function (x) { return !x.saved; }).length, done = 0;

		var chain = Promise.resolve();
		state.images.forEach(function (im, i) {
			if (im.saved) { images.push(im.saved); return; }
			chain = chain.then(function () {
				var base = dir + slug + '-' + stamp + '-' + (i + 1);
				done++;
				var label = 'Шаљем ' + done + ' од ' + total + '…';
				return upload(im.full.blob, base + '.jpg', files, label).then(function (src) {
					return upload(im.card.blob, base + '-720.jpg', files, label).then(function (card) {
						images[i] = { src: src, card: card, width: im.full.width, height: im.full.height };
					});
				});
			});
			images.push(null);
		});
		state.docs.forEach(function (doc) {
			if (doc.saved) { documents.push({ src: doc.saved.src, title: doc.title || doc.saved.title }); return; }
			var entry = { title: doc.title }; documents.push(entry);
			chain = chain.then(function () {
				done++;
				var ext = (doc.file.name.match(/\.([a-z0-9]+)$/i) || [, 'pdf'])[1].toLowerCase();
				var name = slugify(doc.file.name.replace(/\.[^.]+$/, '')) + '-' + stamp + '.' + ext;
				return upload(doc.file, dir + name, files, 'Шаљем ' + done + ' од ' + total + '…').then(function (src) { entry.src = src; });
			});
		});
		chain.then(function () {
			setBusy(true, 'Чувам вест…');
			return api('save', {
				isNew: isNew, files: files, remove: state.removed.filter(Boolean).map(function (s) { return 'site' + s; }),
				post: { slug: slug, title: title, date: date, categorySlug: form.categorySlug.value, body: form.body.value, images: images, documents: documents }
			});
		}).then(function () {
			setBusy(false); snapshot = formState();
			loadList('Сачувано. Вест ће бити на сајту за око минут: ' + location.origin + '/' + slug + '/');
			waitLive(slug);
		}).catch(function (x) { setBusy(false); msg(err, x.message); });
	});

	// tell the editor when the new version is live
	function waitLive(slug) {
		var started = Date.now();
		(function poll() {
			fetch('/admin/posts.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (posts) {
				var live = posts.filter(function (p) { return p.slug === slug; })[0];
				var listed = state.posts.filter(function (p) { return p.slug === slug; })[0];
				if (live && (!listed || JSON.stringify(live) !== JSON.stringify(listed) || Date.now() - started > 25000)) {
					state.posts = posts; if (!views.list.hidden) { renderList(); msg($('#list-notice'), 'Објављено на сајту: ' + location.origin + '/' + slug + '/'); }
				} else if (Date.now() - started < 240000) setTimeout(poll, 6000);
			}).catch(function () { if (Date.now() - started < 240000) setTimeout(poll, 6000); });
		})();
	}

	// ---------- delete ----------
	function confirmAsk(text, yes, cb) {
		var dlg = $('#confirm');
		$('#confirm-text').textContent = text;
		$('#confirm-yes').textContent = yes || 'Да, обриши';
		dlg.returnValue = '';
		dlg.onclose = function () { if (dlg.returnValue === 'yes') cb(); };
		dlg.showModal();
	}
	function confirmDelete(slug, title) {
		confirmAsk('Да ли сигурно желите да обришете вест „' + title + '“? Ово не може да се врати из администрације.', 'Да, обриши', function () {
			msg($('#list-notice'), 'Бришем…');
			api('delete', { slug: slug }).then(function () {
				state.deleted[slug] = 1;
				loadList('Вест је обрисана. Нестаће са сајта за око минут.');
			}).catch(function (x) { msg($('#list-notice'), x.message); show('list'); });
		});
	}
	$('#delete').addEventListener('click', function () {
		if (state.editing) confirmDelete(state.editing.slug, state.editing.title);
	});

	var dirtyChecks = [];
	window.addEventListener('beforeunload', function (e) {
		if (dirty() || state.busy || dirtyChecks.some(function (f) { return f(); })) { e.preventDefault(); e.returnValue = ''; }
	});

	// ---------- tabs: news / pages ----------
	$('#tab-news').addEventListener('click', function () { if (!views.edit.hidden && dirty() && !window.confirm('Измене нису сачуване. Да ли желите да изађете?')) return; if (!views.section.hidden && dirtyChecks.some(function (f) { return f(); }) && !window.confirm('Измене нису сачуване. Да ли желите да изађете?')) return; loadList(); });
	$('#tab-pages').addEventListener('click', function () { if (!views.edit.hidden && dirty() && !window.confirm('Измене нису сачуване. Да ли желите да изађете?')) return; if (!views.section.hidden && dirtyChecks.some(function (f) { return f(); }) && !window.confirm('Измене нису сачуване. Да ли желите да изађете?')) return; show('pages'); });

	// shared with pages.js
	window.VKA = { api: api, show: show, msg: msg, esc: esc, slugify: slugify, loadImage: loadImage, resized: resized, toBase64: toBase64, confirmAsk: confirmAsk, dirtyChecks: dirtyChecks };

	// ---------- start ----------
	api('me').then(function (r) { if (r.user) loadList(); else show('login'); }).catch(function () { show('login'); });
})();
