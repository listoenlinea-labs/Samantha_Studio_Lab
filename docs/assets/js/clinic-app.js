(async function () {
  'use strict';

  if (location.hostname.endsWith('.github.io')) return;
  const seed = window.SSL_SEED || {};
  let page = document.body.dataset.page || 'dashboard';
  let viewBindings, disposeReminders, disposeRecipes;
  const directReminders = document.getElementById('sslRemindersView');
  const directRemindersHtml = directReminders?.outerHTML;
  if (page === 'recordatorios') directReminders?.remove();
  const money = new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0
  });
  const number = new Intl.NumberFormat('es-MX');
  let clinicalData = null;
  let clinicalError = '';
  let agendaError = '';
  // GitHub Pages no ejecuta Node.js. Utiliza una API externa explícita si el
  // frontend se hospeda allí; nunca interpreta /api de GitHub Pages como backend.
  const isGithubPages = location.hostname.endsWith('.github.io');
  const explicitApi = window.SSL_API_BASE_URL || (window.APP_CONFIG?.IS_CONFIGURED ? window.APP_CONFIG.API_URL : '') || '';
  const clinicApi = String(explicitApi || (
    ['localhost','127.0.0.1'].includes(location.hostname)
      ? 'http://localhost:3000/api' : location.origin + '/api'
  )).replace(/\/$/, '');
  const requiresBackendConfiguration = isGithubPages && !explicitApi;

  const nav = [{
    section: 'Operación'
  },
  {
    id: 'dashboard',
    label: 'Inicio',
    href: 'index.html',
    icon: '⌂',
    permissions: ['Administrador', 'Asistente', 'Recepcionista']
  },
  {
    id: 'agenda',
    label: 'Agenda',
    href: 'agenda.html',
    icon: '▣',
    permissions: ['Administrador', 'Asistente', 'Recepcionista']
  },
  {
    id: 'recetas',
    label: 'Recetas PDF',
    href: 'recetas.html',
    icon: '▤',
    permissions: ['Administrador', 'Asistente', 'Recepcionista']
  },
  {
    id: 'recordatorios',
    label: 'Recordatorios',
    href: 'recordatorios.html',
    icon: '✉',
    permissions: ['Administrador', 'Asistente', 'Recepcionista']
  },
  {
    id: 'pacientes',
    label: 'Pacientes',
    href: 'pacientes.html',
    icon: '●',
    permissions: ['Administrador', 'Asistente', 'Recepcionista']
  },
  {
    id: 'operacion',
    label: 'Jornada clínica',
    href: 'operacion.html',
    icon: '✓',
    permissions: ['Administrador', 'Asistente']
  },
  {
    id: 'tratamientos',
    label: 'Tratamientos',
    href: 'tratamientos.html',
    icon: '✦',
    permissions: ['Administrador', 'Asistente', 'Recepcionista']
  },
  {
    id: 'seguimientos',
    label: 'Seguimientos',
    href: 'seguimientos.html',
    icon: '✉',
    permissions: ['Administrador', 'Asistente', 'Recepcionista']
  },
  {
    id: 'inventario',
    label: 'Inventario',
    href: 'inventario.html',
    icon: '▦',
    permissions: ['Administrador', 'Asistente']
  },
  {
    id: 'radiografias',
    label: 'Rayos X',
    href: 'radiografias.html',
    icon: '◉',
    permissions: ['Administrador', 'Asistente']
  },
  {
    section: 'Administración'
  },
  {
    id: 'finanzas',
    label: 'Finanzas y CxC',
    href: 'finanzas.html',
    icon: '$',
    permissions: ['Administrador']
  },
  {
    id: 'reportes',
    label: 'Reportes',
    href: 'reportes.html',
    icon: '↗',
    permissions: ['Administrador']
  },
  {
    id: 'configuracion',
    label: 'Configuración',
    href: 'configuracion.html',
    icon: '⚙',
    permissions: ['Administrador']
  },
  ];

  const pageMeta = {
    dashboard: ['Panel general', 'Resumen del consultorio'],
    agenda: ['Operación', 'Agenda y confirmaciones'],
    pacientes: ['Expediente único', 'Pacientes y familias'],
    operacion: ['Flujo del día', 'Jornada clínica'],
    tratamientos: ['Catálogo clínico', 'Tratamientos y costos'],
    seguimientos: ['Comunicación', 'Seguimientos automáticos'],
    inventario: ['Insumos', 'Inventario inteligente'],
    radiografias: ['Samantha Studio RX', 'Estudios radiográficos'],
    finanzas: ['Acceso administrador', 'Finanzas y cuentas por cobrar'],
    reportes: ['Metas configurables', 'Reportes operativos'],
    configuracion: ['Seguridad', 'Usuarios y permisos'],
    recetas: ['Prescripciones', 'Recetas médicas PDF'],
  };

  let demoAppointments = [];
  let agendaRecords = [];

  const chairNames = Object.freeze({ A: 'Unidad 1', B: 'Unidad 2', C: 'Unidad 3' });
  const appointmentCategories = Object.freeze({
    'Px no cooperador': 'alert-red',
    'Px de camita': 'alert-orange',
    'Px de TA': 'alert-amber',
    'Px Síndrome de Down': 'alert-plum',
    'Paciente cooperador': 'cooperative-green'
  });
  const chairName = (id) => chairNames[id] || id;

  const dentalChairs = [{
    id: 'A',
    name: 'Unidad 1',
    specialty: 'Consultorio 1',
    rule: 'Disponible para cualquier tipo de cita',
    nextAvailable: '09:45',
    tone: 'blanca'
  }, {
    id: 'B',
    name: 'Unidad 2',
    specialty: 'Consultorio 2',
    rule: 'Disponible para cualquier tipo de cita',
    nextAvailable: '11:30',
    tone: 'morada'
  }, {
    id: 'C',
    name: 'Unidad 3',
    specialty: 'Consultorio 3',
    rule: 'Disponible para cualquier tipo de cita',
    nextAvailable: '09:00',
    tone: 'rosa'
  }];

  let monthAppointmentEvents = [];

  const esc = (value) => String(value ?? '').replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  }[character]));
  const status = (label, tone = 'info') => `<span class="status ${tone}"><span class="dot"></span>${esc(label)}</span>`;
  const kpi = (label, value, note, color) => {
    const icon = /pacient/i.test(label) ? '♙' : /cita|agenda/i.test(label) ? '▦'
      : /ingreso|venta|meta|cobro|presupuesto/i.test(label) ? '▥' : '◇';
    return `<article class="card kpi" style="--kpi:${color}" data-icon="${icon}"><span class="kpi-label">${label}</span><strong class="kpi-value">${value}</strong><div class="kpi-note">${note}</div></article>`;
  };
  const button = (label, className = 'secondary', attrs = '') => `<button class="button ${className}" ${attrs}>${label}</button>`;

  function currentRole() {
    return localStorage.getItem('ssl-active-role') || 'Administrador';
  }

  const navIconPaths = {"dashboard":"<path d=\"m3 10 9-7 9 7v10h-6v-7H9v7H3z\"/>","agenda":"<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2\"/>","pacientes":"<circle cx=\"9\" cy=\"8\" r=\"3\"/><path d=\"M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1\"/>","clinica":"<path d=\"M20.8 5.6a5.4 5.4 0 0 0-7.6 0L12 6.8l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6L12 22l8.8-8.8a5.4 5.4 0 0 0 0-7.6Z\"/><path d=\"M4 12h5l2-4 3 7 2-3h4\"/>","administracion":"<rect x=\"3\" y=\"5\" width=\"18\" height=\"15\" rx=\"2\"/><path d=\"M3 10h18M7 15h4m4 0h2\"/>","inventario":"<path d=\"m3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4m-9 4v10m-5-16 9 4\"/>"};
  navIconPaths.recordatorios='<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>';
  const navIcon = id => '<svg class="ssl-nav-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+(navIconPaths[id]||'<circle cx="12" cy="12" r="3"/>')+'</svg>';
  function navigation(role) {
    const allowedItems = nav.filter((item) => item.id && item.permissions.includes(role));
    const directIds = ['dashboard', 'agenda', 'pacientes', 'recordatorios'];
    const groups = [{
      id: 'clinica',
      label: 'Clínica',
      icon: '✦',
      items: ['operacion', 'tratamientos', 'seguimientos', 'radiografias', 'recetas']
    }, {
      id: 'administracion',
      label: 'Administración',
      icon: '▦',
      items: ['finanzas', 'reportes', 'configuracion']
    }];
    const badge = (count) => Number(count) > 0
      ? `<span class="nav-badge" aria-label="${Number(count)} notificaciones">${Number(count) > 99 ? '99+' : Number(count)}</span>` : '';
    const link = (item, child = false) =>
      `<a href="${item.href}" class="${page === item.id ? 'active' : ''}${child ? ' nav-child' : ''}" data-module="${item.id}">${navIcon(item.id)}<span>${item.label}</span>${badge(item.badge)}</a>`;
    const directLinks = directIds
      .map((id) => allowedItems.find((item) => item.id === id))
      .filter(Boolean)
      .map((item) => link(item))
      .join('');
    const groupedLinks = groups.map((group) => {
      const items = group.items
        .map((id) => allowedItems.find((item) => item.id === id))
        .filter(Boolean);

      if (!items.length) return '';

      const isActive = items.some((item) => item.id === page);
      const alertCount = items.reduce((total, item) => total + (Number(item.badge) > 0 ? Number(item.badge) : 0), 0);
      return `<div class="nav-group${isActive ? ' active' : ''}">
        <button class="nav-group-trigger" type="button" aria-expanded="false">
          ${navIcon(group.id)}<span>${group.label}</span>${badge(alertCount)}<span class="nav-chevron" aria-hidden="true"><svg viewBox="0 0 12 8" focusable="false"><path d="M1 1.5 6 6.5 11 1.5" /></svg></span>
        </button>
        <div class="nav-group-menu" role="menu" aria-label="${group.label}">
          ${items.map((item) => link(item, true)).join('')}
        </div>
      </div>`;
    }).join('<p class="ssl-nav-section">ADMINISTRACIÓN</p>');

    const inventory = allowedItems.find((item) => item.id === 'inventario');
    return `<p class="ssl-nav-section">ESPACIO DE TRABAJO</p>${directLinks}<p class="ssl-nav-section">GESTIÓN CLÍNICA</p>${groupedLinks}${inventory ? link(inventory) : ''}`;
  }

  function shell(content) {
    document.body.classList.add('samantha-app-page');
    try {
      document.body.classList.toggle('sidebar-is-collapsed', localStorage.getItem('ssl-sidebar-collapsed') === 'true');
    } catch (_) { /* Browsers may restrict localStorage. */ }
    const role = currentRole();
    const meta = pageMeta[page] || pageMeta.dashboard;
    const allowed = nav.find((item) => item.id === page)?.permissions?.includes(role) ?? true;
    const searchToggle = document.getElementById('globalSearchToggle');
    document.getElementById('app').innerHTML = `
      <div class="app-shell samantha-sidebar-layout">
        <button type="button" class="sidebar-collapse-toggle" id="sidebarCollapseToggle" aria-controls="appSidebar" aria-label="Ocultar barra lateral" aria-expanded="true" title="Ocultar o mostrar barra lateral"><svg class="arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m14.5 5-7 7 7 7" /></svg></button>
        <header class="dc-header">
          <a class="brand" href="index.html"><img src="assets/img/logo-ssl.svg" alt="Logo Samantha's Studio Lab"><div><strong>samantha's studio lab</strong><span>odontopediatría</span></div></a>
          <button class="dc-menu-button" id="menuButton" aria-label="Abrir navegación" aria-controls="appSidebar" aria-expanded="false">☰</button>
          <nav class="app-nav" id="appSidebar" aria-label="Navegación principal">
            <div class="ssl-mobile-drawer-brand"><img src="assets/img/logo-ssl.svg" alt=""><div><strong>samantha's studio lab</strong><small>ODONTOPEDIATRÍA</small></div><button type="button" id="mobileNavClose" aria-label="Cerrar navegación">×</button></div>
            ${navigation(role)}
            <div class="ssl-mobile-drawer-bottom"><div class="ssl-mobile-drawer-account"><span>SS</span><div><strong>Samantha Studio</strong><small>${role === 'Administrador' ? 'Administración' : esc(role)}</small></div></div></div>
          </nav>
          <div class="ssl-desktop-account"><span class="dc-avatar">SS</span><div class="ssl-desktop-account-copy"><strong>Samantha Studio</strong><small>${role === 'Administrador' ? 'Administración' : esc(role)}</small></div></div>
          <div class="dc-header-tools">
            <button class="dc-search" id="globalSearchToggle" type="button" aria-label="Buscar en la aplicación" aria-haspopup="dialog" aria-expanded="false" aria-controls="globalSearchPanel"><svg class="ssl-header-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></svg> <span>Buscar</span></button>
            <button class="dc-notification" data-toast="No tienes alertas críticas nuevas." aria-label="Notificaciones" type="button"><svg class="ssl-header-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/></svg></button>
          </div>
        </header>
        <div class="sidebar-scrim" id="sidebarScrim"></div>
        <main class="app-main">
          <header class="app-topbar">
            <div class="page-identity"><small>${meta[0]}</small><strong>${meta[1]}</strong></div>
            <div class="top-actions"><span class="dc-live"><i></i> Sistema operativo</span><div class="dc-role"><span>Vista</span><select id="activeRole" tabindex="-1" aria-hidden="true"><option ${role === 'Administrador' ? 'selected' : ''}>Administrador</option><option ${role === 'Asistente' ? 'selected' : ''}>Asistente</option><option ${role === 'Recepcionista' ? 'selected' : ''}>Recepcionista</option></select><button class="dc-role-trigger" type="button" id="roleToggle" aria-label="Vista: ${esc(role)}" aria-haspopup="listbox" aria-expanded="false" aria-controls="roleMenu">${esc(role)}<span class="dc-select-chevron" aria-hidden="true"></span></button><div class="dc-role-menu" id="roleMenu" role="listbox" aria-label="Seleccionar vista" hidden>${['Administrador', 'Asistente', 'Recepcionista'].map((name) => `<button type="button" role="option" data-role-option="${name}" aria-selected="${role === name}">${name}${role === name ? '<span aria-hidden="true">✓</span>' : ''}</button>`).join('')}</div></div></div>
          </header>
          <div class="content">${allowed ? content : accessDenied(role)}</div>
        </main>
      </div>
      <div class="modal-backdrop" id="modalBackdrop" aria-hidden="true"><div class="modal" id="modal"></div></div>
      <div class="global-search-backdrop" id="globalSearchBackdrop" hidden><section class="global-search-panel" id="globalSearchPanel" role="dialog" aria-label="Buscar en la aplicación"><div class="global-search-head"><label for="globalSearchInput">Buscar en el consultorio</label><button type="button" id="globalSearchClose" aria-label="Cerrar búsqueda">×</button></div><input id="globalSearchInput" type="search" autocomplete="off" placeholder="Paciente, cita, tratamiento o sección"><div id="globalSearchResults" class="global-search-results" role="status" aria-live="polite"></div></section></div>
      <div class="toast" id="toast" role="status"></div>`;
    if (searchToggle) {
      document.getElementById('globalSearchToggle').replaceWith(searchToggle);
      document.getElementById('globalSearchBackdrop')?.remove();
    }
  }

  function accessDenied(role) {
    return `<section class="hero"><div class="hero-copy"><p class="eyebrow">Acceso restringido</p><h1>Este módulo no corresponde al rol ${esc(role)}.</h1><p>Cambia a una vista autorizada desde el menú o solicita el permiso al administrador.</p></div></section>`;
  }

  function hero(kicker, title, description, actions = '', mark = '') {
    return `<section class="hero"><div class="hero-copy"><p class="eyebrow">${kicker}</p><h1>${title}</h1><p>${description}</p></div>${actions ? `<div class="hero-actions">${actions}</div>` : ''}${mark ? `<img class="hero-mark" src="${mark}" alt="">` : ''}</section>`;
  }

  function appointmentRows(items = demoAppointments, clinical = false) {
    return `<div class="agenda-day">${items.map((a) => `<article class="appointment ${a.kind} ${a.category ? a.tone : ''}"><div class="appointment-time"><strong>${esc(a.time)}</strong><span>${a.minutes} min</span></div><div class="appointment-copy"><strong>${esc(a.patient)}</strong><span>${esc(a.treatment)} · ${esc(a.doctor)}</span>${a.chair ? `<span class="appointment-chair chair-${a.chair.toLowerCase()}">${esc(chairName(a.chair))}</span>` : ''}${a.category ? `<span class="ssl-appointment-category">${esc(a.category)}</span>` : ''}${a.note ? `<span class="negative">● ${esc(a.note)}</span>` : ''}</div><div class="appointment-actions">${status(a.state, a.state === 'Confirmada' ? 'success' : 'warning')}${a.idCita ? `<button class="button soft" type="button" data-modal="appointmentDetails" data-appointment-id="${Number(a.idCita)}">Ver cita</button>` : a.idPaciente ? `<a class="button soft" href="historial-paciente.html?id=${Number(a.idPaciente)}">Ver expediente</a>` : clinical ? button('Registrar', 'soft', `data-modal="procedure" data-patient="${esc(a.patient)}"`) : button('WhatsApp', 'soft', 'data-toast="Recordatorio preparado; requiere conectar WhatsApp Business API."')}</div></article>`).join('')}</div>`;
  }

  function chairAvailabilityBoard(items=[],error='') {
    if(error)return '<p class="live-empty">'+esc(error)+'</p>';
    const unassigned=items.filter(x=>!x.chair);
    return '<section class="dc-chair-section"><div class="dc-chair-section-head"><div><p class="eyebrow">Agenda del día seleccionado</p><h2>Reservas por silla</h2></div></div><div class="dc-chair-grid">'+dentalChairs.map(chair=>{
      const rows=items.filter(x=>x.chair===chair.id);
      return '<article class="dc-chair-card '+chair.tone+'"><div class="dc-chair-card-head"><div><span class="dc-chair-id">'+esc(chair.name)+'</span><h3>'+esc(chair.specialty)+'</h3></div></div><div class="dc-chair-capacity"><strong>'+rows.length+' citas</strong><span>'+rows.reduce((n,x)=>n+x.minutes,0)+' min reservados</span></div><div class="dc-chair-slots">'+(rows.length?rows.map(x=>'<button class="dc-chair-week-appointment" type="button" data-modal="appointmentDetails" data-appointment-id="'+Number(x.idCita)+'"><time>'+esc(x.time)+'</time><strong>'+esc(x.patient)+'</strong><span>'+esc(x.treatment)+'</span></button>').join(''):'<p class="dc-chair-empty">Sin reservas asignadas</p>')+'</div></article>';
    }).join('')+'</div>'+(unassigned.length?'<section class="card"><h3>Citas pendientes de asignar silla</h3><p>Selecciona una cita para asignar Blanco, Morado o Rosa.</p>'+appointmentRows(unassigned)+'</section>':'')+'</section>';
  }

  function chairModeView() {
    return `<section class="dc-agenda-mode-view dc-chair-mode" data-agenda-mode-view="chairs" hidden>
      <div id="chairAvailabilityBoard"></div>
      <section class="dc-chair-schedule card">
        <div class="dc-chair-schedule-head">
          <div><p class="eyebrow">RESERVAS DEL CONSULTORIO</p><h2>Agenda por unidad</h2><p>Selecciona una unidad y después usa Día, Semana o Mes para revisar únicamente sus citas.</p></div>
          <div class="dc-chair-tabs" role="tablist" aria-label="Seleccionar unidad">
            ${dentalChairs.map((chair, index) => `<button class="dc-chair-tab${index === 0 ? ' active' : ''}" type="button" role="tab" data-chair-select="${chair.id}" aria-selected="${index === 0}"><strong>${chair.name}</strong><span>${chair.specialty}</span></button>`).join('')}
          </div>
        </div>
        <div id="chairScheduleTimeline" class="dc-chair-timeline" aria-live="polite"></div>
      </section>
    </section>`;
  }

  function renderDashboard() {
    const monthlyTarget = seed.goals?.monthlyIncomeTarget || 95000;
    shell(
      hero('Vista integral · Septiembre', 'La clínica, sin perder ningún detalle.', 'Agenda, expediente, cobro, materiales y seguimiento conectados alrededor de cada paciente.', `${button('Registrar paciente', 'secondary', 'data-modal="patient"')}`, 'assets/img/logo-ssl.svg') +
      `<section class="grid kpis">
        ${kpi('Pacientes del último mes', number.format(seed.meta?.patientsLastMonth || 128), '<span class="positive">Datos ficticios</span>', 'var(--lilac-200)')}
        ${kpi('Citas de hoy', '8', '6 confirmadas · 2 pendientes', 'var(--peach-200)')}
        ${kpi('Meta mensual', money.format(monthlyTarget), 'Objetivo del Excel anual', 'var(--gold-400)')}
        ${kpi('Inventario por atender', '12', '<span class="negative">4 compras críticas</span>', 'var(--sage-500)')}
      </section>
      <section class="grid layout">
        <article class="card"><div class="card-head"><div><h2>Agenda de hoy</h2><p>Ordenada por horario, duración y complejidad.</p></div><a class="button soft" href="agenda.html">Abrir agenda</a></div>${appointmentRows(demoAppointments.slice(0, 4))}</article>
        <aside class="grid">
          <article class="card"><div class="card-head"><div><h2>Meta de ingresos</h2><p>Seguimiento contra las metas 2026.</p></div>${status('En curso', 'info')}</div>
            <div class="metric-row"><div class="metric-label"><span>Ingreso estimado</span><strong>$68,000 / $95,000</strong></div><div class="progress"><span style="width:72%"></span></div></div>
            <div class="metric-row"><div class="metric-label"><span>Gasto en materiales</span><strong>18% / máx. 25%</strong></div><div class="progress"><span style="width:72%;background:linear-gradient(90deg,var(--gold-400),var(--peach-500))"></span></div></div>
            <a class="button secondary" href="reportes.html">Ver reporte anual</a>
          </article>
          <article class="card"><div class="card-head"><div><h2>Acciones prioritarias</h2><p>Lo que requiere atención.</p></div></div><div class="list">
            <a class="list-item" href="inventario.html"><span class="list-icon">▦</span><span class="list-copy"><strong>4 insumos en compra</strong><span>Inventario por debajo del mínimo</span></span>${status('Hoy', 'danger')}</a>
            <a class="list-item" href="finanzas.html"><span class="list-icon">$</span><span class="list-copy"><strong>3 pagos vencidos</strong><span>Cuentas por cobrar</span></span>${status('CxC', 'warning')}</a>
            <a class="list-item" href="seguimientos.html"><span class="list-icon">✉</span><span class="list-copy"><strong>8 mensajes programados</strong><span>Citas e indicaciones</span></span>${status('Automático', 'success')}</a>
          </div></article>
        </aside>
      </section>`
    );
  }

  function mexicoDateTime(value) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(new Date(value)).map((part) => [part.type, part.value]));
    return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
  }

  function mapAgendaAppointment(item) {
    const { date: appointmentDate, time } = mexicoDateTime(item.inicio);
    const minutes = item.fin ? Math.max(15, Math.round((new Date(item.fin) - new Date(item.inicio)) / 60000)) : 30;
    const rawCategory = String(item.comentario || '').match(/^Tipo de cita: ([^\r\n]+)(?:\r?\n|$)/)?.[1];
    const category = Object.hasOwn(appointmentCategories, rawCategory) ? rawCategory : '';
    return { category, idCita: item.idCita, date: appointmentDate, time,
      endTime: item.fin ? mexicoDateTime(item.fin).time : null,
      endDate: item.fin ? mexicoDateTime(item.fin).date : null,
      minutes, patient: item.paciente, comment: item.comentario,
      idPaciente: item.idPaciente, treatment: item.motivo, doctor: item.doctor || 'Por asignar',
      state: item.estado === 'CONFIRMADA' ? 'Confirmada' : 'Por confirmar',
      rawState: item.estado, esFicticio: Boolean(item.esFicticio),
      kind: item.estado === 'CONFIRMADA' ? 'normal' : 'pending',
      tone: appointmentCategories[category] || (item.estado === 'CONFIRMADA' ? 'sage' : 'gold'), chair: ['A','B','C'].includes(item.silla)?item.silla:null };
  }

  let agendaLoadSequence=0;
  async function loadAgendaAppointments(date) {
    const sequence=++agendaLoadSequence;
    const year = date.getFullYear();
    const month = date.getMonth();
    const key = (value) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
    const from = key(new Date(year, month, -7));
    const to = key(new Date(year, month + 1, 14));
    const response = await fetch(`${clinicApi}/clinica/citas?desde=${from}&hasta=${to}`, { signal: viewBindings?.signal });
    if (!response.ok) throw new Error('No fue posible consultar las citas de este periodo.');
    const data = await response.json();
    if (!Array.isArray(data.items)) throw new Error('La respuesta de citas no tiene el formato esperado.');
    if(sequence!==agendaLoadSequence)return agendaRecords;
    agendaRecords = data.items.map(mapAgendaAppointment);
    monthAppointmentEvents = agendaRecords;
    agendaError = '';
    return agendaRecords;
  }

  function renderAgenda() {
    const canCreateAppointment = ['Administrador', 'Recepcionista'].includes(currentRole());
    shell(
      `<section class="dc-agenda-toolbar">
        <div class="dc-date-nav">
          <button
            class="icon-button"
            id="agendaPrevious"
            type="button"
            aria-label="Periodo anterior"
          >
            ‹
          </button>

          <button
            class="button secondary"
            id="agendaToday"
            type="button"
          >
            Hoy
          </button>

          <button
            class="icon-button"
            id="agendaNext"
            type="button"
            aria-label="Periodo siguiente"
          >
            ›
          </button>

          <div>
            <strong id="agendaPeriodTitle">Agenda</strong>
            <small id="agendaPeriodSubtitle">Cargando citas…</small>
          </div>
        </div>

        <div class="dc-agenda-actions">
          ${canCreateAppointment ? button('+ Nueva cita', 'primary dc-agenda-create', 'data-modal="appointment"') : ''}
          <!-- Conservamos tu buscador -->
          <input
            class="input dc-agenda-search"
            id="agendaSearch"
            placeholder="Buscar paciente o tratamiento"
            autocomplete="off"
          >

          <!-- Selector Mes / Semana / Día / otras vistas -->
          <div class="dc-view-selector" aria-label="Seleccionar vista">
            <button
              class="dc-view-button"
              type="button"
              data-agenda-set="month"
              title="Vista mensual"
            >
              M
            </button>

            <button
              class="dc-view-button active"
              type="button"
              data-agenda-set="week"
              title="Vista semanal"
            >
              S
            </button>

            <button
              class="dc-view-button"
              type="button"
              data-agenda-set="day"
              title="Vista diaria"
            >
              D
            </button>

            <div class="dc-view-dropdown">
              <button
                class="dc-view-button dc-dropdown-toggle"
                id="agendaViewMenuButton"
                type="button"
                aria-label="Más vistas"
                aria-expanded="false">
                <svg
                  class="dc-chevron-icon"
                  viewBox="0 0 24 24"
                  aria-hidden="true">
                  <path d="M7 9.5 12 14.5 17 9.5"></path>
                </svg>
              </button>

              <div class="dc-dropdown-menu dc-view-menu" id="agendaViewMenu" hidden>
                <span class="dc-menu-title">Otras vistas</span>

                <button
                  type="button"
                  data-toast="La vista detallada por doctor estará disponible al conectar los profesionales."
                >
                  Detallado por doctor
                </button>

                <button
                  type="button"
                  data-toast="La vista diaria por consultorio estará disponible al conectar los consultorios."
                >
                  Diaria por consultorio
                </button>
              </div>
            </div>
          </div>

          <!-- Calendario y confirmaciones -->
          <div class="dc-agenda-button-group">
            <button
              class="dc-agenda-icon active"
              id="agendaCalendarMode"
              type="button"
              aria-label="Mostrar calendario"
              title="Mostrar calendario">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3.5" y="5.5" width="17" height="15" rx="2"></rect>
                <path d="M7.5 3.5v4M16.5 3.5v4M3.5 9.5h17"></path>
                <path d="M7 13h2M11 13h2M15 13h2M7 17h2M11 17h2"></path>
              </svg>
            </button>

            <button
              class="dc-agenda-icon"
              id="agendaFollowupMode"
              type="button"
              aria-label="Mostrar seguimientos"
              title="Mostrar seguimientos">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="8.5"></circle>
                <path d="m8.2 12.2 2.5 2.5 5.4-5.8"></path>
              </svg>
            </button>

            <button
              class="dc-agenda-icon"
              id="agendaChairMode"
              type="button"
              aria-label="Mostrar agenda por unidades"
              title="Mostrar agenda por unidades">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 4.5h14v5H5zM4 13h4v6.5H4zM10 13h4v6.5h-4zM16 13h4v6.5h-4z"></path>
              </svg>
            </button>
          </div>

          <!-- Abre el modal de configuración -->
          <button
            class="dc-agenda-tool"
            type="button"
            data-modal="agendaConfig"
            aria-label="Configurar agenda"
            title="Configurar agenda">
            <span></span>
            <span></span>
            <span></span>
          </button>

          <!-- Menú de tres puntos -->
          <div class="dc-options-dropdown">
            <button
              class="dc-agenda-tool dc-kebab"
              id="agendaOptionsButton"
              type="button"
              aria-label="Más opciones"
              aria-expanded="false">
              ⋮
            </button>

            <div class="dc-dropdown-menu dc-options-menu" id="agendaOptionsMenu" hidden>
              <button
                type="button"
                data-toast="La exportación de citas todavía no está disponible.">
                <span>⇩</span>
                Descargar
              </button>

              <button
                type="button"
                data-toast="La consulta de citas eliminadas todavía no está disponible.">
                <span>▦</span>
                Citas eliminadas
              </button>
            </div>
          </div>
        </div>
      </section>
      <div class="dc-agenda-mode-view" data-agenda-mode-view="calendar">
      <section class="dc-agenda-view" data-agenda-view="week"><section class="dc-agenda-layout"><article class="dc-calendar card"><div class="dc-calendar-head"><div class="dc-time-label">Hora</div><div data-week-day="0">
  <span>Lun</span>
  <strong>14</strong>
</div>

<div data-week-day="1">
  <span>Mar</span>
  <strong>15</strong>
</div>

<div data-week-day="2">
  <span>Mié</span>
  <strong>16</strong>
</div>

<div data-week-day="3" class="today">
  <span>Jue</span>
  <strong>17</strong>
</div>

<div data-week-day="4">
  <span>Vie</span>
  <strong>18</strong>
</div>

<div data-week-day="5">
  <span>Sáb</span>
  <strong>19</strong>
</div></div><div class="dc-calendar-body">
        ${['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'].map((time) => `<div class="dc-hour"><span>${time}</span></div>`).join('')}
      </div></article><aside class="dc-agenda-rail"><article class="card"><div class="card-head"><div><h2>Agenda real</h2><p>Citas almacenadas en MySQL</p></div></div><div id="agendaWeekSummary" class="dc-legend"></div></article></aside></section></section>
      <section class="dc-agenda-view dc-day-view" data-agenda-view="day" hidden><article class="card"><div class="card-head"><div><h2 id="agendaDayTitle">${canCreateAppointment ? '<button class="ssl-agenda-day-date" id="agendaDayDateAction" type="button" data-modal="appointment">Agenda diaria</button>' : 'Agenda diaria'}</h2><p>Citas ordenadas por hora.</p></div></div>${appointmentRows(demoAppointments)}</article><aside class="dc-day-summary"><article class="card"><h2>Resumen del día</h2><div id="agendaDaySummary" class="dc-legend"></div></article></aside></section>
      <section class="dc-agenda-view dc-month-view card" data-agenda-view="month" hidden><div class="dc-month-context"><strong id="agendaMonthHeading">Septiembre 2026</strong><span>Usa ‹ y › para consultar y agendar meses futuros.</span></div><div class="dc-month-head">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((day) => `<span>${day}</span>`).join('')}</div><div class="dc-month-grid" id="agendaMonthGrid"></div></section>
      </div>
      ${chairModeView()}
      <section
  class="dc-agenda-mode-view dc-followup-view"
  data-agenda-mode-view="followups"
  hidden
>
  <article class="card dc-followup-card">
    <div class="dc-followup-toolbar">
      <div>
        <h2>Seguimientos y tareas</h2>
        <p>Control de actividades relacionadas con pacientes y tratamientos.</p>
      </div>

      <button
        class="button primary"
        type="button"
        data-toast="Nuevo seguimiento preparado."
      >
        + Nuevo seguimiento
      </button>
    </div>

    <div class="table-wrap">
      <table class="dc-followup-table">
        <thead>
          <tr>
            <th>Fecha límite</th>
            <th>Paciente</th>
            <th>Tarea</th>
            <th>Estado</th>
            <th>Nota de seguimiento</th>
            <th>Responsable</th>
          </tr>
        </thead>

        <tbody>${(clinicalData?.tareas || []).map((task) => `<tr><td>${task.fechaEnvio ? esc(clinicDate(task.fechaEnvio)) : 'Por definir'}</td><td><a href="historial-paciente.html?id=${Number(task.idPaciente)}">${esc(task.paciente)}</a></td><td>${esc(task.nombre)}</td><td>${esc(task.estado)}</td><td>${esc(task.descripcion || '—')}</td><td>—</td></tr>`).join('') || '<tr><td colspan="6">No hay seguimientos pendientes.</td></tr>'}</tbody>
      </table>
    </div>
  </article>
</section>`
    );
  }

  function teeth() {
    const permanentUpper = [
      18, 17, 16, 15, 14, 13, 12, 11,
      21, 22, 23, 24, 25, 26, 27, 28,
    ];

    const permanentLower = [
      48, 47, 46, 45, 44, 43, 42, 41,
      31, 32, 33, 34, 35, 36, 37, 38,
    ];

    const temporaryUpper = [
      55, 54, 53, 52, 51,
      61, 62, 63, 64, 65,
    ];

    const temporaryLower = [
      85, 84, 83, 82, 81,
      71, 72, 73, 74, 75,
    ];

    /*
     * Alturas en porcentaje para formar las arcadas.
     * Los dientes centrales quedan más cerca del centro
     * y los molares se desplazan hacia los extremos.
     */
    const permanentUpperY = [
      68, 54, 42, 31, 23, 17, 12, 9,
      9, 12, 17, 23, 31, 42, 54, 68,
    ];

    const permanentLowerY = [
      14, 26, 38, 49, 58, 65, 71, 75,
      75, 71, 65, 58, 49, 38, 26, 14,
    ];

    const temporaryUpperY = [
      58, 36, 21, 12, 8,
      8, 12, 21, 36, 58,
    ];

    const temporaryLowerY = [
      18, 39, 57, 69, 75,
      75, 69, 57, 39, 18,
    ];

    function getToothType(id) {
      const position = Number(String(id).slice(-1));

      if (position === 1 || position === 2) {
        return {
          key: 'incisor',
          name: 'Incisivo',
          short: 'I',
        };
      }

      if (position === 3) {
        return {
          key: 'canine',
          name: 'Canino',
          short: 'C',
        };
      }

      /*
       * En dentición temporal las posiciones 4 y 5
       * corresponden a molares.
       */
      if (id >= 50 && (position === 4 || position === 5)) {
        return {
          key: 'molar',
          name: 'Molar temporal',
          short: 'M',
        };
      }

      if (position === 4 || position === 5) {
        return {
          key: 'premolar',
          name: 'Premolar',
          short: 'P',
        };
      }

      return {
        key: 'molar',
        name: 'Molar',
        short: 'M',
      };
    }

    function getRotation(index, total, arch) {
      const middle = (total - 1) / 2;
      const distance = index - middle;

      const rotation =
        distance * (total === 16 ? 2.6 : 4);

      return arch === 'upper'
        ? rotation
        : rotation * -1;
    }

    function createTooth(id, index, teethList, yPositions, arch) {
      const type = getToothType(id);

      /*
       * Dejamos espacio en ambos extremos para que los molares
       * no se corten ni tapen los textos laterales.
       */
      const x =
        teethList.length === 16
          ? 8 + index * (84 / 15)
          : 16 + index * (68 / 9);

      return `
    <button
      class="tooth dental-tooth ${type.key}"
      type="button"
      data-tooth="${id}"
      data-type="${type.name}"
      data-type-key="${type.key}"
      aria-label="Seleccionar diente ${id}, ${type.name}"
      aria-pressed="false"
      title="Diente ${id} · ${type.name}"
      style="
        --tooth-x:${x}%;
        --tooth-y:${yPositions[index]}%;
        --tooth-rotation:${getRotation(
        index,
        teethList.length,
        arch
      )}deg;
      "
    >
      <span class="tooth-number">${id}</span>

      <span class="tooth-shape" aria-hidden="true">
        <i class="tooth-surface surface-top"></i>
        <i class="tooth-surface surface-center"></i>
        <i class="tooth-surface surface-left"></i>
        <i class="tooth-surface surface-right"></i>
        <i class="tooth-surface surface-bottom"></i>
      </span>
    </button>
  `;
    }

    function createArch(
      title,
      subtitle,
      teethList,
      yPositions,
      arch
    ) {
      return `
    <section class="dental-arch dental-arch-${arch}">
      <div class="dental-arch-heading">
        <strong>${title}</strong>
        <span>${subtitle}</span>
      </div>

      <div class="dental-arch-stage">
        <span class="dental-side dental-side-right">
          Derecha
        </span>

        <span class="dental-side dental-side-left">
          Izquierda
        </span>

        <div class="dental-gum" aria-hidden="true"></div>

        ${teethList
          .map((id, index) =>
            createTooth(
              id,
              index,
              teethList,
              yPositions,
              arch
            )
          )
          .join('')}
      </div>
    </section>
  `;
    }

    return `
    <div class="odontogram-professional">
      <div class="dentition-selector">
        <button
          class="dentition-button active"
          type="button"
          data-dentition-button="permanent"
        >
          Dentición permanente
        </button>

        <button
          class="dentition-button"
          type="button"
          data-dentition-button="temporary"
        >
          Dentición temporal
        </button>
      </div>

      <div
        class="dentition-panel active"
        data-dentition-panel="permanent"
      >
        ${createArch(
      'Maxila',
      'Dentición permanente superior',
      permanentUpper,
      permanentUpperY,
      'upper'
    )}

        <div class="dental-midline">
          <span>Derecha del paciente</span>
          <i></i>
          <span>Izquierda del paciente</span>
        </div>

        ${createArch(
      'Mandíbula',
      'Dentición permanente inferior',
      permanentLower,
      permanentLowerY,
      'lower'
    )}
      </div>

      <div
        class="dentition-panel"
        data-dentition-panel="temporary"
        hidden
      >
        ${createArch(
      'Maxila temporal',
      'Dentición temporal superior',
      temporaryUpper,
      temporaryUpperY,
      'upper'
    )}

        <div class="dental-midline">
          <span>Derecha del paciente</span>
          <i></i>
          <span>Izquierda del paciente</span>
        </div>

        ${createArch(
      'Mandíbula temporal',
      'Dentición temporal inferior',
      temporaryLower,
      temporaryLowerY,
      'lower'
    )}
      </div>

      <div class="odontogram-selection-help">
        <span class="selection-help-sample"></span>

        <span>
          El contorno turquesa indica el diente seleccionado.
          Seleccionarlo no modifica su diagnóstico.
        </span>
      </div>

      <section class="dental-reference">
        <div class="dental-reference-head">
          <div>
            <h3>Tabla de referencia dental</h3>

            <p>
              Clasificación anatómica y numeración FDI.
            </p>
          </div>
        </div>

        <div class="dental-reference-grid">
          <article class="dental-type-card incisor">
            <span class="dental-type-letter">I</span>

            <div>
              <strong>Incisivos</strong>
              <p>Cortan los alimentos.</p>

              <small>
                Permanentes:
                11, 12, 21, 22, 31, 32, 41, 42
              </small>

              <small>
                Temporales:
                51, 52, 61, 62, 71, 72, 81, 82
              </small>
            </div>
          </article>

          <article class="dental-type-card canine">
            <span class="dental-type-letter">C</span>

            <div>
              <strong>Caninos</strong>
              <p>Desgarran los alimentos.</p>

              <small>
                Permanentes: 13, 23, 33, 43
              </small>

              <small>
                Temporales: 53, 63, 73, 83
              </small>
            </div>
          </article>

          <article class="dental-type-card premolar">
            <span class="dental-type-letter">P</span>

            <div>
              <strong>Premolares</strong>
              <p>Trituran y desgarran.</p>

              <small>
                14, 15, 24, 25, 34, 35, 44, 45
              </small>

              <small>
                No existen en la dentición temporal.
              </small>
            </div>
          </article>

          <article class="dental-type-card molar">
            <span class="dental-type-letter">M</span>

            <div>
              <strong>Molares</strong>
              <p>Trituran los alimentos.</p>

              <small>
                Permanentes:
                16–18, 26–28, 36–38, 46–48
              </small>

              <small>
                Temporales:
                54, 55, 64, 65, 74, 75, 84, 85
              </small>
            </div>
          </article>
        </div>
      </section>
    </div>
  `;
  }

  function renderPatients() {
    shell(
      hero('Expediente clínico único', 'Pacientes, tutores y familias conectados.', 'Foto de perfil, responsable, hermanos, historial, odontograma, pagos y estudios en un solo expediente.', `${button('＋ Nuevo paciente', 'primary', 'data-modal="patient"')}${button('Importar expediente', 'secondary', 'data-toast="La importación segura se habilitará al conectar la base de datos."')}`) +
      `<section class="grid layout"><aside class="card"><div class="card-head"><div><h2>Directorio</h2><p>Datos demostrativos; el repositorio no contiene pacientes reales.</p></div></div><div class="toolbar"><input class="input search" id="patientSearch" placeholder="Nombre, tutor o teléfono"></div><div class="list" id="patientList">
        <button class="list-item active" style="width:100%;text-align:left"><span class="avatar">PA</span><span class="list-copy"><strong>Paciente demo A</strong><span>Familia Rivera · 8 años</span></span>${status('Activo', 'success')}</button>
        <button class="list-item" style="width:100%;text-align:left"><span class="avatar">PB</span><span class="list-copy"><strong>Paciente demo B</strong><span>Familia Rivera · 11 años</span></span></button>
        <button class="list-item" style="width:100%;text-align:left"><span class="avatar">PC</span><span class="list-copy"><strong>Paciente demo C</strong><span>Familia Rivera · 5 años</span></span></button>
        <button class="list-item" style="width:100%;text-align:left"><span class="avatar">PD</span><span class="list-copy"><strong>Paciente demo D</strong><span>Tutor individual · 13 años</span></span></button>
      </div></aside>
      <article class="card"><header class="patient-header"><div class="patient-photo">PA</div><div><h2>Paciente demo A</h2><p>Expediente SSL-DEM-001 · 8 años · Tutor: Familia Rivera</p><div class="patient-meta">${status('Sin alergias', 'success')}${status('Hermano de PB y PC', 'info')}${status('Saldo $0', 'success')}</div></div></header>
        <div class="tabs"><button class="tab active" data-tab="summary">Resumen</button><button class="tab" data-tab="history">Historial</button><button class="tab" data-tab="odontogram">Odontograma</button><button class="tab" data-tab="rx">Rayos X</button><button class="tab" data-tab="documents">Documentos</button></div>
        <div class="tab-panel active" data-panel="summary"><div class="grid two"><div><div class="card-head"><div><h3>Próxima cita</h3><p>Viernes 18 · 10:00</p></div></div><div class="callout"><strong>Procedimiento clínico demo</strong><br>Duración estimada 90 min · nota de manejo especial.</div></div><div><div class="card-head"><div><h3>Familia / tutor</h3><p>Un contacto, tres pacientes vinculados.</p></div></div><div class="list"><div class="list-item"><span class="avatar">FD</span><span class="list-copy"><strong>Familia demo</strong><span>Responsable de PA, PB y PC</span></span></div></div></div></div></div>
        <div class="tab-panel" data-panel="history"><div class="timeline"><div class="timeline-item"><strong>17 sep 2026 · Procedimiento demo</strong><p>Procedimiento finalizado. Indicaciones preventivas enviadas por WhatsApp.</p></div><div class="timeline-item"><strong>02 sep 2026 · Valoración inicial</strong><p>Valoración, odontograma y estudio vinculados al expediente.</p></div></div></div>
        <div class="tab-panel" data-panel="odontogram">
  <div class="callout">
    <strong>Odontograma interactivo:</strong>
    selecciona un diente para consultar o registrar su diagnóstico,
    superficies y plan de tratamiento.
  </div>

  ${teeth()}

  <div id="toothDetail" class="callout">
    Selecciona un diente para registrar diagnóstico, superficie y plan.
  </div>
</div>
        <div class="tab-panel" data-panel="rx"><div class="list"><a class="list-item" href="radiografias.html"><span class="list-icon">RX</span><span class="list-copy"><strong>Panorámica · 02 sep 2026</strong><span>Vinculada a primera consulta</span></span>${status('Disponible', 'success')}</a></div></div>
        <div class="tab-panel" data-panel="documents"><div class="list"><div class="list-item"><span class="list-icon">PDF</span><span class="list-copy"><strong>Consentimiento informado</strong><span>Firmado · 02 sep 2026</span></span></div><div class="list-item"><span class="list-icon">PDF</span><span class="list-copy"><strong>Política de cancelaciones</strong><span>Aceptada por el tutor</span></span></div></div></div>
      </article></section>`
    );
  }

  function renderOperation() {
    shell(
      hero('Vista de asistentes', 'Los pacientes del día, listos en orden.', 'Sin buscar en toda la base: abre la cita, registra el procedimiento, materiales, odontograma e indicaciones.', `${button('Registrar procedimiento', 'primary', 'data-modal="procedure"')}${button('Ver sólo pendientes', 'secondary', 'data-toast="Filtro de pendientes aplicado en la siguiente conexión de datos."')}`) +
      `<section class="grid layout"><article class="card"><div class="card-head"><div><h2>Pacientes de hoy</h2><p>Ordenados por horario · filtra por nombre, fecha o estado.</p></div>${status('6 por atender', 'info')}</div><div class="toolbar"><input class="input search" placeholder="Buscar paciente"><input class="input" type="date" value="2026-09-17" style="width:auto"></div>${appointmentRows(demoAppointments, true)}</article>
      <aside class="grid"><article class="card"><div class="card-head"><div><h2>Flujo de captura</h2><p>Información clínica con trazabilidad.</p></div></div><div class="list"><div class="list-item"><span class="list-icon">1</span><span class="list-copy"><strong>Abrir cita</strong><span>Identidad, alertas y motivo</span></span></div><div class="list-item"><span class="list-icon">2</span><span class="list-copy"><strong>Procedimiento</strong><span>Diente, diagnóstico y materiales</span></span></div><div class="list-item"><span class="list-icon">3</span><span class="list-copy"><strong>Indicaciones</strong><span>Receta y recordatorios</span></span></div><div class="list-item"><span class="list-icon">4</span><span class="list-copy"><strong>Cerrar atención</strong><span>Firma, cobro y próxima cita</span></span></div></div></article><div class="callout warning"><strong>Permisos:</strong> recepción registra datos básicos y el procedimiento seleccionado; asistentes agregan detalle clínico. Sólo el administrador ve importes globales.</div></aside></section>`
    );
  }

  function matchPrice(name) {
    const normalized = String(name).toLowerCase();
    const aliases = {
      'profilaxis': 'profilaxis / limpieza',
      'consulta': 'consulta general',
      'agenda primera vez': '1ra. consulta',
      'urgencia': 'cita de emergencia',
      'cementación aparato': 'cementar aparato'
    };
    const target = aliases[normalized] || normalized;
    return seed.priceList?.find((item) => String(item.name).toLowerCase() === target)?.price || null;
  }

  function renderTreatments() {
    shell(
      hero('<span id="treatmentHeroCount">Catálogo conectado</span>', 'Catálogo clínico y precio en el mismo lugar.', 'Los tratamientos se consultan directamente desde catalogo_tratamientos; tiempo, costos, precio y estado reflejan la base de datos.', `${button('＋ Nuevo tratamiento', 'primary', 'id="newTreatmentButton"')}${button('Ver calculador', 'secondary', 'data-scroll="calculator"')}`) +
      `<div class="callout treatment-connection" id="treatmentConnection" role="status"><strong>Conectando con MySQL…</strong><span> Consultando el catálogo de tratamientos.</span></div>
      <section class="grid layout" id="calculator"><article class="card"><div class="card-head"><div><h2>Calculador de precio</h2><p>Usa los valores reales guardados para cada tratamiento.</p></div>${status('Fórmula activa', 'success')}</div><div class="form-grid">
        <div class="field"><label>Tratamiento</label><select class="select" id="calcTreatment"><option value="">Cargando catálogo…</option></select></div>
        <div class="field"><label>Tiempo de sillón (horas)</label><input class="input" id="calcHours" type="number" min="0" step="0.25" value="1"></div>
        <div class="field"><label>Costo por hora de consultorio</label><input class="input" id="calcHourly" type="number" min="0" step="10" value="450"></div>
        <div class="field"><label>Margen deseado</label><input class="input" id="calcMargin" type="number" min="1" max="90" value="30"></div>
        <div class="field"><label>Costo de materiales</label><input class="input" id="calcMaterials" type="number" min="0" step=".01" value="0"></div>
        <div class="field"><label>Otros consumibles</label><input class="input" id="calcPlaque" type="number" min="0" step=".01" value="0"></div>
      </div><div class="grid three" style="margin-top:16px"><div class="callout"><strong id="calcCost">$0</strong><br>Costo total</div><div class="callout"><strong id="calcSuggested">$0</strong><br>Precio mínimo sugerido</div><div class="callout"><strong id="currentTreatmentPrice">$0</strong><br>Precio de venta actual</div></div></article>
      <aside class="card"><div class="card-head"><div><h2>Regla de cálculo</h2><p>Evita precios por debajo del costo.</p></div></div><div class="list"><div class="list-item"><span class="list-icon">1</span><span class="list-copy"><strong>Costo de consultorio</strong><span>Horas × costo por hora</span></span></div><div class="list-item"><span class="list-icon">2</span><span class="list-copy"><strong>Costo de materiales</strong><span>Costo unitario × cantidad usada</span></span></div><div class="list-item"><span class="list-icon">3</span><span class="list-copy"><strong>Precio sugerido</strong><span>Costo total ÷ (1 − margen)</span></span></div></div><div class="callout warning" style="margin-top:14px"><strong>Dato pendiente:</strong> los tiempos y consumos faltantes del Excel permanecen como “Por definir”; no se inventan valores clínicos.</div></aside></section>
      <article class="card" style="margin-top:16px"><div class="card-head"><div><h2>Catálogo completo</h2><p>Información vigente de la tabla catalogo_tratamientos.</p></div><span id="treatmentCount">0 registros</span></div><div class="toolbar"><input class="input search" id="treatmentSearch" placeholder="Buscar tratamiento o categoría"><select class="select" id="treatmentStatusFilter" style="width:auto"><option value="">Todos</option><option value="active">Activos</option><option value="inactive">Inactivos</option></select></div><div class="table-wrap" style="max-height:620px"><table><thead><tr><th>Tratamiento</th><th>Tiempo</th><th>Sesiones</th><th>Costo calculado</th><th>Precio de venta</th><th>Estado</th><th></th></tr></thead><tbody id="treatmentTable"><tr><td colspan="7" class="treatment-empty">Cargando tratamientos reales…</td></tr></tbody></table></div></article>`
    );
  }

  function renderFollowups() {
    shell(
      hero('Mensajería clínica', 'Recordatorios que cuidan la cita y el tratamiento.', 'Programa confirmaciones, medicamentos, curaciones e indicaciones según la fecha y el procedimiento.', `${button('＋ Nuevo seguimiento', 'primary', 'data-toast="Seguimiento creado en modo borrador."')}${button('Plantillas', 'secondary', 'data-toast="Catálogo de plantillas abierto en el siguiente sprint de integración."')}`) +
      `<section class="grid kpis">${kpi('Programados hoy', '8', 'Citas e indicaciones', 'var(--lilac-200)')}${kpi('Confirmaciones', '6', '75% de respuesta', 'var(--sage-500)')}${kpi('Sin respuesta', '2', '<span class="negative">Requieren llamada</span>', 'var(--peach-200)')}${kpi('Tratamientos activos', '14', 'Con recordatorio clínico', 'var(--gold-400)')}</section>
      <section class="grid layout"><article class="card"><div class="card-head"><div><h2>Cola de mensajes</h2><p>WhatsApp Business · consentimiento y bitácora obligatorios.</p></div>${status('API pendiente', 'warning')}</div><div class="list"><div class="list-item"><span class="list-icon">09</span><span class="list-copy"><strong>Paciente demo A · Medicamento</strong><span>“Recuerda seguir la indicación de tu profesional…”</span></span><div class="list-end"><strong>09:00</strong><span>día 2 de 5</span></div></div><div class="list-item"><span class="list-icon">12</span><span class="list-copy"><strong>Paciente demo C · Confirmación</strong><span>Cita mañana a las 11:45 · Revisión demo</span></span><div class="list-end"><strong>12:00</strong><span>18 h antes</span></div></div><div class="list-item"><span class="list-icon">18</span><span class="list-copy"><strong>Paciente demo D · Cuidados</strong><span>Indicaciones posteriores al procedimiento</span></span><div class="list-end"><strong>18:00</strong><span>día 1 de 3</span></div></div></div></article>
      <aside class="grid"><article class="card"><div class="card-head"><div><h2>Automatizaciones base</h2><p>Configurables por tratamiento.</p></div></div><div class="list"><div class="list-item"><span class="list-icon">36</span><span class="list-copy"><strong>Recordatorio de cita</strong><span>Ejemplo: 36 horas antes</span></span>${status('Activa', 'success')}</div><div class="list-item"><span class="list-icon">18</span><span class="list-copy"><strong>Solicitar confirmación</strong><span>Ejemplo: 18 horas antes</span></span>${status('Activa', 'success')}</div><div class="list-item"><span class="list-icon">Rx</span><span class="list-copy"><strong>Indicaciones clínicas</strong><span>Frecuencia según procedimiento</span></span>${status('Por regla', 'info')}</div></div></article><div class="callout warning"><strong>Importante:</strong> la interfaz no envía mensajes todavía. Se necesita una cuenta aprobada de WhatsApp Business, plantillas autorizadas, consentimiento y backend con reintentos/auditoría.</div></aside></section>`
    );
  }

  function inventoryTone(item) {
    const text = String(item.sourceStatus || '').toLowerCase();
    if (text.includes('comprar')) return ['Comprar', 'danger'];
    if (text.includes('bajo')) return ['Bajo', 'warning'];
    if (typeof item.current === 'number' && typeof item.minimum === 'number' && item.current <= item.minimum) return [item.current === 0 ? 'Comprar' : 'Bajo', item.current === 0 ? 'danger' : 'warning'];
    if (typeof item.current !== 'number') return ['Revisar unidad', 'info'];
    return ['OK', 'success'];
  }

  function renderInventory() {
    const rows = (seed.inventory || []).map((item) => {
      const [label, tone] = inventoryTone(item);
      return `<tr data-search-row data-tone="${tone}"><td><span class="table-title">${esc(item.product)}</span><span class="table-sub">${esc(item.category || 'Sin categoría')}</span></td><td>${esc(item.current ?? '—')} <span class="table-sub">${esc(item.unit || '')}</span></td><td>${esc(item.minimum ?? '—')}</td><td>${esc(item.optimal ?? '—')}</td><td>${esc(item.supplier || 'Por definir')}</td><td>${item.approximateCost ? money.format(item.approximateCost) : '—'}</td><td>${status(label, tone)}</td><td><button class="button soft" data-toast="Consumo registrado en borrador; el backend descontará por tratamiento.">Registrar uso</button></td></tr>`;
    }).join('');
    const counts = (seed.inventory || []).reduce((acc, item) => {
      acc[inventoryTone(item)[1]] = (acc[inventoryTone(item)[1]] || 0) + 1;
      return acc;
    }, {});
    shell(
      `<div class="ssl-inventory-home">
      <section class="ssl-home-hero" aria-label="Resumen del inventario"><div class="ssl-home-hero-copy">
        <p class="ssl-home-eyebrow">CONTROL DE INSUMOS</p>
        <h1>Todo listo para cada <em>sonrisa.</em></h1>
        <p>Materiales, existencias y reposición organizados en un solo lugar.</p>
        <div class="ssl-inventory-actions">${button('Registrar conteo semanal', 'primary', 'data-toast="Conteo semanal guardado localmente en modo demostración."')}${button('Generar orden de compra', 'secondary', 'data-toast="Orden preparada con insumos críticos y bajos."')}</div>
      </div><div class="ssl-home-bubbles" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><img class="ssl-home-hero-art" src="assets/img/logo-ssl.svg" alt="" loading="lazy"></section>
      ${clinicalData ? '' : `<div class="ssl-connection-notice" role="status"><div><strong>Sin conexión con el consultorio</strong><p>No se pudieron cargar los datos. No se muestran cifras estimadas.</p></div><a href="index.html">Reintentar ↻</a></div>`}
      <section class="ssl-home-overview"><p class="ssl-home-eyebrow">RESUMEN DEL INVENTARIO</p><h2 class="ssl-inventory-heading">Tus insumos de un vistazo</h2>
      <div class="ssl-home-kpis">
        <article class="ssl-home-kpi sky"><span class="ssl-home-kpi-label">Insumos importados</span><strong class="ssl-home-kpi-value">${number.format(seed.inventory?.length || 0)}</strong></article>
        <article class="ssl-home-kpi mint"><span class="ssl-home-kpi-label">Compra inmediata</span><strong class="ssl-home-kpi-value">${number.format(counts.danger || 0)}</strong></article>
        <article class="ssl-home-kpi peach"><span class="ssl-home-kpi-label">Nivel bajo</span><strong class="ssl-home-kpi-value">${number.format(counts.warning || 0)}</strong></article>
        <article class="ssl-home-kpi orchid"><span class="ssl-home-kpi-label">Unidad por validar</span><strong class="ssl-home-kpi-value">${number.format(counts.info || 0)}</strong></article>
      </div></section></div>
      <div class="callout" style="margin-bottom:16px"><strong>Automatización propuesta:</strong> al cerrar un procedimiento, el sistema descuenta la receta de materiales (por pieza, cartucho, caja, frasco o fracción). El conteo físico semanal corrige diferencias. Si el remanente llega al mínimo configurado o al 25% del óptimo, genera alerta y borrador de compra.</div>
      <article class="card"><div class="card-head"><div><h2>Inventario maestro</h2><p>Importado de la pestaña “Inventario”; los valores ambiguos se conservan para revisión humana.</p></div></div><div class="toolbar"><input class="input search" id="inventorySearch" placeholder="Producto, categoría o proveedor"><select class="select" id="inventoryFilter" style="width:auto"><option value="">Todos los estados</option><option value="danger">Comprar</option><option value="warning">Bajo</option><option value="info">Revisar unidad</option><option value="success">OK</option></select></div><div class="table-wrap" style="max-height:680px"><table><thead><tr><th>Producto</th><th>Actual</th><th>Mínimo</th><th>Óptimo</th><th>Proveedor</th><th>Costo</th><th>Estado</th><th></th></tr></thead><tbody id="inventoryTable">${rows}</tbody></table></div></article>`
    );
  }

  function renderFinance() {
    shell(
      hero('Sólo administrador', 'Cobros, gastos y compromisos visibles a tiempo.', 'Cuentas por cobrar, calendario de pagos, comisiones, laboratorio, nómina y ventas en una sola lectura.', `${button('Registrar ingreso', 'primary', 'data-toast="Ingreso preparado con los campos del Registro Diario."')}${button('Exportar cierre', 'secondary', 'data-toast="El cierre se exportará cuando exista una base de datos conectada."')}`) +
      `<section class="grid kpis">${kpi('Ingresos del mes', '$72,000', '72% de meta demo', 'var(--lilac-200)')}${kpi('Por cobrar', '$14,500', '<span class="negative">$2,400 vencidos</span>', 'var(--peach-200)')}${kpi('Gastos', '$26,000', 'Datos ficticios', 'var(--gold-400)')}${kpi('Utilidad estimada', '$46,000', '<span class="positive">Escenario demostrativo</span>', 'var(--sage-500)')}</section>
      <div class="tabs"><button class="tab active" data-tab="cxc">Cuentas por cobrar</button><button class="tab" data-tab="payments">Calendario de pagos</button><button class="tab" data-tab="lab">Laboratorio externo</button><button class="tab" data-tab="payroll">Nómina y especialistas</button><button class="tab" data-tab="sales">Ventas</button></div>
      <div class="tab-panel active" data-panel="cxc"><article class="card"><div class="card-head"><div><h2>Planes de pago</h2><p>Paciente, tutor, tratamiento, total, anticipo, saldo, próxima fecha y estado.</p></div>${button('Nuevo plan', 'soft', 'data-toast="Nuevo plan de pago en borrador."')}</div><div class="table-wrap"><table><thead><tr><th>Paciente</th><th>Tratamiento</th><th>Total</th><th>Pagado</th><th>Saldo</th><th>Próximo pago</th><th>Estado</th></tr></thead><tbody><tr><td>Paciente demo B<span class="table-sub">Tutor demo</span></td><td>Plan demo A</td><td>$8,400</td><td>$4,200</td><td>$4,200</td><td>12 sep 2026</td><td>${status('Vencido', 'danger')}</td></tr><tr><td>Paciente demo E</td><td>Plan demo B</td><td>$13,600</td><td>$8,000</td><td>$5,600</td><td>19 sep 2026</td><td>${status('Esta semana', 'warning')}</td></tr><tr><td>Paciente demo F</td><td>Plan demo C</td><td>$7,200</td><td>$6,400</td><td>$800</td><td>30 sep 2026</td><td>${status('Al corriente', 'success')}</td></tr></tbody></table></div></article></div>
      <div class="tab-panel" data-panel="payments"><article class="card"><div class="card-head"><div><h2>Calendario de pagos</h2><p>Fechas, importes y seguimiento por plan.</p></div></div><div class="callout">Los abonos actualizan automáticamente el acumulado pagado, saldo restante y estado del plan.</div></article></div>
      <div class="tab-panel" data-panel="lab"><article class="card"><div class="card-head"><div><h2>Laboratorio externo</h2><p>Remisión, trabajo, anticipos, saldos y entrega esperada.</p></div></div><div class="table-wrap"><table><thead><tr><th>Remisión</th><th>Paciente</th><th>Aparato / trabajo</th><th>Costo lab</th><th>Saldo lab</th><th>Entrega</th><th>Estado</th></tr></thead><tbody><tr><td>REM-DEM-01</td><td>Paciente demo C</td><td>Trabajo de laboratorio demo</td><td>$1,200</td><td>$600</td><td>22 sep 2026</td><td>${status('En proceso', 'info')}</td></tr></tbody></table></div></article></div>
      <div class="tab-panel" data-panel="payroll"><section class="grid two"><article class="card"><div class="card-head"><div><h2>Nómina semanal</h2><p>Categoría, cinco semanas, total pagado y notas.</p></div></div><div class="callout">Recepción/caja y asistente dental conservan captura semanal y consolidado mensual.</div></article><article class="card"><div class="card-head"><div><h2>Liquidación de especialistas</h2><p>Porcentajes de clínica/doctora, material y frecuencia de pago.</p></div></div><div class="callout">Los porcentajes deben versionarse por especialista para no cambiar liquidaciones históricas.</div></article></section></div>
      <div class="tab-panel" data-panel="sales"><article class="card"><div class="card-head"><div><h2>Venta de productos</h2><p>${seed.saleProducts?.length || 0} productos importados del catálogo.</p></div></div><div class="list">${(seed.saleProducts || []).slice(0, 8).map((p) => `<div class="list-item"><span class="list-icon">＋</span><span class="list-copy"><strong>${esc(p)}</strong><span>Precio y existencia por configurar</span></span></div>`).join('')}</div></article></div>`
    );
  }

  function renderRx() {
    shell(
      hero('Samantha Studio RX', 'Estudios enlazados al expediente correcto.', 'El archivo radiográfico aparece sólo en procedimientos que lo requieren, con fecha, tipo, técnico y solicitante.', `${button('Subir estudio', 'primary', 'data-toast="Carga DICOM preparada; requiere almacenamiento clínico seguro."')}${button('Abrir paciente', 'secondary', 'data-toast="Expediente de Paciente demo A abierto."')}`, 'assets/img/logo-ssrx.svg') +
      `<section class="grid layout"><article class="card"><div class="card-head"><div><h2>Visor clínico demostrativo</h2><p>Panorámica · Paciente demo A · 02 sep 2026</p></div>${status('Vinculada', 'success')}</div><div class="rx-viewer"><span class="rx-label">VISTA DEMOSTRATIVA · NO ES UNA RADIOGRAFÍA REAL</span><div class="rx-skull" id="rxSkull"></div><div class="rx-controls"><button data-rx="left" title="Girar izquierda">↶</button><button data-rx="right" title="Girar derecha">↷</button><button data-rx="reset" title="Restablecer">⌂</button></div></div></article>
      <aside class="grid"><article class="card"><div class="card-head"><div><h2>Metadatos</h2><p>Registro proveniente de Samantha RX.</p></div></div><div class="list"><div class="list-item"><span class="list-copy"><strong>Tipo</strong><span>Panorámica</span></span></div><div class="list-item"><span class="list-copy"><strong>Procedimiento relacionado</strong><span>Primera consulta / diagnóstico</span></span></div><div class="list-item"><span class="list-copy"><strong>Archivo</strong><span>DICOM + miniatura segura</span></span></div></div></article><div class="callout warning"><strong>3D real:</strong> requiere archivos DICOM/CBCT compatibles y un visor médico (p. ej. OHIF/Cornerstone), además de almacenamiento cifrado. Esta maqueta sólo valida el flujo y los controles.</div></aside></section>
      <article class="card" style="margin-top:16px"><div class="card-head"><div><h2>Registro de estudios</h2><p>Fecha, tipo, solicitante, técnico, importe, forma de pago, origen y comisión bancaria.</p></div></div><div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Paciente</th><th>Tipo</th><th>Solicita</th><th>Técnico</th><th>Importe</th><th>Estado</th></tr></thead><tbody><tr><td>02 sep 2026</td><td>Paciente demo A</td><td>Panorámica</td><td>Odontopediatría</td><td>Técnico RX</td><td>$200</td><td>${status('Disponible', 'success')}</td></tr></tbody></table></div></article>`
    );
  }

  function renderReports() {
    const months = ['Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const values = [52, 63, 58, 71, 75, 82, 73, 0, 0, 0];
    const sourceFileCards = Object.entries(
      seed.sourceSheets || {}
    ).map(([key, sheets]) => {
      return `
    <div class="callout source-file-card">
      <strong>${esc(key)}</strong>

      <span>
        ${sheets.map((sheet) => esc(sheet)).join(' · ')}
      </span>
    </div>
  `;
    }).join('');
    shell(
      hero('Dashboard Anual · Datos ficticios', 'Del dato diario a la decisión anual.', 'El vaciado mensual alimenta ingresos, gastos, utilidad, pacientes, ticket, crecimiento, proyección y punto de equilibrio.', `${button('Imprimir reporte', 'primary', 'onclick="window.print()"')}${button('Exportar Excel', 'secondary', 'data-toast="La exportación conservará la estructura homologada."')}`) +
      `<section class="grid kpis">${kpi('Ingreso mínimo mensual', money.format(seed.goals?.monthlyIncomeMinimum || 70000), 'Meta demo', 'var(--lilac-200)')}${kpi('Ingreso objetivo', money.format(seed.goals?.monthlyIncomeTarget || 95000), 'Meta demo', 'var(--peach-200)')}${kpi('Ticket objetivo', money.format(seed.goals?.ticketTarget || 700), 'Dato ficticio', 'var(--gold-400)')}${kpi('Utilidad neta mínima', money.format(seed.goals?.monthlyNetProfitMinimum || 35000), 'Dato ficticio', 'var(--sage-500)')}</section>
      <section class="grid layout"><article class="card"><div class="card-head"><div><h2>Avance mensual contra meta</h2><p>Marzo–diciembre, como en el archivo anual.</p></div>${status('73% septiembre', 'info')}</div><div class="bars">${months.map((m, i) => `<div class="bar-wrap"><div class="bar" style="height:${values[i]}%${values[i] === 0 ? ';opacity:.16' : ''}"></div><span>${m}</span></div>`).join('')}</div></article>
      <aside class="card"><div class="card-head"><div><h2>Parámetros personales</h2><p>Único conjunto editable en la pestaña Metas.</p></div></div><div class="metric-row"><div class="metric-label"><span>Pacientes por día</span><strong>6 mínimo · 10 objetivo</strong></div><div class="progress"><span style="width:70%"></span></div></div><div class="metric-row"><div class="metric-label"><span>Materiales / ingresos</span><strong>15–20%</strong></div><div class="progress"><span style="width:85%;background:var(--gold-400)"></span></div></div><div class="callout"><strong>Regla:</strong> las metas cambian a futuro; los resultados históricos conservan la meta vigente de su periodo.</div></aside></section>
      <article class="card reports-source-map">
        <div class="card-head">
          <div>
            <h2>Mapa de archivos homologado</h2>

            <p>
              Las pestañas se conservan como entidades o reportes equivalentes.
            </p>
          </div>
        </div>

        <div class="grid three source-files-grid">
          ${sourceFileCards}
        </div>
      </article>`
    );
  }

  function renderConfig() {
    const capabilities = [
      ['Agenda, pacientes e historial', true, true, true],
      ['Anotación básica de procedimiento', true, true, true],
      ['Detalle clínico y odontograma', true, true, false],
      ['Rayos X e inventario', true, true, false],
      ['Finanzas, metas y reportes', true, false, false],
      ['Usuarios, roles e integraciones', true, false, false],
    ];
    shell(
      hero('Tres roles claros', 'Cada persona ve sólo lo necesario.', 'Administrador, asistente y recepcionista con permisos acordes a la reunión y trazabilidad por usuario.', `${button('＋ Nuevo usuario', 'primary', 'data-modal="user"')}${button('Guardar permisos', 'secondary', 'data-toast="Matriz de permisos guardada en modo demostración."')}`) +
      `<section class="grid layout"><article class="card"><div class="card-head"><div><h2>Matriz de permisos</h2><p>Los controles reales deben validarse también en el servidor.</p></div></div><div class="table-wrap"><div class="permission-matrix"><div class="matrix-head">Capacidad</div><div class="matrix-head">Administrador</div><div class="matrix-head">Asistente</div><div class="matrix-head">Recepcionista</div>${capabilities.map((row) => row.map((value, i) => `<div>${i === 0 ? value : value ? '<span class="check">✓</span>' : '<span class="dash">—</span>'}</div>`).join('')).join('')}</div></div></article>
      <aside class="grid"><article class="card"><div class="card-head"><div><h2>Usuarios</h2><p>Sin contraseñas almacenadas en el navegador.</p></div></div><div class="list"><div class="list-item"><span class="avatar">SS</span><span class="list-copy"><strong>Administración SSL</strong><span>admin@clinica.example</span></span>${status('Administrador', 'info')}</div><div class="list-item"><span class="avatar">AS</span><span class="list-copy"><strong>Asistente demo</strong><span>asistente@clinica.example</span></span>${status('Asistente', 'success')}</div><div class="list-item"><span class="avatar">RE</span><span class="list-copy"><strong>Recepción demo</strong><span>recepcion@clinica.example</span></span>${status('Recepcionista', 'warning')}</div></div></article><div class="callout warning"><strong>Seguridad:</strong> el backend debe usar hash de contraseña, sesión segura, segundo factor para administración, bitácora y control por permiso; nunca guardar contraseñas en localStorage.</div></aside></section>
    <section class="grid three" style="margin-top:16px"><article class="card"><div class="card-head"><div><h2>Google Calendar</h2><p>Agenda y eventos.</p></div>${status('Pendiente', 'warning')}</div>${button('Autorizar cuenta', 'secondary', 'data-toast="Se requiere OAuth del consultorio."')}</article><article class="card"><div class="card-head"><div><h2>WhatsApp Business</h2><p>Recordatorios y confirmación.</p></div>${status('Pendiente', 'warning')}</div>${button('Configurar API', 'secondary', 'data-toast="Se requieren número, cuenta Meta y plantillas aprobadas."')}</article><article class="card"><div class="card-head"><div><h2>Almacenamiento clínico</h2><p>Fotos, PDF y DICOM.</p></div>${status('Pendiente', 'warning')}</div>${button('Configurar', 'secondary', 'data-toast="Se requiere almacenamiento cifrado y política de retención."')}</article></section>`
    );
  }

  const clinicDate = (value) => new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City'
  }).format(new Date(value));

  function liveAppointments(items) {
    if (!items.length) return '<div class="live-appointments"><p class="live-empty">No hay citas registradas para esta fecha.</p></div>';
    return `<div class="live-appointments">${items.map((item) => `
      <button type="button" class="live-appointment" data-modal="appointmentDetails" data-appointment-id="${Number(item.idCita)}">
        <time>${esc(clinicDate(item.inicio))}</time>
        <span><strong>${esc(item.paciente)}${item.esFicticio ? ' · Ficticio' : ''}</strong><small>${esc(item.motivo)} · ${esc(item.doctor || 'Profesional por asignar')}</small></span>
        ${status(item.estado, item.estado === 'CONFIRMADA' ? 'success' : 'warning')}
      </button>`).join('')}</div>`;
  }

  function liveUnavailable() {
    shell(hero('Datos del consultorio', 'No pudimos consultar la base de datos.',
      clinicalError || 'Intenta actualizar la página en unos momentos.') +
      '<section class="card"><p>Los datos aparecen cuando se restablece la conexión con la API.</p></section>');
  }

  function renderLiveDashboard() {
    const m = clinicalData?.metricas || {};
    const metric = value => clinicalData && value != null ? number.format(value) : '—';
    const dayLabel = new Intl.DateTimeFormat('es-MX', {
      timeZone:'America/Mexico_City', weekday:'long',day:'numeric',month:'long'
    }).format(new Date());
    const initial=(value)=>esc(String(value).charAt(0).toUpperCase()+String(value).slice(1));
    const dashboardKpi=(label,value,kind)=>`<article class="ssl-home-kpi ${kind}">
      <span class="ssl-home-kpi-label">${label}</span><strong class="ssl-home-kpi-value">${value}</strong>
    </article>`;
    const shortcuts=[
      ['agenda.html','▦','Agendar nueva cita','Reserva un espacio para tu paciente'],
      ['pacientes.html','♡','Registrar paciente','Crea un expediente clínico'],
      ['seguimientos.html','☷','Revisar seguimientos','Consulta las tareas pendientes'],
      ['recordatorios.html','♧','Configurar recordatorios','Correo y WhatsApp con consentimiento']
    ];
    shell(`<div class="ssl-home">
      <section class="ssl-home-hero" aria-label="Bienvenida al consultorio">
        <div class="ssl-home-hero-copy">
          <p class="ssl-home-eyebrow">TU ESPACIO, TU CONSULTORIO</p>
          <h1>¡Qué bonito día para <em>sonreír!</em></h1>
          <p>Pacientes, citas y seguimiento en un solo lugar.</p>
        </div>
        <img class="ssl-home-hero-art" src="assets/img/logo-ssl.svg" alt="" loading="lazy">
      </section>
      <section class="ssl-home-overview" aria-labelledby="sslHomeTitle">
        <div class="ssl-home-overview-heading">
          <div><p class="ssl-home-eyebrow">RESUMEN DEL CONSULTORIO</p>
            <h2 id="sslHomeTitle">Tu día de un vistazo</h2>
            <p>Hoy es ${initial(dayLabel)}.</p>
          </div>
          <a href="agenda.html" class="ssl-home-new-appointment">+ Nueva cita</a>
        </div>
        <div class="ssl-home-kpis">
          ${dashboardKpi('Citas programadas hoy',metric(m.citas),'sky')}
          ${dashboardKpi('Pacientes registrados',metric(m.pacientes),'mint')}
          ${dashboardKpi('Citas confirmadas',metric(m.confirmadas),'peach')}
          ${dashboardKpi('Por atender',metric(m.tareas),'orchid')}
        </div>
      </section>
      <section class="ssl-home-panels" aria-label="Agenda y accesos rápidos">
        <article class="ssl-home-panel">
          <div class="ssl-home-panel-head"><h2>Próximas citas de hoy</h2><a href="agenda.html">Ver agenda →</a></div>
          ${clinicalData ? liveAppointments(clinicalData.citas) : '<div class="live-empty">Agenda no disponible. Vuelve a intentar cuando se restablezca la conexión.</div>'}
        </article>
        <article class="ssl-home-panel ssl-home-shortcuts">
          <div class="ssl-home-panel-head"><h2>Accesos rápidos</h2><span>${clinicalData ? 'Todo en orden ✦' : 'Sin conexión'}</span></div>
          <div class="ssl-home-shortcut-list">
            ${shortcuts.map(([url,symbol,title,description])=>`<a href="${url}" class="ssl-home-shortcut">
              <span class="ssl-home-shortcut-icon" aria-hidden="true">${symbol}</span>
              <span class="ssl-home-shortcut-copy"><strong>${title}</strong><small>${description}</small></span>
              <span class="ssl-home-shortcut-arrow" aria-hidden="true">→</span></a>`).join('')}
          </div>
        </article>
      </section>
    </div>`);
  }

  function renderLiveAgenda() {
    if (!clinicalData) return liveUnavailable();
    shell(hero('Agenda clínica', 'Las citas del consultorio.',
      'Selecciona una fecha para ver los pacientes programados en MySQL.',
      '<a class="button primary" href="pacientes.html">Abrir pacientes para registrar una cita</a>') +
      `<section class="card"><div class="card-head"><div><h2>Citas programadas</h2><p>${number.format(clinicalData.metricas.citas)} citas · ${number.format(clinicalData.metricas.confirmadas)} confirmadas</p></div><label class="live-date-label">Fecha <input id="liveAgendaDate" type="date" value="${esc(clinicalData.fecha)}"></label></div>${liveAppointments(clinicalData.citas)}</section>`);
    document.getElementById('liveAgendaDate')?.addEventListener('change', async (event) => {
      await loadClinicalData(event.target.value);
      if (!clinicalData) { renderLiveAgenda(); return; }
      document.querySelector('.card .live-appointments').outerHTML = liveAppointments(clinicalData.citas);
      document.querySelector('.card-head p').textContent = `${clinicalData.metricas.citas} citas · ${clinicalData.metricas.confirmadas} confirmadas`;
    });
  }

  function renderLiveOperation() {
    if (!clinicalData) return liveUnavailable();
    shell(`<div class="ssl-operation-layout">
      <section class="ssl-operation-hero" aria-label="Resumen de jornada clínica">
        <div class="ssl-operation-hero-copy">
          <p class="ssl-home-eyebrow">JORNADA CLÍNICA</p>
          <h1>Pacientes citados <em>hoy.</em></h1>
          <p>Abre el expediente de cada paciente para registrar su atención.</p>
        </div>
        <img src="assets/img/logo-ssl.svg" alt="" loading="lazy">
      </section>
      <section class="ssl-operation-panel">
        <div class="ssl-operation-panel-head">
          <div><h2>Atenciones del día</h2><p>${number.format(clinicalData.metricas.citas)} citas registradas</p></div>
          <a class="ssl-operation-date" href="agenda.html">Ver otra fecha</a>
        </div>
        ${liveAppointments(clinicalData.citas)}
      </section>
    </div>`);
  }

  function renderLiveFollowups() {
    if (!clinicalData) return liveUnavailable();
    const rows = clinicalData.tareas.map((item) => `<a class="live-appointment" href="historial-paciente.html?id=${Number(item.idPaciente)}"><span><strong>${esc(item.paciente)}${item.esFicticio ? ' · Ficticio' : ''}</strong><small>${esc(item.nombre)} · ${esc(item.descripcion || 'Sin descripción')}</small></span>${status(item.estado, 'warning')}</a>`).join('');
    shell(hero('Seguimientos', 'Tareas pendientes del consultorio.', 'Las tareas se leen directamente del expediente de cada paciente.') +
      `<section class="card"><div class="card-head"><h2>${clinicalData.metricas.tareas} pendientes</h2></div><div class="live-appointments">${rows || '<p class="live-empty">No hay tareas pendientes.</p>'}</div></section>`);
  }

  function renderLiveFinance() {
    const budgets=clinicalData?.presupuestos || [];
    const rows=budgets.map(item=>`<a class="live-appointment" href="historial-paciente.html?id=${Number(item.idPaciente)}"><span><strong>${esc(item.paciente)}</strong><small>${esc(item.concepto)}</small></span><strong>${money.format(Number(item.total))}</strong>${status(item.estado)}</a>`);
    shell('<div id="sslFinance"></div><section class="card"><div class="card-head"><h2>Presupuestos recientes</h2></div><p>Los presupuestos no equivalen a ingresos ni a saldos cobrados.</p><div id="sslBudgetRows" class="live-appointments"></div><div id="sslBudgetPages" class="sf-pagination"></div></section>');
    const target=document.getElementById('sslBudgetRows'),pager=document.getElementById('sslBudgetPages');
    if(!target||!pager)return;let page=1;const max=Math.max(1,Math.ceil(rows.length/5));
    function draw(){target.innerHTML=rows.slice((page-1)*5,page*5).join('')||'<p class="live-empty">No hay presupuestos disponibles.</p>';pager.innerHTML='<button type="button" class="button soft" data-step="-1" '+(page<=1?'disabled':'')+'>Anterior</button><strong>Página '+page+' de '+max+'</strong><button type="button" class="button soft" data-step="1" '+(page>=max?'disabled':'')+'>Siguiente</button>';}
    pager.addEventListener('click',event=>{const button=event.target.closest('[data-step]');if(button){page=Math.max(1,Math.min(max,page+Number(button.dataset.step)));draw();}});draw();
  }

  function renderLiveReports() {
    shell('<div id="sslReports"></div>');
  }

  function renderRecipes() {
    shell('<section class="ssl-recipes-page"><div id="sslRxWorkspace"></div></section>');
    const host = document.getElementById('sslRxWorkspace');
    if (host && window.SamanthaPrescriptions) window.SamanthaPrescriptions.standalone(host,clinicApi).then(dispose => {
      if (host.isConnected) disposeRecipes = dispose;
      else dispose?.();
    });
  }

  const renderers = {
    dashboard: renderLiveDashboard,
    agenda: renderAgenda,
    pacientes: renderPatients,
    recetas: renderRecipes,
    operacion: renderLiveOperation,
    tratamientos: renderTreatments,
    seguimientos: renderLiveFollowups,
    inventario: renderInventory,
    finanzas: renderLiveFinance,
    radiografias: renderRx,
    reportes: renderLiveReports,
    configuracion: renderConfig,
  };

  function modalContent(type, trigger) {
    const close = '<button class="icon-button" data-close-modal aria-label="Cerrar">×</button>';
    if (type === 'appointmentEdit') {
      const appointment = agendaRecords.find((item) => Number(item.idCita) === Number(trigger?.dataset.appointmentId));
      if (!appointment) return `<div class="modal-head"><h2>No se encontró esta cita</h2>${close}</div>`;
      const end = appointment.endTime || `${String((Number(appointment.time.slice(0, 2)) + 1) % 24).padStart(2, '0')}:${appointment.time.slice(3)}`;
      return `<div class="modal-head"><div><h2>Editar cita</h2><p class="modal-subtitle">${esc(appointment.patient)}</p></div>${close}</div>
        <form id="appointmentEditForm" data-appointment-id="${Number(appointment.idCita)}">
          <div class="form-grid">
            <div class="field"><label for="editAppointmentStart">Inicio</label><input class="input" id="editAppointmentStart" name="inicioAt" type="datetime-local" value="${esc(appointment.date)}T${esc(appointment.time)}" required></div>
            <div class="field"><label for="editAppointmentEnd">Fin</label><input class="input" id="editAppointmentEnd" name="finAt" type="datetime-local" value="${esc(appointment.endDate || appointment.date)}T${esc(end)}" required></div>
            <div class="field wide"><label for="editAppointmentReason">Motivo</label><input class="input" id="editAppointmentReason" name="motivo" maxlength="255" value="${esc(appointment.treatment)}" required></div>
            <div class="field"><label for="editAppointmentDoctor">Profesional</label><input class="input" id="editAppointmentDoctor" name="doctor" maxlength="160" value="${esc(appointment.doctor === 'Por asignar' ? '' : appointment.doctor)}"></div>
            <div class="field"><label for="editAppointmentStatus">Estado</label><select class="select" id="editAppointmentStatus" name="estado">${[['PROGRAMADA', 'Programada'], ['POR_CONFIRMAR', 'Por confirmar'], ['CONFIRMADA', 'Confirmada'], ['EN_SALA', 'En sala'], ['FINALIZADA', 'Finalizada'], ['NO_ASISTIO', 'No asistió']].map(([value, label]) => `<option value="${value}" ${appointment.rawState === value ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
            <div class="field"><label for="editAppointmentChair">Unidad asignada</label><select class="select" id="editAppointmentChair" name="silla" required><option value="" disabled ${!appointment.chair?'selected':''}>Seleccionar unidad</option>${['A','B','C'].map(c=>`<option value="${c}" ${appointment.chair===c?'selected':''}>${chairName(c)}</option>`).join('')}</select></div>
            <div class="field wide"><label for="editAppointmentNote">Observaciones</label><textarea class="textarea" id="editAppointmentNote" name="comentario" maxlength="4000">${esc(String(appointment.comment || '').replace(/^Tipo de cita: [^\r\n]+(?:\r?\n|$)/,''))}</textarea></div>
          </div>
          <p id="appointmentActionError" class="negative" role="alert" hidden></p>
          <div class="agenda-appointment-footer"><button class="button secondary" type="button" data-modal="appointmentDetails" data-appointment-id="${Number(appointment.idCita)}">Volver</button><button class="button primary" type="submit">Guardar cambios</button></div>
        </form>`;
    }
    if (type === 'appointmentDetails') {
      const appointment = agendaRecords.find((item) => Number(item.idCita) === Number(trigger?.dataset.appointmentId));
      if (!appointment) return `<div class="modal-head"><h2>No se encontró esta cita</h2>${close}</div><p>Actualiza la agenda y vuelve a intentarlo.</p>`;
      const date = new Date(`${appointment.date}T12:00:00`).toLocaleDateString('es-MX', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
      });
      return `<div class="modal-head"><div><h2>Detalles de la cita</h2><p class="modal-subtitle">${esc(appointment.patient)}${appointment.esFicticio ? ' · Paciente ficticio' : ''}</p></div>${close}</div>
        <dl class="agenda-appointment-details">
          <div><dt>Fecha</dt><dd>${esc(date)}</dd></div>
          <div><dt>Horario</dt><dd>${esc(appointment.time)}${appointment.endTime ? ` – ${esc(appointment.endTime)}` : ''} · ${appointment.minutes} min</dd></div>
          <div><dt>Motivo</dt><dd>${esc(appointment.treatment)}</dd></div>
          <div><dt>Profesional</dt><dd>${esc(appointment.doctor)}</dd></div><div><dt>Unidad</dt><dd>${appointment.chair?esc(chairName(appointment.chair)):'Pendiente de asignar'}</dd></div>
          ${appointment.category ? `<div><dt>Tipo de cita</dt><dd>${esc(appointment.category)}</dd></div>` : ''}
          <div><dt>Estado</dt><dd>${status(appointment.rawState, appointment.rawState === 'CONFIRMADA' ? 'success' : 'warning')}</dd></div>
          <div><dt>Observaciones</dt><dd>${esc(appointment.comment || 'Sin observaciones registradas.')}</dd></div>
        </dl>
        <p id="appointmentActionError" class="negative" role="alert" hidden></p>
        <div class="agenda-appointment-footer"><button type="button" class="button secondary" data-close-modal>Cerrar</button><button type="button" class="button secondary" data-modal="appointmentEdit" data-appointment-id="${Number(appointment.idCita)}">Editar cita</button><button type="button" class="button secondary agenda-delete" data-appointment-delete="${Number(appointment.idCita)}">Eliminar cita</button><a class="button primary" href="historial-paciente.html?id=${Number(appointment.idPaciente)}">Ir al historial clínico del paciente</a></div>`;
    }
    const headers = {
      appointment: ['Nueva cita', 'Programa duración, complejidad y recordatorios.'],
      patient: ['Nuevo paciente', 'Crea el expediente y enlázalo a su tutor o familia.'],
      procedure: ['Registrar procedimiento', `Captura clínica de ${trigger?.dataset.patient || 'la cita seleccionada'}.`],
      user: ['Nuevo usuario', 'Asigna acceso según el rol acordado.'],
      agendaConfig: ['Configuración de agenda', 'Define cómo quieres visualizar y organizar tu agenda.'],
    };

    const [title, subtitle] = headers[type] || headers.appointment;
    if (type === 'agendaConfig') {
      return `
    <div class="modal-head">
      <div>
        <h2>${title}</h2>

        <p class="modal-subtitle">
          ${subtitle}
        </p>
      </div>

      ${close}
    </div>

    <form id="agendaConfigForm">
        <div class="agenda-config-tabs">
          <button type="button">Generales</button>
          <button type="button" class="active">Mi vista</button>
          <button type="button">Horarios de trabajo</button>
          <button type="button">Agendamiento en línea</button>
          <button type="button">Motivos de consulta</button>
          <button type="button">Agendas</button>
        </div>

        <div class="agenda-config-content">
          <section class="agenda-config-days">
            <h3>Define cómo quieres ver tu agenda por defecto.</h3>
            <p>Selecciona los días que quieres ver.</p>

            ${[
          ['Lunes', true],
          ['Martes', true],
          ['Miércoles', true],
          ['Jueves', true],
          ['Viernes', true],
          ['Sábado', true],
          ['Domingo', false],
        ].map(([day, checked]) => `
            <label class="agenda-day-option">
              <input type="checkbox" ${checked ? 'checked' : ''}>
              <span>${day}</span>
            </label>
          `).join('')}
          </section>

          <section class="agenda-config-settings">
            <h3>Define un rango horario</h3>

            <div class="field">
              <label for="agendaStartTime">Inicio</label>
              <select class="select" id="agendaStartTime">
                <option>08:00 AM</option>
                <option selected>09:00 AM</option>
                <option>10:00 AM</option>
              </select>
            </div>

            <div class="field">
              <label for="agendaEndTime">Final</label>
              <select class="select" id="agendaEndTime">
                <option>06:00 PM</option>
                <option>08:00 PM</option>
                <option selected>09:00 PM</option>
              </select>
            </div>

            <div class="agenda-quick-hours">
              <button type="button" data-toast="Horario de mañana seleccionado.">
                Ver sólo mañana
              </button>

              <button type="button" data-toast="Horario de tarde seleccionado.">
                Ver sólo tarde
              </button>
            </div>

            <h3>Color de las citas</h3>
            <p>¿En base a qué deseas que cambie el color?</p>

            <div class="agenda-radio-row">
              <label>
                <input type="radio" name="appointmentColor" checked>
                  Agenda de doctores
              </label>

              <label>
                <input type="radio" name="appointmentColor">
                  Motivo de consulta
              </label>
            </div>

            <div class="field">
              <label for="defaultAgendaView">
                Vista seleccionada por defecto
              </label>

              <select class="select" id="defaultAgendaView">
                <option value="week">Por semana</option>
                <option value="day">Por día</option>
                <option value="month">Por mes</option>
              </select>
            </div>
          </section>
        </div>

        <label class="agenda-apply-all">
          <input type="checkbox">
            Quiero que estos cambios apliquen para todos los usuarios de mi equipo
        </label>

        <div class="form-actions agenda-config-footer">
          <button class="button primary" type="submit">
            Guardar
          </button>
        </div>
      </form>
  `;
    }
    let fields = '';

    if (type === 'appointment') {
      fields = `
    <div class="field wide ssl-appointment-patient">
      <div class="ssl-patient-heading"><label for="appointmentPatientName">Paciente</label><button type="button" class="ssl-appointment-new" id="appointmentNewPatientToggle" aria-controls="appointmentNewPatientFields" aria-expanded="false">＋ Paciente nuevo</button></div>
      <input class="input" name="patient" id="appointmentPatientName"
        autocomplete="off" required placeholder="Escribe nombre, teléfono o expediente">
      <input type="hidden" id="appointmentPatientId" name="idPaciente" value="">
      <p class="ssl-appointment-hint" id="appointmentPatientNotice">Selecciona un paciente o registra uno nuevo.</p>
      <div class="ssl-appointment-matches" id="appointmentPatientMatches" role="status" aria-live="polite"></div>
    </div>
    <div class="field wide ssl-appointment-new-fields" id="appointmentNewPatientFields" hidden>
      <strong>Nuevo paciente</strong>
      <label for="appointmentNewGivenNames">Nombre(s) *</label>
      <input id="appointmentNewGivenNames" class="input" name="nuevoNombre" maxlength="100" autocomplete="given-name" placeholder="Nombre(s)">
      <label for="appointmentNewLastNames">Apellido(s)</label>
      <input id="appointmentNewLastNames" class="input" name="nuevoApellido" maxlength="100" autocomplete="family-name" placeholder="Apellido paterno">
      <label for="appointmentNewPhone">Teléfono</label>
      <input id="appointmentNewPhone" class="input" name="nuevoTelefono" type="tel" maxlength="35" autocomplete="tel">
      <label for="appointmentNewEmail">Correo electrónico</label>
      <input id="appointmentNewEmail" class="input" name="nuevoCorreo" type="email" maxlength="160" autocomplete="email">
    </div>
    <div class="field wide">
      <label for="appointmentDoctor">Doctor responsable *</label>
      <input id="appointmentDoctor" class="input" name="doctor" list="appointmentDoctorSuggestions"
        placeholder="Escribe o selecciona el doctor" maxlength="160" autocomplete="off" required>
      <datalist id="appointmentDoctorSuggestions"></datalist>
      <small class="field-help">Los doctores usados anteriormente aparecerán como sugerencias.</small>
    </div>

    <div class="field">
      <label>Fecha</label>

      <input
        class="input"
        name="date"
        type="date"
        required
      >
    </div>

    <div class="field">
      <label>Hora</label>

      <input
        class="input"
        name="time"
        type="time"
        required
      >
    </div>

    <div class="field">
      <label>Tratamiento</label>

      <select
        class="select"
        name="treatment"
        required
      >
        ${(seed.treatments || [])
          .map((t) => `
            <option value="${esc(t.name)}">
              ${esc(t.name)}
            </option>
          `)
          .join('')}
      </select>
    </div>

    <div class="field">
      <label>Duración</label>

      <select
        class="select"
        name="duration"
        required
      >
        <option value="30">30 minutos</option>
        <option value="45">45 minutos</option>
        <option value="60">60 minutos</option>
        <option value="90">90 minutos</option>
      </select>
    </div>

    <div class="field">
      <label for="appointmentType">Tipo de cita</label>
      <select class="select" id="appointmentType" name="appointmentType" required>
        <option value="general">Atención general</option>
        <option value="no_cooperador">Px no cooperador</option>
        <option value="camita">Px de camita</option>
        <option value="ta">Px de TA</option>
        <option value="sindrome_down">Px Síndrome de Down</option>
        <option value="cooperador">Paciente cooperador</option>
      </select>
    </div>

    <div class="field">
      <label for="appointmentChair">Unidad</label>
      <select class="select" id="appointmentChair" name="chair" required>
        <option value="A" selected>Unidad 1</option>
        <option value="B">Unidad 2</option>
        <option value="C">Unidad 3</option>
      </select>
      <small class="field-help">Selecciona la unidad disponible para esta cita.</small>
    </div>

    <div class="field wide">
      <label>Complejidad / nota roja</label>

      <textarea
        class="textarea"
        name="notes"
        placeholder="Manejo especial, tiempo extra o indicaciones para recepción"
      ></textarea>
    </div>
  `;
    } else if (type === 'patient') {
      fields = `
    <div class="field">
      <label>Nombre(s)</label>

      <input
        class="input"
        name="firstName"
        required
      >
    </div>

    <div class="field">
      <label>Apellidos</label>

      <input
        class="input"
        name="lastName"
        required
      >
    </div>

    <div class="field">
      <label>Fecha de nacimiento</label>

      <input
        class="input"
        name="birthDate"
        type="date"
      >
    </div>

    <div class="field">
      <label>Familia / tutor</label>

      <input
        class="input"
        name="guardian"
        placeholder="Buscar tutor existente"
      >
    </div>

    <div class="field">
      <label>Teléfono del tutor</label>

      <input
        class="input"
        name="guardianPhone"
        type="tel"
      >
    </div>

    <div class="field">
      <label>Foto de perfil</label>

      <input
        class="input"
        name="profilePhoto"
        type="file"
        accept="image/*"
      >
    </div>

    <div class="field wide">
      <label>Alertas clínicas</label>

      <textarea
        class="textarea"
        name="clinicalAlerts"
        placeholder="Alergias, medicamentos, manejo o antecedentes"
      ></textarea>
    </div>
  `;
    } else if (type === 'procedure') {
      fields = `
    <div class="field">
      <label>Procedimiento</label>

      <select
        class="select"
        name="procedure"
        required
      >
        ${(seed.treatments || [])
          .map((t) => `
            <option value="${esc(t.name)}">
              ${esc(t.name)}
            </option>
          `)
          .join('')}
      </select>
    </div>

    <div class="field">
      <label>Diente / región</label>

      <input
        class="input"
        name="toothRegion"
        placeholder="Ej. 54 · oclusal"
      >
    </div>

    <div class="field wide">
      <label>Detalle clínico</label>

      <textarea
        class="textarea"
        name="clinicalDetail"
        placeholder="Diagnóstico, hallazgos y procedimiento realizado"
      ></textarea>
    </div>

    <div class="field wide">
      <label>Indicaciones y seguimiento</label>

      <textarea
        class="textarea"
        name="followUp"
        placeholder="Medicamento, curaciones y frecuencia de recordatorios"
      ></textarea>
    </div>
  `;
    } else if (type === 'user') {
      fields = `
    <div class="field">
      <label>Nombre de usuario</label>

      <input
        class="input"
        name="username"
        required
      >
    </div>

    <div class="field">
      <label>Correo</label>

      <input
        class="input"
        name="email"
        type="email"
        required
      >
    </div>

    <div class="field">
      <label>Rol</label>

      <select
        class="select"
        name="role"
        required
      >
        <option value="Administrador">
          Administrador
        </option>

        <option value="Asistente">
          Asistente
        </option>

        <option value="Recepcionista">
          Recepcionista
        </option>
      </select>
    </div>

    <div class="field">
      <label>Invitación</label>

      <select
        class="select"
        name="invitation"
      >
        <option value="email">
          Enviar enlace por correo
        </option>

        <option value="copy">
          Copiar enlace seguro
        </option>
      </select>
    </div>
  `;
    }

    return `
  <div class="modal-head">
    <div>
      <h2>${title}</h2>

      <p class="modal-subtitle">
        ${subtitle}
      </p>
    </div>

    ${close}
  </div>

  <form id="demoForm" data-flow="${type === 'appointment' ? 'appointment' : 'demo'}">
    <div class="form-grid">
      ${fields}
    </div>

    ${type === 'appointment' ? '<p class="ssl-appointment-error" id="appointmentCreateError" role="alert" hidden></p>' : ''}
    <div class="form-actions">
      <button
        type="button"
        class="button secondary"
        data-close-modal
      >
        Cancelar
      </button>

      <button
        class="button primary"
        type="submit"
      >
        Guardar
      </button>
    </div>
  </form>
`;
  }

  function bindCommon() {
    const { signal } = viewBindings;
    const onDocument = (type, listener) => document.addEventListener(type, listener, { signal });
    const body = document.body;
    const menu = document.getElementById('menuButton');
    const navPanel=document.getElementById('appSidebar');
    const header=document.querySelector('.samantha-sidebar-layout > .dc-header');
    const mobileNavQuery=window.matchMedia('(max-width:760px)');
    const positionNav=()=>{
      if(!navPanel||!header)return;
      if(mobileNavQuery.matches && navPanel.parentElement!==document.body){
        document.body.appendChild(navPanel); // Escapa el contexto z-index del encabezado; queda delante del overlay.
      }else if(!mobileNavQuery.matches && navPanel.parentElement!==header){
        header.insertBefore(navPanel,header.querySelector('.dc-header-tools'));
        body.classList.remove('nav-open');
      }
    };
    const headerTools = header?.querySelector('.dc-header-tools');
    const topActions = document.querySelector('.app-topbar .top-actions');
    const positionTools = () => {
      const target = mobileNavQuery.matches ? header : topActions;
      if (target && headerTools && headerTools.parentElement !== target) target.prepend(headerTools);
    };
    positionNav(); positionTools();
    mobileNavQuery.addEventListener?.('change', () => { positionNav(); positionTools(); }, { signal });
    const collapseToggle=document.getElementById('sidebarCollapseToggle');
    const isMobile=()=>mobileNavQuery.matches;
    const syncCollapse=()=>{
      const shown=isMobile()?body.classList.contains('nav-open'):!body.classList.contains('sidebar-is-collapsed');
      if(navPanel)navPanel.inert=!shown;
      collapseToggle?.setAttribute('aria-expanded',String(shown));
      collapseToggle?.setAttribute('aria-label',shown?'Ocultar barra lateral':'Mostrar barra lateral');
      if(collapseToggle)collapseToggle.title=shown?'Ocultar barra lateral':'Mostrar barra lateral';
      menu?.setAttribute('aria-expanded',String(isMobile()&&shown));
    };
    const closeMenu=()=>{body.classList.remove('nav-open');syncCollapse();};
    const toggleMobile=()=>{
      if(!isMobile())return;
      body.classList.toggle('nav-open');syncCollapse();
    };
    menu?.addEventListener('click',toggleMobile);
    document.getElementById('sidebarScrim')?.addEventListener('click', closeMenu);
    document.getElementById('mobileNavClose')?.addEventListener('click',closeMenu);
    document.querySelectorAll('#appSidebar a').forEach(a=>a.addEventListener('click',closeMenu));
    collapseToggle?.addEventListener('click',()=>{
      if(isMobile()) {toggleMobile();return;}
      const collapsed=body.classList.toggle('sidebar-is-collapsed');
      try{localStorage.setItem('ssl-sidebar-collapsed',String(collapsed));}catch(_){}
      syncCollapse();
    });
    mobileNavQuery.addEventListener?.('change',()=>{closeMenu();syncCollapse();},{signal});
    syncCollapse();
    onDocument('keydown',(event)=>{if(event.key==='Escape')closeMenu();});
    document.querySelectorAll('.nav-group-trigger').forEach((trigger) => {
      trigger.addEventListener('click', (event) => {
        event.stopPropagation();
        const group = trigger.closest('.nav-group');
        const willOpen = !group.classList.contains('open');
        document.querySelectorAll('.nav-group.open').forEach((item) => {
          item.classList.remove('open');
          item.querySelector('.nav-group-trigger')?.setAttribute('aria-expanded', 'false');
        });
        group.classList.toggle('open', willOpen);
        trigger.setAttribute('aria-expanded', String(willOpen));
      });
    });
    onDocument('click', (event) => {
      if (event.target.closest('.nav-group')) return;
      document.querySelectorAll('.nav-group.open').forEach((group) => {
        group.classList.remove('open');
        group.querySelector('.nav-group-trigger')?.setAttribute('aria-expanded', 'false');
      });
    });
    document.getElementById('activeRole')?.addEventListener('change', (event) => {
      localStorage.setItem('ssl-active-role', event.target.value);
      window.location.href = 'index.html';
    });
    const roleToggle = document.getElementById('roleToggle');
    const roleMenu = document.getElementById('roleMenu');
    const closeRoleMenu = () => {
      if (!roleMenu || !roleToggle) return;
      roleMenu.hidden = true;
      roleToggle.setAttribute('aria-expanded', 'false');
    };
    roleToggle?.addEventListener('click', () => {
      roleMenu.hidden = !roleMenu.hidden;
      roleToggle.setAttribute('aria-expanded', String(!roleMenu.hidden));
      if (!roleMenu.hidden) roleMenu.querySelector('[aria-selected="true"]')?.focus();
    });
    roleMenu?.addEventListener('click', (event) => {
      const option = event.target.closest('[data-role-option]');
      if (!option) return;
      const select = document.getElementById('activeRole');
      select.value = option.dataset.roleOption;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    roleMenu?.addEventListener('keydown', (event) => {
      const options = Array.from(roleMenu.querySelectorAll('[data-role-option]'));
      const index = options.indexOf(document.activeElement);
      if (event.key === 'Escape') { closeRoleMenu(); roleToggle.focus(); }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        options[(index + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length]?.focus();
      }
    });
    onDocument('click', (event) => {
      if (!event.target.closest('.dc-role')) closeRoleMenu();
    });

    let toastTimer;

    function showToast(message) {
      const toast = document.getElementById('toast');
      toast.textContent = message;
      toast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
    }
    let modalOpener;
    let backdropDown = false;
    const modalBackdrop = document.getElementById('modalBackdrop');
    modalBackdrop?.addEventListener('pointerdown', e => { backdropDown = e.target === modalBackdrop; });
    onDocument('click', (event) => {
      const toastTrigger = event.target.closest('[data-toast]');
      if (toastTrigger) showToast(toastTrigger.dataset.toast);
      const scrollTrigger = event.target.closest('[data-scroll]');
      if (scrollTrigger) document.getElementById(scrollTrigger.dataset.scroll)?.scrollIntoView({
        behavior: 'smooth'
      });
      const modalTrigger = event.target.closest('[data-modal]');
      if (modalTrigger) {
        const backdrop = document.getElementById('modalBackdrop');
        if (!backdrop.classList.contains('open')) modalOpener = modalTrigger;
        const modal = document.getElementById('modal');
        modal.innerHTML = modalContent(modalTrigger.dataset.modal, modalTrigger);
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        const title = modal.querySelector('.modal-head h2');
        if (title) { title.id ||= 'sslModalTitle'; modal.setAttribute('aria-labelledby',title.id); }
        else modal.removeAttribute('aria-labelledby');
        if (modalTrigger.dataset.modal === 'appointment') {
          const appointmentChair = document.getElementById('appointmentChair');
          const appointmentDate = document.querySelector('#modal input[name="date"]');
          const appointmentTime = document.querySelector('#modal input[name="time"]');
          const requestedChair = modalTrigger.dataset.chair;

          if (appointmentDate && modalTrigger.dataset.date) appointmentDate.value = modalTrigger.dataset.date;
          if (appointmentTime && modalTrigger.dataset.time) appointmentTime.value = modalTrigger.dataset.time;
          if (appointmentChair && requestedChair) appointmentChair.value = requestedChair;
          window.SamanthaAppointmentFlow?.setup({form: document.getElementById('demoForm'), apiBase: clinicApi});
        }
        backdrop.classList.add('open');
        backdrop.setAttribute('aria-hidden', 'false');
        modal.querySelector('[data-close-modal]')?.focus({ preventScroll: true });
      }
      if (event.target.closest('[data-close-modal]') || (event.target === modalBackdrop && backdropDown)) closeModal();
      backdropDown = false;
    });
    const appointmentError = (message) => {
      const target = document.getElementById('appointmentActionError');
      if (target) { target.textContent = message; target.hidden = false; }
    };
    onDocument('click', async (event) => {
      const button = event.target.closest('[data-appointment-delete]');
      if (!button || button.disabled) return;
      const id = Number(button.dataset.appointmentDelete);
      const accepted=await window.SSLDialogs.ask({title:'¿Eliminar cita?',description:'La cita se conservará como cancelada en el historial del paciente.',action:'Eliminar cita',kind:'danger'});
      if(!accepted||!button.isConnected||button.disabled||Number(button.dataset.appointmentDelete)!==id||!document.getElementById('modalBackdrop')?.classList.contains('open'))return;
      button.disabled = true;
      try {
        const response = await fetch(`${clinicApi}/clinica/citas/${id}`, { method: 'DELETE' });
        const result = await response.json();
        if (!response.ok) throw new Error(result.mensaje || 'No se pudo eliminar la cita.');
        if (signal.aborted) return;
        closeModal();
        if (page === 'dashboard') { await renderRoute(page, new URL(location.href)); return; }
        loadedAgendaMonth = '';
        refreshAgendaRange();
        showToast('Cita eliminada de la agenda.');
      } catch (error) {
        appointmentError(error.message);
      } finally {
        button.disabled = false;
      }
    });
    onDocument('submit', async (event) => {
      if (event.target.id === 'agendaConfigForm') {
        event.preventDefault();
        const defaultView = document.getElementById('defaultAgendaView')?.value || 'week';
        localStorage.setItem('ssl-agenda-view', defaultView);
        setAgendaView(defaultView);
        closeModal();
        showToast('Configuración de Agenda guardada correctamente.');
        return;
      }
      if (event.target.id !== 'demoForm') return;
      event.preventDefault();
      const form = event.target;
      if (form.dataset.flow === 'appointment') {
        const save = form.querySelector('[type="submit"]');
        if (!save || save.disabled) return;
        const errorBox = form.querySelector('#appointmentCreateError');
        if (errorBox) { errorBox.hidden = true; errorBox.textContent = ''; }
        save.disabled = true;save.textContent = 'Guardando…';
        try {
          const result = await window.SamanthaAppointmentFlow.save({form, apiBase: clinicApi});
          if (!result?.ok) throw Error('La API no confirmó el guardado.');
          if (signal.aborted) return;
          closeModal();
          showToast('Cita registrada correctamente en MySQL.');
          if (page === 'agenda') { loadedAgendaMonth=''; refreshAgendaRange(); }
          else if (page === 'dashboard') await renderRoute(page, new URL(location.href));
        } catch (error) {
          if (errorBox) { errorBox.hidden = false; errorBox.textContent = error.message; }
          else showToast(error.message);
        } finally {
          if (save.isConnected) { save.disabled=false;save.textContent='Guardar'; }
        }
        return;
      }
      // Otros formularios demostrativos permanecen sin cambios.
      closeModal();
      showToast('Registro guardado en la demostración.');
    });
    onDocument('submit', async (event) => {
      if (event.target.id !== 'appointmentEditForm') return;
      event.preventDefault();
      const form = event.target;
      const values = Object.fromEntries(new FormData(form));
      if (values.finAt <= values.inicioAt) {
        appointmentError('La hora de fin debe ser posterior a la de inicio.');
        return;
      }
      const save = form.querySelector('[type="submit"]');
      save.disabled = true;
      try {
        const response = await fetch(`${clinicApi}/clinica/citas/${Number(form.dataset.appointmentId)}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values)
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.mensaje || 'No se pudo actualizar la cita.');
        if (signal.aborted) return;
        closeModal();
        if (page === 'dashboard') { await renderRoute(page, new URL(location.href)); return; }
        loadedAgendaMonth = '';
        refreshAgendaRange();
        showToast('Cita actualizada correctamente.');
      } catch (error) {
        appointmentError(error.message);
      } finally {
        save.disabled = false;
      }
    });
    document
      .querySelectorAll('[data-dentition-button]')
      .forEach((button) => {
        button.addEventListener('click', () => {
          const dentition = button.dataset.dentitionButton;

          document
            .querySelectorAll('[data-dentition-button]')
            .forEach((item) => {
              item.classList.toggle(
                'active',
                item === button
              );
            });

          document
            .querySelectorAll('[data-dentition-panel]')
            .forEach((panel) => {
              const isActive =
                panel.dataset.dentitionPanel === dentition;

              panel.hidden = !isActive;
              panel.classList.toggle('active', isActive);
            });
        });
      });

    function closeModal() {
      const backdrop = document.getElementById('modalBackdrop');
      if (!backdrop?.classList.contains('open')) return;
      backdrop.classList.remove('open');
      backdrop.setAttribute('aria-hidden', 'true');
      if (modalOpener?.isConnected) modalOpener.focus({ preventScroll:true });
    }
    onDocument('keydown', (event) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
        closeModal();
        closeMenu();
      }
    });

    document.querySelectorAll('[data-tab]').forEach((tab) => tab.addEventListener('click', () => {
      const parent = tab.closest('.tabs');
      const name = tab.dataset.tab;
      parent.querySelectorAll('.tab').forEach((item) => item.classList.toggle('active', item === tab));
      let next = parent.nextElementSibling;
      while (next?.classList.contains('tab-panel')) {
        next.classList.toggle('active', next.dataset.panel === name);
        next = next.nextElementSibling;
      }
    }));

    document.querySelectorAll('.dental-tooth').forEach((tooth) => {
      tooth.addEventListener('click', () => {
        const wasSelected = tooth.classList.contains('selected');

        /*
         * Solamente puede haber un diente seleccionado.
         * No cambiamos aquí su condición clínica.
         */
        document.querySelectorAll('.dental-tooth').forEach((item) => {
          item.classList.remove('selected');
          item.setAttribute('aria-pressed', 'false');
        });

        const detail = document.getElementById('toothDetail');

        /*
         * Si se pulsa nuevamente el mismo diente,
         * queda deseleccionado y recupera su aspecto normal.
         */
        if (wasSelected) {
          if (detail) {
            detail.innerHTML =
              'Selecciona un diente para registrar diagnóstico, superficie y plan.';
          }

          return;
        }

        tooth.classList.add('selected');
        tooth.setAttribute('aria-pressed', 'true');

        if (detail) {
          detail.innerHTML = `
        <div class="selected-tooth-detail">
          <span class="selected-tooth-number">
            ${tooth.dataset.tooth}
          </span>

          <div>
            <strong>
              Diente ${tooth.dataset.tooth}
              · ${tooth.dataset.type}
            </strong>

            <p>
              Diente seleccionado. Aquí podrás registrar
              su condición, superficies, diagnóstico,
              evidencia y plan de tratamiento.
            </p>
          </div>
        </div>
      `;
        }
      });
    });

    const calcInputs = ['calcHours', 'calcHourly', 'calcMargin', 'calcMaterials', 'calcPlaque'].map((id) => document.getElementById(id)).filter(Boolean);
    const calculate = () => {
      const hours = Number(document.getElementById('calcHours')?.value || 0);
      const hourly = Number(document.getElementById('calcHourly')?.value || 0);
      const margin = Math.min(90, Number(document.getElementById('calcMargin')?.value || 0)) / 100;
      const materials = Number(document.getElementById('calcMaterials')?.value || 0);
      const consumable = Number(document.getElementById('calcPlaque')?.value || 0);
      const cost = hours * hourly + materials + consumable;
      const suggested = margin < 1 ? cost / (1 - margin) : cost;
      if (document.getElementById('calcCost')) document.getElementById('calcCost').textContent = money.format(cost);
      if (document.getElementById('calcSuggested')) document.getElementById('calcSuggested').textContent = money.format(suggested);
    };
    calcInputs.forEach((input) => input.addEventListener('input', calculate));
    calculate();

    function bindTableSearch(inputId, tableId) {
      document.getElementById(inputId)?.addEventListener('input', (event) => {
        const query = event.target.value.trim().toLowerCase();
        document.querySelectorAll(`#${tableId} [data-search-row]`).forEach((row) => {
          row.hidden = !row.textContent.toLowerCase().includes(query);
        });
      });
    }
    bindTableSearch('treatmentSearch', 'treatmentTable');
    bindTableSearch('inventorySearch', 'inventoryTable');
    document.getElementById('inventoryFilter')?.addEventListener('change', (event) => {
      document.querySelectorAll('#inventoryTable [data-search-row]').forEach((row) => {
        row.hidden = Boolean(event.target.value) && row.dataset.tone !== event.target.value;
      });
    });
    document.getElementById('agendaSearch')?.addEventListener('input', (event) => {
      const q = event.target.value.toLowerCase();
      document.querySelectorAll('[data-agenda-view] .dc-event, [data-agenda-view] .appointment, [data-agenda-view] .dc-month-chip').forEach((item) => {
        item.hidden = !item.textContent.toLowerCase().includes(q);
      });
    });

    const requestedDate = new URLSearchParams(location.search).get('fecha');
    const agendaDate = new Date(`${/^\d{4}-\d{2}-\d{2}$/.test(requestedDate || '') ? requestedDate : clinicalData?.fecha || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' })}T12:00:00`);

    let currentAgendaView =
      localStorage.getItem('ssl-agenda-view') || 'week';

    let currentAgendaMode =
      localStorage.getItem('ssl-agenda-mode') || 'calendar';

    let selectedChair = localStorage.getItem('ssl-agenda-chair') || 'A';

    const monthNames = [
      'enero',
      'febrero',
      'marzo',
      'abril',
      'mayo',
      'junio',
      'julio',
      'agosto',
      'septiembre',
      'octubre',
      'noviembre',
      'diciembre',
    ];

    const dayNames = [
      'domingo',
      'lunes',
      'martes',
      'miércoles',
      'jueves',
      'viernes',
      'sábado',
    ];

    const shortDayNames = [
      'Dom',
      'Lun',
      'Mar',
      'Mié',
      'Jue',
      'Vie',
      'Sáb',
    ];

    function capitalize(value) {
      return value.charAt(0).toUpperCase() + value.slice(1);
    }

    function getMonday(date) {
      const result = new Date(date);
      const day = result.getDay();
      const difference = day === 0 ? -6 : 1 - day;

      result.setDate(result.getDate() + difference);

      return result;
    }

    function formatAgendaDate(date) {
      return `${capitalize(dayNames[date.getDay()])} ${date.getDate()} de ${monthNames[date.getMonth()]
        } de ${date.getFullYear()}`;
    }

    function toDateKey(date) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }

    function renderMonthGrid() {
      const grid = document.getElementById('agendaMonthGrid');
      const heading = document.getElementById('agendaMonthHeading');
      if (!grid) return;

      const year = agendaDate.getFullYear();
      const month = agendaDate.getMonth();
      const first = new Date(year, month, 1);
      const mondayOffset = (first.getDay() + 6) % 7;
      const gridStart = new Date(year, month, 1 - mondayOffset);
      const todayKey = toDateKey(new Date());
      const canCreate = ['Administrador', 'Recepcionista'].includes(currentRole());

      if (heading) heading.textContent = `${capitalize(monthNames[month])} ${year}`;

      grid.innerHTML = Array.from({ length: 42 }, (_, index) => {
        const cellDate = new Date(gridStart);
        cellDate.setDate(gridStart.getDate() + index);
        const dateKey = toDateKey(cellDate);
        const events = monthAppointmentEvents.filter((item) => item.date === dateKey);
        const muted = cellDate.getMonth() !== month;
        return `<div class="dc-month-day${muted ? ' muted' : ''}${dateKey === todayKey ? ' today' : ''}" ${canCreate ? 'data-modal="appointment"' : ''} data-date="${dateKey}" data-calendar-date="${dateKey}">
          ${canCreate ? `<button class="ssl-calendar-date" type="button" data-modal="appointment" data-date="${dateKey}" aria-label="Agendar el ${esc(formatAgendaDate(cellDate))}"><strong>${cellDate.getDate()}</strong></button>` : `<strong>${cellDate.getDate()}</strong>`}
          ${events.map((item) => `<button type="button" class="dc-month-chip ${item.tone}" aria-label="${esc([item.time, item.patient, item.category].filter(Boolean).join(' · '))}" data-modal="appointmentDetails" data-appointment-id="${Number(item.idCita)}" title="${esc(item.time)} · ${esc(item.patient)}"><span class="dc-month-chip-time">${esc(item.time)}</span><span class="dc-month-chip-name">${esc(item.patient)}</span></button>`).join('')}
          ${!muted && canCreate ? `<button class="dc-month-add" type="button" data-modal="appointment" data-date="${dateKey}" aria-label="Agendar cita el ${cellDate.getDate()} de ${monthNames[month]}">＋ Agendar</button>` : ''}
        </div>`;
      }).join('');
    }

    let loadedAgendaMonth = agendaError ? '' : `${agendaDate.getFullYear()}-${agendaDate.getMonth()}`;
    let agendaRequest = 0;

    function renderAgendaData() {
      if (!document.querySelector('.dc-calendar-body')) return;
      const monthView = document.querySelector('.dc-month-context');
      if (monthView) {
        monthView.querySelector('.live-empty')?.remove();
        if (agendaError) monthView.insertAdjacentHTML('beforeend', `<p class="live-empty" role="alert">${esc(agendaError)}</p>`);
      }
      const monday = getMonday(agendaDate);
      const weekEnd = new Date(monday);
      weekEnd.setDate(monday.getDate() + 6);
      const week = agendaRecords.filter((item) => item.date >= toDateKey(monday) && item.date < toDateKey(weekEnd));
      const day = agendaRecords.filter((item) => item.date === toDateKey(agendaDate));
      demoAppointments = day;

      const calendar = document.querySelector('.dc-calendar-body');
      calendar.querySelectorAll('.dc-event,.ssl-agenda-week-slot').forEach((event) => event.remove());
      if (['Administrador', 'Recepcionista'].includes(currentRole())) {
        calendar.insertAdjacentHTML('beforeend', Array.from({ length: 60 }, (_, index) => {
          const row = Math.floor(index / 6);
          const col = index % 6;
          const slotDate = new Date(monday);
          slotDate.setDate(monday.getDate() + col);
          const hour = String(8 + row).padStart(2, '0') + ':00';
          return `<button class="ssl-agenda-week-slot" type="button" style="grid-column:${col + 2};grid-row:${row + 1}" data-modal="appointment" data-date="${toDateKey(slotDate)}" data-time="${hour}" aria-label="Agendar el ${esc(formatAgendaDate(slotDate))} a las ${hour}"></button>`;
        }).join(''));
      }
      const dayDateAction = document.getElementById('agendaDayDateAction');
      if (dayDateAction) {
        dayDateAction.dataset.date = toDateKey(agendaDate);
        dayDateAction.textContent = formatAgendaDate(agendaDate) + ' · Agendar';
      }
      calendar.insertAdjacentHTML('beforeend', week.map((item) => {
        const appointmentDate = new Date(`${item.date}T12:00:00`);
        const column = (appointmentDate.getDay() + 6) % 7 + 1;
        const hour = Number(item.time.slice(0, 2));
        if (column > 6 || hour < 8 || hour > 17) return '';
        const start = hour - 8;
        const span = Math.max(1, Math.min(10 - start, Math.ceil(item.minutes / 60)));
        return `<button type="button" class="dc-event ${item.tone}" aria-label="${esc([item.time, item.patient, item.category].filter(Boolean).join(' · '))}" style="--day:${column};--start:${start};--span:${span}" data-modal="appointmentDetails" data-appointment-id="${Number(item.idCita)}"><b>${esc(item.time)}</b><strong>${esc(item.patient)}</strong><span>${esc(item.treatment)}</span></button>`;
      }).join(''));
      const dayRows = document.querySelector('.dc-day-view .agenda-day');
      document.querySelector('.dc-day-view .live-empty')?.remove();
      if (dayRows) dayRows.outerHTML = appointmentRows(day) + (day.length ? '' : '<p class="live-empty">No hay citas para este día.</p>');
      const weekSummary = document.getElementById('agendaWeekSummary');
      if (weekSummary) weekSummary.textContent = `${week.length} citas · ${week.filter((item) => item.state === 'Confirmada').length} confirmadas`;
      const daySummary = document.getElementById('agendaDaySummary');
      if (daySummary) daySummary.textContent = `${day.length} citas · ${day.filter((item) => item.state === 'Confirmada').length} confirmadas`;
      renderMonthGrid();
      if (currentAgendaMode === 'chairs') renderChairSchedule();
      const search = document.getElementById('agendaSearch')?.value.trim().toLowerCase();
      if (search) document.querySelectorAll('.dc-event, .dc-month-chip').forEach((item) => {
        item.hidden = !item.textContent.toLowerCase().includes(search);
      });
    }

    function refreshAgendaRange() {
      const monthKey = `${agendaDate.getFullYear()}-${agendaDate.getMonth()}`;
      if (loadedAgendaMonth === monthKey) { renderAgendaData(); return; }
      const request = ++agendaRequest;
      loadedAgendaMonth = monthKey;
      if(currentAgendaMode==='chairs'){const target=document.getElementById('chairScheduleTimeline');if(target)target.textContent='Consultando reservas…';}
      loadAgendaAppointments(new Date(agendaDate)).then(() => {
        if (request === agendaRequest) updateAgendaPeriod();
      }).catch((error) => {
        if (request === agendaRequest) {
          loadedAgendaMonth = '';
          agendaError = error.message;
          agendaRecords=[];monthAppointmentEvents=[];
          document.getElementById('agendaPeriodSubtitle').textContent = agendaError;
          document.getElementById('agendaWeekSummary').textContent = agendaError;
          renderAgendaData();
        }
      });
    }

    function chairAppointmentsForDate(chairId, dateKey) {
      return monthAppointmentEvents
        .filter((item) => item.chair === chairId && item.date === dateKey)
        .map((item) => ({ ...item }));
    }

    function renderChairSchedule() {
      const timeline = document.getElementById('chairScheduleTimeline');
      if (!timeline) return;

      const dateKeyForBoard=toDateKey(agendaDate);
      const board=document.getElementById('chairAvailabilityBoard');
      if(board)board.innerHTML=chairAvailabilityBoard(agendaRecords.filter(item=>item.date===dateKeyForBoard),agendaError);
      if(agendaError){timeline.textContent='No se pudo consultar la disponibilidad. Vuelve a intentar.';return;}

      const chair = dentalChairs.find((item) => item.id === selectedChair) || dentalChairs[0];
      const dateKey = toDateKey(agendaDate);
      const appointments = chairAppointmentsForDate(chair.id, dateKey);
      const slots = Array.from({ length: 20 }, (_, index) => 8 * 60 + index * 30);
      const minutesToTime = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

      const summary = `<div class="dc-chair-day-summary"><div><span>${chair.name}</span><strong>${chair.specialty}</strong><small>${chair.rule}</small></div><div><strong>Vista ${currentAgendaView === 'day' ? 'diaria' : currentAgendaView === 'month' ? 'mensual' : 'semanal'}</strong><span>Usa los controles de fecha para cambiar el periodo</span></div></div>${agendaRecords.some(x=>!x.chair)?'<p class="live-empty">Hay citas sin unidad asignada en el periodo consultado. Los espacios sin reserva asignada no garantizan disponibilidad.</p>':''}`;

      if (currentAgendaView === 'week') {
        const monday = getMonday(agendaDate);
        const days = Array.from({ length: 6 }, (_, index) => {
          const date = new Date(monday);
          date.setDate(monday.getDate() + index);
          return date;
        });

        timeline.innerHTML = `${summary}<div class="dc-chair-week">${days.map((date) => {
          const key = toDateKey(date);
          const items = chairAppointmentsForDate(chair.id, key);
          return `<article class="dc-chair-week-day"><header><span>${shortDayNames[date.getDay()]}</span><strong>${date.getDate()} ${monthNames[date.getMonth()].slice(0, 3)}</strong><small>${items.length} ${items.length === 1 ? 'cita' : 'citas'}</small></header><div>${items.length ? items.map((item) => `<button type="button" class="dc-chair-week-appointment" data-modal="appointmentDetails" data-appointment-id="${Number(item.idCita)}"><time>${esc(item.time)}</time><strong>${esc(item.patient)}</strong><span>${esc(item.treatment)}</span></button>`).join('') : '<p class="dc-chair-empty">Sin reservas asignadas</p>'}</div><button class="dc-chair-week-add" type="button" data-modal="appointment" data-date="${key}" data-chair="${chair.id}">＋ Agendar</button></article>`;
        }).join('')}</div>`;
        return;
      }

      if (currentAgendaView === 'month') {
        const year = agendaDate.getFullYear();
        const month = agendaDate.getMonth();
        const first = new Date(year, month, 1);
        const gridStart = new Date(year, month, 1 - ((first.getDay() + 6) % 7));
        timeline.innerHTML = `${summary}<div class="dc-chair-month-head">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((day) => `<span>${day}</span>`).join('')}</div><div class="dc-chair-month">${Array.from({ length: 42 }, (_, index) => {
          const date = new Date(gridStart);
          date.setDate(gridStart.getDate() + index);
          const key = toDateKey(date);
          const items = chairAppointmentsForDate(chair.id, key);
          const muted = date.getMonth() !== month;
          return `<button class="dc-chair-month-day${muted ? ' muted' : ''}${items.length ? ' reserved' : ''}" type="button" data-modal="appointment" data-date="${key}" data-chair="${chair.id}"><strong>${date.getDate()}</strong>${items.length ? `<span>${items.length} ${items.length === 1 ? 'reserva' : 'reservas'}</span><small>${items.map((item) => item.time).join(' · ')}</small>` : (!muted ? '<span>Sin reservas</span>' : '')}</button>`;
        }).join('')}</div>`;
        return;
      }

      timeline.innerHTML = `${summary}<div class="dc-chair-day-count"><strong>${appointments.length} citas</strong><span>${Math.max(0,slots.filter(slot=>!appointments.some(item=>{const [h,m]=item.time.split(':').map(Number);const start=h*60+m;return start<slot+30&&start+item.minutes>slot;})).length)} intervalos sin reserva asignada</span></div><div class="dc-chair-hours">${slots.map((slotMinutes) => {
          const startingAppointment = appointments.find((item) => {
            const [hours, minutes] = item.time.split(':').map(Number);
            return hours * 60 + minutes >= slotMinutes && hours * 60 + minutes < slotMinutes+30;
          });
          const coveringAppointment = appointments.find((item) => {
            const [hours, minutes] = item.time.split(':').map(Number);
            const start = hours * 60 + minutes;
            return start < slotMinutes + 30 && start + item.minutes > slotMinutes;
          });
          const time = minutesToTime(slotMinutes);
          if (startingAppointment) return `<div class="dc-chair-hour occupied"><time>${time}</time><div><strong>${esc(startingAppointment.patient)}</strong><span>${esc(startingAppointment.treatment)} · ${startingAppointment.minutes} min</span></div><span class="dc-slot-state">Ocupado</span></div>`;
          if (coveringAppointment) return `<div class="dc-chair-hour occupied continuing"><time>${time}</time><div><strong>Continuación de cita</strong><span>${esc(coveringAppointment.patient)}</span></div><span class="dc-slot-state">Ocupado</span></div>`;
          return `<button class="dc-chair-hour available" type="button" data-modal="appointment" data-date="${dateKey}" data-time="${time}" data-chair="${chair.id}"><time>${time}</time><div><strong>Horario sin reserva asignada</strong><span>Seleccionar para crear una cita</span></div><span class="dc-slot-state">＋ Agendar</span></button>`;
        }).join('')}</div>`;
    }

    function updateWeeklyHeader() {
      const monday = getMonday(agendaDate);

      document
        .querySelectorAll('[data-week-day]')
        .forEach((column, index) => {
          const columnDate = new Date(monday);

          columnDate.setDate(monday.getDate() + index);

          const canCreate = ['Administrador', 'Recepcionista'].includes(currentRole());
          if (canCreate) {
            const headerDate = column.querySelector('button') || document.createElement('button');
            if (!headerDate.isConnected) {
              headerDate.type = 'button';
              headerDate.className = 'ssl-calendar-date ssl-week-date';
              headerDate.dataset.modal = 'appointment';
              headerDate.append(...Array.from(column.childNodes));
              column.append(headerDate);
            }
            headerDate.dataset.date = toDateKey(columnDate);
            headerDate.setAttribute('aria-label', 'Agendar el '+formatAgendaDate(columnDate));
          }
          const dayLabel = column.querySelector('span');
          const dayNumber = column.querySelector('strong');

          if (dayLabel) {
            dayLabel.textContent =
              shortDayNames[columnDate.getDay()];
          }

          if (dayNumber) {
            dayNumber.textContent = columnDate.getDate();
          }

          const isSelectedDay =
            columnDate.toDateString() === agendaDate.toDateString();

          column.classList.toggle('today', isSelectedDay);
        });
    }

    function updateAgendaPeriod() {
      const periodTitle =
        document.getElementById('agendaPeriodTitle');

      const periodSubtitle =
        document.getElementById('agendaPeriodSubtitle');

      const dayTitle =
        document.getElementById('agendaDayTitle');

      if (!periodTitle || !periodSubtitle) return;
      const create = document.querySelector('.dc-agenda-create');
      if (create) create.dataset.date = toDateKey(agendaDate);

      if (currentAgendaView === 'day') {
        periodTitle.textContent = formatAgendaDate(agendaDate);
        periodSubtitle.textContent = currentAgendaMode === 'chairs' ?
          `Vista diaria · ${chairName(selectedChair)}` :
          `Agenda del día · ${agendaRecords.filter((item) => item.date === toDateKey(agendaDate)).length} citas`;

        if (dayTitle && !dayTitle.querySelector('button')) {
          dayTitle.textContent = formatAgendaDate(agendaDate);
        }

        refreshAgendaRange();

        return;
      }

      if (currentAgendaView === 'month') {
        periodTitle.textContent = `${capitalize(
          monthNames[agendaDate.getMonth()]
        )} ${agendaDate.getFullYear()}`;

        periodSubtitle.textContent = currentAgendaMode === 'chairs' ?
          `Vista mensual · ${chairName(selectedChair)}` :
          `Vista mensual · ${agendaRecords.filter((item) => item.date.startsWith(`${agendaDate.getFullYear()}-${String(agendaDate.getMonth() + 1).padStart(2, '0')}`)).length} citas`;

        refreshAgendaRange();

        return;
      }

      const monday = getMonday(agendaDate);
      const saturday = new Date(monday);

      saturday.setDate(monday.getDate() + 5);

      const sameMonth =
        monday.getMonth() === saturday.getMonth();

      if (sameMonth) {
        periodTitle.textContent =
          `${monday.getDate()} – ${saturday.getDate()} ` +
          `${monthNames[monday.getMonth()]} ` +
          `${monday.getFullYear()}`;
      } else {
        periodTitle.textContent =
          `${monday.getDate()} ${monthNames[monday.getMonth()]} – ` +
          `${saturday.getDate()} ${monthNames[saturday.getMonth()]} ` +
          `${saturday.getFullYear()}`;
      }

      periodSubtitle.textContent = currentAgendaMode === 'chairs' ?
        `Vista semanal · ${chairName(selectedChair)}` :
        `Semana clínica · ${agendaRecords.filter((item) => item.date >= toDateKey(monday) && item.date < toDateKey(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6))).length} citas`;

      updateWeeklyHeader();
      refreshAgendaRange();
    }

    const setAgendaView = (view) => {
      currentAgendaView = ['week', 'day', 'month'].includes(view) ?
        view :
        'week';

      document
        .querySelectorAll('[data-agenda-view]')
        .forEach((panel) => {
          panel.hidden =
            panel.dataset.agendaView !== currentAgendaView;
        });

      document
        .querySelectorAll('[data-agenda-set]')
        .forEach((button) => {
          button.classList.toggle(
            'active',
            button.dataset.agendaSet === currentAgendaView
          );
        });

      document.querySelectorAll('[data-chair-select]').forEach((tab) => {
        const active = tab.dataset.chairSelect === selectedChair;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-selected', String(active));
      });

      localStorage.setItem(
        'ssl-agenda-view',
        currentAgendaView
      );

      updateAgendaPeriod();
    };

    function moveAgendaPeriod(direction) {
      if (currentAgendaView === 'day') {
        agendaDate.setDate(
          agendaDate.getDate() + direction
        );
      } else if (currentAgendaView === 'week') {
        agendaDate.setDate(
          agendaDate.getDate() + direction * 7
        );
      } else if (currentAgendaView === 'month') {
        agendaDate.setDate(1);
        agendaDate.setMonth(agendaDate.getMonth() + direction);
      }

      updateAgendaPeriod();
    }

    document
      .getElementById('agendaPrevious')
      ?.addEventListener('click', () => {
        moveAgendaPeriod(-1);
      });

    document
      .getElementById('agendaNext')
      ?.addEventListener('click', () => {
        moveAgendaPeriod(1);
      });

    document
      .getElementById('agendaToday')
      ?.addEventListener('click', () => {
        const today = new Date();

        agendaDate.setFullYear(today.getFullYear());
        agendaDate.setMonth(today.getMonth());
        agendaDate.setDate(today.getDate());

        updateAgendaPeriod();
      });

    const agendaCalendarMode = document.getElementById(
      'agendaCalendarMode'
    );

    const agendaFollowupMode = document.getElementById(
      'agendaFollowupMode'
    );

    const agendaChairMode = document.getElementById(
      'agendaChairMode'
    );

    const agendaToolbar = document.querySelector(
      '.dc-agenda-toolbar'
    );

    function setAgendaMode(mode) {
      const selectedMode = ['calendar', 'followups', 'chairs'].includes(mode) ?
        mode :
        'calendar';

      currentAgendaMode = selectedMode;

      document
        .querySelectorAll('[data-agenda-mode-view]')
        .forEach((view) => {
          view.hidden =
            view.dataset.agendaModeView !== selectedMode;
        });

      agendaCalendarMode?.classList.toggle(
        'active',
        selectedMode === 'calendar'
      );

      agendaFollowupMode?.classList.toggle(
        'active',
        selectedMode === 'followups'
      );

      agendaChairMode?.classList.toggle(
        'active',
        selectedMode === 'chairs'
      );

      /*
       * En Seguimientos dejamos visibles los botones de modo,
       * pero ocultamos navegación, buscador y selector S/D.
       */
      agendaToolbar?.classList.toggle(
        'followup-mode',
        selectedMode === 'followups'
      );

      localStorage.setItem(
        'ssl-agenda-mode',
        selectedMode
      );

      updateAgendaPeriod();
    }

    agendaCalendarMode?.addEventListener('click', () => {
      setAgendaMode('calendar');
    });

    agendaFollowupMode?.addEventListener('click', () => {
      setAgendaMode('followups');
    });

    agendaChairMode?.addEventListener('click', () => {
      setAgendaMode('chairs');
    });

    if (agendaCalendarMode && agendaFollowupMode && agendaChairMode) {
      setAgendaMode(
        localStorage.getItem('ssl-agenda-mode') || 'calendar'
      );
    }

    document.querySelectorAll('[data-agenda-set]').forEach((button) => {
      button.addEventListener('click', () => {
        setAgendaView(button.dataset.agendaSet);

        document.getElementById('agendaViewMenu')?.setAttribute('hidden', '');
        document
          .getElementById('agendaViewMenuButton')
          ?.setAttribute('aria-expanded', 'false');
      });
    });

    document.querySelectorAll('[data-chair-select]').forEach((button) => {
      button.addEventListener('click', () => {
        selectedChair = button.dataset.chairSelect;
        localStorage.setItem('ssl-agenda-chair', selectedChair);
        document.querySelectorAll('[data-chair-select]').forEach((tab) => {
          const active = tab.dataset.chairSelect === selectedChair;
          tab.classList.toggle('active', active);
          tab.setAttribute('aria-selected', String(active));
        });
        updateAgendaPeriod();
      });
    });

    const savedAgendaView =
      localStorage.getItem('ssl-agenda-view') || 'week';

    if (document.querySelector('[data-agenda-view]')) {
      setAgendaView(
        localStorage.getItem('ssl-agenda-view') || 'week'
      );
    }

    function bindAgendaDropdown(buttonId, menuId) {
      const button = document.getElementById(buttonId);
      const menu = document.getElementById(menuId);

      if (!button || !menu) return;

      button.addEventListener('click', (event) => {
        event.stopPropagation();

        const willOpen = menu.hidden;

        document.querySelectorAll('.dc-dropdown-menu').forEach((dropdown) => {
          dropdown.hidden = true;
        });

        document
          .querySelectorAll('#agendaViewMenuButton[aria-expanded],#agendaOptionsButton[aria-expanded]')
          .forEach((control) => control.setAttribute('aria-expanded', 'false'));

        menu.hidden = !willOpen;
        button.setAttribute('aria-expanded', String(willOpen));
      });
    }

    bindAgendaDropdown('agendaViewMenuButton', 'agendaViewMenu');
    bindAgendaDropdown('agendaOptionsButton', 'agendaOptionsMenu');

    onDocument('click', (event) => {
      if (event.target.closest('.dc-view-dropdown, .dc-options-dropdown')) {
        return;
      }

      document.querySelectorAll('.dc-dropdown-menu').forEach((menu) => {
        menu.hidden = true;
      });

      document
        .querySelectorAll('#agendaViewMenuButton[aria-expanded],#agendaOptionsButton[aria-expanded]')
        .forEach((button) => button.setAttribute('aria-expanded', 'false'));
    });
    let rxRotation = 0;
    document.querySelectorAll('[data-rx]').forEach((control) => control.addEventListener('click', () => {
      if (control.dataset.rx === 'left') rxRotation -= 15;
      if (control.dataset.rx === 'right') rxRotation += 15;
      if (control.dataset.rx === 'reset') rxRotation = 0;
      const skull = document.getElementById('rxSkull');
      if (skull) skull.style.transform = `perspective(500px) rotateY(${rxRotation}deg)`;
    }));
  }

  async function loadClinicalData(date = '', signal) {
    try {
      if (requiresBackendConfiguration) {
        throw new Error('Este sitio se abre desde GitHub Pages. Para consultar citas y pacientes, primero configura la URL HTTPS de la API Node.js desplegada en Hostinger. GitHub Pages no puede conectarse directamente a MySQL.');
      }
      const response = await fetch(`${clinicApi}/clinica/resumen${date ? `?fecha=${encodeURIComponent(date)}` : ''}`, { headers: { Accept: 'application/json' }, signal, credentials:'same-origin' });
      if (response.status === 401) {
        // Una respuesta aislada del módulo no debe tratarse como logout.
        const session = await fetch('/api/auth/me', { credentials:'same-origin', cache:'no-store', signal });
        if (session.status === 401) location.replace('/login.html');
        throw new Error('No se pudo verificar el acceso a este módulo.');
      }
      if (!response.ok) {
        const reason=response.status===401||response.status===403
          ? 'La API exige autenticación o no permite el acceso desde esta página.'
          : response.status===404
            ? 'No existe el endpoint /api/clinica/resumen en el servidor configurado.'
            : 'La API respondió con HTTP '+response.status+'. Revisa su estado y los registros de Hostinger.';
        throw new Error(reason);
      }
      if (!(response.headers.get('content-type')||'').includes('application/json')) {
        throw new Error('El servidor respondió HTML en lugar de JSON: verifica la URL base de la API.');
      }
      const payload=await response.json();
      if (!payload || !payload.metricas || !Array.isArray(payload.citas)) throw new Error('La API respondió sin los datos de resumen esperados.');
      if (signal?.aborted) return;
      clinicalData = payload;
      clinicalError = '';
    } catch (error) {
      if (signal?.aborted) return;
      clinicalData = null;
      clinicalError = error instanceof TypeError
        ? 'No se pudo acceder al servidor de la API. Comprueba la URL HTTPS, el CORS, la conectividad y si Node.js está activo en Hostinger.'
        : error.message;
    }
  }

  // Los expedientes y editores especializados mantienen su entrada original.
  const asyncRoutes = new Set(['dashboard','agenda','operacion','seguimientos','radiografias','inventario','configuracion','finanzas','reportes','recordatorios','recetas','tratamientos','pacientes']);
  const assets = new Map();
  function loadAsset(path, type) {
    if (!path) return Promise.resolve();
    const key = type + ':' + path.split('?')[0];
    if (!assets.has(key)) {
      const attribute = type === 'script' ? 'src' : 'href';
      const filename = new URL(path, location.href).pathname;
      const existing = Array.from(document.querySelectorAll(type === 'script' ? 'script[src]' : 'link[rel=stylesheet]')).find(el => new URL(el[attribute],location.href).pathname === filename);
      if (existing) return Promise.resolve();
      assets.set(key, new Promise((resolve, reject) => {
        const el = document.createElement(type === 'script' ? 'script' : 'link');
        if (type === 'style') el.rel = 'stylesheet';
        el[attribute] = path;
        el.onload = resolve;
        el.onerror = () => { assets.delete(key); el.remove(); reject(new Error('No se pudo cargar la sección.')); };
        document.head.append(el);
      }));
    }
    return assets.get(key);
  }
  const routeAssets = {
    agenda: ['assets/css/samantha-appointment-flow.css?v=20261217-pastel-tipos', 'assets/js/samantha-appointment-flow.js?v=20261217-pastel-tipos'],
    finanzas: ['assets/css/samantha-finanzas.css?v=20261204-finance','assets/js/samantha-finanzas.js?v=20261217-view-lifecycle'],
    pacientes: ['assets/css/patient-experience.css?v=20260925-attendance-select','assets/js/patient-experience.js?v=20261217-compact-shell'],
    tratamientos: [null,'assets/js/treatments.js?v=20261217-compact-shell'],
    recetas: ['assets/css/samantha-recipes.css?v=20261207-signature','assets/js/patient-prescriptions.js?v=20261217-compact-shell'],
    reportes: ['assets/css/samantha-reportes.css?v=20261204-reports-desktop-kpis','assets/js/samantha-reportes.js?v=20261217-view-lifecycle'],
    recordatorios: ['assets/css/samantha-reminders.css?v=20261217-interruptores','assets/js/recordatorios.js?v=20261217-redesign']
  };
  let remindersHtml = directRemindersHtml;
  async function prepareRoute(nextPage) {
    const [stylesheet, script] = routeAssets[nextPage] || [];
    if (nextPage === 'recetas') await loadAsset('assets/js/patient-request-errors.js?v=20261114-save-files-fix','script');
    await Promise.all([loadAsset(stylesheet,'style'), loadAsset(script,'script')]);
    if (nextPage !== 'recordatorios' || remindersHtml) return;
    const result = await fetch(new URL('recordatorios.html',location.href), { credentials:'same-origin', cache:'no-cache' });
    if (!result.ok) throw new Error('No se pudieron abrir los recordatorios.');
    const view = new DOMParser().parseFromString(await result.text(),'text/html').getElementById('sslRemindersView');
    if (!view) throw new Error('No se pudo abrir la sección de recordatorios.');
    remindersHtml = view.outerHTML;
  }
  async function renderRoute(nextPage, url) {
    viewBindings?.abort();
    window.dispatchEvent(new Event('ssl:leave'));
    disposeReminders?.();
    disposeReminders = null;
    disposeRecipes?.();
    disposeRecipes = null;
    viewBindings = new AbortController();
    const { signal } = viewBindings;
    // En móvil la navegación se monta fuera de #app para quedar encima del fondo.
    document.querySelector('body > #appSidebar')?.remove();
    document.body.classList.remove('nav-open');
    page = nextPage;
    document.body.dataset.page = page;
    clinicalData = null; clinicalError = ''; agendaError = '';
    agendaRecords = []; demoAppointments = []; monthAppointmentEvents = [];
    agendaLoadSequence += 1;
    if (['dashboard', 'agenda', 'operacion', 'seguimientos', 'finanzas', 'reportes'].includes(page)) {
      await loadClinicalData('', signal);
      if (signal.aborted) return;
    }
    if (page === 'agenda') {
      try {
        const requestedDate = new URLSearchParams(location.search).get('fecha');
        const selectedDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate || '') ? requestedDate : clinicalData?.fecha || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
        await loadAgendaAppointments(new Date(`${selectedDate}T12:00:00`));
        if (signal.aborted) return;
        demoAppointments = agendaRecords.filter((item) => item.date === selectedDate);
      } catch (error) {
        if (signal.aborted) return;
        agendaError = error.message;
      }
    }
    if (page === 'dashboard' && clinicalData) {
      agendaRecords = clinicalData.citas.map(mapAgendaAppointment);
    }
    if (page === 'recordatorios') {
      shell('<section class="ssl-reminders-host"></section>');
      const host = document.querySelector('.ssl-reminders-host');
      if (host && remindersHtml && window.SSL_REMINDERS) {
        const template = document.createElement('template');
        template.innerHTML = remindersHtml;
        const source = template.content.querySelector('#sslRemindersView');
        const view = document.createElement('section');
        for (const attribute of source.attributes) view.setAttribute(attribute.name,attribute.value);
        view.append(...source.childNodes);
        host.append(view);
        disposeReminders = window.SSL_REMINDERS.mount(view);
      } else if (host) {
        const notice = document.createElement('p');
        notice.setAttribute('role','alert');
        notice.textContent = 'No se pudieron cargar los recordatorios. Vuelve a entrar para reintentar.';
        host.append(notice);
      }
    } else (renderers[page] || renderLiveDashboard)();
    bindCommon();
    window.dispatchEvent(new Event('ssl:ready'));
    // Abrir un formulario existente únicamente después de elegir esa acción.
    const assistantUrl=new URL(location.href),assistantAction=assistantUrl.searchParams.get('asistente');
    if(assistantAction){assistantUrl.searchParams.delete('asistente');history.replaceState(null,'',assistantUrl.href);
      if(page==='agenda'&&assistantAction==='nueva-cita'&&['Administrador','Recepcionista'].includes(currentRole()))document.querySelector('.dc-agenda-create[data-modal="appointment"]')?.click();
      if(page==='pacientes'&&assistantAction==='nuevo-paciente')document.querySelector('[data-modal="patient"]')?.click();
    }
    if (page === 'agenda') {
      const id = Number(new URLSearchParams(location.search).get('cita'));
      if (Number.isSafeInteger(id) && id > 0 && agendaRecords.some((item) => Number(item.idCita) === id)) {
        const trigger = document.createElement('button');
        trigger.dataset.modal = 'appointmentDetails';
        trigger.dataset.appointmentId = String(id);
        trigger.hidden = true;
        document.body.appendChild(trigger);
        trigger.click();
        trigger.remove();
      }
    }
  }
  let navigationRequest = 0;
  let renderedUrl = location.href;
  function routeName(url) {
    if (url.origin !== location.origin) return;
    const prefix = new URL('.', location.href).pathname;
    if (url.pathname === prefix) return 'dashboard';
    if (!url.pathname.startsWith(prefix)) return;
    return nav.find(item => item.href === url.pathname.slice(prefix.length))?.id;
  }
  async function navigate(url, historyMode = 'push') {
    const nextPage = routeName(url);
    if (!asyncRoutes.has(nextPage) || url.hash) return false;
    if (page === 'recetas') {
      const workspace = document.getElementById('sslRxWorkspace');
      if (workspace?.querySelector('dialog[open], form [type=submit][data-saving="true"]')) {
        if (historyMode === 'none') history.pushState(null,'',renderedUrl);
        return true;
      }
      const draft = workspace?.querySelector('.ssl-rx-composer form');
      if (draft?.querySelector('[contenteditable]')?.textContent.trim() || draft?.querySelector('[name="diagnostico"]')?.value.trim()) {
        const leave = await window.SSLDialogs.ask({title:'¿Salir de Recetas?',description:'El borrador actual no se guardará.',action:'Salir sin guardar',cancelLabel:'Seguir editando',kind:'warning'});
        if (!leave) {
          if (historyMode === 'none') history.pushState(null,'',renderedUrl);
          return true;
        }
      }
    }
    const request = ++navigationRequest;
    const main = document.querySelector('.app-main');
    main?.setAttribute('aria-busy','true');
    try {
      await prepareRoute(nextPage);
      if (request !== navigationRequest) return true;
      if (historyMode === 'push' && url.href !== location.href) history.pushState(null,'',url);
      document.title = (pageMeta[nextPage]?.[1] || 'Recordatorios') + ' · Samantha Studio Lab';
      await renderRoute(nextPage, url);
      if (request !== navigationRequest) return true;
      renderedUrl = location.href;
      window.scrollTo(0,0);
    } catch {
      if (request !== navigationRequest) return true;
      const toast = document.getElementById('toast');
      if (toast) {
        toast.textContent = 'No se pudo abrir la sección. Intenta de nuevo.';
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 3500);
      }
      if (location.href !== renderedUrl) history.replaceState(null,'',renderedUrl);
    } finally {
      if (request === navigationRequest) main?.removeAttribute('aria-busy');
    }
    return true;
  }
  window.SSLNavigate = (url) => navigate(new URL(url, location.href));
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest('a[href]');
    if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    const url = new URL(link.href);
    if (url.hash || !asyncRoutes.has(routeName(url))) return;
    e.preventDefault();
    if (url.href === location.href && !document.querySelector('.app-main[aria-busy]') && !document.querySelector('.ssl-reminders-host > [role=alert]')) return;
    navigate(url);
  });
  window.addEventListener('popstate', () => {
    const url = new URL(location.href);
    if (asyncRoutes.has(routeName(url)) && !url.hash && renderedUrl !== url.href) navigate(url, 'none');
  });
  if (page === 'recordatorios') {
    if (document.readyState === 'loading') await new Promise(resolve => document.addEventListener('DOMContentLoaded',resolve,{once:true}));
    try { await prepareRoute(page); } catch (_) { /* Mensaje de estado en la vista. */ }
  }
  await renderRoute(page, new URL(location.href));
})();
