// El portal y la sesión HttpOnly comparten origen. Pages no es un servidor clínico.
(function(){
 'use strict';
 const portal='https://consultorio-dentista.listoenlinea.host';
 const pages=new Set(['index.html','login.html','agenda.html','pacientes.html','historial-paciente.html','operacion.html','tratamientos.html','seguimientos.html','radiografias.html','recetas.html','recordatorios.html','finanzas.html','reportes.html','configuracion.html','inventario.html']);
 const isPages=location.hostname.endsWith('.github.io');
 window.APP_CONFIG=Object.freeze({IS_CONFIGURED:true,API_URL:(isPages?portal:(['localhost','127.0.0.1'].includes(location.hostname)?'http://localhost:3000':location.origin))+'/api',PORTAL_ORIGIN:portal,IS_PAGES:isPages});
 if(isPages){const name=location.pathname.split('/').pop()||'index.html';location.replace(portal+'/'+(pages.has(name)?name:'index.html'));}
})();
