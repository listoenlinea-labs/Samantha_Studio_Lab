'use strict';
const PDFDocument=require('pdfkit');
const MAX_CHARS=12000;
const COLORS=['#342b40','#695080','#a43860','#a35a20','#167451','#265bb0','#a982af'];
const SIZES=[9,11,14,17];
// 5 mm adicionales, expresados en puntos PDF, igual que el ajuste de Yerena.
const BODY_GAP_PT=5*72/25.4;
const clean=v=>String(v??'').trim();
function mexicoDay(d=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d);
 return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-');
}
function dateParts(v){
 const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v??''));if(!m)return null;
 const [y,mo,d]=m.slice(1).map(Number),x=new Date(Date.UTC(y,mo-1,d));
 return x.getUTCFullYear()===y&&x.getUTCMonth()+1===mo&&x.getUTCDate()===d?[y,mo,d]:null;
}
function ageAt(birth,day){
 const b=dateParts(birth),r=dateParts(day);if(!b||!r)return '';
 const days=(Date.UTC(r[0],r[1]-1,r[2])-Date.UTC(b[0],b[1]-1,b[2]))/86400000;if(days<0)return '';
 const months=(r[0]-b[0])*12+r[1]-b[1]-(r[2]<b[2]?1:0);
 if(months<1)return days+' '+(days===1?'día':'días');
 if(months<12)return months+' '+(months===1?'mes':'meses');
 const y=Math.floor(months/12);return y+' '+(y===1?'año':'años');
}
function plainBlocks(text){return String(text??'').replace(/\r\n?/g,'\n').split('\n').map(text=>[{text,bold:false,italic:false,underline:false,size:11,color:COLORS[0]}]);}
function validText(s){return typeof s==='string'&&s.length<=MAX_CHARS&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s);}
function normalize(body={}){
 let blocks=body.blocks;
 if(blocks===undefined){if(!validText(body.texto))return null;blocks=plainBlocks(body.texto);}
 if(!Array.isArray(blocks)||!blocks.length||blocks.length>300)return null;
 let total=0,count=0;
 const safe=[];
 for(const block of blocks){
  if(!Array.isArray(block))return null;
  const line=[];
  for(const r of block){
   if(!r||!validText(r.text)||/[\r\n]/.test(r.text)||!SIZES.includes(r.size)||!COLORS.includes(r.color)||['bold','italic','underline'].some(k=>typeof r[k]!=='boolean'))return null;
   total+=r.text.length;if(total>MAX_CHARS||++count>3000)return null;
   line.push({text:r.text,bold:r.bold,italic:r.italic,underline:r.underline,size:r.size,color:r.color});
  }
  safe.push(line);
 }
 const texto=safe.map(b=>b.map(r=>r.text).join('')).join('\n').trim();
 const profesional=clean(body.profesional),cedula=clean(body.cedula),diagnostico=clean(body.diagnostico);
 if(!texto||texto.length>MAX_CHARS||profesional.length>160||cedula.length>60||diagnostico.length>150)return null;
 return {blocks:safe,texto,profesional,cedula,diagnostico};
}
function pdfOf({folio,paciente,edad,fecha,blocks,diagnostico,profesional,cedula,firma}){
 return new Promise((resolve,reject)=>{
  const doc=new PDFDocument({size:'A5',layout:'landscape',margins:{top:80,bottom:45,left:34,right:34},bufferPages:true,info:{Title:'Receta '+folio,Author:"Samantha's Studio Lab"}});
  const chunks=[];doc.on('data',v=>chunks.push(v));doc.once('end',()=>resolve(Buffer.concat(chunks)));doc.once('error',reject);
  const w=doc.page.width-68,ink='#342b40',purple='#695080';
  function head(){
   const x=doc.x,y=doc.y;
   doc.save().roundedRect(23,16,doc.page.width-46,48,13).fill('#f3edf8');
   doc.circle(48,40,14).fill('#e4d5ee');
   doc.font('Helvetica-Bold').fontSize(13).fillColor(purple).text('S',43,33,{lineBreak:false});
   doc.font('Helvetica-Bold').fontSize(17).fillColor(purple).text("Samantha's Studio Lab",72,25,{lineBreak:false});
   doc.font('Helvetica').fontSize(8).fillColor('#78658a').text('CONSULTORIO DENTAL  /  RECETA CLÍNICA',73,46,{lineBreak:false});
   doc.restore();doc.x=x;doc.y=y;
  }
  // El encabezado se dibuja al final sobre cada página, sin cambiar el estilo durante el salto automático.
  const dateLabel=fecha.split('-').reverse().join('/');
  function field(label,value){doc.font('Helvetica-Bold').fontSize(9).fillColor(purple).text(label+'  ',{continued:true});doc.font('Helvetica').fillColor(ink).text(value||'—',{width:w});doc.moveDown(.22);}
  field('Paciente',paciente);field('Edad',edad);field('Fecha',dateLabel);field('Folio',folio);
  if(diagnostico)field('Diagnóstico',diagnostico);
  // Reservar el margen y el encabezado de indicaciones juntos si la cabecera ocupa más espacio.
  if(doc.y+BODY_GAP_PT+42>doc.page.height-doc.page.margins.bottom)doc.addPage();
  doc.y+=BODY_GAP_PT;
  doc.moveDown(.35);doc.strokeColor('#e4d7eb').lineWidth(.8).moveTo(34,doc.y).lineTo(34+w,doc.y).stroke();doc.moveDown(.65);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(purple).text('Medicamentos e indicaciones');doc.moveDown(.5);
  for(const block of blocks){
   const runs=block.filter(r=>r.text.length);
   if(!runs.length){doc.font('Helvetica').fontSize(11).moveDown(.7);continue;}
   runs.forEach((r,i)=>{
    const font=r.bold?(r.italic?'Helvetica-BoldOblique':'Helvetica-Bold'):(r.italic?'Helvetica-Oblique':'Helvetica');
    doc.font(font).fontSize(r.size).fillColor(r.color).text(r.text,{width:w,lineGap:3,continued:i<runs.length-1,underline:r.underline});
   });
  }
  if(doc.y+(firma?112:62)>doc.page.height-doc.page.margins.bottom)doc.addPage();
  doc.moveDown(1);
  if(firma){
   const paths=require('./recipe-signature').fitPaths(firma.strokes,{x:34,y:doc.y,width:196,height:48});
   doc.save().strokeColor(ink).lineWidth(1.35).lineCap('round').lineJoin('round');
   for(const line of paths){doc.moveTo(...line[0]);for(const p of line.slice(1))doc.lineTo(...p);if(line.length===1)doc.lineTo(line[0][0]+.04,line[0][1]);doc.stroke();}
   doc.restore();doc.y+=48;
  }
  doc.strokeColor('#b6a2c7').moveTo(34,doc.y+12).lineTo(230,doc.y+12).stroke();doc.y+=17;
  doc.font('Helvetica-Bold').fontSize(9).fillColor(purple).text(profesional||'Nombre y firma del profesional');
  doc.font('Helvetica').fontSize(8).fillColor(ink).text(cedula?'Cédula profesional: '+cedula:'Cédula profesional: __________________');
  const range=doc.bufferedPageRange();
  for(let i=0;i<range.count;i++){
   doc.switchToPage(range.start+i);head();const bottom=doc.page.margins.bottom;doc.page.margins.bottom=0;
   doc.font('Helvetica').fontSize(7).fillColor('#78658a').text((firma?'Revisar antes de entregar. Firma registrada.':'Revisar y firmar antes de entregar.')+'  •  '+(i+1)+' / '+range.count,34,doc.page.height-24,{width:w,align:'center',lineBreak:false});doc.page.margins.bottom=bottom;
  }
  doc.end();
 });
}
module.exports={mexicoDay,ageAt,plainBlocks,normalize,pdfOf,COLORS,SIZES,BODY_GAP_PT};
