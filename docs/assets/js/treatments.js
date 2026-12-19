(function () {
  'use strict';

  let view, controller;

  const API_URL = window.APP_CONFIG?.API_URL || location.origin + '/api';
  const money = new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2
  });
  let treatments = [];

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));

  async function api(path, options = {}) {
    const response = await fetch(`${API_URL}${path}`, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
      ...(options.method ? {} : { signal:controller?.signal })
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.mensaje || data.detalle || 'No fue posible completar la operación.');
    }

    return data;
  }

  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    window.setTimeout(() => toast.classList.remove('show'), 3200);
  }

  function setConnection(tone, title, detail) {
    const connection = document.getElementById('treatmentConnection');
    if (!connection) return;
    connection.hidden = tone === 'success';
    connection.className = `callout treatment-connection ${tone}`;
    connection.innerHTML = `<strong>${escapeHtml(title)}</strong><span>${escapeHtml(detail)}</span>`;
  }

  function durationLabel(minutes) {
    if (!minutes) return 'Por definir';
    const hours = Math.floor(minutes / 60);
    const remaining = minutes % 60;
    if (!hours) return `${remaining} min`;
    return remaining ? `${hours} h ${remaining} min` : `${hours} h`;
  }

  const fields = ['#', 'Tratamiento', 'Categoría', 'Tiempo (hrs)', 'Costo Materiales ($)', 'Costo Hora Consultorio ($)', 'Costo Total ($)', 'Margen Deseado %', 'Precio Mínimo Sugerido ($)', 'Precio Actual ($)', 'Ganancia ($)', '% Ganancia', 'Estado'];
  const decimal = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 4 });
  let page = 1, pager;
  const small = matchMedia('(max-width: 860px)');
  const clean = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const cash = (v) => v == null ? '—' : money.format(v);
  const pct = (v) => v == null ? '—' : decimal.format(v) + '%';
  const hours = (v) => v == null ? '—' : decimal.format(v);
  const price = (t) => (t.precioCapturado ?? (Number(t.precioVenta) > 0)) ? Number(t.precioVenta) : null;
  function costs(t) {
    const time = t.duracionMinutos == null ? null : t.duracionMinutos / 60;
    const office = time == null || t.tarifaConsultorio == null ? null : time * t.tarifaConsultorio;
    const cost = office == null && t.costoMateriales == null
      ? (Number(t.costoCalculado) || (t.ordenHoja != null ? 0 : null)) : (office ?? 0) + (t.costoMateriales ?? 0);
    const margin = t.margenDeseado ?? 30;
    const suggested = cost == null ? null : cost / (1 - margin / 100);
    const current = price(t);
    const gain = current == null ? null : current - (cost ?? 0);
    const state = current == null ? ['Pendiente','pending'] : current < suggested ? ['Bajo precio','low']
      : suggested != null && current >= suggested * 1.2 ? ['Excelente','ok'] : ['OK','ok'];
    return { time, office, cost, margin, suggested, current, gain, state };
  }
  function renderRows() {
    const table = document.getElementById('treatmentTable');
    const count = document.getElementById('treatmentCount');
    if (!table || !count) return;
    const query = clean(document.getElementById('treatmentSearch')?.value.trim());
    const category = document.getElementById('treatmentCategory')?.value || '';
    const statusFilter = document.getElementById('treatmentStatusFilter')?.value || '';
    const matches = treatments.map((t,i) => ({t,i})).filter(({t}) =>
      (!query || clean([t.nombre, t.categoria, t.descripcion].filter(Boolean).join(' ')).includes(query)) &&
      (!category || category === t.categoria) &&
      (!statusFilter || (statusFilter === 'active') === Boolean(t.activo)));
    const size = small.matches ? 5 : 12;
    const pages = Math.max(1, Math.ceil(matches.length / size));
    page = Math.min(page, pages);
    const start = (page - 1) * size;
    count.setAttribute('aria-live','polite');
    count.textContent = matches.length === 1 ? '1 tratamiento' : matches.length + ' tratamientos';
    const heroCount = document.getElementById('treatmentHeroCount');
    if (heroCount) heroCount.textContent = 'Catálogo clínico';
    const chip = (c) => `<span class="treatment-chip ${c.state[1]}">${c.state[0]}</span>`;
    const display = ({t}) => {
      const c = costs(t);
      const vals = [String(t.ordenHoja ?? '—'), t.nombre, t.categoria, hours(c.time),
        cash(t.costoMateriales), cash(c.office ?? (t.ordenHoja != null && c.time == null ? 0 : null)), cash(c.cost), pct(c.margin), cash(c.suggested),
        cash(c.current), cash(c.gain ?? (t.ordenHoja != null && c.cost === 0 ? 0 : null)), pct(c.current ? (c.gain/c.current)*100 : null), c.state[0]];
      const id = Number(t.idTratamiento);
      if (!small.matches) return `<tr>${vals.map((v,k) => `<td>${k === 12 ? chip(c) : escapeHtml(v)}</td>`).join('')}<td><button class="button soft" type="button" data-edit-treatment="${id}">Editar</button></td></tr>`;
      return `<tr class="treatment-mobile-row"><td colspan="14">
          <details class="treatment-mobile-detail">
            <summary><span class="treatment-mobile-name"><strong>${escapeHtml(t.nombre)}</strong><small>${escapeHtml(t.categoria)}</small></span><span class="treatment-mobile-price">${cash(c.current)}${chip(c)}</span></summary>
            <dl>${fields.map((f,k) => k === 1 || k === 2 || k === 12 ? '' : `<div><dt>${f}</dt><dd>${escapeHtml(vals[k])}</dd></div>`).join('')}</dl>
            <button class="button soft" type="button" data-edit-treatment="${id}">Editar</button>
          </details></td></tr>`;
    };
    table.closest('table').tHead.hidden = small.matches;
    table.innerHTML = matches.length ? matches.slice(start, start+size).map(display).join('') :
      '<tr class="treatment-empty-row"><td colspan="14" class="treatment-empty">No hay tratamientos que coincidan.</td></tr>';
    pager.hidden = pages <= 1;
    pager.querySelector('[data-page-label]').textContent = `${page} de ${pages}`;
    pager.querySelector('[data-treatment-page="-1"]').disabled = page === 1;
    pager.querySelector('[data-treatment-page="1"]').disabled = page === pages;
  }

  function setupCatalog(table) {
    const wrap = table.closest('.table-wrap');
    const card = wrap.closest('.card');
    card.classList.add('treatment-sheet');
    card.querySelector('.card-head p').textContent = 'Precios y costos en pesos mexicanos.';
    const grid = wrap.querySelector('table');
    grid.setAttribute('aria-label','Catálogo de tratamientos');
    grid.tHead.innerHTML = '<tr>' + fields.map(f => '<th scope="col">' + f + '</th>').join('') + '<th scope="col">Acción</th></tr>';
    wrap.removeAttribute('style');
    const search = card.querySelector('#treatmentSearch');
    search.setAttribute('aria-label','Buscar tratamiento o categoría');
    const select = document.createElement('select');
    select.id = 'treatmentCategory';
    select.className = 'select';
    select.append(new Option('Todas las categorías',''));
    select.setAttribute('aria-label','Categoría');
    search.after(select);
    card.querySelector('#treatmentStatusFilter')?.setAttribute('aria-label','Disponibilidad en el catálogo');
    document.querySelector('#treatmentConnection')?.classList.add('treatment-load-status');
    pager = document.createElement('nav');
    pager.className = 'treatment-pager';
    pager.setAttribute('aria-label','Páginas de tratamientos');
    pager.hidden = true;
    pager.innerHTML = '<button type="button" class="button soft" data-treatment-page="-1"><span aria-hidden="true">‹</span> Anterior</button><span class="treatment-page-index" data-page-label aria-live="polite"></span><button type="button" class="button soft" data-treatment-page="1">Siguiente <span aria-hidden="true">›</span></button>';
    wrap.after(pager);
    const calc = document.getElementById('calculator');
    if(calc) {
      calc.before(card);
      const disclosure = document.createElement('details');
      disclosure.className = 'treatment-calculator';
      disclosure.innerHTML = '<summary><span class="treatment-calc-icon" aria-hidden="true"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M8 7h8M8 11h2m4 0h2m-8 4h2m4 0h2m-8 3h2m4 0h2"/></svg></span><span><strong>Calculador de precio</strong><small>Costos, margen y precio sugerido</small></span></summary>';
      calc.before(disclosure);
      disclosure.append(calc);
      document.getElementById('treatmentCalculatorShortcut')?.addEventListener('click', () => {
        disclosure.open = true;
        disclosure.scrollIntoView({block:'start', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
        disclosure.querySelector('summary').focus({preventScroll:true});
      }, {signal:controller.signal});
    }
  }

  function fillCategories() {
    const select = document.getElementById('treatmentCategory');
    if (!select) return;
    const current = select.value;
    const items = [...new Set(treatments.map(t => t.categoria).filter(Boolean))].sort((a,b) => a.localeCompare(b,'es'));
    select.replaceChildren(new Option('Todas las categorías',''), ...items.map(c => new Option(c,c)));
    if (items.includes(current)) select.value = current;
  }

  function fillCalculator() {
    const select = document.getElementById('calcTreatment');
    if (!select) return;
    const active = treatments.filter((treatment) => treatment.activo);
    select.innerHTML = active.length
      ? active.map((treatment) => `<option value="${treatment.idTratamiento}">${escapeHtml(treatment.nombre)}</option>`).join('')
      : '<option value="">Sin tratamientos activos</option>';
    syncSelectedTreatment();
  }

  function syncSelectedTreatment() {
    const selectedId = Number(document.getElementById('calcTreatment')?.value);
    const treatment = treatments.find((item) => item.idTratamiento === selectedId);
    if (!treatment) return;

    const hoursInput = document.getElementById('calcHours');
    const materialsInput = document.getElementById('calcMaterials');
    const hourly = Number(document.getElementById('calcHourly')?.value || 0);
    const hours = treatment.duracionMinutos ? treatment.duracionMinutos / 60 : 0;
    const remainingCost = treatment.costoMateriales ?? Math.max(0, Number(treatment.costoCalculado || 0) - (hours * hourly));
    if (treatment.tarifaConsultorio != null) document.getElementById('calcHourly').value = treatment.tarifaConsultorio;
    document.getElementById('calcMargin').value = treatment.margenDeseado ?? 30;

    if (hoursInput) hoursInput.value = hours || '';
    if (materialsInput) materialsInput.value = remainingCost.toFixed(2);
    const currentPrice = document.getElementById('currentTreatmentPrice');
    if (currentPrice) currentPrice.textContent = cash(price(treatment));
    document.getElementById('calcHours')?.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function applyFilters() { page = 1; renderRows(); }

  function treatmentForm(treatment = null) {
    const value = (field) => escapeHtml(treatment?.[field] ?? '');
    return `
      <div class="modal-head">
        <div><h2>${treatment ? 'Editar tratamiento' : 'Nuevo tratamiento'}</h2><p class="modal-subtitle">Deja el precio vacío si todavía no se ha definido.</p></div>
        <button class="icon-button" type="button" data-close-modal aria-label="Cerrar">×</button>
      </div>
      <form id="treatmentForm" class="treatment-form" data-treatment-id="${treatment?.idTratamiento || ''}">
        <div class="form-grid">
          <div class="field"><label>Nombre</label><input class="input" name="nombre" maxlength="150" required value="${value('nombre')}"></div>
          <div class="field"><label>Categoría</label><input class="input" name="categoria" maxlength="100" required value="${value('categoria')}"></div>
          <div class="field wide"><label>Descripción</label><textarea class="textarea" name="descripcion">${value('descripcion')}</textarea></div>
          <div class="field"><label>Duración (minutos)</label><input class="input" name="duracionMinutos" type="number" min="1" step="1" value="${value('duracionMinutos')}"></div>
          <div class="field"><label>Sesiones sugeridas</label><input class="input" name="sesionesSugeridas" type="number" min="1" step="1" required value="${treatment?.sesionesSugeridas || 1}"></div>
          <div class="field"><label>Costo calculado</label><input class="input" name="costoCalculado" type="number" min="0" step="0.01" required value="${treatment?.costoCalculado ?? 0}"></div>
          <div class="field"><label>Precio actual</label><input class="input" name="precioVenta" type="number" min="0" step="0.01" value="${treatment ? (price(treatment) ?? '') : ''}"></div>
          <div class="field"><label>Costo de materiales</label><input class="input" name="costoMateriales" type="number" min="0" max="99999999.99" step="0.01" value="${value('costoMateriales')}"></div>
          <div class="field"><label>Tarifa de consultorio (por hora)</label><input class="input" name="tarifaConsultorio" type="number" min="0" max="999999.99999999" step="any" value="${value('tarifaConsultorio')}"></div>
          <div class="field"><label>Margen deseado (%)</label><input class="input" name="margenDeseado" type="number" min="0" max="99.99" step="any" value="${treatment?.margenDeseado ?? 30}"></div>
          <div class="field"><label>Estado</label><select class="select" name="activo"><option value="1" ${treatment?.activo !== false ? 'selected' : ''}>Activo</option><option value="0" ${treatment?.activo === false ? 'selected' : ''}>Inactivo</option></select></div>
        </div>
        <div class="form-actions"><button class="button secondary" type="button" data-close-modal>Cancelar</button><button class="button primary" type="submit">Guardar en MySQL</button></div>
      </form>`;
  }

  function openForm(treatment = null) {
    const backdrop = document.getElementById('modalBackdrop');
    const modal = document.getElementById('modal');
    modal.innerHTML = treatmentForm(treatment);
    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
    modal.querySelector('input[name="nombre"]')?.focus();
  }

  function closeForm() {
    const backdrop = document.getElementById('modalBackdrop');
    backdrop?.classList.remove('open');
    backdrop?.setAttribute('aria-hidden', 'true');
  }

  async function loadTreatments() {
    const active = controller;
    setConnection('', 'Cargando tratamientos…', '');

    try {
      const data = await api('/tratamientos?incluirInactivos=true');
      if (active.signal.aborted) return;
      treatments = data.items || [];
      fillCategories();
      renderRows();
      fillCalculator();
      setConnection('success', '', '');
    } catch (error) {
      if (active.signal.aborted) return;
      treatments = [];
      const table = document.getElementById('treatmentTable');
      if (table) table.innerHTML = `<tr class="treatment-empty-row"><td colspan="14" class="treatment-empty"><strong>No fue posible cargar el catálogo.</strong><br>${escapeHtml(error.message)}</td></tr>`;
      setConnection('error', 'Sin conexión con el catálogo.', 'Verifica que la API esté encendida y que API_URL apunte al backend HTTPS.');
    }
  }

  function init() {
  const next = document.getElementById('treatmentTable');
  if (view === next) return;
  controller?.abort();
  view = next;
  if (!view) return;
  controller = new AbortController();
  const { signal } = controller;
  page = 1;
  setupCatalog(next);
  small.addEventListener('change', applyFilters, {signal});
  document.getElementById('treatmentCategory')?.addEventListener('change', applyFilters, {signal});
  document.getElementById('newTreatmentButton')?.addEventListener('click', () => openForm());
  document.getElementById('calcTreatment')?.addEventListener('change', syncSelectedTreatment);
  document.getElementById('treatmentSearch')?.addEventListener('input', applyFilters);
  const requestedTreatment = new URLSearchParams(location.search).get('buscar');
  if (requestedTreatment && document.getElementById('treatmentSearch')) {
    document.getElementById('treatmentSearch').value = requestedTreatment;
  }
  document.getElementById('treatmentStatusFilter')?.addEventListener('change', applyFilters);

  document.addEventListener('click', (event) => {
    const step = event.target.closest('[data-treatment-page]');
    if (step) {
      page += Number(step.dataset.treatmentPage);
      renderRows();
      if (step.disabled) pager.querySelector('[data-treatment-page]:not(:disabled)')?.focus();
      return;
    }
    const editButton = event.target.closest('[data-edit-treatment]');
    if (editButton) {
      const treatment = treatments.find((item) => item.idTratamiento === Number(editButton.dataset.editTreatment));
      if (treatment) openForm(treatment);
    }
  }, { signal });

  document.addEventListener('submit', async (event) => {
    if (event.target.id !== 'treatmentForm') return;
    event.preventDefault();

    const form = event.target;
    const submit = form.querySelector('[type="submit"]');
    const formData = new FormData(form);
    const id = Number(form.dataset.treatmentId);
    const m = Number(formData.get('duracionMinutos'));
    const material = formData.get('costoMateriales');
    const tarif = formData.get('tarifaConsultorio');
    const cost = (material !== '' || (tarif !== '' && m > 0))
      ? Number((Number(material) + Number(tarif)*m/60).toFixed(2)) : Number(formData.get('costoCalculado'));
    const isEditing = Number.isInteger(id) && id > 0;
    const payload = {
      nombre: formData.get('nombre'),
      categoria: formData.get('categoria'),
      descripcion: formData.get('descripcion'),
      duracionMinutos: formData.get('duracionMinutos') || null,
      sesionesSugeridas: Number(formData.get('sesionesSugeridas')),
      costoCalculado: cost,
      precioVenta: Number(formData.get('precioVenta')),
      precioCapturado: formData.get('precioVenta') !== '',
      costoMateriales: formData.get('costoMateriales') || null,
      tarifaConsultorio: formData.get('tarifaConsultorio') || null,
      margenDeseado: formData.get('margenDeseado') || null,
      activo: formData.get('activo') === '1'
    };

    submit.disabled = true;
    submit.textContent = 'Guardando…';

    try {
      await api(isEditing ? `/tratamientos/${id}` : '/tratamientos', {
        method: isEditing ? 'PATCH' : 'POST',
        body: JSON.stringify(payload)
      });
      if (signal.aborted) return;
      closeForm();
      showToast(isEditing ? 'Tratamiento actualizado en MySQL.' : 'Tratamiento creado en MySQL.');
      await loadTreatments();
    } catch (error) {
      if (signal.aborted) return;
      showToast(error.message);
      submit.disabled = false;
      submit.textContent = 'Guardar en MySQL';
    }
  }, { signal });

  loadTreatments();
  }
  window.addEventListener('ssl:ready', init);
  init();
})();
