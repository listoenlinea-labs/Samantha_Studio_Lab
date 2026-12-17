/* Archivos del expediente: UI adaptada del flujo de Dra. Yerena Riso.
   El visor DICOM/CBCT es de consulta, no un dispositivo de diagnóstico. */
(function(){
 'use strict';
 let current=null,selection=[],objectUrls=[],viewer=null,modeToken=0,controller=null,processing=false;
 const studyTypes=Object.freeze({
  PERIAPICAL:'Radiografía periapical',
  PANORAMICA:'Panorámica',
  LATERAL_CRANEO:'Lateral de cráneo',
  OTRO:'Otro estudio'
 });
 const RADIO_PAGE_SIZE=5;
 const $=id=>document.getElementById(id);
 const escape=x=>String(x==null?'':x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const bytes=x=>(Number(x||0)/1024/1024).toFixed(1)+' MB';
 const category=()=>current?.mode==='radiographs'?'RADIOGRAFIA':current?.mode==='media'?'':'PDF';
 const uploadCategory=file=>current?.mode==='media'&&/\.pdf$/i.test(file?.name||'')?'PDF':category()||'RADIOGRAFIA';
 const classify=item=>{
  const mime=String(item.tipoMime||'').toLowerCase(),name=String(item.nombre||'').toLowerCase();
  if(mime==='application/pdf'||/\.pdf$/.test(name))return 'pdf';
  if(mime.startsWith('video/')||/\.(mp4|webm)$/.test(name))return 'video';
  if(mime.startsWith('audio/')||/\.(mp3|wav|ogg)$/.test(name))return 'audio';
  if(mime.startsWith('image/')||/\.(jpg|jpeg|png|webp|gif|tiff|tif|bmp)$/.test(name))return 'image';
  if(mime==='model/stl'||mime==='model/obj'||mime==='model/ply'||/\.(stl|obj|ply)$/.test(name))return '3d';
  if(mime==='application/dicom'||/\.(dcm|dicom|ima)$/.test(name))return 'dicom';
  if(mime==='application/zip'||/\.zip$/.test(name))return 'cbct';
  return 'other';
 };
 const kinds={pdf:'PDF',image:'Fotografía / RX',video:'Video',audio:'Audio', '3d':'Modelo 3D',dicom:'DICOM',cbct:'Estudio ZIP',other:'Archivo'};
 const supportedPreview=item=>!(/\.(tif|tiff|bmp)$/.test(String(item.nombre||'').toLowerCase()));
 const apiUrl=()=>current.apiBase.replace(/\/$/,'')+'/pacientes/'+current.patientId+'/archivos';
 function message(s,err=false){
  const el=$('sslMediaMessage');if(el){el.textContent=s;el.classList.toggle('error',err);el.hidden=false}
  current?.notify?.(s,err);
 }
 function dispose(){
  modeToken++;selection=[];
  if(viewer){viewer.dispose?.();viewer=null}
  objectUrls.forEach(url=>URL.revokeObjectURL(url));objectUrls=[];
 }
 function url(blob){const u=URL.createObjectURL(blob);objectUrls.push(u);return u}
 async function jsonRequest(path,options={}){
  const errors=window.SamanthaRequestErrors;
  let res;
  try{res=await fetch(path,{...options,credentials:'same-origin',cache:'no-store'})}
  catch(_){throw errors.networkError()}
  const data=await errors.parseJson(res);
  if(!res.ok||data.ok===false)throw errors.errorFrom(res,data);
  if(!(res.headers.get('Content-Type')||'').toLowerCase().includes('application/json'))
   throw errors.errorFrom({status:502,headers:res.headers},{mensaje:'La API devolvió una página inesperada en lugar de JSON. Comprueba el estado antes de repetir.'});
  return data;
 }
 async function blobRequest(fileId,endpoint=apiUrl()){
  const errors=window.SamanthaRequestErrors;
  let res;
  try{res=await fetch(endpoint+'/'+fileId,{credentials:'same-origin',cache:'no-store'})}
  catch(_){throw errors.networkError()}
  return errors.expectBlob(res,['application/pdf','application/dicom','application/zip','model/stl','model/obj','model/ply','video/*','audio/*','application/octet-stream','image/*']);
 }
 async function uploadFile(file,description,cat,progress,studyType=''){
  const errors=window.SamanthaRequestErrors;
  const limit=/\.(stl|obj|ply|dcm|dicom|ima|zip|mp4|webm|mp3|wav|ogg)$/i.test(file.name)?14:5;
  if(file.size>limit*1024*1024)
   throw Error('El archivo pesa '+bytes(file.size)+'; el máximo de almacenamiento para este formato es '+limit+' MB.');
  const query=new URLSearchParams({categoria:cat,nombre:file.name,descripcion:description||''});
  if(studyType)query.set('tipoEstudio',studyType);
  let res;
  try{
   res=await fetch(apiUrl()+'?'+query,{
    method:'POST',headers:{'Content-Type':file.type||'application/octet-stream'},
    body:file,cache:'no-store',credentials:'same-origin'
   });
  }catch(_){throw errors.networkError()}
  const data=await errors.parseJson(res);
  if(!res.ok||data.ok!==true||!(res.headers.get('Content-Type')||'').toLowerCase().includes('application/json'))
   throw errors.errorFrom(res,data,'No se recibió confirmación del almacenamiento. Comprueba el expediente antes de repetir la subida.');
  progress?.();
  return data;
 }
 function controlsHtml(){
  return typeof window.YerenaRadiographControls?.toolbarMarkup==='function'
   ?window.YerenaRadiographControls.toolbarMarkup():'';
 }
 function formHtml(mode){
  const radio=mode==='radiographs',all=mode==='media',isMedia=radio||all;
  const inputAccept=all?'.pdf,.jpg,.jpeg,.png,.webp,.gif,.tif,.tiff,.bmp,.mp4,.webm,.mp3,.wav,.ogg,.dcm,.dicom,.ima,.stl,.obj,.ply,.zip':
   radio?'.png,image/png':'application/pdf,.pdf';
  const studyTypeField=radio?'<label>Tipo de estudio<select id="sslMediaStudyType" required>'+
   '<option value="PERIAPICAL">Radiografía periapical · PNG</option>'+
   '<option value="PANORAMICA">Panorámica · PDF</option>'+
   '<option value="LATERAL_CRANEO">Lateral de cráneo · PDF</option>'+
   '<option value="OTRO">Otro estudio</option></select></label>':'';
  return '<section class="ssl-media-card"><h3>'+(all?'Agregar estudio o documento':radio?'Agregar radiografía o estudio':'Agregar documento PDF')+'</h3>'+
  '<form id="sslMediaUpload" class="ssl-media-form">'+studyTypeField+
  '<label>Seleccionar archivo<input id="sslMediaFile" type="file" accept="'+inputAccept+'" required></label>'+
  '<label>Descripción (opcional)<input id="sslMediaDescription" maxlength="500" placeholder="Tipo de estudio, fecha o anotación"></label>'+
  (all?'<button type="button" id="sslLocalPreview" class="ssl-media-secondary">Vista previa local, sin guardar</button>':'')+
  '<button class="ssl-media-primary" type="submit">Guardar en expediente</button></form>'+
  '<p class="ssl-media-note">'+(radio?'Periapicales en PNG · Panorámicas y laterales de cráneo en PDF · ':'')+'Guardado privado en MySQL · PDF e imágenes hasta 5 MB'+
   (isMedia?'; DICOM, ZIP, modelos 3D, video y audio hasta 14 MB por archivo. Los archivos grandes pueden previsualizarse localmente sin subirlos.':
     ' · Solo PDF.')+'</p>'+
  (all?'<p class="ssl-media-note">Reproducción de MP4/WebM y MP3/WAV/OGG sujeta al códec del navegador. TIFF/BMP: descarga original.</p>':'')+'</section>';
 }
 function cbctHtml(){
  return '<section class="ssl-media-card ssl-media-cbct" id="sslCbctPanel"><h3>Tomografías CBCT y modelos STL 3D</h3>'+
   '<p>Importa un ZIP con 12 a 400 cortes DICOM, una carpeta de cortes o un modelo de superficie STL (ASCII o binario). La malla STL se visualiza en 3D, sin convertirla en cortes CBCT.</p>'+
   '<div class="ssl-cbct-controls"><label>ZIP, DICOM o STL<input id="sslCbctFiles" type="file" accept=".zip,.dcm,.dicom,.ima,.stl,model/stl" multiple></label>'+
   '<label>Carpeta CBCT<input id="sslCbctFolder" type="file" webkitdirectory multiple></label></div>'+
   '<div id="sslCbctSelected" role="status" aria-live="polite">Todavía no has seleccionado un estudio.</div>'+
   '<progress id="sslCbctProgress" class="ssl-cbct-progress" max="100" value="0" aria-label="Progreso de preparación del estudio" hidden></progress>'+
   '<div class="ssl-cbct-actions"><button id="sslCbctPreview" type="button" class="ssl-media-secondary" disabled>Visualizar estudio</button>'+
   '<button id="sslCbctPersist" type="button" class="ssl-media-primary" disabled>Guardar estudio en MySQL</button></div>'+
   '<p class="ssl-media-note">Visualización local: ZIP DICOM hasta 256 MB, STL hasta 40 MB. Para guardar un ZIP, STL o DICOM en MySQL: máximo 14 MB por archivo. Visor exploratorio, no diagnóstico.</p></section>';
 }
 function mainHtml(mode){
  const radio=mode==='radiographs'||mode==='media',all=mode==='media';
  const radiographTools=mode==='radiographs'?'<section class="ssl-media-library-tools" aria-label="Buscar y filtrar radiografías">'+
   '<label>Buscar archivos<input id="sslMediaSearch" type="search" autocomplete="off" placeholder="Nombre o tipo de estudio"></label>'+
   '<label>Formato<select id="sslMediaKind"><option value="">Todos los formatos</option></select></label></section>':'';
  const pager=mode==='radiographs'?'<div class="ssl-rx-footer"><span id="sslMediaCount" role="status"></span><nav id="sslRxPager" aria-label="Páginas de radiografías" hidden>'+
   '<button type="button" id="sslRxPrevious" aria-label="Página anterior">‹</button><span id="sslRxPage"></span><button type="button" id="sslRxNext" aria-label="Página siguiente">›</button></nav></div>':'';
  const filters=all?'<section class="ssl-media-library-tools" aria-label="Buscar y filtrar estudios">'+
   '<label>Buscar en el expediente<input id="sslMediaSearch" type="search" autocomplete="off" placeholder="Nombre, descripción o tipo de estudio"></label>'+
   '<label>Tipo<select id="sslMediaKind"><option value="">Todos los formatos</option>'+
   '<option value="pdf">PDF</option><option value="image">Fotografías / RX</option>'+
   '<option value="video">Videos</option><option value="audio">Audio</option>'+
   '<option value="3d">Modelos 3D</option><option value="dicom">DICOM</option>'+
   '<option value="cbct">Estudios ZIP</option></select></label>'+
   '<span id="sslMediaCount" aria-live="polite"></span></section>':'';
  return '<div class="ssl-media-root"><div id="sslMediaMessage" role="status" class="ssl-media-message" hidden></div>'+
   (all?'<div class="ssl-media-intro"><span>BIBLIOTECA MULTIMEDIA CLÍNICA</span><h3>Todos los estudios, una sola vista.</h3>'+
      '<p>Filtra archivos privados, visualiza documentos y videos, explora modelos 3D y compara fotografías sin abandonar el expediente.</p></div>':'')+
   '<div class="ssl-media-columns">'+formHtml(mode)+
   '<section class="ssl-media-card'+(mode==='radiographs'?' ssl-rx-library':'')+'"><h3>'+(all?'Estudios del paciente':radio?'Radiografías y tomografías del paciente':'Archivos PDF del paciente')+
   '</h3>'+filters+radiographTools+'<div id="sslMediaList" aria-live="polite">Cargando archivos…</div>'+pager+
   (all?'<div id="sslMediaCompareBar" class="ssl-media-compare-bar" hidden><span id="sslMediaCompareCount">Selecciona dos fotografías</span>'+
      '<button type="button" id="sslMediaCompareStart" class="ssl-media-secondary" disabled>Comparar fotografías</button>'+
      '<button type="button" id="sslMediaCompareClear">Limpiar</button></div>':'')+'</section></div>'+
   (radio?cbctHtml():'')+
   '<section class="ssl-media-card ssl-media-viewer-card"><h3>'+(all?'Visor multimedia clínico':radio?'Visor de radiografías y tomografías':'Vista previa del documento')+
   '</h3><div id="sslMediaViewer" class="ssl-media-viewer"><div class="ssl-media-placeholder">Selecciona un archivo guardado para consultarlo.</div></div>'+
   (radio?'<p class="ssl-media-note">Visor orientativo, no certificado para diagnóstico. STL/OBJ/PLY son superficies 3D, no tomografías de volumen. DICOM con códecs no compatibles requiere PACS profesional.</p>':'')+'</section></div>';
 }
 function radiographFormat(item){
  const mime=String(item.tipoMime||'').split(';')[0].toLowerCase(),kind=classify(item);
  const extension=String(item.nombre||'').match(/\.([a-z0-9]{1,12})$/i)?.[1]?.toUpperCase();
  if(kind==='pdf')return 'PDF';
  if(kind==='dicom')return 'DICOM';
  if(kind==='cbct')return 'ZIP';
  if(mime==='image/png')return 'PNG';
  if(mime==='image/jpeg'||extension==='JPG'||extension==='JPEG')return 'JPEG';
  return extension||({'model/stl':'STL','model/obj':'OBJ','model/ply':'PLY','image/webp':'WEBP','image/gif':'GIF'})[mime]||(kind==='image'?'Imagen':'Otro');
 }
 const normalizeQuery=text=>String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es-MX').trim();
 function seriesGroups(items){
  const groups=new Map();
  for(const item of items){
   if(classify(item)!=='dicom'||!String(item.descripcion||'').startsWith('CBCT:'))continue;
   const key=String(item.descripcion);
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(item);
  }
  return groups;
 }
 function radiographPage(items,query,format,page){
  const q=normalizeQuery(query),groups=seriesGroups(items),added=new Set(),matches=[];
  for(const item of items){
   const type=radiographFormat(item);
   if(format&&type!==format)continue;
   const group=type==='DICOM'?groups.get(String(item.descripcion)):null;
   if(group?.length>=12&&group.length<=400&&!added.has(item.descripcion)&&
     (!q||normalizeQuery('Tomografía CBCT Serie DICOM').includes(q)||group.some(i=>normalizeQuery(i.nombre).includes(q)))){
    matches.push({series:item.descripcion,size:group.length});added.add(item.descripcion);
   }
   if(!q||normalizeQuery([item.nombre,item.descripcion,type,kinds[classify(item)]].join(' ')).includes(q))matches.push({item});
  }
  const pages=Math.max(1,Math.ceil(matches.length/RADIO_PAGE_SIZE)),currentPage=Math.max(1,Math.min(page,pages));
  return {entries:matches.slice((currentPage-1)*RADIO_PAGE_SIZE,currentPage*RADIO_PAGE_SIZE),total:matches.length,pages,page:currentPage};
 }
 const seriesRow=(uid,size)=>'<article class="ssl-media-series"><strong>Serie CBCT guardada · '+size+' cortes</strong>'+
   '<button type="button" data-media-series="'+escape(uid)+'">Ver tomografía 2D / 3D / Panorámica</button></article>';
 function listRows(items,cat){
  if(!items.length)return '<p class="ssl-media-empty">Todavía no hay archivos en este apartado.</p>';
  const groups=new Map();
  if(cat!=='PDF')for(const item of items){
   if(item.tipoMime==='application/dicom'&&String(item.descripcion||'').startsWith('CBCT:')){
    const key=String(item.descripcion);groups.set(key,[...(groups.get(key)||[]),item]);
   }
  }
  const series=[...groups.entries()].filter(([,entries])=>entries.length>=12).map(([uid,entries])=>
   seriesRow(uid,entries.length)).join('');
  return '<div class="ssl-media-list">'+series+items.map(fileRow).join('')+'</div>';
 }
 function fileRow(item){
   const id=Number(item.idArchivo),kind=classify(item),mime=String(item.tipoMime||''),name=String(item.nombre||'');
   const action={pdf:'Ver PDF',image:'Ver imagen',video:'Reproducir',audio:'Escuchar',
    '3d':'Visualizar 3D',dicom:'Ver DICOM',cbct:'Ver estudio ZIP'}[kind]||'';
   const preview=!!action&&supportedPreview(item);
   const isCompare=current?.mode==='media'&&kind==='image'&&
    !/\.(tif|tiff|bmp)$/i.test(name);
   const description=escape(item.descripcion||'Sin descripción'),label=escape(current.mode==='radiographs'?radiographFormat(item):kinds[kind]||'Estudio');
   return '<article class="ssl-media-entry" data-file-id="'+id+'" data-file-kind="'+kind+
    '" data-file-query="'+escape((name+' '+(item.descripcion||'')+' '+kinds[kind]).toLowerCase())+'">'+
    '<div class="ssl-media-entry-info"><span class="ssl-media-kind">'+label+'</span>'+
    '<strong>'+escape(name)+'</strong>'+
    '<small>'+description+' · '+bytes(item.bytes)+' · '+escape(new Date(item.creadoAt).toLocaleDateString('es-MX'))+'</small></div>'+
    '<div class="ssl-media-entry-actions">'+
    (preview?'<button type="button" data-media-view="'+id+'">'+action+'</button>':'')+
    '<button type="button" data-media-download="'+id+'" data-name="'+escape(name)+'">Descargar</button>'+
    (isCompare?'<label class="ssl-media-compare-check"><input type="checkbox" data-media-compare="'+id+'"> Comparar</label>':'')+
    (current.canDelete?'<button type="button" class="ssl-media-delete" data-media-delete="'+id+'">Eliminar</button>':'')+
    '</div></article>';
 }
 function renderRadiographs(){
  if(!current||current.mode!=='radiographs'||!current.libraryReady)return;
  const search=$('sslMediaSearch'),select=$('sslMediaKind'),list=$('sslMediaList'),count=$('sslMediaCount'),pager=$('sslRxPager');
  if(!search||!select||!list||!count||!pager)return;
  const result=radiographPage(current.items,search.value,select.value,current.radioPage);
  current.radioPage=result.page;
  list.innerHTML=result.entries.length?'<div class="ssl-media-list">'+result.entries.map(entry=>
   entry.item?fileRow(entry.item):seriesRow(entry.series,entry.size)).join('')+'</div>':
   '<p class="ssl-media-empty">'+(current.items.length?'No se encontraron estudios con esos filtros.':'Todavía no hay radiografías ni tomografías guardadas.')+'</p>';
  const start=(result.page-1)*RADIO_PAGE_SIZE+1,end=start+result.entries.length-1;
  count.textContent=result.total?(start===end?String(start):start+'–'+end)+' de '+result.total+' resultados':'0 resultados';
  pager.hidden=result.pages<=1;
  const previous=$('sslRxPrevious'),next=$('sslRxNext');
  $('sslRxPage').textContent=result.page+' / '+result.pages;
  previous.disabled=result.page<=1;next.disabled=result.page>=result.pages;
 }
 function updateRadiographFormats(){
  const select=$('sslMediaKind');if(!select)return;
  const currentValue=select.value;
  const types=[...new Set(current.items.map(radiographFormat))].sort((a,b)=>a.localeCompare(b,'es-MX'));
  select.replaceChildren(new Option('Todos los formatos',''),...types.map(type=>new Option(type,type)));
  select.value=types.includes(currentValue)?currentValue:'';
 }
 function filterLibrary(){
  if(current?.mode!=='media')return;
  const q=($('sslMediaSearch')?.value||'').trim().toLowerCase();
  const kind=$('sslMediaKind')?.value||'';
  const rows=$('sslMediaList')?.querySelectorAll('.ssl-media-entry')||[];
  let shown=0;
  for(const row of rows){
   const yes=(!kind||row.dataset.fileKind===kind)&&(!q||row.dataset.fileQuery.includes(q));
   row.hidden=!yes;
   if(yes)shown++;
  }
  const count=$('sslMediaCount');if(count)count.textContent=shown+' de '+rows.length+' archivos';
 }
 function updateCompareBar(){
  const bar=$('sslMediaCompareBar');if(!bar)return;
  const selected=[...document.querySelectorAll('[data-media-compare]:checked')];
  bar.hidden=selected.length===0;
  const label=$('sslMediaCompareCount');if(label)label.textContent=selected.length+' de 2 fotografías seleccionadas';
  const button=$('sslMediaCompareStart');if(button)button.disabled=selected.length!==2;
 }
 async function refresh(){
  const t=modeToken,cat=category(),container=$('sslMediaList');
  if(!container)return;
  container.textContent='Consultando archivos…';
  const radio=current.mode==='radiographs';
  if(radio){current.libraryReady=false;$('sslRxPager').hidden=true;$('sslMediaCount').textContent='';}
  try{
   const data=await jsonRequest(apiUrl()+'?'+new URLSearchParams({categoria:cat}));
   if(t!==modeToken)return;
   current.items=data.items||[];current.canDelete=!!data.canDelete;
   if(radio){current.libraryReady=true;updateRadiographFormats();renderRadiographs();}
   else{container.innerHTML=listRows(current.items,cat);filterLibrary();updateCompareBar();}
  }catch(e){if(t===modeToken)container.textContent=e.message}
 }
 async function viewFile(id){
  const item=current.items.find(i=>Number(i.idArchivo)===id);
  if(!item)throw Error('Archivo no disponible. Actualiza el listado.');
  const token=modeToken,blob=await blobRequest(id);
  if(token!==modeToken)return;
  await previewBlob(blob,item,token);
 }
 async function previewBlob(blob,item,token=modeToken){
  const host=$('sslMediaViewer');if(!host||token!==modeToken)return;
  if(viewer){viewer.dispose?.();viewer=null}
  objectUrls.forEach(saved=>URL.revokeObjectURL(saved));objectUrls=[];
  const kind=classify(item),mime=String(item.tipoMime||blob.type||''),name=item.nombre||'Estudio';
  if(kind==='3d'){
   const file=new File([blob],name,{type:mime});
   if(/\.stl$/i.test(name)){
    await openSelectedStudy([file],name);
    return;
   }
   if(!window.SamanthaDentalMesh||!window.SamanthaSTLViewer)
    throw Error('Los visores OBJ/PLY no están disponibles. Actualiza la página.');
   const study=await window.SamanthaDentalMesh.open(file);
   if(token!==modeToken)return;
   viewer=window.SamanthaSTLViewer.mount(host,study.mesh,{name});
   host.scrollIntoView({behavior:'smooth',block:'start'});
   return;
  }
  if(kind==='cbct'){
   await openSelectedStudy([new File([blob],name,{type:mime})],name);
   return;
  }
  host.replaceChildren();
  if(kind==='dicom'){
   const heading=document.createElement('p');heading.className='ssl-media-note';heading.textContent='DICOM 2D: '+name;
   const container=document.createElement('div');container.className='ssl-media-dicom-host';host.append(heading,container);
   try{
    const array=await blob.arrayBuffer();
    if(token!==modeToken)return;
    const info=window.YerenaDicomViewer.inspect(array);
    viewer=await window.YerenaDicomViewer.mount(array,container);
    const note=document.createElement('p');note.className='ssl-media-note';
    note.textContent='Transfer Syntax: '+info.label+' · '+info.uid;host.append(note);
   }catch(e){
    container.textContent=e.message+' Descarga el estudio para abrirlo en un PACS compatible.';
    throw e;
   }
   return;
  }
  if(kind==='pdf'){
   const frame=document.createElement('iframe');
   frame.title='Documento PDF privado · '+name;
   frame.loading='lazy';frame.className='ssl-media-pdf';
   frame.setAttribute('referrerpolicy','no-referrer');
   frame.src=url(blob);host.append(frame);
   return;
  }
  if(kind==='video'||kind==='audio'){
   const element=document.createElement(kind==='video'?'video':'audio');
   const sourceMime=mime||blob.type;
   element.controls=true;element.autoplay=false;element.preload='metadata';
   element.className=kind==='video'?'ssl-media-video':'ssl-media-audio';
   element.setAttribute('aria-label',name);
   if(kind==='video'){element.playsInline=true;element.disablePictureInPicture=false}
   const note=document.createElement('p');note.className='ssl-media-note';
   note.textContent=(kind==='video'?'Video':'Audio')+' privado · '+name+
    '. Los códecs no compatibles requieren reproducción en otro software.';
   if(sourceMime&&element.canPlayType(sourceMime)===''){
    const fallback=document.createElement('p');fallback.className='ssl-media-empty';
    fallback.textContent='Este navegador no admite el formato/códec indicado. Descarga el archivo original.';
    host.append(fallback);return;
   }
   element.addEventListener('error',()=>{
    note.textContent='No fue posible reproducir este códec en el navegador. Descarga el archivo original.';
   },{once:true});
   element.src=url(blob);host.append(element,note);return;
  }
  if(kind==='image'&&supportedPreview(item)){
   controller=window.YerenaRadiographControls.create();
   const wrap=document.createElement('div');wrap.className='ssl-media-image-canvas';
   const img=document.createElement('img');img.src=url(blob);img.alt='Imagen clínica privada: '+name;
   wrap.append(img);wrap.insertAdjacentHTML('beforeend',controlsHtml());host.append(wrap);
   wrap.querySelectorAll('[data-image]').forEach(button=>button.addEventListener('click',()=>{
    if(controller.change(button.dataset.image))img.style.transform=controller.cssTransform();
   }));
   return;
  }
  const note=document.createElement('p');note.className='ssl-media-empty';
  note.textContent='El visor del navegador no es compatible con este formato. Utiliza Descargar para consultar el archivo original.';
  host.append(note);
 }
 async function previewLocalFile(){
  const file=$('sslMediaFile')?.files?.[0];
  if(!file)throw Error('Selecciona primero un archivo.');
  if(file.size>256*1024*1024)throw Error('Vista local limitada a 256 MB. Abre el archivo en una aplicación especializada.');
  const inferred=String(file.name||'').toLowerCase();
  const mime=file.type||(/\.obj$/i.test(inferred)?'model/obj':/\.ply$/i.test(inferred)?'model/ply':'');
  await previewBlob(file,{nombre:file.name,tipoMime:mime},modeToken);
 }
 async function compareImages(ids){
  if(ids.length!==2)throw Error('Selecciona exactamente dos imágenes para comparar.');
  const token=modeToken;
  const items=ids.map(id=>current.items.find(file=>Number(file.idArchivo)===id));
  if(items.some(item=>!item||classify(item)!=='image'||!supportedPreview(item)))
   throw Error('Solo se pueden comparar dos fotografías JPG, PNG, GIF o WebP compatibles.');
  const blobs=await Promise.all(ids.map(blobRequest));
  if(token!==modeToken)return;
  if(viewer){viewer.dispose?.();viewer=null}
  objectUrls.forEach(saved=>URL.revokeObjectURL(saved));objectUrls=[];
  const host=$('sslMediaViewer');if(!host)return;
  host.replaceChildren();
  const wrapper=document.createElement('div');wrapper.className='ssl-media-image-comparison';
  const toolbar=document.createElement('div');toolbar.className='ssl-media-comparison-controls';
  const label=document.createElement('label');label.textContent='Zoom conjunto ';
  const slider=document.createElement('input');
  slider.type='range';slider.min='100';slider.max='300';slider.value='100';slider.step='10';
  label.append(slider);toolbar.append(label);
  const grid=document.createElement('div');grid.className='ssl-media-image-pair';
  const images=[];
  items.forEach((item,i)=>{
   const figure=document.createElement('figure');
   const image=document.createElement('img');
   image.src=url(blobs[i]);image.alt='Comparación: '+item.nombre;
   const caption=document.createElement('figcaption');
   caption.textContent=item.nombre+' · '+new Date(item.creadoAt||Date.now()).toLocaleDateString('es-MX');
   figure.append(image,caption);grid.append(figure);images.push(image);
  });
  slider.addEventListener('input',()=>images.forEach(img=>{img.style.transform='scale('+(Number(slider.value)/100)+')'}));
  const note=document.createElement('p');note.className='ssl-media-note';
  note.textContent='Comparación visual para seguimiento. Imágenes sin registro geométrico; no utilizar para mediciones clínicas.';
  wrapper.append(toolbar,grid,note);host.append(wrapper);
  host.scrollIntoView({behavior:'smooth',block:'start'});
 }
 async function viewSavedSeries(uid){
  const items=current.items.filter(item=>item.tipoMime==='application/dicom'&&String(item.descripcion)===uid);
  if(items.length<12||items.length>400)throw Error('La serie guardada debe tener entre 12 y 400 cortes. Revisa si faltan archivos.');
  const size=items.reduce((n,item)=>n+Number(item.bytes||0),0);
  if(size>256*1024*1024)throw Error('La serie supera 256 MB; ábrela en un PACS compatible.');
  const files=[],token=modeToken,endpoint=apiUrl();
  for(let i=0;i<items.length;i++){
    if(token!==modeToken)return;
    const entry=items[i],blob=await blobRequest(Number(entry.idArchivo),endpoint);
    if(token!==modeToken)return;
    files.push(new File([blob],entry.nombre,{type:'application/dicom'}));
    const label=$('sslCbctSelected');if(label)label.textContent='Descargando corte '+(i+1)+' de '+items.length;
  }
  await openVolume(files,'Serie CBCT guardada');
 }
 async function downloadFile(id,name){
  const blob=await blobRequest(id),link=document.createElement('a');
  const object=url(blob);
  link.href=object;link.download=name||'archivo-clinico';
  document.body.append(link);link.click();link.remove();
  // Mantener temporalmente el objeto para que navegadores móviles terminen la descarga.
  setTimeout(()=>{URL.revokeObjectURL(object);objectUrls=objectUrls.filter(item=>item!==object)},60000);
 }
 function setSelection(files){
  selection=Array.from(files||[]);
  const status=$('sslCbctSelected');
  if(status)status.textContent=selection.length===1?selection[0].name:
   selection.length?selection.length+' archivos seleccionados':'Todavía no has seleccionado un estudio.';
  const valid=selection.length>0;
  if($('sslCbctPreview'))$('sslCbctPreview').disabled=processing||!valid;
  if($('sslCbctPersist'))$('sslCbctPersist').disabled=processing||!valid;
  const bar=$('sslCbctProgress');if(bar)bar.hidden=true;
 }
 const isSTLName=name=>/\.stl$/i.test(String(name||''));
 function showProgress(n,total,label){
  const status=$('sslCbctSelected'),bar=$('sslCbctProgress');
  if(status)status.textContent=label+(total?' · '+n+'/'+total:'');
  if(!bar)return;
  bar.hidden=false;
  if(/Normalizando|Calculando contraste|Finalizando/i.test(label)){bar.removeAttribute('value');return}
  if(total>0)bar.value=Math.max(0,Math.min(100,Math.round(n*100/total)));
  else bar.removeAttribute('value');
 }
 function finishProgress(text){
  const bar=$('sslCbctProgress');if(bar)bar.hidden=true;
  const status=$('sslCbctSelected');if(status)status.textContent=text;
 }
 function setBusy(value,label){
  processing=value;
  $('sslCbctPanel')?.setAttribute('aria-busy',String(value));
  for(const id of ['sslCbctPreview','sslCbctPersist']){
   const button=$(id);if(!button)continue;
   button.disabled=value||!selection.length;
   button.textContent=value?'Procesando estudio…':id==='sslCbctPreview'?'Visualizar estudio':'Guardar estudio en MySQL';
  }
  if(value&&label)showProgress(0,0,label);
 }
 async function stlFromSelection(files){
  if(files.length!==1)return null;
  const file=files[0];
  if(!isSTLName(file.name)&&!/\.zip$/i.test(file.name))return null;
  if(!window.SamanthaSTLViewer)throw Error('No se cargó el visor STL. Actualiza la página.');
  return window.SamanthaSTLViewer.openStudy(file);
 }
 async function openSelectedStudy(files,label){
  const token=modeToken;
  if(files.length===1){
   const study=await stlFromSelection(files);
   if(token!==modeToken)return null;
   if(study){
    const host=$('sslMediaViewer');if(!host)return;
    viewer?.dispose?.();viewer=null;
    viewer=window.SamanthaSTLViewer.mount(host,study.mesh,{name:label||study.source});
    host.scrollIntoView({behavior:'smooth',block:'start'});
    finishProgress('Modelo STL listo · '+study.mesh.triangles.toLocaleString('es-MX')+' triángulos');
    return 'STL';
   }
  }
  if(files.some(f=>isSTLName(f.name)))throw Error('Selecciona un STL individual, sin mezclar con cortes DICOM.');
  await openVolume(files,label);
  if(token!==modeToken)return null;
  finishProgress('Tomografía CBCT lista · 2D, 3D y panorámica');
  return 'CBCT';
 }
 async function volumeFromFiles(files){
  if(!window.YerenaCBCTArchive||!window.YerenaVolume||!window.YerenaCBCTViewer)
   throw Error('El visor CBCT no está disponible. Actualiza la página.');
  const loaded=await window.YerenaCBCTArchive.fromFiles(files,{
   onProgress:showProgress
  });
  const volume=await window.YerenaVolume.fromFiles(loaded.records,showProgress);
  return {volume,loaded};
 }
 async function openVolume(files,label){
  const token=modeToken;
  const {volume}=await volumeFromFiles(files);
  if(token!==modeToken)return;
  const host=$('sslMediaViewer');
  if(!host)return;
  if(viewer){viewer.dispose?.();viewer=null}
  host.replaceChildren();
  viewer=window.YerenaCBCTViewer.mount(host,volume,{name:label||'Estudio CBCT'});
  host.scrollIntoView({behavior:'smooth',block:'start'});
 }
 async function persistSeries(){
  if(!selection.length)throw Error('Selecciona un estudio.');
  const token=modeToken,files=[...selection];
  const stillCurrent=()=>token===modeToken&&files.length===selection.length&&files.every((f,i)=>f===selection[i]);
  const stl=await stlFromSelection(files);
  if(!stillCurrent())throw Error('Cambió el expediente o estudio; vuelve a seleccionarlo.');
  if(stl){
   if(selection[0].size>14*1024*1024)
    throw Error('El STL o ZIP de modelo supera 14 MB para MySQL. Puedes visualizarlo localmente o reducirlo.');
   if(!await window.SSLDialogs.ask({title:'¿Guardar modelo STL?',description:'El modelo se añadirá al expediente de este paciente.',action:'Guardar modelo',kind:'info'}))return;
   if(!stillCurrent())return;
   await uploadFile(files[0],'Modelo STL 3D','RADIOGRAFIA');
   if(!stillCurrent())return;
   finishProgress('Modelo STL guardado en el expediente.');
   message('Modelo STL guardado correctamente.');
   await refresh();
   return;
  }
  if(selection.some(f=>isSTLName(f.name)))throw Error('Selecciona un solo STL, sin mezclar modelos con DICOM.');
  const {volume,loaded}=await volumeFromFiles(files);
  if(!stillCurrent())throw Error('Cambió el expediente o estudio; se canceló el guardado.');
  const zip=loaded.kind==='zip';
  const unit=zip?files:[...loaded.records.map(r=>r.file)];
  const max=zip?1:unit.length;
  if(zip&&selection[0].size>14*1024*1024)throw Error('ZIP mayor a 14 MB: puedes verlo localmente, pero no guardarlo completo en MySQL.');
  if(!await window.SSLDialogs.ask({title:'¿Guardar serie CBCT?',description:'Se añadirán '+max+' archivo(s) de la serie al expediente de este paciente.',action:'Guardar serie',kind:'info'}))return;
  if(!stillCurrent())return;
  const uid=loaded.records[0]?window.YerenaDicomViewer.parse(loaded.records[0].buffer).metadata?.seriesUID:'';
  if(!uid)throw Error('Falta identificador SeriesInstanceUID; no se puede guardar una serie sin identificación.');
  for(let i=0;i<unit.length;i++){
   if(!stillCurrent())throw Error('Cambió el expediente o estudio; se detuvo el guardado de cortes.');
   const desc='CBCT:'+uid;
   const src=unit[i];
   await uploadFile(src,desc,'RADIOGRAFIA',()=>{if(!stillCurrent())return;const e=$('sslCbctSelected');if(e)e.textContent='Guardado '+(i+1)+' de '+max;});
  }
  if(!stillCurrent())return;
  message('Serie guardada en el expediente del paciente.');
  await refresh();
 }
 function bindEvents(){
  if(current.mode==='radiographs'){
   const reset=()=>{current.radioPage=1;renderRadiographs()};
   $('sslMediaSearch').addEventListener('input',reset);
   $('sslMediaKind').addEventListener('change',reset);
   function turn(delta,event){
    current.radioPage+=delta;renderRadiographs();
    if(event.currentTarget.disabled)(delta<0?$('sslRxNext'):$('sslRxPrevious')).focus();
   }
   $('sslRxPrevious').addEventListener('click',event=>turn(-1,event));
   $('sslRxNext').addEventListener('click',event=>turn(1,event));
  }
  if(current.mode==='media'){
   $('sslMediaSearch')?.addEventListener('input',filterLibrary);
   $('sslMediaKind')?.addEventListener('change',filterLibrary);
   $('sslLocalPreview')?.addEventListener('click',async event=>{
    const button=event.currentTarget;button.disabled=true;
    try{await previewLocalFile()}
    catch(error){message('No fue posible visualizar localmente: '+error.message,true)}
    finally{button.disabled=false}
   });
   $('sslMediaList').addEventListener('change',event=>{
    const changed=event.target.closest('[data-media-compare]');if(!changed)return;
    const checked=[...document.querySelectorAll('[data-media-compare]:checked')];
    if(checked.length>2){
     changed.checked=false;
     message('Selecciona exactamente dos fotografías. Desmarca una antes de elegir otra.',true);
    }
    updateCompareBar();
   });
   $('sslMediaCompareStart')?.addEventListener('click',async event=>{
    const ids=[...document.querySelectorAll('[data-media-compare]:checked')].map(input=>Number(input.dataset.mediaCompare));
    const button=event.currentTarget;button.disabled=true;
    try{await compareImages(ids)}catch(error){message(error.message,true)}
    finally{button.disabled=false}
   });
   $('sslMediaCompareClear')?.addEventListener('click',()=>{
    document.querySelectorAll('[data-media-compare]:checked').forEach(input=>{input.checked=false});
    updateCompareBar();
   });
  }
  const fileForm=$('sslMediaUpload');
  const studyType=$('sslMediaStudyType'),fileInput=$('sslMediaFile');
  const syncStudyType=()=>{
   if(!studyType||!fileInput)return;
   fileInput.accept=studyType.value==='PERIAPICAL'?'.png,image/png':
    ['PANORAMICA','LATERAL_CRANEO'].includes(studyType.value)?'.pdf,application/pdf':
    '.dcm,.dicom,.ima,.stl,.pdf,.jpg,.jpeg,.png,.webp,.tif,.tiff,.bmp,application/dicom,model/stl';
   fileInput.value='';
  };
  studyType?.addEventListener('change',syncStudyType);
  fileForm.addEventListener('submit',async e=>{
   e.preventDefault();
   const file=fileInput.files?.[0],button=fileForm.querySelector('button[type=submit]');
   if(!file)return message('Selecciona un archivo.',true);
   const selectedStudy=studyType?.value||'';
   if(selectedStudy==='PERIAPICAL'&&!(file.type==='image/png'||/\.png$/i.test(file.name)))
    return message('Las radiografías periapicales deben subirse en formato PNG.',true);
   if(['PANORAMICA','LATERAL_CRANEO'].includes(selectedStudy)&&!(file.type==='application/pdf'||/\.pdf$/i.test(file.name)))
    return message('Las panorámicas y laterales de cráneo deben subirse en formato PDF.',true);
   if(button.disabled)return;
   const token=modeToken;
   button.disabled=true;button.textContent='Guardando archivo…';
   try{
    const note=$('sslMediaDescription').value.trim();
    const description=selectedStudy?[studyTypes[selectedStudy],note].filter(Boolean).join(' · '):note;
    await uploadFile(file,description,uploadCategory(file),undefined,selectedStudy);
    if(token!==modeToken)return;
    if(current.mode==='radiographs')current.radioPage=1;
    fileForm.reset();syncStudyType();message('Archivo guardado en el expediente.');
    try{await refresh()}catch(_){message('El archivo se guardó, pero no se pudo actualizar el listado. Recarga para consultarlo.',true)}
   }catch(err){if(token===modeToken)message('No se confirmó el guardado: '+err.message,true)}
   finally{button.disabled=false;button.textContent='Guardar en expediente'}
  });
  $('sslMediaList').addEventListener('click',async e=>{
   const view=e.target.closest('[data-media-view]'),down=e.target.closest('[data-media-download]'),del=e.target.closest('[data-media-delete]'),series=e.target.closest('[data-media-series]');
   const clickToken=modeToken,button=view||down||del||series;if(!button||button.disabled)return;button.disabled=true;
   try{
    if(series)await viewSavedSeries(series.dataset.mediaSeries);
    else if(view)await viewFile(Number(view.dataset.mediaView));
    else if(down)await downloadFile(Number(down.dataset.mediaDownload),down.dataset.name);
    else if(del){
     const token=modeToken,id=del.dataset.mediaDelete,url=apiUrl()+'/'+id;
     if(!await window.SSLDialogs.ask({title:'¿Eliminar archivo?',description:'Se eliminará definitivamente este archivo del expediente. No se puede deshacer.',action:'Eliminar archivo',kind:'danger'}))return;
     if(token!==modeToken||!del.isConnected||del.dataset.mediaDelete!==id)return;
     await jsonRequest(url,{method:'DELETE'});
     if(token!==modeToken)return;
     message('Archivo eliminado.');await refresh();
    }
   }catch(err){if(clickToken===modeToken)message(err.message,true)}finally{button.disabled=false}
  });
  if(category()==='PDF')return;
  $('sslCbctFiles').addEventListener('change',e=>setSelection(e.target.files));
  $('sslCbctFolder').addEventListener('change',e=>setSelection(Array.from(e.target.files).filter(f=>/\.(dcm|dicom|ima|stl)$/i.test(f.name))));
  $('sslCbctPreview').addEventListener('click',async ()=>{
   if(processing||!selection.length)return;
   setBusy(true,'Preparando estudio');
   try{await openSelectedStudy([...selection],selection[0].name||'Estudio local')}
   catch(err){finishProgress('No se pudo visualizar el estudio.');message(err.message,true)}
   finally{setBusy(false)}
  });
  $('sslCbctPersist').addEventListener('click',async ()=>{
   if(processing||!selection.length)return;
   const token=modeToken;
   setBusy(true,'Validando estudio para guardar');
   try{await persistSeries()}
   catch(err){if(token===modeToken){finishProgress('No se pudo guardar el estudio.');message(err.message,true)}}
   finally{if(token===modeToken)setBusy(false)}
  });
 }
 async function render(config){
  dispose();
  processing=false;
  current={...config,items:[],radioPage:1,libraryReady:false};
  const element=$('phView');if(!element)return;
  element.innerHTML=mainHtml(config.mode);
  bindEvents();
  await refresh();
 }
 window.SamanthaClinicalMedia={render,dispose};
})();
