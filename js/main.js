/**
 * Proyecto Solar — Controlador de navegación espacial, haz interactivo y feeds en vivo
 */
(function () {
  'use strict';

  const cfg = window.PROYECTO_SOLAR_CONFIG;
  const feeds = window.ProyectoSolarFeeds;

  const VIEWS = ['senal', 'articulos', 'casos', 'solarapp', 'archivo'];
  let activeView = 'senal';

  const dateFormatter = new Intl.DateTimeFormat('es-CO', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return Number.isNaN(d.getTime()) ? '' : dateFormatter.format(d);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (typeof text === 'string') node.textContent = text;
    return node;
  }

  function setStatus(id, text, state) {
    const node = document.getElementById(id);
    if (!node) return;
    node.textContent = text;
    node.classList.remove('is-live', 'is-error');
    if (state === 'live') node.classList.add('is-live');
    if (state === 'error') node.classList.add('is-error');
  }

  /* ------------------------------------------------------------------------
     1. Haz de luz interactivo (efecto cuarto oscuro sobre Background-01.jpg)
     ------------------------------------------------------------------------ */
  function initSpotlight() {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    window.addEventListener(
      'pointermove',
      (e) => {
        document.documentElement.style.setProperty('--mx', `${e.clientX}px`);
        document.documentElement.style.setProperty('--my', `${e.clientY}px`);
      },
      { passive: true }
    );
  }

  /* ------------------------------------------------------------------------
     2. Navegación espacial: Dock + Riel derecho + Overlay Índice + Teclado
     ------------------------------------------------------------------------ */
  const overlay = document.getElementById('index-overlay');
  const indexTrigger = document.getElementById('index-trigger');
  const indexClose = document.getElementById('index-close');

  function openOverlay() {
    if (!overlay) return;
    overlay.hidden = false;
    indexTrigger?.setAttribute('aria-expanded', 'true');
    indexClose?.focus();
  }

  function closeOverlay() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    indexTrigger?.setAttribute('aria-expanded', 'false');
    indexTrigger?.focus();
  }

  function switchView(viewName, focusBlockId) {
    if (!VIEWS.includes(viewName)) return;
    activeView = viewName;
    document.body.dataset.activeView = viewName;

    document.querySelectorAll('.view').forEach((sec) => {
      const isTarget = sec.dataset.view === viewName;
      sec.hidden = !isTarget;
      sec.classList.toggle('is-active', isTarget);
    });

    document.querySelectorAll('.dock-item, .rail-tick').forEach((btn) => {
      const isTarget = btn.dataset.viewTarget === viewName;
      btn.classList.toggle('is-active', isTarget);
      if (btn.classList.contains('dock-item')) {
        if (isTarget) btn.setAttribute('aria-current', 'page');
        else btn.removeAttribute('aria-current');
      }
    });

    if (window.location.hash !== `#${viewName}`) {
      history.replaceState(null, '', `#${viewName}`);
    }

    closeOverlay();
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (viewName === 'casos') {
      window.ProyectoSolarCases?.onViewActivated();
    }

    if (focusBlockId) {
      requestAnimationFrame(() => {
        const block = document.getElementById(focusBlockId);
        if (block) block.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }

  function initNavigation() {
    document.querySelectorAll('[data-view-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchView(btn.dataset.viewTarget, btn.dataset.focusBlock);
      });
    });

    indexTrigger?.addEventListener('click', () => {
      if (overlay?.hidden) openOverlay();
      else closeOverlay();
    });

    indexClose?.addEventListener('click', closeOverlay);

    // Atajos de teclado: 1/2/3, Flechas ←/→, '/' para Índice, Escape para cerrar
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA';

      if (e.key === 'Escape') {
        closeOverlay();
        return;
      }

      if (typing) return;

      if (e.key === '/' || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        if (overlay?.hidden) openOverlay();
        else closeOverlay();
        return;
      }

      if (!overlay?.hidden) return;

      if (e.key === '1') switchView('senal');
      else if (e.key === '2') switchView('articulos');
      else if (e.key === '3') switchView('casos');
      else if (e.key === '4') switchView('solarapp');
      else if (e.key === '5') switchView('archivo');
      else if (e.key === 'ArrowRight') {
        const next = VIEWS[(VIEWS.indexOf(activeView) + 1) % VIEWS.length];
        switchView(next);
      } else if (e.key === 'ArrowLeft') {
        const prev = VIEWS[(VIEWS.indexOf(activeView) - 1 + VIEWS.length) % VIEWS.length];
        switchView(prev);
      }
    });

    // Respetar hash inicial (#articulos, #archivo)
    const initialHash = window.location.hash.replace('#', '');
    if (VIEWS.includes(initialHash)) {
      switchView(initialHash);
    }

    // Aplicar enlaces sociales y aportes configurables
    if (cfg.social?.instagramUrl) {
      const aIg = document.getElementById('archive-instagram');
      const oIg = document.getElementById('overlay-instagram');
      if (aIg) aIg.href = cfg.social.instagramUrl;
      if (oIg) oIg.href = cfg.social.instagramUrl;
    }

    if (Array.isArray(cfg.supportLinks) && cfg.supportLinks.length) {
      const stack = document.getElementById('support-links');
      if (stack) {
        cfg.supportLinks.forEach((item) => {
          const link = el('a', 'stack-link');
          link.href = item.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.append(el('span', '', item.label), el('span', 'mono-label accent-yellow', 'APOYAR ↗'));
          stack.prepend(link);
        });
      }
    }
  }

  /* ------------------------------------------------------------------------
     3. Reproductor de Cine (<dialog>)
     ------------------------------------------------------------------------ */
  const videoDialog = document.getElementById('video-dialog');
  const dialogTitle = document.getElementById('dialog-video-title');
  const dialogPlayer = document.getElementById('dialog-player-wrap');
  const dialogYtLink = document.getElementById('dialog-youtube-link');
  const dialogClose = document.getElementById('dialog-close');

  function openVideoModal(video) {
    if (!videoDialog || !video.id) {
      if (video.link) window.open(video.link, '_blank', 'noopener,noreferrer');
      return;
    }

    dialogTitle.textContent = video.title;
    dialogYtLink.href = video.link || `https://www.youtube.com/watch?v=${video.id}`;
    dialogPlayer.replaceChildren();

    const iframe = document.createElement('iframe');
    iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.id)}?autoplay=1&rel=0`;
    iframe.title = video.title;
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    iframe.allowFullscreen = true;
    dialogPlayer.appendChild(iframe);

    videoDialog.showModal();
  }

  function closeVideoModal() {
    if (!videoDialog) return;
    dialogPlayer.replaceChildren();
    if (videoDialog.open) videoDialog.close();
  }

  dialogClose?.addEventListener('click', closeVideoModal);
  videoDialog?.addEventListener('close', () => dialogPlayer.replaceChildren());
  videoDialog?.addEventListener('click', (e) => {
    if (e.target === videoDialog) closeVideoModal();
  });

  /* ------------------------------------------------------------------------
     4. Renderizado YouTube (@TheSolarP)
     ------------------------------------------------------------------------ */
  function buildStandbyMonitor(title, desc, ctaLabel, ctaUrl) {
    const wrap = el('div', 'standby-monitor');

    const visual = el('div', 'standby-visual');
    visual.append(
      el('span', 'crosshair tl'),
      el('span', 'crosshair tr'),
      el('span', 'crosshair bl'),
      el('span', 'crosshair br'),
      el('span', 'radar-ring'),
      el('span', 'radar-ring r2')
    );

    const emblem = document.createElement('img');
    emblem.src = 'img/proyectosolar.png';
    emblem.alt = 'Proyecto Solar';
    emblem.className = 'standby-emblem';
    emblem.width = 84;
    emblem.height = 84;
    visual.appendChild(emblem);

    const copy = el('div', 'standby-copy');
    copy.append(
      el('span', 'mono-label accent-cyan', 'FRECUENCIA ACTIVA // CANAL VINCULADO'),
      el('h2', 'standby-heading', title),
      el('p', 'standby-desc', desc)
    );

    const cta = el('a', 'text-cmd accent-yellow', ctaLabel);
    cta.href = ctaUrl;
    cta.target = '_blank';
    cta.rel = 'noopener noreferrer';
    cta.style.alignSelf = 'flex-start';
    copy.appendChild(cta);

    wrap.append(visual, copy);
    return wrap;
  }

  function buildFeaturedCinema(video) {
    const split = el('div', 'cinema-split');

    const screen = el('button', 'cinema-screen');
    screen.type = 'button';
    screen.setAttribute('aria-label', `Reproducir ${video.title}`);
    screen.addEventListener('click', () => openVideoModal(video));

    const img = document.createElement('img');
    img.src = video.thumbnail || `https://i.ytimg.com/vi/${video.id}/maxresdefault.jpg`;
    img.alt = video.title;
    screen.append(
      img,
      el('span', 'crosshair tl'),
      el('span', 'crosshair tr'),
      el('span', 'crosshair bl'),
      el('span', 'crosshair br'),
      el('span', 'cinema-play')
    );

    const notes = el('div', 'cinema-notes');
    const top = el('div');
    top.append(
      el('span', 'mono-label accent-yellow', `ÚLTIMA TRANSMISIÓN · ${formatDate(video.published) || 'RECIENTE'}`),
      el('h2', 'cinema-title', video.title)
    );
    if (video.description) {
      top.appendChild(el('p', 'cinema-desc', video.description));
    }

    const actions = el('div', 'cinema-actions');
    const playCmd = el('button', 'text-cmd accent-yellow', '▶ Reproducir aquí');
    playCmd.type = 'button';
    playCmd.addEventListener('click', () => openVideoModal(video));

    const extCmd = el('a', 'text-cmd', 'Ver en YouTube ↗');
    extCmd.href = video.link;
    extCmd.target = '_blank';
    extCmd.rel = 'noopener noreferrer';

    actions.append(playCmd, extCmd);
    notes.append(top, actions);
    split.append(screen, notes);
    return split;
  }

  function buildStripItem(video, idx) {
    const btn = el('button', 'strip-item');
    btn.type = 'button';
    btn.addEventListener('click', () => openVideoModal(video));

    const thumb = el('div', 'strip-thumb');
    const img = document.createElement('img');
    img.src = video.thumbnail || `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
    img.alt = video.title;
    img.loading = 'lazy';
    thumb.appendChild(img);

    const body = el('div', 'strip-body');
    const num = String(idx + 2).padStart(2, '0');
    body.append(
      el('span', 'mono-label', `${num} · ${formatDate(video.published) || 'YOUTUBE'}`),
      el('h3', 'strip-title', video.title)
    );

    btn.append(thumb, body);
    return btn;
  }

  async function renderYouTube() {
    const featured = document.getElementById('youtube-featured');
    const strip = document.getElementById('youtube-strip');
    if (!featured || !strip) return;

    setStatus('youtube-status', 'Rastreando @TheSolarP…');
    strip.replaceChildren();

    try {
      const { items } = await feeds.loadYouTube(cfg.youtube);
      featured.replaceChildren();

      if (!items.length) {
        setStatus('youtube-status', 'Enlace activo · En espera de primera señal', 'live');
        featured.appendChild(
          buildStandbyMonitor(
            'Esperando la próxima transmisión de @TheSolarP',
            'El canal oficial de YouTube está enlazado en tiempo real. Cada vez que publiques un video, aparecerá aquí automáticamente con reproductor integrado.',
            'Abrir canal @TheSolarP ↗',
            cfg.youtube.channelUrl
          )
        );
        return;
      }

      setStatus('youtube-status', `Enlace activo · ${items.length} ${items.length === 1 ? 'registro' : 'registros'}`, 'live');
      const [latest, ...rest] = items;
      featured.appendChild(buildFeaturedCinema(latest));
      rest.forEach((v, i) => strip.appendChild(buildStripItem(v, i)));
    } catch {
      setStatus('youtube-status', 'Señal intermitente', 'error');
      featured.replaceChildren(
        buildStandbyMonitor(
          'Accede directamente al canal @TheSolarP',
          'No se pudo sincronizar el feed en este instante, pero puedes abrir el canal oficial directamente en YouTube.',
          'Ir a YouTube ↗',
          cfg.youtube.channelUrl
        )
      );
    }
  }

  /* ------------------------------------------------------------------------
     5. Renderizado Artículos (Medium @proyectosolar)
     ------------------------------------------------------------------------ */
  function buildDossierRow(article, index) {
    const row = el('a', `dossier-row${article.thumbnail ? ' has-thumb' : ''}`);
    row.href = article.link;
    row.target = '_blank';
    row.rel = 'noopener noreferrer';

    const num = el('span', 'dossier-num', String(index + 1).padStart(2, '0'));

    const textCol = el('div', 'dossier-text-col');
    textCol.append(
      el('h3', 'dossier-title', article.title),
      el('p', 'dossier-excerpt', article.excerpt || 'Leer publicación completa en Medium.')
    );

    const meta = el('div', 'dossier-meta');
    meta.append(
      el('span', 'mono-label', formatDate(article.published) || 'MEDIUM'),
      el('span', 'mono-label accent-yellow', 'LEER ↗')
    );

    row.append(num);
    if (article.thumbnail) {
      const thumbWrap = el('div', 'dossier-thumb');
      const img = document.createElement('img');
      img.src = article.thumbnail;
      img.alt = article.title;
      img.loading = 'lazy';
      thumbWrap.appendChild(img);
      row.append(thumbWrap);
    }
    row.append(textCol, meta);
    return row;
  }

  function buildDossierEmpty(title, desc) {
    const wrap = el('div', 'dossier-empty');

    const left = el('div');
    const bars = el('div', 'redacted-bars');
    bars.append(el('span'), el('span'), el('span'));
    left.append(
      bars,
      el('h3', 'standby-heading', title),
      el('p', 'standby-desc', desc)
    );

    const link = el('a', 'text-cmd accent-yellow', 'Seguir en Medium ↗');
    link.href = cfg.medium.profileUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';

    wrap.append(left, link);
    return wrap;
  }

  async function renderMedium() {
    const list = document.getElementById('medium-list');
    if (!list) return;

    setStatus('medium-status', 'Consultando RSS de Medium…');

    try {
      const { items } = await feeds.loadMedium(cfg.medium);
      list.replaceChildren();

      if (!items.length) {
        setStatus('medium-status', 'RSS activo · Carpeta lista', 'live');
        list.appendChild(
          buildDossierEmpty(
            'Expediente abierto — sin artículos publicados aún',
            'Esta sección lee automáticamente el RSS de medium.com/@proyectosolar. En cuanto publiques tu primer texto, aparecerá catalogado aquí.'
          )
        );
        return;
      }

      setStatus('medium-status', `En vivo · ${items.length} ${items.length === 1 ? 'expediente' : 'expedientes'}`, 'live');
      items.forEach((art, idx) => list.appendChild(buildDossierRow(art, idx)));
    } catch {
      setStatus('medium-status', 'Feed temporalmente inaccesible', 'error');
      list.replaceChildren(
        buildDossierEmpty(
          'Explora los artículos en Medium',
          'No fue posible sincronizar el RSS en este instante. Puedes leer las publicaciones directamente en medium.com/@proyectosolar.'
        )
      );
    }
  }

  /* ------------------------------------------------------------------------
     6. Newsletter
     ------------------------------------------------------------------------ */
  function initNewsletter() {
    const form = document.getElementById('newsletter-form');
    const input = document.getElementById('newsletter-email');
    const feedback = document.getElementById('newsletter-feedback');
    if (!form || !input || !feedback) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = input.value.trim();

      if (!email || !input.checkValidity()) {
        feedback.textContent = 'INGRESA UN CORREO VÁLIDO.';
        input.focus();
        return;
      }

      if (cfg.newsletter?.endpoint) {
        feedback.textContent = 'TRANSMITIENDO…';
        try {
          const res = await fetch(cfg.newsletter.endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ email }),
          });
          if (!res.ok) throw new Error();
          feedback.textContent = 'REGISTRO CONFIRMADO.';
          form.reset();
        } catch {
          feedback.textContent = 'ERROR DE ENVÍO. INTENTA MÁS TARDE.';
        }
      } else {
        feedback.textContent = 'LISTO — CONECTA TU ENDPOINT EN JS/CONFIG.JS.';
        form.reset();
      }
    });
  }

  function init() {
    initSpotlight();
    initNavigation();
    initNewsletter();

    document.getElementById('refresh-youtube')?.addEventListener('click', renderYouTube);
    document.getElementById('refresh-medium')?.addEventListener('click', renderMedium);

    renderYouTube();
    renderMedium();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
