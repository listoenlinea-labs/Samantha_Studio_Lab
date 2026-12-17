'use strict';
const DEFAULT_TEMPLATE='Hola {paciente},\n\nTe recordamos tu cita dental el {fecha} a las {hora}.\n{profesional}\n{direccion}\nSi necesitas cambiar tu cita, comunícate directamente con el consultorio.\n\n{consultorio}';
function mapsUrl(value) {
 if (!value) return '';
 try {
  const url=new URL(String(value));
  const allowed=url.hostname==='maps.app.goo.gl'||url.hostname==='maps.google.com'||(['www.google.com','www.google.com.mx','google.com','google.com.mx'].includes(url.hostname)&&/^\/maps(?:\/|$)/.test(url.pathname));
  return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&allowed?url.href:'';
 } catch { return ''; }
}
function contactPhone(value){
 const digits=String(value||'').replace(/\D/g,'');
 return digits.length===10?'52'+digits:digits.startsWith('52')&&digits.length===12?digits:'';
}
function render(template, cfg, data){
 const address=cfg.direccion_consultorio||'';
 const location=mapsUrl(cfg.url_ubicacion)||(address?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address):'');
 const markers={paciente:data.patient,fecha:data.date,hora:data.hour,profesional:data.professional?'Profesional: '+data.professional:'',consultorio:cfg.nombre_consultorio||'Samantha Studio Lab',direccion:address?'Dirección: '+address:'',ubicacion:location};
 const phone=contactPhone(cfg.whatsapp_contacto);
 return String(template||DEFAULT_TEMPLATE).replace(/\{(paciente|fecha|hora|profesional|consultorio|direccion|ubicacion)\}/g,(_,key)=>markers[key]||'')+(phone?'\n\nWhatsApp del consultorio: https://wa.me/'+phone:'');
}
module.exports={DEFAULT_TEMPLATE,mapsUrl,contactPhone,render};
