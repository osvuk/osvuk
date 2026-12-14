(function () {
	'use strict';

	// Mobile menu
	var menuBtn = document.querySelector('.menu-toggle');
	var nav = document.getElementById('main-nav');
	if (menuBtn && nav) {
		menuBtn.addEventListener('click', function () {
			var open = menuBtn.getAttribute('aria-expanded') === 'true';
			menuBtn.setAttribute('aria-expanded', String(!open));
			nav.classList.toggle('is-open', !open);
		});
		nav.addEventListener('click', function (e) {
			if (e.target.closest('a')) {
				menuBtn.setAttribute('aria-expanded', 'false');
				nav.classList.remove('is-open');
			}
		});
	}

	// Search panel
	var searchBtn = document.querySelector('.search-toggle');
	var panel = document.getElementById('search-panel');
	if (searchBtn && panel) {
		searchBtn.addEventListener('click', function () {
			var open = !panel.hidden;
			panel.hidden = open;
			searchBtn.setAttribute('aria-expanded', String(!open));
			if (!open) {
				var input = panel.querySelector('input[type="search"]');
				if (input) input.focus();
			}
		});
	}

	document.addEventListener('keydown', function (e) {
		if (e.key !== 'Escape') return;
		if (panel && !panel.hidden) {
			panel.hidden = true;
			searchBtn.setAttribute('aria-expanded', 'false');
			searchBtn.focus();
		}
		if (nav && nav.classList.contains('is-open')) {
			nav.classList.remove('is-open');
			menuBtn.setAttribute('aria-expanded', 'false');
			menuBtn.focus();
		}
	});

	// Section navigation: highlight the section in view, keep the active chip visible
	var links = Array.prototype.slice.call(document.querySelectorAll('.section-nav a'));
	if (!links.length || !('IntersectionObserver' in window)) return;
	var byId = {};
	links.forEach(function (a) { byId[decodeURIComponent(a.hash.slice(1))] = a; });
	var headings = Object.keys(byId).map(function (id) { return document.getElementById(id); }).filter(Boolean);
	var current = null;

	function activate(id) {
		if (current === id || !byId[id]) return;
		current = id;
		links.forEach(function (a) { a.classList.remove('is-active'); a.removeAttribute('aria-current'); });
		var a = byId[id];
		a.classList.add('is-active');
		a.setAttribute('aria-current', 'true');
		var list = a.closest('ul');
		if (list && list.scrollWidth > list.clientWidth) {
			list.scrollTo({ left: a.parentNode.offsetLeft - 16, behavior: 'smooth' });
		}
	}

	var observer = new IntersectionObserver(function () {
		// pick the last heading that has passed the top third of the viewport
		var line = window.innerHeight * 0.3;
		var pick = headings[0];
		headings.forEach(function (h) { if (h.getBoundingClientRect().top < line) pick = h; });
		if (pick) activate(pick.id);
	}, { rootMargin: '0px 0px -60% 0px', threshold: [0, 1] });
	headings.forEach(function (h) { observer.observe(h); });

	window.addEventListener('scroll', function () {
		var line = window.innerHeight * 0.3;
		var pick = headings[0];
		headings.forEach(function (h) { if (h.getBoundingClientRect().top < line) pick = h; });
		if (pick) activate(pick.id);
	}, { passive: true });

	// Opening a section link inside a collapsed <details> should open it
	if (location.hash) {
		var t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
		if (t) activate(t.id);
	}
})();

(function () {
	'use strict';

	// Mobile menu: lock page scroll while open, close on a tap outside
	var menuBtn = document.querySelector('.menu-toggle');
	var nav = document.getElementById('main-nav');
	if (menuBtn && nav) {
		new MutationObserver(function () {
			document.body.classList.toggle('menu-open', nav.classList.contains('is-open'));
		}).observe(nav, { attributes: true, attributeFilter: ['class'] });
		document.addEventListener('click', function (e) {
			if (!nav.classList.contains('is-open')) return;
			if (nav.contains(e.target) || menuBtn.contains(e.target)) return;
			nav.classList.remove('is-open');
			menuBtn.setAttribute('aria-expanded', 'false');
		});
	}

	// Large galleries: show 6 photos, the rest on request
	document.querySelectorAll('.prose .wp-block-gallery').forEach(function (g) {
		var items = g.querySelectorAll(':scope > figure.wp-block-image');
		if (items.length <= 9) return;
		g.classList.add('is-collapsed');
		var btn = document.createElement('button');
		btn.type = 'button';
		btn.className = 'btn btn--secondary gallery-more';
		btn.textContent = 'Прикажи још ' + (items.length - 6) + ' фотографија';
		btn.setAttribute('aria-expanded', 'false');
		btn.addEventListener('click', function () {
			g.classList.remove('is-collapsed');
			btn.remove();
			var first = items[6] && items[6].querySelector('img, button');
			if (first) first.focus({ preventScroll: true });
		});
		g.insertAdjacentElement('afterend', btn);
	});

	// Back to top, only on pages long enough to need it
	var top = document.querySelector('.to-top');
	if (top && document.documentElement.scrollHeight > window.innerHeight * 3) {
		top.hidden = false;
		var onScroll = function () {
			top.classList.toggle('is-visible', window.scrollY > window.innerHeight * 1.5);
		};
		window.addEventListener('scroll', onScroll, { passive: true });
		onScroll();
		top.addEventListener('click', function () {
			window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
			var skip = document.querySelector('.brand');
			if (skip) skip.focus({ preventScroll: true });
		});
	}

	// ---------- Motion (Serg, 14 Dec): a soft fade as things scroll in, and drawings that draw themselves once ----------
	// no motion at all on phones and tablets (Serg, 14 Dec): only on a computer with a mouse and a wide screen
	var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
		!window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1025px)').matches;
	if (!still && 'IntersectionObserver' in window) {
		// 1. Fade-in: only blocks that start BELOW the screen; what you see on arrival is never hidden.
		//    It uses an animation, not a transition, so the cards keep their own smooth hover transitions.
		var fadeSel = '.section__head, .quick li, .news-feature, .news-list li, .info-grid .card, .cards > li, .post-nav, .article__aside, ' +
			'.page-body .prose > h2, .page-body .prose > figure, .page-body .prose > .wp-block-table, .page-body .prose > details, .page-body .prose > .wp-block-file';
		var fadeIo = new IntersectionObserver(function (entries) {
			var n = 0;
			entries.forEach(function (e) {
				if (!e.isIntersecting) return;
				var el = e.target;
				el.style.animationDelay = Math.min(n++ * 70, 280) + 'ms'; // things arriving together follow each other a little
				el.classList.add('rv-in');
				el.addEventListener('animationend', function done() {
					el.classList.remove('rv', 'rv-in'); el.style.animationDelay = ''; el.removeEventListener('animationend', done);
				});
				fadeIo.unobserve(el);
			});
		}, { rootMargin: '0px 0px -8% 0px' });
		[].forEach.call(document.querySelectorAll(fadeSel), function (el) {
			if (el.getBoundingClientRect().top < window.innerHeight) return;
			el.classList.add('rv');
			fadeIo.observe(el);
		});

		// 2. Drawings: when a drawing comes into view it switches to its "draw" copy (assets/illus/draw/), whose lines
		//    draw themselves. Each gets its own copy (?r=n), so it plays once, when it arrives, and never again until reload.
		//    Until then the CSS keeps it hidden (see "Drawings draw themselves" in style.css).
		var drawn = 0;
		var drawSel = [
			['.quick__banner', 'after', '--art', '--dr-quick'],
			['.info-grid .card__title', 'after', '--art', '--dr-card'],
			['.news-feature--text', 'after', '--art', '--dr-feat'],
			['.page-head', 'after', '--pg-art', '--dr-head'],
			['.placeholder-img', 'after', '--ph-art', '--dr-ph'],
			['.section', 'before', '--deco', '--dr-sec-b'],
			['.section', 'after', '--deco', '--dr-sec-a'],
			['.page-body', 'before', '--deco', '--dr-pb-b'],
			['.prose[data-sections] > h2:not(:first-child)', 'after', '--deco', '--dr-h2']
		];
		var drawIo = new IntersectionObserver(function (entries) {
			entries.forEach(function (e) {
				if (!e.isIntersecting) return;
				(e.target._draw || []).forEach(function (d) { e.target.style.setProperty(d[0], 'url("' + d[1] + '?r=' + (++drawn) + '")'); });
				drawIo.unobserve(e.target);
			});
		}, { rootMargin: '0px 0px -10% 0px' });
		drawSel.forEach(function (t) {
			[].forEach.call(document.querySelectorAll(t[0]), function (el) {
				var v = getComputedStyle(el, '::' + t[1]).getPropertyValue(t[2]);
				var m = v && v.match(/url\(\s*["']?([^"')]+\/illus\/)([a-z0-9-]+\.svg)/);
				if (!m) return;
				(el._draw = el._draw || []).push([t[3], m[1] + 'draw/' + m[2]]);
				drawIo.observe(el);
			});
		});
		document.documentElement.classList.add('draws');
	}

	// A link to a section inside a closed <details> opens it
	function openTarget() {
		if (!location.hash) return;
		var t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
		var d = t && t.closest('details');
		if (d) d.open = true;
	}
	window.addEventListener('hashchange', openTarget);
	openTarget();
})();

/* Light/dark switch in the footer: follows the system until the visitor picks a theme.
   Picking the same theme as the system forgets the choice, so the site follows the system again. */
(function () {
	var root = document.documentElement, sys = window.matchMedia('(prefers-color-scheme: dark)');
	var metas = [].slice.call(document.querySelectorAll('meta[name="theme-color"]'));
	metas.forEach(function (m) { m.dataset.media = m.getAttribute('media') || ''; m.dataset.content = m.content; });
	function current() { return root.getAttribute('data-theme') || (sys.matches ? 'dark' : 'light'); }
	function paint() {
		var t = current(), forced = root.hasAttribute('data-theme');
		[].forEach.call(document.querySelectorAll('[data-set-theme]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-set-theme') === t)); });
		metas.forEach(function (m) {
			if (!forced) { m.setAttribute('media', m.dataset.media); m.content = m.dataset.content; return; }
			var mine = m.dataset.media.indexOf(t) !== -1;
			m.setAttribute('media', mine ? 'all' : 'not all');
		});
	}
	document.addEventListener('click', function (e) {
		var b = e.target.closest && e.target.closest('[data-set-theme]');
		if (!b) return;
		var t = b.getAttribute('data-set-theme');
		try {
			if (t === (sys.matches ? 'dark' : 'light')) { root.removeAttribute('data-theme'); localStorage.removeItem('theme'); }
			else { root.setAttribute('data-theme', t); localStorage.setItem('theme', t); }
		} catch (err) { root.setAttribute('data-theme', t); }
		paint();
	});
	if (sys.addEventListener) sys.addEventListener('change', paint);
	paint();
})();

/* Page loaded: the CSS is in place, so transitions may run from now on (see "preload" in style.css / build.mjs). */
(function () {
	var root = document.documentElement;
	requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.remove('preload'); }); });
})();
