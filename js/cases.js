/**
 * Proyecto Solar — Bitácora interactiva de Casos UAP
 * - Mapa oscuro interactivo (Leaflet + CartoDB Dark Matter)
 * - Reporte de caso con 5 preguntas rápidas + diagnóstico automático + ubicación + foto
 * - Votación comunitaria de hipótesis por caso
 */
(function () {
  'use strict';

  const STORAGE_CASES_KEY = 'ps_uap_cases_v1';
  const STORAGE_VOTES_KEY = 'ps_uap_votes_v1';

  const HYPOTHESES = [
    { id: 'uap', label: 'Origen no humano / UAP' },
    { id: 'tech', label: 'Tecnología experimental' },
    { id: 'natural', label: 'Fenómeno natural / atmosférico' },
    { id: 'conventional', label: 'Satélite / Dron / Confusión' },
  ];

  const SEED_CASES = [
    {
      id: 'PS-001',
      title: 'Luces estacionarias sobre el Altiplano Cundiboyacense',
      location: 'Villa de Leyva, Boyacá',
      date: '2026-11-18',
      lat: 5.6365,
      lng: -73.5241,
      answers: {
        shape: 'Formación de luces',
        motion: 'Estático / flotando',
        sound: 'Silencio total',
        timeOfDay: 'Noche despejada',
        duration: 'Más de 2 min',
      },
      classification: 'ALTA ANOMALÍA',
      notes: 'Tres luces blancas en triángulo mantuvieron posición fija durante 4 minutos sin parpadeo aeronáutico y luego ascendieron verticalmente en silencio.',
      photo: '',
      votes: { uap: 14, tech: 5, natural: 2, conventional: 3 },
    },
    {
      id: 'PS-002',
      title: 'Esfera metálica silenciosa cruzando el valle',
      location: 'Medellín, Antioquia',
      date: '2026-12-03',
      lat: 6.2442,
      lng: -75.5812,
      answers: {
        shape: 'Objeto metálico',
        motion: 'Giros bruscos o aceleración',
        sound: 'Silencio total',
        timeOfDay: 'Pleno día',
        duration: '10 seg – 2 min',
      },
      classification: 'ALTA ANOMALÍA',
      notes: 'Objeto esférico plateado sin alas ni estela visible. Cambió de dirección casi en ángulo recto sobre la ladera occidental antes de perderse en las nubes.',
      photo: '',
      votes: { uap: 9, tech: 7, natural: 1, conventional: 4 },
    },
    {
      id: 'PS-003',
      title: 'Destello verdoso y objeto en descenso sobre la sierra',
      location: 'Santa Marta, Magdalena',
      date: '2026-12-15',
      lat: 11.2408,
      lng: -74.199,
      answers: {
        shape: 'Esfera luminosa',
        motion: 'Desapareció de golpe',
        sound: 'No determinable',
        timeOfDay: 'Atardecer / Amanecer',
        duration: 'Menos de 10 seg',
      },
      classification: 'ANOMALÍA MODERADA',
      notes: 'Luz intensa de tono blanco-verdoso observada hacia las estribaciones de la Sierra Nevada; se detuvo un instante y se apagó abruptamente.',
      photo: '',
      votes: { uap: 6, tech: 3, natural: 8, conventional: 2 },
    },
  ];

  let cases = loadCases();
  let userVotes = loadVotes();
  let selectedCaseId = cases[0]?.id || null;

  let exploreMap = null;
  let pickerMap = null;
  let pickerMarker = null;
  const exploreMarkers = new Map();

  // Estado del formulario de reporte
  const draftAnswers = {
    shape: '',
    motion: '',
    sound: '',
    timeOfDay: '',
    duration: '',
  };
  let draftCoords = null;
  let draftPhotoDataUrl = '';

  function loadCases() {
    try {
      const raw = localStorage.getItem(STORAGE_CASES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch {
      // ignorar si localStorage no está disponible
    }
    return SEED_CASES.map((c) => ({ ...c, votes: { ...c.votes }, answers: { ...c.answers } }));
  }

  function saveCases() {
    try {
      localStorage.setItem(STORAGE_CASES_KEY, JSON.stringify(cases));
    } catch {
      // ignorar cuota excedida
    }
  }

  function loadVotes() {
    try {
      const raw = localStorage.getItem(STORAGE_VOTES_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveVotes() {
    try {
      localStorage.setItem(STORAGE_VOTES_KEY, JSON.stringify(userVotes));
    } catch {
      // ignorar
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (typeof text === 'string') node.textContent = text;
    return node;
  }

  function formatCoords(lat, lng) {
    const ns = lat >= 0 ? 'N' : 'S';
    const ew = lng >= 0 ? 'E' : 'W';
    return `${Math.abs(lat).toFixed(4)}° ${ns}, ${Math.abs(lng).toFixed(4)}° ${ew}`;
  }

  function classifyAnswers(ans) {
    const filled = Object.values(ans).filter(Boolean).length;
    if (filled === 0) return { label: 'SIN CLASIFICAR', high: false };

    let score = 0;
    if (ans.motion === 'Giros bruscos o aceleración' || ans.motion === 'Desapareció de golpe') score += 3;
    if (ans.motion === 'Estático / flotando') score += 2;
    if (ans.sound === 'Silencio total') score += 2;
    if (ans.sound === 'Motor / hélice') score -= 3;
    if (ans.motion === 'Trayectoria recta constante') score -= 1;
    if (ans.shape === 'Disco / Platillo' || ans.shape === 'Triángulo' || ans.shape === 'Objeto metálico') score += 1;

    if (score >= 4) return { label: 'ALTA ANOMALÍA', high: true };
    if (score >= 1) return { label: 'ANOMALÍA MODERADA', high: false };
    return { label: 'POSIBLE FENÓMENO CONVENCIONAL', high: false };
  }

  function createRadarIcon(isSelected) {
    return window.L.divIcon({
      className: '',
      html: `<div class="radar-pin ${isSelected ? '' : 'is-cyan'}"><span class="radar-pin-ring"></span><span class="radar-pin-dot"></span></div>`,
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
  }

  /* ------------------------------------------------------------------------
     Inicialización de mapas Leaflet (Dark Matter)
     ------------------------------------------------------------------------ */
  function ensureExploreMap() {
    if (exploreMap || typeof window.L === 'undefined') return;
    const container = document.getElementById('cases-map');
    if (!container) return;

    exploreMap = window.L.map(container, {
      center: [6.2, -74.5],
      zoom: 5,
      zoomControl: true,
    });

    window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(exploreMap);

    syncExploreMarkers();
  }

  function syncExploreMarkers() {
    if (!exploreMap || typeof window.L === 'undefined') return;

    exploreMarkers.forEach((m) => exploreMap.removeLayer(m));
    exploreMarkers.clear();

    cases.forEach((item) => {
      const isSelected = item.id === selectedCaseId;
      const marker = window.L.marker([item.lat, item.lng], {
        icon: createRadarIcon(isSelected),
        title: item.title,
      }).addTo(exploreMap);

      marker.on('click', () => selectCase(item.id, true));
      exploreMarkers.set(item.id, marker);
    });
  }

  function ensurePickerMap() {
    if (pickerMap || typeof window.L === 'undefined') return;
    const container = document.getElementById('picker-map');
    if (!container) return;

    pickerMap = window.L.map(container, {
      center: [4.65, -74.08],
      zoom: 5,
      zoomControl: true,
    });

    window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(pickerMap);

    pickerMap.on('click', (e) => {
      setPickerCoords(e.latlng.lat, e.latlng.lng);
    });
  }

  function setPickerCoords(lat, lng) {
    draftCoords = { lat, lng };
    const text = document.getElementById('picker-coords-text');
    if (text) text.textContent = `UBICACIÓN FIJADA: ${formatCoords(lat, lng)}`;

    if (pickerMap && typeof window.L !== 'undefined') {
      if (pickerMarker) {
        pickerMarker.setLatLng([lat, lng]);
      } else {
        pickerMarker = window.L.marker([lat, lng], { icon: createRadarIcon(true) }).addTo(pickerMap);
      }
      pickerMap.setView([lat, lng], Math.max(pickerMap.getZoom(), 9), { animate: true });
    }
  }

  /* ------------------------------------------------------------------------
     Renderizado de Expedientes y Votación de Hipótesis
     ------------------------------------------------------------------------ */
  function selectCase(caseId, scrollIntoList) {
    selectedCaseId = caseId;
    const found = cases.find((c) => c.id === caseId);
    const coordsEl = document.getElementById('map-active-coords');
    if (found && coordsEl) {
      coordsEl.textContent = `${found.id} · ${formatCoords(found.lat, found.lng)}`;
    }

    if (found && exploreMap) {
      exploreMap.flyTo([found.lat, found.lng], Math.max(exploreMap.getZoom(), 7), { duration: 0.7 });
    }

    syncExploreMarkers();
    renderCasesList();

    if (scrollIntoList) {
      const card = document.querySelector(`.case-card[data-case-id="${caseId}"]`);
      card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function castVote(caseId, hypothesisId) {
    const item = cases.find((c) => c.id === caseId);
    if (!item) return;

    const previous = userVotes[caseId];
    if (previous === hypothesisId) return;

    if (previous && item.votes[previous] > 0) {
      item.votes[previous] -= 1;
    }
    item.votes[hypothesisId] = (item.votes[hypothesisId] || 0) + 1;
    userVotes[caseId] = hypothesisId;

    saveCases();
    saveVotes();
    renderCasesList();
  }

  function renderCasesList() {
    const list = document.getElementById('cases-list');
    const countEl = document.getElementById('cases-count');
    if (countEl) countEl.textContent = String(cases.length);
    if (!list) return;

    list.replaceChildren();

    cases.forEach((item) => {
      const card = el('article', `case-card${item.id === selectedCaseId ? ' is-selected' : ''}`);
      card.dataset.caseId = item.id;

      const head = el('div', 'case-head');
      head.append(
        el('span', 'mono-label accent-cyan', `${item.id} · ${item.date || 'REC.'}`),
        el('span', `case-badge${item.classification === 'ALTA ANOMALÍA' ? ' is-high' : ''}`, item.classification)
      );

      const titleBtn = el('button', 'case-title-btn', item.title);
      titleBtn.type = 'button';
      titleBtn.addEventListener('click', () => selectCase(item.id, false));

      const meta = el('div', 'case-meta-line');
      meta.append(
        el('span', 'mono-label', item.location),
        el('span', 'mono-label', formatCoords(item.lat, item.lng))
      );

      const notes = el('p', 'case-notes', item.notes);

      const tags = el('div', 'case-tags');
      Object.values(item.answers || {})
        .filter(Boolean)
        .forEach((val) => tags.appendChild(el('span', 'case-tag', val)));

      card.append(head, titleBtn, meta, notes, tags);

      if (item.photo) {
        const photoWrap = el('div', 'case-photo-wrap');
        const img = document.createElement('img');
        img.src = item.photo;
        img.alt = `Evidencia de ${item.title}`;
        img.loading = 'lazy';
        photoWrap.appendChild(img);
        card.appendChild(photoWrap);
      }

      // Votación de Hipótesis
      const totalVotes = HYPOTHESES.reduce((acc, h) => acc + (item.votes[h.id] || 0), 0);
      const myVote = userVotes[item.id];

      const voteBox = el('div', 'vote-box');
      const voteHead = el('div', 'vote-header');
      voteHead.append(
        el('span', 'mono-label', 'VOTACIÓN DE HIPÓTESIS'),
        el('span', 'mono-label', `${totalVotes} ${totalVotes === 1 ? 'VOTO' : 'VOTOS'}`)
      );

      const optionsWrap = el('div', 'vote-options');
      HYPOTHESES.forEach((h) => {
        const count = item.votes[h.id] || 0;
        const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
        const isVoted = myVote === h.id;

        const btn = el('button', `vote-btn${isVoted ? ' is-voted' : ''}`);
        btn.type = 'button';
        btn.addEventListener('click', () => castVote(item.id, h.id));

        const fill = el('span', 'vote-fill');
        fill.style.width = `${pct}%`;

        btn.append(
          fill,
          el('span', 'vote-label', isVoted ? `✓ ${h.label}` : h.label),
          el('span', 'vote-pct', `${pct}% (${count})`)
        );
        optionsWrap.appendChild(btn);
      });

      voteBox.append(voteHead, optionsWrap);
      card.appendChild(voteBox);
      list.appendChild(card);
    });
  }

  /* ------------------------------------------------------------------------
     Sub-tabs (Explorar vs Reportar) y formulario de 5 preguntas + foto
     ------------------------------------------------------------------------ */
  function switchCasesTab(tab) {
    const explorePanel = document.getElementById('cases-panel-explore');
    const reportPanel = document.getElementById('cases-panel-report');
    const tabExplore = document.getElementById('tab-explore-cases');
    const tabReport = document.getElementById('tab-report-case');
    if (!explorePanel || !reportPanel) return;

    const isReport = tab === 'report';
    explorePanel.hidden = isReport;
    reportPanel.hidden = !isReport;

    tabExplore?.classList.toggle('is-active', !isReport);
    tabExplore?.setAttribute('aria-selected', String(!isReport));
    tabReport?.classList.toggle('is-active', isReport);
    tabReport?.setAttribute('aria-selected', String(isReport));

    requestAnimationFrame(() => {
      if (isReport) {
        ensurePickerMap();
        pickerMap?.invalidateSize();
      } else {
        ensureExploreMap();
        exploreMap?.invalidateSize();
      }
    });
  }

  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagen no válida'));
        img.onload = () => {
          const maxW = 900;
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function initReportForm() {
    // 5 preguntas rápidas (botones)
    document.querySelectorAll('.choice-grid').forEach((grid) => {
      const field = grid.dataset.field;
      grid.querySelectorAll('.choice-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          grid.querySelectorAll('.choice-btn').forEach((b) => b.classList.remove('is-selected'));
          btn.classList.add('is-selected');
          draftAnswers[field] = btn.dataset.value;

          const diag = classifyAnswers(draftAnswers);
          const preview = document.getElementById('diagnostic-preview');
          if (preview) {
            preview.textContent = diag.label;
            preview.classList.toggle('accent-yellow', diag.high);
          }
        });
      });
    });

    // Fecha por defecto hoy
    const dateInput = document.getElementById('case-date');
    if (dateInput && !dateInput.value) {
      dateInput.value = new Date().toISOString().slice(0, 10);
    }

    // Geolocalización opcional
    document.getElementById('btn-geolocate')?.addEventListener('click', () => {
      const text = document.getElementById('picker-coords-text');
      if (!navigator.geolocation) {
        if (text) text.textContent = 'GEOLOCALIZACIÓN NO DISPONIBLE — HAZ CLIC EN EL MAPA';
        return;
      }
      if (text) text.textContent = 'LOCALIZANDO COORDENADAS…';
      navigator.geolocation.getCurrentPosition(
        (pos) => setPickerCoords(pos.coords.latitude, pos.coords.longitude),
        () => {
          if (text) text.textContent = 'PERMISO DENEGADO — HAZ CLIC EN EL MAPA';
        },
        { timeout: 8000 }
      );
    });

    // Subida y vista previa de foto
    const photoInput = document.getElementById('case-photo');
    const previewWrap = document.getElementById('photo-preview-wrap');
    const previewImg = document.getElementById('photo-preview-img');
    const photoRemove = document.getElementById('photo-remove');

    photoInput?.addEventListener('change', async () => {
      const file = photoInput.files?.[0];
      if (!file || !file.type.startsWith('image/')) return;
      try {
        draftPhotoDataUrl = await compressImage(file);
        if (previewImg) previewImg.src = draftPhotoDataUrl;
        if (previewWrap) previewWrap.hidden = false;
      } catch {
        draftPhotoDataUrl = '';
      }
    });

    photoRemove?.addEventListener('click', () => {
      draftPhotoDataUrl = '';
      if (photoInput) photoInput.value = '';
      if (previewImg) previewImg.removeAttribute('src');
      if (previewWrap) previewWrap.hidden = true;
    });

    // Envío del reporte
    const form = document.getElementById('case-report-form');
    const feedback = document.getElementById('report-feedback');

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const locationVal = document.getElementById('case-location')?.value.trim() || '';
      const titleVal = document.getElementById('case-title')?.value.trim() || '';
      const notesVal = document.getElementById('case-notes')?.value.trim() || '';
      const dateVal = document.getElementById('case-date')?.value || new Date().toISOString().slice(0, 10);

      const answeredCount = Object.values(draftAnswers).filter(Boolean).length;
      if (answeredCount < 3) {
        if (feedback) feedback.textContent = 'RESPONDE AL MENOS 3 DE LAS 5 PREGUNTAS RÁPIDAS.';
        return;
      }
      if (!draftCoords) {
        if (feedback) feedback.textContent = 'HAZ CLIC EN EL MAPA PARA FIJAR LA UBICACIÓN.';
        return;
      }
      if (!locationVal || !titleVal || !notesVal) {
        if (feedback) feedback.textContent = 'COMPLETA LUGAR, TÍTULO Y RELATO BREVE.';
        return;
      }

      const diag = classifyAnswers(draftAnswers);
      const nextNum = String(cases.length + 1).padStart(3, '0');
      const newCase = {
        id: `PS-${nextNum}`,
        title: titleVal,
        location: locationVal,
        date: dateVal,
        lat: draftCoords.lat,
        lng: draftCoords.lng,
        answers: { ...draftAnswers },
        classification: diag.label,
        notes: notesVal,
        photo: draftPhotoDataUrl,
        votes: { uap: 0, tech: 0, natural: 0, conventional: 0 },
      };

      cases.unshift(newCase);
      saveCases();

      // Reset del formulario
      form.reset();
      if (dateInput) dateInput.value = new Date().toISOString().slice(0, 10);
      Object.keys(draftAnswers).forEach((k) => { draftAnswers[k] = ''; });
      document.querySelectorAll('.choice-btn.is-selected').forEach((b) => b.classList.remove('is-selected'));
      draftCoords = null;
      draftPhotoDataUrl = '';
      if (pickerMarker && pickerMap) {
        pickerMap.removeLayer(pickerMarker);
        pickerMarker = null;
      }
      if (previewImg) previewImg.removeAttribute('src');
      if (previewWrap) previewWrap.hidden = true;
      const coordsTxt = document.getElementById('picker-coords-text');
      if (coordsTxt) coordsTxt.textContent = 'SIN COORDENADAS — HAZ CLIC EN EL MAPA';
      const diagPreview = document.getElementById('diagnostic-preview');
      if (diagPreview) {
        diagPreview.textContent = 'SIN CLASIFICAR';
        diagPreview.classList.remove('accent-yellow');
      }
      if (feedback) feedback.textContent = '';

      switchCasesTab('explore');
      selectCase(newCase.id, true);
    });
  }

  function init() {
    document.querySelectorAll('[data-cases-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchCasesTab(btn.dataset.casesTab));
    });

    initReportForm();
    renderCasesList();
  }

  window.ProyectoSolarCases = {
    onViewActivated() {
      requestAnimationFrame(() => {
        ensureExploreMap();
        exploreMap?.invalidateSize();
        pickerMap?.invalidateSize();
      });
    },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
