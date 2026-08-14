/**
 * NeatSpace Selfcare — storefront engine
 * Classic script (not a module) so file:// and GitHub Pages both boot.
 * Catalog: fetch products.json, then fall back to #catalog-data.
 */
(function () {
  'use strict';

  var CATEGORIES = [
    'All',
    'Skincare Tools',
    'Massage & Relief',
    'Home Spa & Body Care',
    'Relaxation Accents',
  ];

  var PLACEHOLDER = 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000">' +
      '<rect width="800" height="1000" fill="#e8dfd0"/>' +
      '<path d="M400 360c8 110-50 182-152 216 88 13 138 68 152 186 14-118 64-173 152-186-102-34-160-106-152-216z" fill="#9bb8a4"/>' +
      '<text x="400" y="820" text-anchor="middle" fill="#2f4a3b" font-family="Georgia,serif" font-size="28">NeatSpace</text>' +
    '</svg>'
  );

  window.NS_IMG_FALLBACK = PLACEHOLDER;

  var state = {
    products: [],
    category: 'All',
    query: '',
    status: 'loading',
    modalId: null,
    lastFocus: null,
  };

  var els = {};
  var starSeq = 0;

  function on(node, eventName, handler, options) {
    if (!node || !node.addEventListener) return;
    node.addEventListener(eventName, handler, options);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function debounce(fn, wait) {
    var timer;
    return function () {
      var args = arguments;
      var ctx = this;
      window.clearTimeout(timer);
      timer = window.setTimeout(function () {
        fn.apply(ctx, args);
      }, wait || 140);
    };
  }

  function formatReviews(count) {
    var n = Number(count) || 0;
    return n.toLocaleString() + ' review' + (n === 1 ? '' : 's');
  }

  function starSvg(kind) {
    var uid = 'ns-half-' + (++starSeq);
    var cls = kind === 'empty' ? 'star-empty' : 'star';
    if (kind === 'half') {
      return '<svg class="' + cls + ' h-3.5 w-3.5" viewBox="0 0 20 20" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><defs><linearGradient id="' + uid + '"><stop offset="50%" stop-color="currentColor"/><stop offset="50%" stop-color="transparent"/></linearGradient></defs><path fill="url(#' + uid + ')" d="m10 2.4 2.2 4.6 5 .7-3.6 3.5.9 5.1L10 14l-4.5 2.3.9-5.1L2.8 7.7l5-.7L10 2.4Z"/></svg>';
    }
    var fill = kind === 'empty' ? 'none' : 'currentColor';
    return '<svg class="' + cls + ' h-3.5 w-3.5" viewBox="0 0 20 20" fill="' + fill + '" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="m10 2.4 2.2 4.6 5 .7-3.6 3.5.9 5.1L10 14l-4.5 2.3.9-5.1L2.8 7.7l5-.7L10 2.4Z"/></svg>';
  }

  function starsHtml(rating) {
    var n = Math.max(0, Math.min(5, Number(rating) || 0));
    var html = '';
    var i;
    for (i = 1; i <= 5; i += 1) {
      if (n >= i) html += starSvg('full');
      else if (n >= i - 0.5) html += starSvg('half');
      else html += starSvg('empty');
    }
    return html;
  }

  function applyImageFallback(img) {
    if (!img || img.getAttribute('data-fb') === '1') return;
    img.setAttribute('data-fb', '1');
    img.onerror = null;
    img.src = PLACEHOLDER;
    img.classList.add('object-contain', 'p-10');
  }

  function bindImageFallback(img) {
    if (!img) return;
    try { img.referrerPolicy = 'no-referrer'; } catch (err) { /* older WebKit */ }
    img.classList.remove('object-contain', 'p-10');
    img.removeAttribute('data-fb');
    img.onerror = function () { applyImageFallback(img); };
    if (img.complete && img.naturalWidth === 0 && img.getAttribute('src') && img.src.indexOf('data:image/svg+xml') !== 0) {
      applyImageFallback(img);
    }
  }

  function normalizeProduct(item) {
    if (!item || typeof item !== 'object') return null;
    var id = String(item.id || '').trim();
    if (!id) return null;
    return {
      id: id,
      title: String(item.title || 'Untitled ritual'),
      niche: String(item.niche || 'NeatSpace Selfcare'),
      category: String(item.category || 'Relaxation Accents'),
      price: String(item.price || ''),
      rating: String(item.rating == null ? '0' : item.rating),
      reviews_count: Number(item.reviews_count) || 0,
      image: String(item.image || ''),
      affiliate_url: String(item.affiliate_url || '#'),
      description: String(item.description || ''),
      is_featured: Boolean(item.is_featured),
    };
  }

  function ingest(data) {
    var list = Array.isArray(data) ? data : [];
    var next = [];
    var i;
    for (i = 0; i < list.length; i += 1) {
      var product = normalizeProduct(list[i]);
      if (product) next.push(product);
    }
    state.products = next;
    state.status = next.length ? 'ready' : 'error';
  }

  function readEmbeddedCatalog() {
    var node = document.getElementById('catalog-data');
    if (!node) return null;
    try {
      var data = JSON.parse(node.textContent || node.innerText || 'null');
      return Array.isArray(data) ? data : null;
    } catch (err) {
      return null;
    }
  }

  function visibleProducts() {
    var q = state.query.trim().toLowerCase();
    return state.products.filter(function (product) {
      var catOk = state.category === 'All' || product.category === state.category;
      if (!catOk) return false;
      if (!q) return true;
      return [product.title, product.description, product.category, product.niche]
        .some(function (field) {
          return String(field || '').toLowerCase().indexOf(q) !== -1;
        });
    });
  }

  function currentUrl() {
    return new URL(window.location.href);
  }

  function writeUrl(id, mode) {
    var url = currentUrl();
    if (id) url.searchParams.set('id', id);
    else url.searchParams.delete('id');
    if (url.href === window.location.href) return;
    var method = mode === 'replace' ? 'replaceState' : 'pushState';
    history[method]({ id: id || null }, '', url);
  }

  function toast(message) {
    if (!els.toast) return;
    els.toast.hidden = false;
    els.toast.textContent = message;
    window.clearTimeout(toast.timer);
    toast.timer = window.setTimeout(function () {
      if (els.toast) els.toast.hidden = true;
    }, 2400);
  }

  function renderSkeletons(count) {
    if (!els.grid) return;
    var n = count || 4;
    var html = '';
    var i;
    for (i = 0; i < n; i += 1) {
      html +=
        '<article class="overflow-hidden rounded-[1.6rem] border border-sage-800/5 bg-white/70" aria-hidden="true">' +
          '<div class="shimmer aspect-[4/5]"></div>' +
          '<div class="space-y-3 p-5">' +
            '<div class="shimmer h-3 w-24 rounded-full"></div>' +
            '<div class="shimmer h-5 w-11/12 rounded-full"></div>' +
            '<div class="shimmer h-4 w-1/3 rounded-full"></div>' +
            '<div class="shimmer h-10 w-full rounded-full"></div>' +
          '</div>' +
        '</article>';
    }
    els.grid.innerHTML = html;
  }

  function renderPills() {
    function make(target, compact) {
      if (!target) return;
      target.innerHTML = CATEGORIES.map(function (category) {
        var active = state.category === category;
        var base = compact
          ? 'pill whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-medium text-sage-700 hover:bg-sage-100'
          : 'pill whitespace-nowrap rounded-full border border-sage-800/10 bg-white/70 px-4 py-2 text-[13px] font-medium text-sage-700';
        return (
          '<button type="button" class="' + base + '" data-category="' + escapeHtml(category) + '" role="tab" aria-selected="' + active + '">' +
            escapeHtml(category) +
          '</button>'
        );
      }).join('');

      var buttons = target.querySelectorAll('[data-category]');
      var i;
      for (i = 0; i < buttons.length; i += 1) {
        buttons[i].classList.toggle('is-active', buttons[i].getAttribute('data-category') === state.category);
      }
    }

    make(els.pills, false);
    make(els.headerCats, true);
  }

  function cardHtml(product, index) {
    var featured = product.is_featured
      ? '<span class="absolute left-3 top-3 rounded-full bg-white/92 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-sage-700 shadow-card">Ritual pick</span>'
      : '';
    var delay = Math.min(index, 6) * 0.06;

    return (
      '<article class="product-card group flex flex-col overflow-hidden rounded-[1.6rem] border border-sage-800/8 bg-white/80 shadow-card rise" style="animation-delay: ' + delay + 's">' +
        '<button type="button" class="relative block aspect-[4/5] overflow-hidden bg-linen-200 text-left" data-open="' + escapeHtml(product.id) + '" aria-label="View ' + escapeHtml(product.title) + '">' +
          '<img src="' + escapeHtml(product.image) + '" alt="' + escapeHtml(product.title) + '" class="h-full w-full object-cover" loading="lazy" referrerpolicy="no-referrer" data-fallback onerror="if(!this.dataset.fb){this.dataset.fb=\'1\';this.onerror=null;this.src=window.NS_IMG_FALLBACK||this.src;this.classList.add(\'object-contain\',\'p-10\');}" />' +
          featured +
          '<span class="absolute bottom-3 left-3 rounded-full bg-linen-50/92 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-sage-700">' + escapeHtml(product.category) + '</span>' +
        '</button>' +
        '<div class="flex flex-1 flex-col p-5">' +
          '<div class="mb-2 flex items-center gap-1.5 text-xs">' +
            '<span class="flex items-center gap-0.5">' + starsHtml(product.rating) + '</span>' +
            '<span class="font-medium text-sage-800">' + escapeHtml(product.rating) + '</span>' +
            '<span class="font-light text-sage-500">(' + Number(product.reviews_count).toLocaleString() + ')</span>' +
          '</div>' +
          '<h3 class="font-display text-[1.35rem] leading-snug text-sage-900">' +
            '<button type="button" class="text-left hover:text-sage-700" data-open="' + escapeHtml(product.id) + '">' + escapeHtml(product.title) + '</button>' +
          '</h3>' +
          '<p class="mt-3 font-display text-2xl text-emerald-800">' + escapeHtml(product.price) + '</p>' +
          '<div class="mt-5 flex flex-col gap-2">' +
            '<button type="button" data-open="' + escapeHtml(product.id) + '" class="focus-ring inline-flex items-center justify-center gap-2 rounded-full bg-sage-800 px-4 py-2.5 text-sm font-medium text-linen-50 transition hover:bg-sage-700">' +
              'View Wellness Tool <span aria-hidden="true">→</span>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</article>'
    );
  }

  function updateMeta(items) {
    if (!els.meta) return;
    var total = state.products.length;
    var shown = items.length;
    var q = state.query.trim();

    if (state.status === 'loading') {
      els.meta.textContent = 'Gathering the collection…';
      return;
    }
    if (state.status === 'error') {
      els.meta.textContent = 'The collection could not be loaded.';
      return;
    }
    if (q && state.category !== 'All') {
      els.meta.textContent = shown + ' ' + (shown === 1 ? 'tool' : 'tools') + ' in ' + state.category + ' matching “' + q + '”';
    } else if (q) {
      els.meta.textContent = shown + ' ' + (shown === 1 ? 'match' : 'matches') + ' for “' + q + '”';
    } else if (state.category !== 'All') {
      els.meta.textContent = shown + ' ' + (shown === 1 ? 'tool' : 'tools') + ' in ' + state.category;
    } else {
      els.meta.textContent = total + ' quietly chosen ' + (total === 1 ? 'tool' : 'tools');
    }
  }

  function renderGrid() {
    if (!els.grid) return;

    if (state.status === 'loading') {
      if (els.error) els.error.hidden = true;
      if (els.empty) els.empty.hidden = true;
      renderSkeletons();
      updateMeta([]);
      return;
    }

    if (state.status === 'error') {
      els.grid.innerHTML = '';
      if (els.empty) els.empty.hidden = true;
      if (els.error) els.error.hidden = false;
      updateMeta([]);
      return;
    }

    if (els.error) els.error.hidden = true;
    var items = visibleProducts();
    updateMeta(items);

    if (!items.length) {
      els.grid.innerHTML = '';
      if (els.empty) els.empty.hidden = false;
      if (els.emptyCopy) {
        els.emptyCopy.textContent = state.query.trim()
          ? 'Nothing in this cabinet answers “' + state.query.trim() + '”. Try a softer word — roller, brush, mat, mist.'
          : 'Nothing lives in this category just yet. The full edit is still here.';
      }
      return;
    }

    if (els.empty) els.empty.hidden = true;
    els.grid.innerHTML = items.map(cardHtml).join('');
    var images = els.grid.querySelectorAll('img[data-fallback]');
    var i;
    for (i = 0; i < images.length; i += 1) bindImageFallback(images[i]);
  }

  function syncSearchFields() {
    if (els.search && els.search.value !== state.query) els.search.value = state.query;
    if (els.searchMobile && els.searchMobile.value !== state.query) els.searchMobile.value = state.query;
    if (els.searchClear) els.searchClear.hidden = !state.query;
  }

  function render() {
    renderPills();
    renderGrid();
    syncSearchFields();
  }

  function setCategory(category, options) {
    options = options || {};
    state.category = CATEGORIES.indexOf(category) !== -1 ? category : 'All';
    render();
    if (options.scroll && els.collection && els.collection.scrollIntoView) {
      els.collection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function setQuery(value) {
    state.query = value;
    render();
  }

  function getProduct(id) {
    var i;
    for (i = 0; i < state.products.length; i += 1) {
      if (state.products[i].id === id) return state.products[i];
    }
    return null;
  }

  function fillSpotlight(product) {
    if (els.spotTitle) els.spotTitle.textContent = product.title;
    if (els.spotCategory) els.spotCategory.textContent = product.category;
    if (els.spotDesc) els.spotDesc.textContent = product.description;
    if (els.spotPrice) els.spotPrice.textContent = product.price;
    if (els.spotRating) els.spotRating.textContent = product.rating;
    if (els.spotReviews) els.spotReviews.textContent = '· ' + formatReviews(product.reviews_count);
    if (els.spotStars) els.spotStars.innerHTML = starsHtml(product.rating);
    if (els.spotImage) {
      els.spotImage.alt = product.title;
      bindImageFallback(els.spotImage);
      els.spotImage.src = product.image || PLACEHOLDER;
    }
    if (els.spotAffiliate) els.spotAffiliate.href = product.affiliate_url;
    if (els.spotFeatured) els.spotFeatured.hidden = !product.is_featured;
    if (els.spotRelated) els.spotRelated.setAttribute('data-category', product.category);
  }

  function trapFocus(event) {
    if (!els.spotlight || els.spotlight.hidden || event.key !== 'Tab') return;
    var nodes = els.spotlight.querySelectorAll('a, button, input, [tabindex]:not([tabindex="-1"])');
    var focusable = [];
    var i;
    for (i = 0; i < nodes.length; i += 1) {
      if (!nodes[i].hasAttribute('disabled') && nodes[i].offsetParent !== null) focusable.push(nodes[i]);
    }
    if (!focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function openSpotlight(id, options) {
    options = options || {};
    var historyMode = options.historyMode || 'push';
    var product = getProduct(id);
    if (!product) {
      if (currentUrl().searchParams.get('id')) writeUrl(null, 'replace');
      toast('That ritual is no longer in the cabinet.');
      return;
    }
    if (!els.spotlight) return;

    state.modalId = product.id;
    state.lastFocus = document.activeElement;
    fillSpotlight(product);
    els.spotlight.hidden = false;
    els.spotlight.setAttribute('data-open', 'true');
    document.body.classList.add('modal-open');
    window.requestAnimationFrame(function () {
      if (els.spotClose) els.spotClose.focus();
    });

    if (historyMode === 'silent') return;
    var already = currentUrl().searchParams.get('id') === product.id;
    writeUrl(product.id, already || historyMode === 'replace' ? 'replace' : 'push');
  }

  function closeSpotlight(options) {
    options = options || {};
    var historyMode = options.historyMode || 'push';
    if (!els.spotlight || els.spotlight.hidden) return;
    state.modalId = null;
    els.spotlight.hidden = true;
    els.spotlight.setAttribute('data-open', 'false');
    document.body.classList.remove('modal-open');
    if (historyMode !== 'silent' && currentUrl().searchParams.get('id')) {
      writeUrl(null, historyMode);
    }
    if (state.lastFocus && typeof state.lastFocus.focus === 'function') {
      try { state.lastFocus.focus(); } catch (err) { /* detached node */ }
    }
  }

  function handleDeepLink(options) {
    options = options || {};
    var id = currentUrl().searchParams.get('id');
    if (id) {
      if (getProduct(id)) {
        openSpotlight(id, { historyMode: options.fromPop ? 'silent' : 'replace' });
      } else if (state.products.length) {
        closeSpotlight({ historyMode: 'silent' });
        writeUrl(null, 'replace');
        toast('That ritual is no longer in the cabinet.');
      }
      return;
    }
    closeSpotlight({ historyMode: 'silent' });
  }

  function copyRitualLink() {
    if (!state.modalId) return;
    var url = currentUrl();
    url.searchParams.set('id', state.modalId);
    var text = url.toString();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast('Ritual link copied — ready to pin.');
      }).catch(function () {
        toast('Copy the address bar to share this ritual.');
      });
      return;
    }
    toast('Copy the address bar to share this ritual.');
  }

  function catalogHref() {
    try {
      return new URL('products.json', window.location.href).toString();
    } catch (err) {
      return './products.json';
    }
  }

  function loadProducts() {
    state.status = 'loading';
    render();

    var embedded = readEmbeddedCatalog();

    function finishReady() {
      render();
      if (state.status === 'ready') handleDeepLink();
    }

    function useEmbeddedOrFail(error) {
      if (embedded) {
        ingest(embedded);
        finishReady();
        return;
      }
      console.error('NeatSpace catalog failed', error);
      state.status = 'error';
      render();
    }

    if (window.location.protocol === 'file:') {
      useEmbeddedOrFail(new Error('file protocol'));
      return;
    }

    fetch(catalogHref(), { cache: 'no-cache' }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    }).then(function (data) {
      if (!Array.isArray(data)) throw new Error('Invalid catalog');
      ingest(data);
      finishReady();
    }).catch(useEmbeddedOrFail);
  }

  function onGridClick(event) {
    var trigger = event.target.closest ? event.target.closest('[data-open]') : null;
    if (!trigger) return;
    openSpotlight(trigger.getAttribute('data-open'));
  }

  function onCategoryClick(event) {
    var btn = event.target.closest ? event.target.closest('[data-category]') : null;
    if (!btn) return;
    setCategory(btn.getAttribute('data-category'), { scroll: event.currentTarget === els.headerCats });
  }

  function cacheElements() {
    els.header = document.getElementById('site-header');
    els.search = document.getElementById('live-search');
    els.searchMobile = document.getElementById('live-search-mobile');
    els.searchClear = document.getElementById('search-clear');
    els.searchToggle = document.getElementById('search-toggle');
    els.mobileSearch = document.getElementById('mobile-search');
    els.headerCats = document.getElementById('header-cats');
    els.pills = document.getElementById('filter-pills');
    els.grid = document.getElementById('product-grid');
    els.meta = document.getElementById('result-meta');
    els.empty = document.getElementById('empty-state');
    els.emptyCopy = document.getElementById('empty-copy');
    els.error = document.getElementById('error-state');
    els.retry = document.getElementById('retry-fetch');
    els.reset = document.getElementById('reset-filters');
    els.collection = document.getElementById('collection');
    els.spotlight = document.getElementById('spotlight');
    els.spotClose = document.getElementById('spot-close');
    els.spotImage = document.getElementById('spot-image');
    els.spotTitle = document.getElementById('spot-title');
    els.spotCategory = document.getElementById('spot-category');
    els.spotDesc = document.getElementById('spot-desc');
    els.spotPrice = document.getElementById('spot-price');
    els.spotStars = document.getElementById('spot-stars');
    els.spotRating = document.getElementById('spot-rating');
    els.spotReviews = document.getElementById('spot-reviews');
    els.spotAffiliate = document.getElementById('spot-affiliate');
    els.spotRelated = document.getElementById('spot-related');
    els.spotCopy = document.getElementById('spot-copy');
    els.spotFeatured = document.getElementById('spot-featured');
    els.toast = document.getElementById('toast');
    els.year = document.getElementById('year');
  }

  function bindEvents() {
    var onSearch = debounce(function (event) {
      setQuery(event.target.value);
    }, 120);

    on(els.search, 'input', onSearch);
    on(els.searchMobile, 'input', function (event) {
      setQuery(event.target.value);
    });
    on(document.getElementById('search-form'), 'submit', function (event) {
      event.preventDefault();
    });
    on(els.searchClear, 'click', function () { setQuery(''); });
    on(els.searchToggle, 'click', function () {
      if (!els.mobileSearch) return;
      var open = els.mobileSearch.hidden;
      els.mobileSearch.hidden = !open;
      if (els.searchToggle) els.searchToggle.setAttribute('aria-expanded', String(open));
      if (open && els.searchMobile) els.searchMobile.focus();
    });

    on(els.pills, 'click', onCategoryClick);
    on(els.headerCats, 'click', onCategoryClick);
    on(els.grid, 'click', onGridClick);
    on(els.retry, 'click', loadProducts);
    on(els.reset, 'click', function () {
      state.query = '';
      setCategory('All');
    });

    var jumps = document.querySelectorAll('[data-jump-cat]');
    var i;
    for (i = 0; i < jumps.length; i += 1) {
      on(jumps[i], 'click', function () {
        setCategory(this.getAttribute('data-jump-cat'));
      });
    }

    on(els.spotClose, 'click', function () { closeSpotlight(); });
    on(els.spotlight, 'click', function (event) {
      if (event.target && event.target.getAttribute && event.target.getAttribute('data-close-spot') !== null) {
        closeSpotlight();
      }
    });
    on(els.spotRelated, 'click', function () {
      var category = els.spotRelated ? els.spotRelated.getAttribute('data-category') : 'All';
      closeSpotlight();
      state.query = '';
      setCategory(category, { scroll: true });
    });
    on(els.spotCopy, 'click', copyRitualLink);

    on(document, 'keydown', function (event) {
      if (event.key === 'Escape') closeSpotlight();
      if (event.key === '/' && event.target && ['INPUT', 'TEXTAREA'].indexOf(event.target.tagName) === -1) {
        event.preventDefault();
        if (window.matchMedia && window.matchMedia('(min-width: 768px)').matches) {
          if (els.search) els.search.focus();
        } else if (els.mobileSearch) {
          els.mobileSearch.hidden = false;
          if (els.searchToggle) els.searchToggle.setAttribute('aria-expanded', 'true');
          if (els.searchMobile) els.searchMobile.focus();
        }
      }
      trapFocus(event);
    });

    on(window, 'popstate', function () { handleDeepLink({ fromPop: true }); });
    on(window, 'scroll', function () {
      if (els.header) els.header.classList.toggle('is-scrolled', window.scrollY > 8);
    }, { passive: true });
  }

  function init() {
    try {
      cacheElements();
      if (els.year) els.year.textContent = String(new Date().getFullYear());
      bindEvents();
      renderSkeletons();
      loadProducts();
    } catch (err) {
      console.error('NeatSpace boot failed', err);
      try { loadProducts(); } catch (fatal) { console.error(fatal); }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
