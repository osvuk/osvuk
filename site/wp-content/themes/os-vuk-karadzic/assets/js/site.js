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
