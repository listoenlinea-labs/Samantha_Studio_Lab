'use strict';
// Normalizar cada operando antes de concatenar/comparar. Las tablas existentes
// pueden usar utf8mb4_general_ci, unicode_ci, 0900_ai_ci o latin1.
const text=expr=>'CONVERT('+expr+' USING utf8mb4) COLLATE utf8mb4_unicode_ci';
const fullName="CONCAT_WS(' ', "+['p.nombres','p.apellido_paterno','p.apellido_materno'].map(text).join(', ')+')';
const patientName='COALESCE('+text('r.paciente_nombre')+', '+fullName+')';
function whereFor(q,id){
 const clauses=[],params=[];
 if(id!==null&&id!==undefined){clauses.push('r.id_paciente=?');params.push(id);}
 if(q){
  const needle=text('?');
  const fields=[patientName,text('r.folio'),text('r.titulo'),text("COALESCE(r.diagnostico,'')")];
  clauses.push('('+fields.map(f=>'LOCATE('+needle+', '+f+')>0').join(' OR ')+')');
  params.push(q,q,q,q);
 }
 return {where:' FROM recetas_clinicas r JOIN pacientes p ON p.id_paciente=r.id_paciente'+(clauses.length?' WHERE '+clauses.join(' AND '):''),params};
}
module.exports={whereFor,patientName};
