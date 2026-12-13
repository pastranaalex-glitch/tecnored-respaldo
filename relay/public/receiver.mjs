import {readerKey,normalize,reserve,acknowledge} from './bridge.mjs';
import {$} from './visuals.mjs';

// La reserva solo vive en esta pestaña. Reintentar una respuesta perdida conserva el mismo receptor.
let reservation=null,unconfirmed=null,finishing=false;

export function resetReceiver(){
 reservation=null;unconfirmed=null;
 $('pairCode').value='';$('retryAck').hidden=true;$('receiveState').textContent=''
}
export function setupReceiver(api,available,start,accept,end){
 const field=$('pairCode'),state=$('receiveState');
 const ackButton=$('retryAck');
 async function finish(){
  if(!unconfirmed||finishing)return;
  const ticket=unconfirmed;
  finishing=true;ackButton.disabled=true;
  try{
   await acknowledge(ticket,api);
   if(unconfirmed===ticket){
    state.textContent='Informe recibido y confirmado. Se mantiene en privado.';
    unconfirmed=null;ackButton.hidden=true
   }
  }catch{
   if(unconfirmed===ticket){
    ackButton.hidden=false;
    state.textContent='Tu informe ya está abierto. Falta confirmar la recepción con el servidor. Puedes reintentarlo sin descargarlo otra vez.'
   }
  }finally{finishing=false;ackButton.disabled=false}
 }
 ackButton.onclick=finish;
 $('pair').onclick=async()=>{
  if(!available()||finishing)return;
  if(unconfirmed){
   if(!confirm('El informe anterior está abierto, pero quedó sin confirmar. ¿Quieres recibir otro?'))return;
   unconfirmed=null;ackButton.hidden=true
  }
  start();
  try{
   const code=normalize(field.value);
   if(!reservation||reservation.code!==code||Date.now()>=reservation.until){
    reservation={code,reader:readerKey(),until:Date.now()+300000}
   }
   state.textContent='Conectando y verificando el código…';
   const {ticket,text}=await reserve(code,api,reservation.reader);
   accept(text);
   unconfirmed=ticket;reservation=null;field.value='';
   state.textContent='Informe abierto. Confirmando entrega…';
   await finish()
  }catch(e){
   if(reservation&&Date.now()>=reservation.until)reservation=null;
   state.textContent=e.message+(e.rejected||!reservation?'':' Reintenta en esta misma pestaña con el mismo código.');
   state.scrollIntoView({block:'nearest'})
  }finally{end()}
 };
 field.onkeydown=e=>{
  if(e.key==='Enter'&&!e.repeat&&!e.isComposing&&!$('pair').disabled){
   e.preventDefault();$('pair').click()
  }
 };
 field.oninput=e=>{
  const input=e.target;if(input.selectionStart!==input.value.length)return;
  const code=input.value.toUpperCase().replace(/[\s-]/g,'');
  if(code.length<=20)input.value=(code.match(/.{1,5}/g)||[]).join(' ')
 };
}
