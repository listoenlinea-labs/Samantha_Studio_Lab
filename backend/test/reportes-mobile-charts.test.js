'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.resolve(__dirname,'../../docs',p),'utf8');
function charts(){
 const source=read('assets/js/samantha-reportes.js');
 const hook="window.addEventListener('ssl:ready',start);start();";
 assert.ok(source.includes(hook));
 const window={};
 vm.runInNewContext(source.replace(hook,'window.charts={monthly,bars,appointmentStates,chairLabels,state};'),{window,Intl,Date,URLSearchParams});
 return window.charts;
}
test('un mes sin citas siempre dibuja eje, cero y marcador',()=>{
 const {monthly,state}=charts();state.from='2026-12-01';state.to='2026-12-04';
 const html=monthly([]);
 assert.match(html,/<svg/);assert.match(html,/<line/);assert.match(html,/<circle/);assert.match(html,/>0<\/text>/);assert.match(html,/0 citas en el periodo/);assert.doesNotMatch(html,/style=/);
 assert.throws(()=>monthly(null));assert.throws(()=>monthly([{label:'2026-12',total:null}]));
});
test('evolución mensual real, con meses intermedios sin registros',()=>{
 const {monthly,state}=charts();state.from='2026-10-01';state.to='2026-12-31';
 const html=monthly([{label:'2026-10',total:8},{label:'2026-12',total:3}]);
 assert.match(html,/8 citas/);assert.match(html,/3 citas/);assert.match(html,/0 citas/);
 assert.equal((html.match(/<circle /g)||[]).length,1);assert.doesNotMatch(html,/NaN|Infinity|style=/);
});
test('estados y sillas conservan categorías visibles incluso en cero',()=>{
 const {bars,appointmentStates,chairLabels}=charts();
 const a=bars([],appointmentStates),b=bars([],chairLabels),c=bars([{label:'B',total:7}],chairLabels);
 assert.equal((a.match(/class="sr-bar-svg"/g)||[]).length,7);
 assert.equal((b.match(/class="sr-bar-svg"/g)||[]).length,4);
 assert.match(b,/Silla A/);assert.match(b,/Silla B/);assert.match(b,/Silla C/);
 assert.match(b,/Sin registros en el periodo/);assert.match(c,/>7<\/strong>/);
 assert.doesNotMatch(c,/style=/);assert.throws(()=>bars(null,chairLabels));
});
test('filtros móviles separados, botón en fila propia e indicadores centrados',()=>{
 const css=read('assets/css/samantha-reportes.css'),html=read('reportes.html');
 assert.match(css,/sr-period\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\);gap:14px/);
 assert.match(css,/sr-period button\{grid-column:1\/-1;width:100%/);
 assert.match(css,/sr-kpi\{text-align:center;justify-items:center/);
 assert.match(css,/sr-kpi small\{width:100%;text-align:center/);
 assert.match(html,/samantha-reportes\.js\?v=20261204-reports-mobile-chart/);
 assert.match(html,/samantha-reportes\.css\?v=20261204-reports-mobile-chart/);
});
