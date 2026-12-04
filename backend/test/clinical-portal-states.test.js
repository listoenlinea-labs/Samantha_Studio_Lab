const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const source = readFileSync(join(__dirname, '../../docs/assets/js/clinic-app.js'), 'utf8');
const invoke = Function('document', 'location', 'window', 'localStorage', 'fetch', 'Event', 'URLSearchParams', 'return ' + source);

async function run(page, response) {
  const app = { innerHTML: '' };
  const requests = [];
  const document = {
    body: { dataset: { page }, classList: { add(){}, toggle(){}, contains(){return false;} } },
    getElementById: id => id === 'app' ? app : null,
    querySelector: () => null, querySelectorAll: () => [], addEventListener(){}
  };
  const location = { hostname: 'consultorio.example', origin: 'https://consultorio.example', search: '' };
  const window = { location, dispatchEvent(){}, matchMedia: () => ({ matches: false }) };
  const localStorage = { getItem: () => null };
  const fetch = async (url) => { requests.push(url); return response; };
  await invoke(document, location, window, localStorage, fetch, class Event {}, URLSearchParams);
  return { html: app.innerHTML, requests };
}

for (const [page, expected] of [
  ['pacientes', /Preparando el directorio/],
  ['inventario', /Inventario aún sin conectar/],
  ['radiografias', /href="pacientes\.html">Buscar paciente/],
  ['configuracion', /Usuarios y permisos no disponibles/]
]) {
  test(page + ' no inventa registros ni anuncia guardados ficticios', async () => {
    const { html, requests } = await run(page);
    assert.match(html, expected);
    assert.doesNotMatch(html, /paciente demo|material dental demo|guardado en modo demostración/i);
    assert.deepEqual(requests, []);
  });
}

test('inicio distingue un fallo de esquema de una agenda vacía', async () => {
  const { html, requests } = await run('dashboard', {
    ok: false, status: 503, json: async () => ({ codigo: 'DATABASE_SCHEMA', requestId: 'A1B2C3D4E5F6' })
  });
  assert.deepEqual(requests, ['https://consultorio.example/api/clinica/resumen']);
  assert.match(html, /Falta actualizar la estructura de la base de datos/);
  assert.match(html, /Referencia: A1B2C3D4E5F6/);
  assert.match(html, /data-retry-page>Reintentar/);
  assert.doesNotMatch(html, /No hay citas registradas/);
});

test('inicio muestra las cifras recibidas y un estado vacío cuando el servicio responde', async () => {
  const { html } = await run('dashboard', {
    ok: true, headers: { get: () => 'application/json' },
    json: async () => ({ metricas: { pacientes: 3, citas: 0, confirmadas: 0, tareas: 0 }, citas: [], tareas: [], presupuestos: [] })
  });
  assert.match(html, /Pacientes registrados<\/span><strong class="ssl-home-kpi-value">3/);
  assert.match(html, /No hay citas registradas para esta fecha/);
  assert.doesNotMatch(html, /data-retry-page/);
});
