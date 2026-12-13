import {relayHeaders} from './mirror.mjs';
import {rankingLabels,browse,coverage,publicFragment,parsePublicFragment,publicCSV} from './catalog.mjs';
import {downloads} from './distribution.mjs';
import {receiptVault} from './receipts.mjs';
import {validate} from './protocol.mjs';
import {validateReport,title,id,metrics,fmt,display,extra,labels,localMetrics,scale} from './reports.mjs';
import {setupReceiver,resetReceiver} from './receiver.mjs';
import {setupSender,privateFields,forgetCode,canForget} from './send.mjs';
import {initEffects} from './effects.mjs';
import {$,el,clear,button,blank,bar,compare,readings,detailCharts} from './visuals.mjs';

let stats=[],reports=[],pending=false,selection=[],limit=12,request=0,detailRequest=0,online=false;
let autoEnrollment=false, tokenEnrollment=false;
let closed=false,syncing=false,attach=true,importing=false,snapshot='',lastCheck=0,probing=false;
const rank=$('rank'),brand=$('brand'),share=$('shareReport'),fields=$('fields'),consent=$('consent');
const ranks=rankingLabels;
let appliedLink='',linkPending=false;
const currentList=()=>browse(stats,{metric:rank.value,brand:brand.value,query:$('search').value,minimum:$('minimumSample').value});
const status=$('status');
function syncHome(){
 $('homeProfiles').textContent=$('total').textContent;
 $('homePublished').textContent=$('published').textContent;
 $('homeStatus').textContent=status.textContent;
}
function theme(light){
 document.documentElement.classList.toggle('light',light);
 const name=light?'Activar modo oscuro':'Activar modo claro';
 $('theme').setAttribute('aria-label',name);$('theme').title=name;
 $('theme').querySelector('use').setAttribute('href',light?'#moon':'#sun')
}
let pref;
try{pref=localStorage.getItem('tecnored.color')}catch{}
theme(pref==='light');
$('theme').onclick=()=>{
 const light=!document.documentElement.classList.contains('light');
 theme(light);try{localStorage.setItem('tecnored.color',light?'light':'dark')}catch{}
};
function jump(target){
 target.scrollIntoView({block:'start'});target.focus({preventScroll:true})
}
async function api(path,body,code,key,profile){
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),20000);
 try{
  const args={signal:ctrl.signal,redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'};
  if(body)Object.assign(args,{method:'POST',headers:{...relayHeaders(),'Content-Type':'application/json',...(code?{'X-Pilot-Code':code,'X-Report-Key':key,...(profile?{'X-Community-Profile':profile}:{})}:{})},body:JSON.stringify(body)});
  const res=await fetch('/api/'+path,args);
  const data=await res.json();
  if(!res.ok){
   const err=Error(res.status===404&&data.error==='Ruta no disponible.'?'La web necesita el Pack 20 para este intercambio.':data.error||'El servicio no está disponible.');
   err.status=res.status;err.rejected=res.status>=400&&res.status<500;err.server=true;throw err
  }
  return data
 }catch(e){if(e.server)throw e;throw Error('Conexión interrumpida. Vuelve a intentarlo.')}
 finally{clearTimeout(timeout)}
}
const checkApk=downloads($);
let store;
try{store=window.sessionStorage}catch{}
const vault=receiptVault(store);
const cards=new Map();
function route(){
 const fromApp=location.hash.startsWith('#informe=');
 if(fromApp)fragment();
 const h=location.hash.slice(1),link=parsePublicFragment(location.hash);
 if(link&&appliedLink!==location.hash){linkPending=true;attach=false}
 if(!link){appliedLink='';linkPending=false}
 const tab=link?(link.kind==='ficha'?'comunidad':'compare'):({real:'real',borrar:'real',comparar:'compare',compare:'compare',metodo:'guia',privacidad:'guia',labs:'guia',guia:'guia',comunidad:'comunidad'})[h];
 const active=['real','compare','guia','comunidad'].includes(tab)?tab:'inicio';
 for(const key of ['inicio','comunidad','real','compare','guia'])$(key).hidden=key!==active;
 $('primeros').hidden=active!=='inicio';
 for(const a of document.querySelectorAll('nav a')){
  if(a.getAttribute('href')==='#'+(tab||'inicio'))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')
 }
 if(h==='borrar')$('delete').open=true;
 if(['metodo','privacidad','labs'].includes(h))$(h).open=true;
 if(['guia','privacidad','labs','metodo'].includes(h))checkApk();
 if(tab==='compare')drawCompare();
 if(link&&online&&!syncing)applyLink();
 if(lastCheck)watch();
 if(['privacidad','metodo','labs','borrar'].includes(h))jump($(h==='borrar'?'delete':h));
 else if(['difusion','mensajes'].includes(h))jump($(h));
 else if(fromApp&&reports.length)jump($('review'));
 else if(!link&&h!=='main'){
  window.scrollTo(0,0);
  if(h) $('main').focus({preventScroll:true})
 }
}
for(const [k,name] of Object.entries(ranks))rank.add(new Option(name,k));
function render(){
 const k=rank.value,list=currentList();
 $('catalogFilters').hidden=!stats.length;
 $('catalogHeading').textContent=stats.length?'Busca y compara':'Catálogo';
 $('publicSharePanel').hidden=stats.length<2;
 $('exportPublic').disabled=!online||!list.length;
 const c=coverage(stats);$('coverage').textContent=online?'Cobertura: '+Object.entries(c).map(([m,n])=>metrics[m][0]+': '+n).join(' · ')+' modelos con dato publicado.':'Cobertura no disponible.';
 const rows=clear($('rows'));$('more').hidden=list.length<=limit;
 $('state').textContent=list.length?(list.length===1?'1 modelo':list.length+' modelos')+' · '+(k==='name'?'Orden alfabético':k==='tests'?'Perfiles por modelo':'Medianas · '+ranks[k])+(limit<list.length?' · Mostrando '+limit:''):'';
 if(!online){
  blank(rows,'No se han podido leer los datos','Puedes abrir informes y compararlos en privado. Pulsa actualizar para volver a consultar el servidor.','Abrir Mis informes','#real');return
 }
 if(!list.length){
  if(!stats.length)blank(rows,'Aún no hay fichas publicadas','Cuando cinco perfiles aporten la misma medición de un modelo, aparecerá tras la actualización diaria. Mientras tanto puedes comparar tus propias pruebas.','Comparar mis pruebas','#real');
  else{
   blank(rows,'Sin suficientes datos','Prueba con otra búsqueda o elige otro indicador.');
   button(rows.lastElementChild,'Quitar filtros',()=>{rank.value='tests';brand.value='';$('search').value='';$('minimumSample').value='5';render()})
  }
  return
 }
 const axis=scale(list.map(r=>k==='name'?r.tests:r[k]));
 let place=0;
 for(const [i,r] of list.slice(0,limit).entries()){
  if(i===0||k==='name'||r[k]!==list[i-1][k])place=i+1;
  const a=el(rows,'article','','ranking');
  el(a,'span',String(place).padStart(2,'0'),'pos');
  const label=el(a,'div');el(label,'h3',title(r));el(label,'small',r.model+' · '+'≥ '+r.tests+' perfiles');
  const score=el(a,'div','','score');
  const m=k==='name'?'tests':k;
  const note=m==='tests'?'':'n ≥ '+r[m+'_n']+' · mediana redondeada';
  bar(score,'',r[m],m==='tests'?'perfiles':metrics[m][1],axis,0,note);
  const row=el(a,'div','','row');
  button(row,'Ver ficha',()=>detail(r));
  const select=button(row,'Comparar',()=>choose(r),'ghost');
  select.setAttribute('aria-label','Comparar '+title(r))
 }
}
function detail(r){
 ++detailRequest;const a=clear($('detail'));a.hidden=false;
 const top=el(a,'div','','row space');
 el(top,'h3',title(r));button(top,'Cerrar ficha',()=>{detailRequest++;a.hidden=true;if(parsePublicFragment(location.hash)?.kind==='ficha')location.hash='comunidad';jump($('rows'))},'plain');
 el(a,'p',r.brand+' · '+r.model+' · ≥ '+r.tests+' perfiles en 90 días · corte UTC '+snapshot);
 detailCharts(a,r,rank.value);
 const missing=Object.entries(metrics).filter(([k])=>!Number.isFinite(r[k])).map(([,v])=>v[0]);
 if(missing.length)el(a,'p','Sin muestra suficiente: '+missing.join(' · '),'hint');
 el(a,'p','Muestras no verificadas físicamente. No es una certificación de salud ni una ficha de especificaciones del fabricante.','hint');
 const actions=el(a,'div','','row');button(actions,'Añadir al comparador',()=>choose(r),'solid');
 const fragment=publicFragment('ficha',[id(r)],stats);
 if(fragment){const link=el(actions,'a','Enlace a esta ficha','btn ghost');link.href=fragment;}
 if(!$('comunidad').hidden)jump(a)
}
function applyLink(){
 if(!linkPending||!online)return;
 const link=parsePublicFragment(location.hash);if(!link)return;
 linkPending=false;appliedLink=location.hash;
 const rows=link.keys.map(k=>stats.find(r=>id(r)===k));
 if(rows.some(r=>!r)){
  if(link.kind==='ficha'){const a=clear($('detail'));a.hidden=false;el(a,'p','Esta ficha no está disponible en el corte actual. Puede haber dejado de alcanzar la muestra mínima.');jump(a)}
  else{selection=[];drawCompare();$('shareState').textContent='Uno o más modelos del enlace ya no están publicados en el corte actual.';}
  return
 }
 if(link.kind==='ficha')detail(rows[0]);else{selection=link.keys.slice();attach=false;drawCompare();$('shareState').textContent='Comparativa pública abierta · corte UTC '+snapshot;}
}
function choose(r){
 invalidateShare();
 const key=id(r);
 if(!selection.includes(key)){
  let pos=selection.findIndex(k=>!k);
  if(pos<0)pos=selection.length;
  if(pos>=4){$('state').textContent='Ya hay cuatro móviles. Quita uno en el comparador para añadir otro.';jump($('state'));return}
  selection[pos]=key;attach=false
 }
 location.hash='compare'
}
function drawCompare(){
 const opts=new Map(stats.map(r=>[id(r),{...r,identity:id(r),name:title(r)+' · comunidad · '+r.model,short:title(r)+' · comunidad'}]));
 reports.forEach((r,i)=>{
  const name='#'+(i+1)+' '+title(r);
  opts.set('local'+i,{identity:id(r),name:name+' · privado',short:name,raw:r,...localMetrics(r)})
 });
 selection=selection.map(key=>opts.has(key)?key:'');
 compare(opts,selection,(i,value)=>{attach=false;selection[i]=value;drawCompare();if(typeof invalidateShare==='function')invalidateShare()})
}
function match(){
 const i=share.value,r=reports[i];if(!r)return;
 selection=['local'+i,...(stats.some(s=>id(s)===id(r))?[id(r)]:[]),...reports.map((_,j)=>'local'+j).filter(k=>k!=='local'+i)].slice(0,4)
}
$('reset').onclick=()=>{selection=[];attach=false;drawCompare();if(typeof invalidateShare==='function')invalidateShare()};
$('compareMine').onclick=()=>{attach=true;match();drawCompare();if(typeof invalidateShare==='function')invalidateShare()};
async function loadStats(){
 const first=await api('stats?catalog=1');
 if(first.pack!==20||!Array.isArray(first.models)||![first.tests,first.count,first.published].every(Number.isInteger)||first.published>3600||first.models.length!==first.published||new Set(first.models.map(id)).size!==first.models.length)throw Error('Catálogo no válido o versión anterior.');
 return first;
}
function availability(data){
 if(typeof data.submissions!=='boolean')return;
 closed=data.pack!==20||!data.submissions;
 autoEnrollment=data.enrollment===true;tokenEnrollment=data.authorization===true;
 $('enrollmentHint').textContent=autoEnrollment?'Alta automática disponible. No necesitas pedir ningún código.':'Si no tienes autorización guardada, solicita una invitación al responsable.';
 $('closed').hidden=!closed;
 if(closed){consent.checked=false;$('code').value=''}
 $('code').disabled=consent.disabled=closed||pending;
 preview()
}
async function refresh(){
 const n=++request;++detailRequest;$('detail').hidden=true;
 syncing=true;$('refresh').disabled=true;status.textContent='Consultando…';status.dataset.state='';syncHome();
 try{
  const j=await loadStats();if(n!==request)return;
  online=true;availability(j);stats=j.models;snapshot=j.snapshot;lastCheck=Date.now();
  $('total').textContent=fmt(j.tests);$('models').textContent=fmt(new Set(stats.map(r=>r.brand.trim().toUpperCase())).size);$('published').textContent=fmt(j.published);
  const old=brand.value;clear(brand);brand.add(new Option('Todas las marcas',''));
  const brands=new Set(stats.map(r=>r.brand));
  for(const name of brands)brand.add(new Option(name,name));brand.value=brands.has(old)?old:'';
  status.textContent=j.snapshot==='pending'?'Pendiente de publicación diaria':'Corte UTC · '+j.snapshot;
  status.dataset.state='ok'
 }catch{
  if(n!==request)return;
  online=false;stats=[];preview();status.dataset.state='error';status.textContent='Sin conexión';
  for(const k of ['total','models','published'])$(k).textContent='—'
 }finally{if(n===request){syncing=false;$('refresh').disabled=false}}
 if(n===request){syncHome();render();if(attach)match();drawCompare();if(parsePublicFragment(location.hash)){linkPending=true;applyLink()}else invalidateShare()}
}
$('refresh').onclick=refresh;$('more').onclick=()=>{limit+=12;render()};
for(const input of [rank,brand,$('search'),$('minimumSample')])input.oninput=()=>{limit=12;render()};
$('exportPublic').onclick=()=>{
 if(!online)return;const rows=currentList();if(!rows.length)return;
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([publicCSV(rows,snapshot)],{type:'text/csv;charset=utf-8'}));a.download='TecnoRed_publico_'+snapshot+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
};
function invalidateShare(){ $('shareLabel').hidden=true;$('shareUrl').value='';$('shareState').textContent='';if(parsePublicFragment(location.hash)?.kind==='compare'){history.replaceState(null,'','#compare');appliedLink='';linkPending=false} }
$('shareComparison').onclick=()=>{
 const fragment=online?publicFragment('compare',selection.filter(Boolean),stats):null;
 $('shareLabel').hidden=!fragment;$('shareUrl').value=fragment?location.origin+'/'+fragment:'';
 $('shareState').textContent=fragment?'Copia el enlace. Solo contiene los identificadores públicos de los modelos; los valores se consultan en el corte disponible.':'Selecciona de dos a cuatro fichas públicas distintas, sin informes privados.';
 if(fragment)$('shareUrl').focus()
};
function payload(){
 const r=reports[share.value];if(!r)return;
 const x={schema:r.schema,brand:r.brand,model:r.model};
 for(const c of fields.querySelectorAll('input:checked'))if(Object.prototype.hasOwnProperty.call(labels,c.value))x[c.value]=r[c.value];
 if(x.cpu_mops)x.cpu_test=r.cpu_test;
 return x
}
function storedAuthorization(){
 if(!tokenEnrollment)return '';
 try{const t=localStorage.getItem('tecnored.community.authorization')||'';const m=/^tr23([am])\.([0-9]{10})\.[a-f0-9]{64}$/.exec(t);return m&&Number(m[2])>Date.now()/1000+60&&(m[1]==='m'||autoEnrollment)?t:''}catch{return ''}
}
function preview(){
 const x=payload();$('send').disabled=true;
 $('preview').textContent=x?JSON.stringify(x,null,2):'';
 $('selectionHelp').textContent='';
 if(!x)return;
 try{
  validate(x);
  const code=$('code').value.trim();
  if(code&&!/^[ -~]{12,128}$/.test(code))throw Error('Comprueba la invitación. Es distinta del código para recibir un informe.');
  $('send').disabled=!online||closed||pending||importing||!consent.checked||!(code||autoEnrollment||storedAuthorization())
 }
 catch(e){$('selectionHelp').textContent=e.message}
}
function select(){
 invalidateShare();
 clear(fields);consent.checked=false;$('code').value='';$('result').textContent='';
 const r=reports[share.value];$('review').hidden=!r;privateFields(r);
 clear($('local'));clear($('reportMetrics'));clear($('fixed'));
 if(r){
  $('fixed').textContent='Se incluirán '+r.brand+' · '+r.model+', el formato y el protocolo de CPU cuando corresponda. Selecciona las mediciones.';
  readings($('reportMetrics'),localMetrics(r),true);
  const info=Object.entries(extra).filter(([k])=>k in r).map(([k,l])=>l+' '+fmt(r[k]));
  if(r.android)info.unshift('Android '+r.android);
  if(r.plugged!=null)info.push(r.plugged?'En carga':'Desenchufado');
  if(r.screen_drop)info.push('Caída de pantalla '+r.screen_drop+' puntos');
  $('local').textContent=info.join(' · ');
  for(const [k,l] of Object.entries(labels))if(k in r){
   const label=el(fields,'label','','check'),c=el(label,'input');c.type='checkbox';c.checked=true;c.value=k;
   label.append(' '+l+' · '+display(r[k]))
  }
 }
 attach=true;match();drawCompare();preview()
}
function ingest(s){
 if(reports.length>=100)throw Error('Vacía la sesión antes de abrir más informes.');
 let data;try{data=JSON.parse(s.replace(/^\uFEFF/,''))}catch{throw Error('JSON ilegible. Comprueba el archivo.')}
 const r=validateReport(data);reports.push(r);
 share.add(new Option(reports.length+'. '+title(r),String(reports.length-1)));
 share.selectedIndex=reports.length-1;select()
}
share.onchange=select;
fields.onchange=()=>{consent.checked=false;preview()};
consent.onchange=preview;$('code').oninput=preview;
$('forgetAuthorization').onclick=()=>{if(!pending&&confirm('¿Olvidar la autorización guardada? No se borrarán tus aportaciones ni los recibos.')){try{localStorage.removeItem('tecnored.community.authorization')}catch{}preview();$('result').textContent='Autorización olvidada en este navegador.'}};
function lock(){
 $('pair').disabled=$('pairCode').disabled=$('importFile').disabled=$('clearReal').disabled=importing||pending;
 share.disabled=pending;consent.disabled=$('code').disabled=pending||closed;
 for(const c of fields.querySelectorAll('input'))c.disabled=pending;
 preview()
}
$('importFile').onchange=async e=>{
 const files=Array.from(e.target.files);e.target.value='';let count=0;const errors=[];
 if(!files.length||importing||pending)return;
 importing=true;lock();
 try{
  for(const file of files.slice(0,100)){
   try{if(file.size>65536)throw Error('Máximo 64 KiB');ingest(await file.text());count++}
   catch(err){errors.push(file.name+' · '+err.message)}
  }
  if(files.length>100)errors.push('Solo se han leído los primeros 100 archivos.');
  $('importStatus').textContent=(count===1?'Un informe abierto en privado':count+' informes abiertos en privado')+'. '+errors.join(' · ');
  jump(errors.length?$('importStatus'):$('review'))
 }finally{importing=false;lock()}
};
function connectReceiver(request){
 setupReceiver(request,()=>{
  if(pending||importing)return false;
  if(reports.length>=100){$('receiveState').textContent='Vacía la sesión antes de recibir más informes.';return false}
  return true
 },()=>{importing=true;lock()},data=>{ingest(data);clear($('importStatus'))},()=>{
  importing=false;lock();jump($('receiveState'))
 })
}
connectReceiver(api);
setupSender(api,()=>reports[share.value]);
$('clearReal').onclick=()=>{
 if(pending||importing)return;
 if(!canForget())return;
 if($('receipts').children.length&&!confirm('¿Ya has guardado tus recibos? Se quitarán de esta pestaña junto con los informes.'))return;
 clearTickets();resetReceiver();forgetCode();$('relay').open=false;
 reports=[];selection=[];clear(share);clear($('receipts'));clear($('removed'));
 $('pairCode').value=$('receipt').value='';$('publish').open=false;
 select();$('importStatus').textContent='Sesión vaciada.';window.scrollTo(0,0)
};
function fragment(){
 const encoded=location.hash.slice(9);
 history.replaceState(null,'','#real');
 try{
  if(pending||importing)throw Error('Espera a que termine el envío y vuelve a abrir el enlace.');
  if(encoded.length>16000)throw Error('Informe demasiado grande.');
  const raw=decodeURIComponent(encoded).replace(/-/g,'+').replace(/_/g,'/');
  ingest(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(raw),c=>c.charCodeAt(0))));
  $('importStatus').textContent='Informe recibido de la app. Aún no se ha enviado.'
 }catch(e){$('importStatus').textContent='No se pudo abrir el informe. '+e.message}
}
function clearTickets(){
 vault.clear();cards.clear();clear($('receipts'));$('receiptPanel').hidden=true;$('receipt').value=''
}
$('forgetReceipts').onclick=()=>{
 if(!pending&&confirm('¿Has guardado los recibos? Se quitarán de esta pestaña. Las aportaciones seguirán publicadas.'))clearTickets()
};
function receipt(key,uncertain){
 $('receiptPanel').hidden=false;
 const box=el($('receipts'),'article','','panel');
 cards.set(key,box);
 el(box,'h3',uncertain?'Recibo pendiente de confirmación':'Recibo privado');
 el(box,'p','Guárdalo antes de salir. Quien tenga el recibo puede borrar la aportación.');
 el(box,'pre',key);const row=el(box,'div','','row');
 button(row,'Guardar recibo',()=>{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([key],{type:'text/plain'}));
  a.download='TecnoRed_recibo_'+key.slice(0,6)+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 });
 button(row,'Gestionar recibo',()=>{
  $('delete').open=true;$('receipt').value=key;clear($('removed'));jump($('delete'));$('check').focus()
 })
}
for(const [key,uncertain] of vault.entries())receipt(key,uncertain);
$('send').onclick=async()=>{
 const x=payload();let invite=$('code').value.trim();
 if(!x||pending||importing||closed||!consent.checked||!(invite||autoEnrollment||storedAuthorization()))return;
 if(!online){$('result').textContent='Actualiza la conexión antes de aportar.';return;}
 try{validate(x)}catch{preview();return}
 let profile;
 try{
  profile=localStorage.getItem('tecnored.community.profile');
  if(!/^[a-f0-9]{48}$/.test(profile||'')){
   profile=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
   localStorage.setItem('tecnored.community.profile',profile);
   localStorage.removeItem('tecnored.community.authorization');
  }
  if(localStorage.getItem('tecnored.community.profile')!==profile)throw Error();
 }catch{$('result').textContent='El navegador no permite guardar el perfil. Usa la aplicación Android para aportar.';return}
 const key=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
 const saved=vault.set(key,true);
 pending=true;lock();const message=$('result');message.textContent='Enviando…';
 let registered=false,attempted=false;
 try{
  if(tokenEnrollment){
   let auth=invite?'':storedAuthorization();
   if(!auth){
    const grant=await api('enroll',{profile,...(invite?{invitation:invite}:{})});
    if(!/^tr23[am]\.[0-9]{10}\.[a-f0-9]{64}$/.test(grant.authorization||''))throw Error('Autorización no reconocida.');
    localStorage.setItem('tecnored.community.authorization',grant.authorization);
    if(localStorage.getItem('tecnored.community.authorization')!==grant.authorization)throw Error('No se pudo guardar la autorización.');
    auth=grant.authorization;
   }
   invite=auth;
  }
  attempted=true;
  const j=await api('submit',x,invite,key,profile);
  if(j.receipt!==key)throw Error('Recibo no confirmado.');
  registered=true
 }catch(e){
  if(!attempted||e.rejected){vault.forget(key);message.textContent=e.message;if(attempted&&e.status===403)try{localStorage.removeItem('tecnored.community.authorization')}catch{}}
  else{
   try{registered=(await api('receipt',{receipt:key})).registered===true}catch{}
   if(!registered){
    receipt(key,true);message.textContent='No se pudo confirmar. Guarda el recibo y compruébalo antes de volver a enviar.'
   }
  }
 }finally{pending=false;$('code').value='';consent.checked=false;lock()}
 if(registered){
  vault.set(key,false);receipt(key,false);message.textContent='Prueba registrada. Puedes verificarla con tu recibo ahora. Las cifras públicas solo incluyen modelos con cinco perfiles compatibles y se actualizan a diario.';
  $('publish').open=false;attach=true;await refresh()
 }
 if(!saved&&cards.has(key))message.textContent+=' El navegador no guarda esta sesión. Descarga el recibo ahora.';
 jump(message)
};
async function manage(remove){
 const receipt=$('receipt').value.trim(),state=$('removed');
 if(!/^[a-f0-9]{48}$/.test(receipt)){state.textContent='Revisa el recibo de 48 caracteres.';return}
 if(remove&&!confirm('¿Eliminar la prueba de la comunidad? Se conservará tu informe local.'))return;
 $('remove').disabled=$('check').disabled=$('receipt').disabled=true;
 state.textContent='Consultando…';
 try{
  const j=await api(remove?'delete':'receipt',{receipt});
  if(remove){
   vault.forget(receipt);
   const card=cards.get(receipt);
   if(card&&card.remove){card.remove();cards.delete(receipt);$('receiptPanel').hidden=!cards.size}
   state.textContent=j.deleted?'Aportación eliminada.':'No encontrada o caducada.';
   $('receipt').value='';await refresh()
  }else{
   if(j.registered&&cards.has(receipt)){
    vault.set(receipt,false);
    const heading=cards.get(receipt).querySelector('h3');
    if(heading)heading.textContent='Recibo confirmado'
   }
   state.textContent=j.registered?'Aportación registrada.':'No consta ahora. Si acabas de enviarla, espera unos segundos y vuelve a comprobar.'
  }
 }catch(e){state.textContent=e.message}
 finally{$('remove').disabled=$('check').disabled=$('receipt').disabled=false}
}
$('remove').onclick=()=>manage(true);$('check').onclick=()=>manage(false);
// Se comprueba la revisión cuando la página está visible. Solo se recargan los agregados si han cambiado.
async function watch(){
 if(document.hidden||pending||syncing||probing||Date.now()-lastCheck<15000||
   ($('comunidad').hidden&&$('compare').hidden))return;
 lastCheck=Date.now();probing=true;
 try{
  const x=await api('status');availability(x);
  if(!online||snapshot!==x.snapshot){
   if(!$('detail').hidden&&online){
    $('detail').hidden=true;await refresh();
   }else if(!syncing)await refresh()
  }else{
   status.textContent=x.snapshot==='pending'?'Pendiente de publicación diaria':'Corte UTC · '+x.snapshot;status.dataset.state='ok'
  }
 }catch{
  status.textContent=online?'Sin conexión · Datos anteriores':'Sin conexión';
  status.dataset.state='error'
 }finally{syncHome();probing=false}
}
if(typeof window.setInterval==='function'){
 window.setInterval(watch,90000);
 document.addEventListener('visibilitychange',watch);
 window.addEventListener('focus',watch)
}
window.addEventListener('hashchange',route);
window.addEventListener('online',()=>{if(!syncing)refresh()});
window.addEventListener('pageshow',e=>{if(e.persisted&&!syncing)refresh()});
initEffects();route();drawCompare();refresh();if(location.hash!=='#guia')checkApk();
