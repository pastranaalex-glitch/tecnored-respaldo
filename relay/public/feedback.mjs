import {relayHeaders} from './mirror.mjs';
const site='https://pastranaalex-glitch.github.io/tecnored-respaldo/';
const $=id=>document.getElementById(id);
const shareMessage='Descubre TecnoRed: diagnóstico gratuito para Android.';
const form=$('trFeedback'),output=$('trFeedbackStatus'),send=$('trFeedbackSend');
const randomKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
let pending=null, busy=false;
send.disabled=false;
$('trShareCopy').onclick=async()=>{try{await navigator.clipboard.writeText(site);$('trShareStatus').textContent='Enlace copiado.'}catch{$('trShareUrl').focus();$('trShareUrl').select();$('trShareStatus').textContent='Copia el enlace seleccionado.'}};
$('trShareNative').hidden=typeof navigator.share!=='function';
$('trShareNative').onclick=async()=>{try{await navigator.share({title:'TecnoRed',text:shareMessage,url:site})}catch(e){if(e.name!=='AbortError')$('trShareStatus').textContent='Utiliza Copiar enlace.'}};
form.addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!form.reportValidity())return;
 const data={category:$('trCategory').value,alias:$('trAlias').value.trim(),email:$('trEmail').value.trim(),message:$('trMessage').value.trim(),consent:$('trConsent').checked};
 const fingerprint=JSON.stringify(data);if(!pending||pending.fingerprint!==fingerprint)pending={fingerprint,key:randomKey()};
 busy=true;send.disabled=true;output.textContent='Enviando…';
 try{
  const res=await fetch('/api/feedback',{method:'POST',credentials:'omit',cache:'no-store',headers:{...relayHeaders(),'Content-Type':'application/json'},body:JSON.stringify({...data,key:pending.key}),signal:AbortSignal.timeout(20000)});
  if(res.ok&&(await res.json()).received===true){output.textContent='Mensaje recibido. Gracias por ayudarnos a mejorar TecnoRed.';form.reset();pending=null;}
  else output.textContent=res.status===429?'Demasiados intentos. Espera unos minutos.':res.status===400?'Revisa el mensaje, los campos y el consentimiento.':'No se ha podido confirmar el envío. Reintenta sin modificar el mensaje.';
 }catch{output.textContent='No se ha podido confirmar el envío. Reintenta sin modificar el mensaje.'}
 finally{busy=false;send.disabled=false}
});
