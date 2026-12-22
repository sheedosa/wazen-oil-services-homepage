(function () {
  'use strict';

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('js');

  /* Centre an item inside its own horizontally scrolling bar (year rail,
     section index). Never uses scrollIntoView, which also scrolls the page
     vertically and made pages jump on load on phones. */
  function centerInRail(el, smooth) {
    var rail = el.parentElement;
    while (rail && rail !== document.body) {
      var ox = getComputedStyle(rail).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && rail.scrollWidth > rail.clientWidth) break;
      rail = rail.parentElement;
    }
    if (!rail || rail === document.body) return;
    var r = rail.getBoundingClientRect(), e = el.getBoundingClientRect();
    var left = rail.scrollLeft + (e.left - r.left) - (r.width - e.width) / 2;
    rail.scrollTo({ left: Math.max(0, left), behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
  }

  /* ---------- Images fade in as they arrive instead of popping in ---------- */
  document.querySelectorAll('img[loading="lazy"]').forEach(function (img) {
    function done() { img.classList.add('is-loaded'); }
    if (img.complete && img.naturalWidth) done();
    else { img.addEventListener('load', done, { once: true }); img.addEventListener('error', done, { once: true }); }
  });

  /* ---------- Nav: solid on scroll + mobile menu ---------- */
  var nav = document.querySelector('[data-nav]');
  var burger = document.querySelector('[data-nav-burger]');
  var mobileMenu = document.querySelector('[data-mobile-menu]');

  // The homepage nav starts transparent over the hero video and turns solid on
  // scroll. Pages without a hero have no dark backdrop, so white nav text over
  // the translucent gradient would be unreadable — keep those solid always.
  var navAlwaysSolid = document.body.classList.contains('uc-page');
  // Only touches the DOM when the state actually flips, once per frame at most.
  var navSolid = null, navTicking = false;
  function setSolid() {
    navTicking = false;
    var solid = navAlwaysSolid || window.scrollY > 40;
    if (solid !== navSolid) { navSolid = solid; nav.classList.toggle('is-solid', solid); }
  }
  window.addEventListener('scroll', function () {
    if (!navTicking) { navTicking = true; requestAnimationFrame(setSolid); }
  }, { passive: true });
  setSolid();

  function closeMenu() {
    burger.classList.remove('is-open');
    burger.setAttribute('aria-expanded', 'false');
    mobileMenu.classList.remove('is-open');
    nav.classList.remove('menu-open');
  }
  burger.addEventListener('click', function () {
    var open = !burger.classList.contains('is-open');
    burger.classList.toggle('is-open', open);
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    mobileMenu.classList.toggle('is-open', open);
    nav.classList.toggle('menu-open', open);
  });
  mobileMenu.querySelectorAll('a').forEach(function (a) {
    a.addEventListener('click', closeMenu);
  });

  /* ---------- Hero video ---------- */
  /* Skipped on narrow viewports, when reduced motion is requested, and on
     metered or slow connections — the poster carries the hero on its own. */
  var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  var frugalNetwork = !!conn && (conn.saveData === true ||
    /(^|-)(slow-)?2g$|^3g$/.test(conn.effectiveType || ''));
  var heroVideo = document.querySelector('[data-hero-video]');
  // The video plays on every screen size. Phones held upright get a portrait
  // cut that keeps each shot's subject in frame (the wide film would be cropped
  // to a thin centre strip). It is skipped only for reduced motion, data saver
  // or a very slow connection, where the still image stays.
  var wantsVideo = !reduceMotion && !frugalNetwork;
  if (heroVideo && wantsVideo) {
    heroVideo.muted = true;
    heroVideo.defaultMuted = true;
    heroVideo.setAttribute('muted', '');
    heroVideo.setAttribute('playsinline', '');
    var portraitPhone = window.matchMedia &&
      window.matchMedia('(max-width: 860px) and (orientation: portrait)').matches;
    var src = document.createElement('source');
    var px = window.innerWidth * (window.devicePixelRatio || 1);
    if (portraitPhone) {
      src.src = 'assets/hero-video-mobile.mp4';
      heroVideo.poster = 'assets/hero-mobile.jpg';
    } else {
      // Full HD only where the screen can show it; a lighter 1280px cut otherwise.
      src.src = px > 1600 && window.innerWidth > 860 ? 'assets/hero-video.mp4' : 'assets/hero-video-1280.mp4';
    }
    src.type = 'video/mp4';
    heroVideo.appendChild(src);
    heroVideo.load();
    var tryPlay = function () {
      heroVideo.muted = true;
      var p = heroVideo.play();
      if (p && p.then) {
        p.then(function () { heroVideo.classList.add('is-playing'); }).catch(function () {});
      } else {
        heroVideo.classList.add('is-playing');
      }
    };
    if (heroVideo.readyState >= 3) tryPlay();
    else heroVideo.addEventListener('canplay', tryPlay, { once: true });
    heroVideo.addEventListener('pause', function () {
      if (heroVideo.isConnected && !document.hidden) setTimeout(function () { if (heroVideo.paused) tryPlay(); }, 300);
    });
    // Phones can refuse autoplay (for example in Low Power Mode) until the first
    // touch, and pause video when the tab is in the background.
    document.addEventListener('touchstart', function () { if (heroVideo.paused) tryPlay(); }, { once: true, passive: true });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && heroVideo.paused) tryPlay(); });
  }

  /* ---------- Scroll reveal ---------- */
  if (!reduceMotion) {
    var revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          revealIO.unobserve(entry.target);
        }
      });
    }, { threshold: 0, rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('[data-reveal]').forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top > window.innerHeight * 0.92) {
        el.classList.add('pre-reveal');
        revealIO.observe(el);
      }
    });
  }

  /* ---------- Tabs ---------- */
  var tabbar = document.querySelector('[data-tabbar]');
  if (tabbar) {
    var tabButtons = Array.prototype.slice.call(tabbar.querySelectorAll('[data-tab]'));
    var panels = Array.prototype.slice.call(document.querySelectorAll('[data-panel]'));
    var panelsWrap = panels.length ? panels[0].parentElement : null;
    var tabCurrent = 0, tabPinned = false;
    function selectTab(i) {
      tabCurrent = i;
      tabButtons.forEach(function (btn, idx) {
        var active = idx === i;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
        // Roving tabindex: only the selected tab sits in the tab order.
        btn.setAttribute('tabindex', active ? '0' : '-1');
      });
      panels.forEach(function (panel) {
        var on = +panel.getAttribute('data-panel') === i;
        panel.classList.toggle('is-active', on);
        // Pinned mode keeps all panels laid out side by side, so the ones
        // off screen are taken out of the tab order and the reading order.
        if (tabPinned && !on) panel.setAttribute('inert', ''); else panel.removeAttribute('inert');
      });
      if (panelsWrap) panelsWrap.style.setProperty('--tab-i', i);
    }

    /* Desktop: the section pins under the nav and scrolling walks across the
       three panels, then the page carries on. Phones, tablets and reduced
       motion keep tap-to-switch tabs. Pinning is skipped when the section is
       taller than the screen, so nothing is ever cut off. */
    var pinSec = document.getElementById('company');
    var pinFrame = pinSec && tabbar.closest('.wrap');
    var pinMQ = window.matchMedia ? window.matchMedia('(min-width: 861px) and (prefers-reduced-motion: no-preference)') : null;
    var pinSeg = 0, pinTop = 0, pinPadT = 0, pinLock = null, pinTick = false;
    function pinTravel() { return pinTop - (pinSec.getBoundingClientRect().top + pinPadT); }
    function pinOnScroll() {
      pinTick = false;
      if (!tabPinned) return;
      var t = pinTravel();
      if (pinLock !== null) {
        // A tab was clicked: wait for the smooth scroll to arrive.
        if (Math.abs(window.pageYOffset - pinLock.y) < 4 || Date.now() > pinLock.until) pinLock = null;
        else return;
      }
      var i = Math.max(0, Math.min(tabButtons.length - 1, Math.floor(t / pinSeg)));
      if (i !== tabCurrent) selectTab(i);
    }
    function pinSetup() {
      if (!pinSec || !pinFrame || !pinMQ) return;
      tabPinned = false;
      pinSec.classList.remove('tabs-pin'); pinSec.style.minHeight = ''; pinFrame.style.top = '';
      if (pinMQ.matches) {
        pinSec.classList.add('tabs-pin');
        var navEl = document.querySelector('[data-nav]');
        var navH = navEl ? navEl.offsetHeight : 76;
        var fh = pinFrame.offsetHeight, vh = window.innerHeight;
        if (fh <= vh - navH - 32) {
          var cs = getComputedStyle(pinSec);
          pinPadT = parseFloat(cs.paddingTop) || 0;
          pinTop = Math.round(Math.max(navH + 16, navH + (vh - navH - fh) / 2));
          pinSeg = Math.round(vh * 0.55);
          pinFrame.style.top = pinTop + 'px';
          pinSec.style.minHeight = Math.round(fh + pinPadT + (parseFloat(cs.paddingBottom) || 0) + pinSeg * tabButtons.length - pinSeg * 0.35) + 'px';
          tabPinned = true;
        } else {
          pinSec.classList.remove('tabs-pin');
        }
      }
      selectTab(tabCurrent);
      pinOnScroll();
    }
    function goTab(i) {
      if (tabPinned) {
        var y = window.pageYOffset - pinTravel() + i * pinSeg + (i ? 2 : 0);
        var t = pinTravel();
        // Only take over the scroll when the section is already pinned or near it.
        if (t > -window.innerHeight && t < pinSeg * tabButtons.length + window.innerHeight) {
          pinLock = { y: Math.round(y), until: Date.now() + 1200 };
          window.scrollTo({ top: y, behavior: 'smooth' });
        }
      }
      selectTab(i);
    }
    tabButtons.forEach(function (btn, idx) {
      btn.addEventListener('click', function () { goTab(idx); });
    });
    tabbar.addEventListener('keydown', function (e) {
      var idx = tabButtons.findIndex(function (b) { return b.classList.contains('is-active'); });
      var n = tabButtons.length;
      if (e.key === 'ArrowRight') { goTab((idx + 1) % n); tabButtons[(idx + 1) % n].focus({ preventScroll: true }); }
      if (e.key === 'ArrowLeft') { goTab((idx - 1 + n) % n); tabButtons[(idx - 1 + n) % n].focus({ preventScroll: true }); }
    });
    if (pinSec && pinFrame && pinMQ) {
      pinSetup();
      window.addEventListener('scroll', function () {
        if (tabPinned && !pinTick) { pinTick = true; requestAnimationFrame(pinOnScroll); }
      }, { passive: true });
      var pinRz;
      window.addEventListener('resize', function () { clearTimeout(pinRz); pinRz = setTimeout(pinSetup, 150); });
      window.addEventListener('load', pinSetup);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(pinSetup);
      if (pinMQ.addEventListener) pinMQ.addEventListener('change', pinSetup);
    }
  }

  /* ---------- Company page: timeline ---------- */
  /* A tablist of years drives one visible panel. Arrow keys move between
     years (roving tabindex); the orange rail fill grows to the active year. */
  var tlRail = document.querySelector('[data-timeline]');
  if (tlRail) {
    var tlYears = Array.prototype.slice.call(tlRail.querySelectorAll('[role="tab"]'));
    var tlPanels = Array.prototype.slice.call(document.querySelectorAll('[data-tl-panel]'));
    var tlFill = tlRail.querySelector('.tl-line-fill');
    function selectYear(i, focus) {
      tlYears.forEach(function (btn, idx) {
        var on = idx === i;
        btn.setAttribute('aria-selected', on ? 'true' : 'false');
        btn.setAttribute('tabindex', on ? '0' : '-1');
        if (on && focus) btn.focus();
        if (on && window.innerWidth <= 960) centerInRail(btn, true);
      });
      tlPanels.forEach(function (panel, idx) {
        if (idx === i) panel.setAttribute('data-active', ''); else panel.removeAttribute('data-active');
        panel.hidden = idx !== i;
      });
      if (tlFill && tlYears.length > 1) {
        tlFill.style.height = (i / (tlYears.length - 1) * 100) + '%';
      }
    }
    tlYears.forEach(function (btn, idx) {
      btn.addEventListener('click', function () { selectYear(idx, false); });
    });
    tlRail.addEventListener('keydown', function (e) {
      var cur = tlYears.findIndex(function (b) { return b.getAttribute('aria-selected') === 'true'; });
      var next = null;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (cur + 1) % tlYears.length;
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (cur - 1 + tlYears.length) % tlYears.length;
      if (e.key === 'Home') next = 0;
      if (e.key === 'End') next = tlYears.length - 1;
      if (next !== null) { e.preventDefault(); selectYear(next, true); }
    });
    selectYear(0, false);
  }

  /* ---------- Company page: hero parallax ---------- */
  /* The background layer scrolls at a third of page speed. Off on narrow
     viewports (the CSS also pins it) and for reduced-motion visitors. */
  var pxBg = document.querySelector('[data-parallax]');
  if (pxBg && !reduceMotion && window.innerWidth > 860) {
    var pxTicking = false;
    var pxHero = pxBg.parentElement;
    function parallax() {
      pxTicking = false;
      var r = pxHero.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      pxBg.style.transform = 'translate3d(0,' + (-r.top * 0.35).toFixed(1) + 'px,0)';
    }
    window.addEventListener('scroll', function () {
      if (!pxTicking) { pxTicking = true; requestAnimationFrame(parallax); }
    }, { passive: true });
    parallax();
  }

  /* ---------- Client logo rail ---------- */
  /* The rail scrolls by CSS transform, so loading="lazy" never fires for the
     chips sitting off-screen and they would scroll in blank. Load the whole
     set once the band comes into view instead, so the bytes stay off the
     critical path without leaving gaps. */
  var logoImgs = document.querySelectorAll('img[data-src]');
  if (logoImgs.length) {
    var loadLogos = function () {
      logoImgs.forEach(function (img) {
        img.src = img.getAttribute('data-src');
        img.removeAttribute('data-src');
      });
    };
    var band = document.querySelector('.marquee-mask');
    if (band && 'IntersectionObserver' in window) {
      var logoIO = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) {
          loadLogos();
          logoIO.disconnect();
        }
      }, { rootMargin: '400px' });
      logoIO.observe(band);
    } else {
      loadLogos();
    }
  }

  /* ---------- Footprint: category filter + map ---------- */
  /* Order must match the baked points array in js/libya-geo.js. */
  var SITES = [
    { cat: 'hq',   name: 'Tripoli',          d: 'Headquarters on Ibne Batuta St., Siyahiya, Tripoli — corporate leadership, engineering, procurement and project management for nationwide operations.' },
    { cat: 'hq',   name: 'Benghazi',         d: 'Regional branch office serving Eastern Libya — client liaison, logistics coordination and rapid mobilisation for the Sirte Basin and eastern concessions.' },
    { cat: 'camp', name: 'Shararah Camp',    d: 'Fully equipped operational camp at the Shararah Oilfield supporting long-term rehabilitation and construction works in the southwest.' },
    { cat: 'camp', name: 'Gialo Camp',       d: 'Remote camp at the Gialo Oilfield housing deployed technical teams serving the eastern producing fields.' },
    { cat: 'camp', name: 'Srir-Msella Camp', d: 'Southeastern camp serving the Srir and Messla fields — deep-desert logistics and multi-year maintenance support.' },
    { cat: 'site', name: 'Mellitah',         d: 'Measurement and automation works at the Mellitah complex, including the integration of international metering systems through local execution.' },
    { cat: 'site', name: 'Tobruk',           d: 'Export-terminal support at Marsa el-Harige near Tobruk, at Libya\u2019s eastern gateway.' },
    { cat: 'site', name: 'Dahra',            d: 'Maintenance and production-support works at the Dahra Oilfield in central Libya.' },
    { cat: 'site', name: 'Ras Lanuf',        d: 'Storage tank inspection, repair and replacement at the Ras Lanuf tank farm and terminal for Harouge Oil Operations.' },
    { cat: 'site', name: 'Nafoora',          d: 'Operations and maintenance support at the Nafoora Oilfield in the eastern Sirte Basin.' },
    { cat: 'site', name: 'Zelten',           d: 'Field works at the Zelten (Nasser) Oilfield, one of the Sirte Basin\u2019s long-established producing areas.' }
  ];

  var CATS = [
    { key: 'hq',   label: 'Headquarters & Branches' },
    { key: 'camp', label: 'Operational Camps' },
    { key: 'site', label: 'Project Sites' }
  ];

  var filterBar = document.querySelector('[data-map-filters]');
  var mapPanel = document.querySelector('[data-map-panel]');
  var mapDetail = document.querySelector('[data-map-detail]');
  // A page can open on another category, e.g. Projects opens on project sites.
  var activeCat = (filterBar && filterBar.getAttribute('data-map-default')) || 'hq';
  var activeSite = 0;
  var geo = null; // { path, pts: [[x,y], ...] } — indexes align with SITES

  function catLabel(key) {
    for (var i = 0; i < CATS.length; i++) if (CATS[i].key === key) return CATS[i].label;
    return '';
  }

  function indexesFor(cat) {
    var out = [];
    SITES.forEach(function (site, i) { if (site.cat === cat) out.push(i); });
    return out;
  }

  function renderFilters() {
    if (!filterBar) return;
    filterBar.innerHTML = '';
    CATS.forEach(function (cat) {
      var btn = document.createElement('button');
      btn.type = 'button';
      var on = cat.key === activeCat;
      btn.className = on ? 'is-active' : '';
      // A filter group, not a tablist: these control the map, not a panel.
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.innerHTML = cat.label + '<span class="n">' + indexesFor(cat.key).length + '</span>';
      btn.addEventListener('click', function () { setActiveCat(cat.key); });
      filterBar.appendChild(btn);
    });
  }

  function renderDetail() {
    if (!mapDetail) return;
    var site = SITES[activeSite];
    mapDetail.innerHTML =
      '<div class="cat">' + catLabel(site.cat) + '</div>' +
      '<h3>' + site.name + '</h3>' +
      '<p></p>';
    mapDetail.querySelector('p').textContent = site.d;
  }

  function renderMap() {
    if (!mapPanel) return;
    if (!geo) { mapPanel.innerHTML = ''; return; }

    var shown = indexesFor(activeCat);
    var pins = geo.pts;

    // Dashed arcs run from Tripoli (the HQ, index 0) out to each shown site.
    var links = shown.filter(function (i) { return i !== 0; }).map(function (i) {
      var x0 = pins[0][0], y0 = pins[0][1], x1 = pins[i][0], y1 = pins[i][1];
      var mx = (x0 + x1) / 2;
      var my = (y0 + y1) / 2 - Math.min(60, Math.hypot(x1 - x0, y1 - y0) * 0.18);
      return 'M' + x0.toFixed(1) + ',' + y0.toFixed(1) + ' Q' + mx.toFixed(1) + ',' + my.toFixed(1) + ' ' + x1.toFixed(1) + ',' + y1.toFixed(1);
    });

    mapPanel.innerHTML = [
      '<svg viewBox="0 0 800 640" aria-hidden="true">',
      '<path d="' + geo.path + '" fill="#dbe3e6" stroke="#b6c2c6" stroke-width="1.5" stroke-linejoin="round"></path>',
      links.map(function (d) {
        return '<path d="' + d + '" fill="none" stroke="#f26522" stroke-width="1.5" stroke-dasharray="3 8" stroke-linecap="round" opacity="0.45" style="animation:' + (reduceMotion ? 'none' : 'wzDash 1.6s linear infinite') + '"></path>';
      }).join(''),
      '</svg>'
    ].join('');

    shown.forEach(function (i) {
      var pt = pins[i];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-pin' + (i === activeSite ? ' is-active' : '');
      btn.style.left = (pt[0] / 8).toFixed(2) + '%';
      btn.style.top = (pt[1] / 6.4).toFixed(2) + '%';
      btn.setAttribute('aria-label', SITES[i].name);
      btn.title = SITES[i].name;
      btn.innerHTML = '<span class="dot"></span><span class="pin-name">' + SITES[i].name + '</span>';
      btn.addEventListener('click', function () { setActiveSite(i); });
      mapPanel.appendChild(btn);
    });
  }

  function setActiveSite(i) {
    activeSite = i;
    renderMap();
    renderDetail();
  }

  function setActiveCat(key) {
    activeCat = key;
    var first = indexesFor(key)[0];
    if (typeof first === 'number') activeSite = first;
    renderFilters();
    renderMap();
    renderDetail();
  }

  activeSite = indexesFor(activeCat)[0] || 0;
  renderFilters();
  renderDetail();

  // Geometry is pre-projected at build time (see js/libya-geo.js), so the map
  // draws immediately with no network request and no mapping library. If that
  // file is ever missing the section degrades to the filter and detail panel.
  /* ---------- Capabilities page: sticky console ---------- */
  /* The index item for the block nearest the top of the viewport is marked
     current; clicking an item scrolls to its block. */
  var capIndex = document.querySelector('[data-cap-index]');
  if (capIndex) {
    var capLinks = Array.prototype.slice.call(capIndex.querySelectorAll('[data-cap-link]'));
    var capBlocks = Array.prototype.slice.call(document.querySelectorAll('[data-cap-block]'));
    var capCurrentId = null;
    function setCapCurrent(id) {
      if (id === capCurrentId) return;
      var first = capCurrentId === null;
      capCurrentId = id;
      capLinks.forEach(function (a) {
        var on = a.getAttribute('href') === '#' + id;
        if (on) { a.setAttribute('aria-current', 'true'); } else { a.removeAttribute('aria-current'); }
        if (on && window.innerWidth <= 960) centerInRail(a, !first);
      });
    }
    var capTicking = false;
    function capTrack() {
      capTicking = false;
      // Current = the last block whose top has crossed the reading line.
      var line = window.innerHeight * 0.4, best = capBlocks[0];
      capBlocks.forEach(function (b) {
        if (b.getBoundingClientRect().top <= line) best = b;
      });
      if (best) setCapCurrent(best.id);
    }
    window.addEventListener('scroll', function () {
      if (!capTicking) { capTicking = true; requestAnimationFrame(capTrack); }
    }, { passive: true });
    capLinks.forEach(function (a) {
      a.addEventListener('click', function (e) {
        var target = document.getElementById(a.getAttribute('href').slice(1));
        if (!target) return;
        e.preventDefault();
        target.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
        history.replaceState(null, '', '#' + target.id);
        setCapCurrent(target.id);
      });
    });
    capTrack();
  }

  if (window.WAZEN_LIBYA && window.WAZEN_LIBYA.outline) {
    geo = { path: window.WAZEN_LIBYA.outline, pts: window.WAZEN_LIBYA.points };
    renderMap();
  }
})();

/* Track Record: filter project cards by lifecycle stage. A link such as
   track-record.html#build opens the page pre-filtered. */
(function () {
  var bar = document.querySelector('[data-project-filters]');
  if (!bar) return;
  var buttons = Array.prototype.slice.call(bar.querySelectorAll('[data-filter]'));
  var cards = Array.prototype.slice.call(document.querySelectorAll('[data-project]'));
  function apply(key) {
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-filter') === key ? 'true' : 'false'); });
    cards.forEach(function (c) { c.hidden = !(key === 'all' || c.getAttribute('data-cat') === key); });
  }
  buttons.forEach(function (b) {
    b.addEventListener('click', function () { apply(b.getAttribute('data-filter')); });
  });
  var hash = (location.hash || '').replace('#', '');
  if (['build', 'integrate', 'operate'].indexOf(hash) !== -1) apply(hash);
})();

/* Careers: vacancies live in Wazen's ERP. The panel links out by default and
   becomes an inline frame when data-embed="on" (needs the ERP to allow this
   site to frame it). */
(function () {
  var jobs = document.querySelector('[data-jobs]');
  if (!jobs || jobs.getAttribute('data-embed') !== 'on') return;
  var frame = document.createElement('iframe');
  frame.className = 'jobs-frame';
  frame.src = jobs.getAttribute('data-src');
  frame.title = 'Current vacancies at Wazen';
  frame.loading = 'lazy';
  jobs.parentNode.replaceChild(frame, jobs);
})();

/* Contact form. With no data-endpoint the message is handed to the visitor's
   email app; with one it is posted there and the result shown in place. */
(function () {
  var form = document.querySelector('[data-contact-form]');
  if (!form) return;
  var err = form.querySelector('[data-form-error]');
  var note = form.querySelector('[data-form-note]');
  function fail(msg, field) {
    err.textContent = msg; err.hidden = false;
    if (field) field.focus();
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = form.elements;
    var name = f['name'].value.trim(), company = f['company'].value.trim();
    var email = f['email'].value.trim(), message = f['message'].value.trim();
    err.hidden = true;
    if (!name) return fail('Enter your full name.', f['name']);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Enter an email address we can reply to.', f['email']);
    if (!message) return fail('Add a few details about your inquiry.', f['message']);
    var endpoint = form.getAttribute('data-endpoint');
    if (endpoint) {
      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      fetch(endpoint, { method: 'POST', headers: { 'Accept': 'application/json' }, body: new FormData(form) })
        .then(function (r) {
          if (!r.ok) throw new Error('send failed');
          form.reset();
          note.textContent = 'Inquiry sent. Our team will reply to ' + email + '.';
        })
        .catch(function () { fail('Your inquiry could not be sent. Email ' + form.getAttribute('data-to') + ' instead.'); })
        .then(function () { btn.disabled = false; });
      return;
    }
    var subject = 'Website inquiry from ' + name + (company ? ' (' + company + ')' : '');
    var body = message + '\n\n' + name + (company ? '\n' + company : '') + '\n' + email;
    location.href = 'mailto:' + form.getAttribute('data-to') +
      '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  });
})();

/* ---------- Motion pass (Nov 2026) ---------- */
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Homepage tabs: one underline that slides to the selected tab, so the
     change of section is visible as a movement rather than a swap. */
  var bar = document.querySelector('#company [data-tabbar]');
  if (bar) {
    var ink = document.createElement('span');
    ink.className = 'tab-ink'; ink.setAttribute('aria-hidden', 'true');
    bar.appendChild(ink); bar.classList.add('has-ink');
    var moveInk = function () {
      var on = bar.querySelector('[data-tab].is-active');
      if (!on) return;
      ink.style.width = on.offsetWidth + 'px';
      ink.style.transform = 'translateX(' + on.offsetLeft + 'px)';
    };
    new MutationObserver(moveInk).observe(bar, { attributes: true, subtree: true, attributeFilter: ['class'] });
    window.addEventListener('resize', moveInk);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveInk);
    moveInk();
  }

  /* Company history: the year rail fills as the reader moves through the
     periods, showing how far through the story they are. */
  var rail = document.querySelector('.hist-rail');
  var entries = rail ? document.querySelectorAll('.hist-entry') : [];
  if (rail && entries.length) {
    var ticking = false;
    var track = function () {
      ticking = false;
      var top = entries[0].getBoundingClientRect().top;
      var bottom = entries[entries.length - 1].getBoundingClientRect().bottom;
      var line = window.innerHeight * 0.4;
      var p = (line - top) / Math.max(1, bottom - top);
      rail.style.setProperty('--p', Math.max(0, Math.min(1, p)).toFixed(4));
    };
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(track); }
    }, { passive: true });
    track();
  }
})();


/* ---------- Project photo sliders (Dec 2026) ----------
   Every project card with more than one photo becomes a small slider:
   swipe or scroll sideways, arrows, dots, arrow keys. Adding a photo later
   only means adding another <img> inside .case-media. */
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  Array.prototype.forEach.call(document.querySelectorAll('.case-media'), function (media) {
    var imgs = Array.prototype.slice.call(media.querySelectorAll('img'));
    if (imgs.length < 2) return;
    var card = media.closest('.case');
    var title = card && card.querySelector('h3') ? card.querySelector('h3').textContent.trim() : 'Project';
    var track = document.createElement('div');
    track.className = 'case-track'; track.tabIndex = 0;
    track.setAttribute('role', 'group'); track.setAttribute('aria-roledescription', 'carousel');
    track.setAttribute('aria-label', title + ' photos');
    imgs.forEach(function (img, i) {
      var slide = document.createElement('div');
      slide.className = 'case-slide';
      slide.setAttribute('role', 'group');
      slide.setAttribute('aria-label', 'Photo ' + (i + 1) + ' of ' + imgs.length);
      slide.appendChild(img); track.appendChild(slide);
    });
    media.appendChild(track); media.classList.add('is-slider');
    var idx = 0;
    function mk(cls, label, html) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = cls; b.setAttribute('aria-label', label); b.innerHTML = html;
      media.appendChild(b); return b;
    }
    var arrow = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    var prev = mk('case-nav case-nav--prev', 'Previous photo', arrow);
    var next = mk('case-nav case-nav--next', 'Next photo', arrow);
    var dots = document.createElement('div'); dots.className = 'case-dots';
    var dotBtns = imgs.map(function (_, i) {
      var d = document.createElement('button');
      d.type = 'button'; d.className = 'case-dot'; d.setAttribute('aria-label', 'Show photo ' + (i + 1));
      d.addEventListener('click', function () { go(i); });
      dots.appendChild(d); return d;
    });
    media.appendChild(dots);
    function paint() {
      prev.disabled = idx === 0; next.disabled = idx === imgs.length - 1;
      dotBtns.forEach(function (d, i) { if (i === idx) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
    }
    function go(i) {
      i = Math.max(0, Math.min(imgs.length - 1, i));
      track.scrollTo({ left: i * track.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
    }
    prev.addEventListener('click', function () { go(idx - 1); });
    next.addEventListener('click', function () { go(idx + 1); });
    track.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(idx + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1); }
    });
    var st = false;
    track.addEventListener('scroll', function () {
      if (st) return; st = true;
      requestAnimationFrame(function () {
        st = false;
        var i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
        if (i !== idx) { idx = i; paint(); }
      });
    }, { passive: true });
    paint();
  });
})();
