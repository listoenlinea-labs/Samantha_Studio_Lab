'use strict';
const router=require('express').Router(),pool=require('../config/database'),{workbook}=require('../services/report-workbook');
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
const name="CONCAT_WS(' ',p.nombres,p.apellido_paterno,p.apellido_materno)";
const definitions={
 pacientes:{title:'Pacientes activos',headers:['ID paciente','Paciente'],sql:"SELECT p.id_paciente AS id,"+name+" AS paciente FROM pacientes p WHERE p.activo=1",order:'p.id_paciente DESC'},
 citas:{title:'Citas del periodo',headers:['ID cita','Paciente','Inicio','Fin','Profesional','Silla','Estado'],sql:"SELECT c.id_cita AS id,"+name+" AS paciente,DATE_FORMAT(c.inicio_at,'%Y-%m-%d %H:%i') AS inicio,DATE_FORMAT(c.fin_at,'%Y-%m-%d %H:%i') AS fin,c.doctor,COALESCE(c.silla,'Sin asignar') AS silla,c.estado FROM citas c JOIN pacientes p ON p.id_paciente=c.id_paciente WHERE c.inicio_at>=? AND c.inicio_at<DATE_ADD(?,INTERVAL 1 DAY)",period:true,order:'c.inicio_at DESC,c.id_cita DESC'},
 historias:{title:'Historias clínicas vigentes',headers:['ID historia','Paciente','Fecha de registro'],sql:"SELECT h.id_historia AS id,"+name+" AS paciente,DATE_FORMAT(h.created_at,'%Y-%m-%d %H:%i') AS registro FROM historias_clinicas h JOIN pacientes p ON p.id_paciente=h.id_paciente WHERE h.vigente=1",order:'h.id_historia DESC'},
 tareas:{title:'Seguimientos pendientes',headers:['ID tarea','Paciente','Tarea','Responsable','Estado','Fecha de envío'],sql:"SELECT t.id_tarea AS id,"+name+" AS paciente,t.nombre,t.responsable,t.estado,DATE_FORMAT(t.fecha_envio,'%Y-%m-%d %H:%i') AS fecha FROM tareas_paciente t JOIN pacientes p ON p.id_paciente=t.id_paciente WHERE t.estado IN ('PENDIENTE','EN_PROCESO')",order:'t.id_tarea DESC'}
};
function period(req,res){const {desde,hasta}=req.query;if(!validDate(desde)||!validDate(hasta)||hasta<desde||(Date.parse(hasta)-Date.parse(desde))/86400000>365){res.status(400).json({ok:false,mensaje:'Selecciona un periodo válido de hasta 366 días.'});return null;}return [desde,hasta];}
router.get('/resumen',async(req,res,next)=>{try{const dates=period(req,res);if(!dates)return;
const [[patients],[appointments],[histories],[tasks],[states],[monthly],[chairs]]=await Promise.all([
 pool.query('SELECT COUNT(*) AS total FROM pacientes WHERE activo=1'),
 pool.query('SELECT COUNT(*) AS total,COALESCE(SUM(estado=\'CONFIRMADA\'),0) AS confirmadas FROM citas WHERE inicio_at>=? AND inicio_at<DATE_ADD(?,INTERVAL 1 DAY)',dates),
 pool.query('SELECT COUNT(*) AS total FROM historias_clinicas WHERE vigente=1'),
 pool.query("SELECT COUNT(*) AS total FROM tareas_paciente WHERE estado IN ('PENDIENTE','EN_PROCESO')"),
 pool.query('SELECT estado AS label,COUNT(*) AS total FROM citas WHERE inicio_at>=? AND inicio_at<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY estado ORDER BY total DESC',dates),
 pool.query("SELECT DATE_FORMAT(inicio_at,'%Y-%m') AS label,COUNT(*) AS total FROM citas WHERE inicio_at>=? AND inicio_at<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY label ORDER BY label",dates),
 pool.query("SELECT COALESCE(silla,'Sin asignar') AS label,COUNT(*) AS total FROM citas WHERE inicio_at>=? AND inicio_at<DATE_ADD(?,INTERVAL 1 DAY) AND estado NOT IN ('CANCELADA','NO_ASISTIO') GROUP BY silla ORDER BY label",dates)]);
const normalize=rows=>rows.map(x=>({label:x.label,total:Number(x.total)}));
res.set('Cache-Control','private, no-store').json({metricas:{pacientes:Number(patients[0].total),citas:Number(appointments[0].total),confirmadas:Number(appointments[0].confirmadas),historias:Number(histories[0].total),tareas:Number(tasks[0].total)},estados:normalize(states),mensual:normalize(monthly),sillas:normalize(chairs)});
}catch(e){next(e)}});
router.get('/:tipo',async(req,res,next)=>{try{const def=Object.hasOwn(definitions,req.params.tipo)?definitions[req.params.tipo]:null;if(!def)return res.status(404).json({ok:false,mensaje:'Reporte no disponible.'});const dates=period(req,res);if(!dates)return;const args=def.period?dates:[];const exporting=req.query.formato==='xlsx';const page=Number(req.query.pagina||1),limit=5;if(!Number.isSafeInteger(page)||page<1||page>100000)return res.status(400).json({ok:false,mensaje:'Página inválida.'});
res.set('Cache-Control','private, no-store');
if(exporting){const [rows]=await pool.query(def.sql+' ORDER BY '+def.order+' LIMIT 10001',args);if(rows.length>10000)return res.status(413).json({ok:false,mensaje:'El reporte supera 10,000 filas; reduce el periodo o solicita una exportación administrativa.'});const data=workbook(def.headers,rows.map(Object.values));return res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').attachment('samantha-'+req.params.tipo+'.xlsx').send(data);}
const [[count],[rows]]=await Promise.all([pool.query('SELECT COUNT(*) AS total FROM ('+def.sql+') AS report_rows',args),pool.query(def.sql+' ORDER BY '+def.order+' LIMIT ? OFFSET ?',[...args,limit,(page-1)*limit])]);
res.json({titulo:def.title,headers:def.headers,rows:rows.map(Object.values),total:Number(count[0].total),pagina:page,limite:limit});
}catch(e){next(e)}});
module.exports=router;
