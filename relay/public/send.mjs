import {seal,retryOnce} from './bridge.mjs';
import {labels,extra,display,validateReport,title} from './reports.mjs';
import {$,el,clear} from './visuals.mjs';

// El informe en curso está separado tanto del formulario de publicación como de otros análisis.
let active=null,working=false,ticker=null;
const notes={waiting:'Esperando al receptor',claimed:'Reservado por el receptor',confirmed:'Recepción confirmada',unavailable:'Ya no está disponible',cancelled:'Código cancelado'};
export function canForget(){
 if(working){$('transferState').textContent='Espera a que termine la operación en curso.';return false}
 if(active&&['waiting','claimed'].includes(active.state)){
  return confirm('Hay un código vigente. Al vaciar la sesión se perderá el seguimiento y el código seguirá activo hasta que caduque. Si quieres anular un envío pendiente, cancélalo antes. ¿Vaciar de todos modos?')
 }
 return true
}
export function forgetCode(){
 clearInterval(ticker);active=null;
 $('transferCode').textContent=$('transferState').textContent=$('remaining').textContent='';
 $('generated').hidden=true;$('newCode').disabled=false
}
export function privateFields(r){
 const root=clear($('privateFields'));
 $('privateName').textContent=r?'Se incluirán la marca y el modelo de '+title(r)+'. Elige qué mediciones incluir.':'';
 if(!r)return;
 for(const [k,l] of Object.entries({...labels,...extra}))if(k in r){
  const label=el(root,'label','','check'),c=el(label,'input');
  c.type='checkbox';c.checked=true;c.disabled=working||!!(active&&['waiting','claimed'].includes(active.state));c.value=k;label.append(' '+l+' · '+display(r[k]))
 }
}
export function setupSender(api,selected){
 const result=$('transferState'),duration=$('remaining'),code=$('transferCode');
 const ownReport=()=>{
  const x=selected();
  if(!x)throw Error('Abre un informe.');
  const report={schema:x.schema,brand:x.brand,model:x.model};
  for(const c of $('privateFields').querySelectorAll('input:checked'))report[c.value]=x[c.value];
  if(report.cpu_mops)report.cpu_test=x.cpu_test;
  if(report.screen_drop&&report.plugged!==false)throw Error('Para enviar la proyección, incluye el estado de conexión a corriente.');
  return validateReport(report)
 };
 function paint(){
  const running=active&&['waiting','claimed'].includes(active.state);
  $('generated').hidden=!active;
  $('newCode').disabled=working||!!running;
  $('delivery').hidden=!running;
  $('cancelCode').hidden=!running||active.state!=='waiting';
  $('delivery').disabled=$('cancelCode').disabled=working;
  code.textContent=running?active.code:'';
  if(active&&!running)active.code='';
  for(const field of $('privateFields').querySelectorAll('input'))field.disabled=working||!!running;
  if(active)result.textContent=notes[active.state]+' · '+active.name;
  if(!running){clearInterval(ticker);duration.textContent=''}
 }
 function tick(){
  if(!active)return;
  const left=Math.max(0,Math.ceil((active.until-Date.now())/1000));
  duration.textContent='Tiempo restante '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  if(!left){active.state='unavailable';paint()}
 }
 $('newCode').onclick=async()=>{
  if(working||$('newCode').disabled)return;
  working=true;forgetCode();paint();result.textContent='Cifrando…';
  let error;
  try{
   const r=ownReport(),data=await seal(r);
   const started=Date.now();
   const ack=await retryOnce(()=>api('transfer',{id:data.id,packet:data.packet}));
   if(!(ack.ttl>0&&ack.ttl<=300))throw Error('Respuesta inesperada.');
   active={id:data.id,code:data.code,state:'waiting',name:title(r),until:started+ack.ttl*1000};
   ticker=setInterval(tick,1000);tick()
  }catch(e){error=e.message}
  finally{working=false;paint();if(error)result.textContent=error}
 };
 async function operation(cancel){
  if(!active||working)return;
  const current=active;
  working=true;paint();
  let error;
  try{
   let x;
   if(cancel){
    try{x=await api('cancel',{id:current.id})}
    catch(e){x=await api('delivery',{id:current.id});if(x.state==='waiting')throw e}
   }else x=await retryOnce(()=>api('delivery',{id:current.id}));
   if(current.until<=Date.now())current.state='unavailable';
   else if(cancel&&x.cancelled)current.state='cancelled';
   else if(Object.prototype.hasOwnProperty.call(notes,x.state))current.state=x.state;
   else throw Error('Estado no reconocido.')
  }catch(e){error=e.message}
  finally{working=false;paint();if(error)result.textContent=error}
 }
 $('delivery').onclick=()=>operation(false);
 $('cancelCode').onclick=()=>operation(true)
}
