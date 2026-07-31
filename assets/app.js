/* ============================================================
   YFF Catalog 2026 — Web Edition
   Vanilla JS, zero dependencies.
   ============================================================ */

(function () {
  'use strict';

  // ---------- DOM ----------
  const $ = (sel) => document.querySelector(sel);
  const els = {
    sidebar: $('#sidebar'),
    sidebarToggle: $('#sidebar-toggle'),
    chapterList: $('#chapter-list'),
    pageStage: $('#page-stage'),
    pageFrame: $('#page-frame'),
    pageImage: $('#page-image'),
    pageLoading: $('#page-loading'),
    pageCurrent: $('#page-current'),
    pageTotal: $('#page-total'),
    pageChapter: $('#page-chapter'),
    navPrev: $('#nav-prev'),
    navNext: $('#nav-next'),
    thumbRail: $('#thumb-rail'),
    railPrev: $('#rail-prev'),
    railNext: $('#rail-next'),
    fab: $('#contact-fab'),
    fabToggle: $('#fab-toggle'),
    fabMenu: $('#fab-menu'),
    shareBtn: $('#btn-share'),
    pdfBtn: $('#btn-download-pdf'),
    pdfModal: $('#pdf-modal'),
    modalClose: $('#modal-close'),
    toast: $('#toast'),
  };

  // ---------- STATE ----------
  const state = {
    catalog: null,
    pages: [],          // flat list of {page, chapter}
    chapterIndex: [],   // [{id, label, subtitle, pages:[{page,chapter}]}]
    currentIdx: 0,
    sidebarCollapsed: false,
  };

  // ---------- INIT ----------
  async function init() {
    // Auto-collapse sidebar on small screens
    if (window.innerWidth < 700) {
      state.sidebarCollapsed = true;
    }

    try {
      const res = await fetch('assets/catalog.json');
      if (!res.ok) throw new Error('catalog.json fetch failed: ' + res.status);
      state.catalog = await res.json();
    } catch (e) {
      console.error(e);
      showToast('Failed to load catalog data');
      return;
    }

    buildChapterIndex();
    buildSidebar();
    buildThumbRail();

    // Apply initial sidebar state
    if (state.sidebarCollapsed) {
      els.sidebar.classList.add('collapsed');
    }

    // Honor URL hash for deep linking: #62 = absolute page 62 (the page you see, 1-indexed)
    let startIdx = 0;
    const m = (window.location.hash || '').match(/^#(\d+)$/);
    if (m) {
      const requested = parseInt(m[1], 10) - 1;  // 1-indexed → 0-indexed
      if (requested >= 0 && requested < state.pages.length) startIdx = requested;
    }

    renderPage(startIdx);

    bindEvents();
    updateMeta();

    // Test helper: ?fab=1 opens the contact FAB on load
    if (/[?&]fab=1\b/.test(window.location.search)) {
      els.fab.classList.add('open');
    }
  }

  // ---------- INDEX ----------
  function buildChapterIndex() {
    // Flatten all chapters into a single navigable page list.
    // Each chapter may have a 'cover' (section divider) + 'pages'.
    // The global flat list contains ALL pages in display order,
    // each tagged with its chapter for sidebar highlighting.
    const flat = [];
    state.catalog.chapters.forEach((ch) => {
      const entry = {
        id: ch.id,
        label: ch.label,
        subtitle: ch.subtitle || '',
        cover: ch.cover,
        pages: [],     // global indexes within state.pages
      };
      const push = (pageNum, isSectionCover) => {
        const globalIdx = flat.length;
        flat.push({ page: pageNum, chapter: ch.id, isSectionCover });
        entry.pages.push(globalIdx);
      };
      if (ch.cover !== undefined) push(ch.cover, true);
      ch.pages.forEach((p) => {
        if (p === ch.cover) return; // skip duplicate
        push(p, false);
      });
      state.chapterIndex.push(entry);
    });
    state.pages = flat;
  }

  // ---------- SIDEBAR ----------
  function buildSidebar() {
    const html = state.chapterIndex.map((ch) => {
      const firstIdx = ch.pages[0];
      return `
        <button class="chapter-item" data-chapter="${ch.id}" data-idx="${firstIdx}">
          <span class="chapter-label">${escapeHtml(ch.label)}</span>
          ${ch.subtitle ? `<span class="chapter-subtitle">${escapeHtml(ch.subtitle)}</span>` : ''}
          <span class="chapter-pages">${ch.pages.length} page${ch.pages.length > 1 ? 's' : ''}</span>
        </button>
      `;
    }).join('');
    els.chapterList.innerHTML = html;

    els.chapterList.querySelectorAll('.chapter-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.idx, 10);
        if (!isNaN(idx)) {
          renderPage(idx);
          // On mobile, collapse after click
          if (window.innerWidth < 700 && !state.sidebarCollapsed) {
            toggleSidebar(true);
          }
        }
      });
    });
  }

  function toggleSidebar(forceState) {
    state.sidebarCollapsed = forceState !== undefined ? forceState : !state.sidebarCollapsed;
    els.sidebar.classList.toggle('collapsed', state.sidebarCollapsed);
  }

  // ---------- THUMBNAIL RAIL ----------
  function buildThumbRail() {
    const html = state.pages.map((p, idx) => {
      const thumb = `assets/pages/p${String(p.page).padStart(2, '0')}-thumb.jpg`;
      return `<button class="thumb" data-idx="${idx}" aria-label="Go to page ${p.page + 1}">
        <img src="${thumb}" alt="" loading="lazy">
      </button>`;
    }).join('');
    els.thumbRail.innerHTML = html;

    els.thumbRail.querySelectorAll('.thumb').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.idx, 10);
        if (!isNaN(idx)) renderPage(idx);
      });
    });
  }

  function updateRailActive(idx) {
    const active = els.thumbRail.querySelector('.thumb.active');
    if (active) active.classList.remove('active');
    const target = els.thumbRail.querySelector(`.thumb[data-idx="${idx}"]`);
    if (target) {
      target.classList.add('active');
      // Center the thumb in view
      const rail = els.thumbRail;
      const targetCenter = target.offsetLeft + target.offsetWidth / 2;
      const railCenter = rail.scrollLeft + rail.clientWidth / 2;
      rail.scrollTo({ left: rail.scrollLeft + (targetCenter - railCenter), behavior: 'smooth' });
    }
  }

  function updateSidebarActive(chapterId) {
    const active = els.chapterList.querySelector('.chapter-item.active');
    if (active) active.classList.remove('active');
    const target = els.chapterList.querySelector(`.chapter-item[data-chapter="${chapterId}"]`);
    if (target) target.classList.add('active');
  }

  // ---------- PAGE RENDER ----------
  let imgLoadToken = 0;

  function renderPage(idx) {
    if (idx < 0 || idx >= state.pages.length) return;
    const p = state.pages[idx];
    state.currentIdx = idx;

    // Sync URL hash (deep linkable, replaceState to avoid history spam)
    const newHash = '#' + (p.page + 1);
    if (window.location.hash !== newHash) {
      try { history.replaceState(null, '', newHash); } catch {}
    }

    const token = ++imgLoadToken;
    els.pageImage.classList.add('loading');
    els.pageLoading.classList.remove('hidden');

    const fullImg = new Image();
    fullImg.onload = () => {
      if (token !== imgLoadToken) return;
      els.pageImage.src = fullImg.src;
      els.pageImage.classList.remove('loading');
      els.pageLoading.classList.add('hidden');
    };
    fullImg.onerror = () => {
      if (token !== imgLoadToken) return;
      els.pageLoading.classList.add('hidden');
      showToast('Image failed to load');
    };
    fullImg.src = `assets/pages/p${String(p.page).padStart(2, '0')}.jpg`;

    updateRailActive(idx);
    updateSidebarActive(p.chapter);
    updateMeta();
    updateNavButtons();
  }

  function updateMeta() {
    const p = state.pages[state.currentIdx];
    const chapter = state.chapterIndex.find(ch => ch.id === p.chapter);
    els.pageCurrent.textContent = p.page + 1; // 1-indexed for display
    els.pageTotal.textContent = state.pages.length;
    els.pageChapter.textContent = chapter ? (chapter.subtitle ? `${chapter.label} · ${chapter.subtitle}` : chapter.label) : '';
    document.title = `YFF Catalog 2026 — Page ${p.page + 1} / ${state.pages.length}`;
  }

  function updateNavButtons() {
    els.navPrev.disabled = state.currentIdx <= 0;
    els.navNext.disabled = state.currentIdx >= state.pages.length - 1;
  }

  // ---------- EVENTS ----------
  function bindEvents() {
    // Prev/Next
    els.navPrev.addEventListener('click', () => {
      if (state.currentIdx > 0) renderPage(state.currentIdx - 1);
    });
    els.navNext.addEventListener('click', () => {
      if (state.currentIdx < state.pages.length - 1) renderPage(state.currentIdx + 1);
    });

    // Keyboard nav
    document.addEventListener('keydown', (e) => {
      // Don't intercept when typing in inputs
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        if (state.currentIdx > 0) renderPage(state.currentIdx - 1);
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        if (state.currentIdx < state.pages.length - 1) renderPage(state.currentIdx + 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        renderPage(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        renderPage(state.pages.length - 1);
      } else if (e.key === 'Escape') {
        if (els.fab.classList.contains('open')) {
          els.fab.classList.remove('open');
        }
        if (!els.pdfModal.hidden) {
          els.pdfModal.hidden = true;
        }
      }
    });

    // Sidebar toggle
    els.sidebarToggle.addEventListener('click', () => toggleSidebar());

    // Thumbnail rail scroll buttons
    els.railPrev.addEventListener('click', () => {
      els.thumbRail.scrollBy({ left: -300, behavior: 'smooth' });
    });
    els.railNext.addEventListener('click', () => {
      els.thumbRail.scrollBy({ left: 300, behavior: 'smooth' });
    });

    // FAB — toggle + drag-to-reposition (with localStorage memory)
    setupFab();

    document.addEventListener('click', (e) => {
      if (els.fab.classList.contains('open') && !els.fab.contains(e.target)) {
        els.fab.classList.remove('open');
      }
    });

    // Share
    els.shareBtn.addEventListener('click', async () => {
      const url = window.location.href;
      try {
        await navigator.clipboard.writeText(url);
        showToast('Link copied to clipboard');
      } catch {
        // Fallback
        const ta = document.createElement('textarea');
        ta.value = url;
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
          showToast('Link copied to clipboard');
        } catch {
          showToast('Copy failed — please copy from address bar');
        }
        document.body.removeChild(ta);
      }
    });

    // PDF modal
    els.pdfBtn.addEventListener('click', () => {
      els.pdfModal.hidden = false;
    });
    els.modalClose.addEventListener('click', () => {
      els.pdfModal.hidden = true;
    });
    els.pdfModal.addEventListener('click', (e) => {
      if (e.target === els.pdfModal) els.pdfModal.hidden = true;
    });

    // Touch swipe on main viewer
    let touchStartX = 0;
    let touchStartY = 0;
    els.pageStage.addEventListener('touchstart', (e) => {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });
    els.pageStage.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
        if (dx > 0) {
          if (state.currentIdx > 0) renderPage(state.currentIdx - 1);
        } else {
          if (state.currentIdx < state.pages.length - 1) renderPage(state.currentIdx + 1);
        }
      }
    }, { passive: true });

    // Mouse wheel horizontal on the rail
    els.thumbRail.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaX) < Math.abs(e.deltaY)) {
        e.preventDefault();
        els.thumbRail.scrollLeft += e.deltaY;
      }
    }, { passive: false });

    // Resize
    let resizeRaf = null;
    window.addEventListener('resize', () => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        // Collapse sidebar on mobile by default
        if (window.innerWidth < 700 && !state.sidebarCollapsed) {
          // keep state
        }
      });
    });
  }

  // ---------- FAB (toggle + drag-to-reposition) ----------
  function setupFab() {
    const FAB_POS_KEY = 'yff-catalog-fab-pos';
    const DRAG_THRESHOLD = 5; // px — below this, treat as click; above, as drag

    // Restore saved position (if any and within viewport)
    try {
      const saved = JSON.parse(localStorage.getItem(FAB_POS_KEY) || 'null');
      if (saved && typeof saved.right === 'number' && typeof saved.bottom === 'number') {
        const maxRight = window.innerWidth - 60;
        const maxBottom = window.innerHeight - 60;
        if (saved.right >= 0 && saved.right <= maxRight &&
            saved.bottom >= 0 && saved.bottom <= maxBottom) {
          els.fab.style.right = saved.right + 'px';
          els.fab.style.bottom = saved.bottom + 'px';
        }
      }
    } catch (_) { /* ignore */ }

    els.fab.classList.add('draggable');

    // Click vs drag detection
    let pointerDown = false;
    let dragStarted = false;
    let startX = 0, startY = 0;
    let startRight = 0, startBottom = 0;
    let pid = null;

    function getPos(e) {
      if (e.touches && e.touches[0]) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
      if (e.changedTouches && e.changedTouches[0]) return { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
      return { x: e.clientX, y: e.clientY };
    }

    function onDown(e) {
      // Only initiate drag from the fab-toggle button (header area)
      if (e.target.closest('.fab-item')) return; // ignore clicks on menu items
      pointerDown = true;
      dragStarted = false;
      pid = e.pointerId !== undefined ? e.pointerId : null;
      const p = getPos(e);
      startX = p.x;
      startY = p.y;
      const rect = els.fab.getBoundingClientRect();
      // distance from pointer to fab's bottom-right corner
      startRight = window.innerWidth - rect.right;
      startBottom = window.innerHeight - rect.bottom;
    }

    function onMove(e) {
      if (!pointerDown) return;
      const p = getPos(e);
      const dx = p.x - startX;
      const dy = p.y - startY;

      if (!dragStarted && (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD)) {
        dragStarted = true;
        els.fab.classList.add('is-dragging');
        // Close menu while dragging
        els.fab.classList.remove('open');
      }

      if (dragStarted) {
        e.preventDefault();
        // New position: clamp inside viewport
        const fabW = els.fab.offsetWidth || 160;
        const fabH = els.fab.offsetHeight || 48;
        const maxRight = window.innerWidth - fabW - 4;
        const maxBottom = window.innerHeight - fabH - 4;
        let newRight = startRight - dx;
        let newBottom = startBottom - dy;
        newRight = Math.max(4, Math.min(maxRight, newRight));
        newBottom = Math.max(4, Math.min(maxBottom, newBottom));
        els.fab.style.right = newRight + 'px';
        els.fab.style.bottom = newBottom + 'px';
      }
    }

    function onUp() {
      if (!pointerDown) return;
      pointerDown = false;
      els.fab.classList.remove('is-dragging');

      if (dragStarted) {
        // Persist position
        const rect = els.fab.getBoundingClientRect();
        const right = window.innerWidth - rect.right;
        const bottom = window.innerHeight - rect.bottom;
        try {
          localStorage.setItem(FAB_POS_KEY, JSON.stringify({ right, bottom }));
        } catch (_) { /* private mode etc */ }
        // Mark so subsequent click event is suppressed
        els.fab.dataset.justDragged = '1';
        setTimeout(() => { els.fab.dataset.justDragged = '0'; }, 50);
      }
      dragStarted = false;
    }

    // Pointer events cover mouse + touch + pen (modern browsers)
    if (window.PointerEvent) {
      els.fabToggle.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    } else {
      // Fallback for older browsers
      els.fabToggle.addEventListener('mousedown', onDown);
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
      els.fabToggle.addEventListener('touchstart', onDown, { passive: true });
      window.addEventListener('touchmove', onMove, { passive: false });
      window.addEventListener('touchend', onUp);
      window.addEventListener('touchcancel', onUp);
    }

    // Click on toggle — toggle menu ONLY if it was a click (not a drag)
    els.fabToggle.addEventListener('click', (e) => {
      // After a drag, the pointerdown→click sequence still fires; we need to
      // suppress the menu toggle when the user actually dragged.
      if (els.fab.dataset.justDragged === '1') {
        els.fab.dataset.justDragged = '0';
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      els.fab.classList.toggle('open');
    });
  }

  // ---------- TOAST ----------
  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2200);
  }

  // ---------- UTIL ----------
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  // ---------- BOOT ----------
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();