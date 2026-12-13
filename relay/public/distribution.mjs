const packageName='es.tecnored.publica';
const binary='/descargas/tecnored.apk';
const opts={cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'};
export function verifiedMetadata(meta){
 if(!meta||meta.package!==packageName||meta.version!=='0.25'||meta.code!==25||meta.debug!==false||
   !Number.isInteger(meta.size)||meta.size<2||meta.size>25*1024*1024||
   ![meta.sha256,meta.certificate].every(s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s))||
   typeof meta.contact?.name!=='string'||!meta.contact.name.trim()||!/^[-a-z0-9._+]+@(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(meta.contact.email))
  throw Error('Ficha de descarga no válida.');
 return meta
}
export async function verifyBytes(data,meta){
 verifiedMetadata(meta);
 const sig=new Uint8Array(data);
 if(data.byteLength!==meta.size||sig[0]!==80||sig[1]!==75)throw Error('Paquete incompleto.');
 const digest=await crypto.subtle.digest('SHA-256',data);
 const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
 if(hash!==meta.sha256)throw Error('La huella del archivo no coincide.');
 return true
}
// Bound the decoded response as it arrives, even if Content-Length is absent or false.
export async function readApk(response,meta){
 verifiedMetadata(meta);
 const length=response.headers.get('content-length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)!==meta.size))throw Error('Tamaño de descarga incorrecto.');
 const reader=response.body?.getReader();
 if(!reader)throw Error('Descarga vacía.');
 const out=new Uint8Array(meta.size);let used=0;
 try{
  while(true){const {value,done}=await reader.read();if(done)break;
   if(!(value instanceof Uint8Array)||value.length>out.length-used)throw Error('Descarga supera el tamaño anunciado.');
   out.set(value,used);used+=value.length;
  }
  if(used!==out.length)throw Error('Descarga incompleta.');
  await verifyBytes(out.buffer,meta);return out.buffer;
 }catch(e){try{await reader.cancel()}catch{}throw e}
 finally{reader.releaseLock()}
}
function isApk(r){
 return r.ok&&/^application\/(vnd.android.package-archive|octet-stream|zip)\b/i.test(r.headers.get('content-type')||'')
}
export function downloads($){
 const a=$('apk'),state=$('available'),name=$('installLabel'),card=$('releaseInfo');
 let busy=false;
 const retry=$('retryDownload');
 const home=$('homeDownload');
 const homeLabel=t=>{if(home)home.textContent=t};
 retry.onclick=check;
 a.hidden=true;
 async function check(){
  if(busy)return;
  busy=true;retry.hidden=true;a.hidden=true;card.hidden=true;
  state.textContent='Comprobando descarga…';homeLabel('Comprobando disponibilidad de la aplicación…');
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
  try{
   const r=await fetch('/descargas/version.json',{...opts,signal:ctrl.signal});
   if(!r.ok)throw Error();
   const meta=verifiedMetadata(await r.json());
   $('responsable').textContent=meta.contact.name;
   const mail=$('contacto');
   mail.href='mailto:'+meta.contact.email;mail.textContent=meta.contact.email;
   const hd=await fetch(binary,{...opts,method:'HEAD',signal:ctrl.signal});
   const size=hd.headers.get('content-length');
   if(!isApk(hd)||size&&Number(size)!==meta.size||!globalThis.crypto?.subtle)throw Error();
   const label='Versión '+meta.version+' · '+(meta.size/1048576).toFixed(2).replace('.',',')+' MiB · Android 8+';
   state.textContent=label;homeLabel(label+' · gratuita');
   $('apkHash').textContent=meta.sha256;$('signHash').textContent=meta.certificate;
   card.hidden=false;a.hidden=false;name.textContent='Descargar app';
   a.onclick=async event=>{
    event.preventDefault();
    if(busy)return;
    busy=true;a.setAttribute('aria-disabled','true');state.textContent='Descargando y comprobando la huella…';
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),60000);
    try{
     const r=await fetch(binary,{...opts,signal:ctrl.signal});
     if(!isApk(r))throw Error();
     const data=await readApk(r,meta);
     const save=document.createElement('a');
     save.href=URL.createObjectURL(new Blob([data],{type:'application/vnd.android.package-archive'}));
     save.download='TecnoRed_'+meta.version+'.apk';document.body.append(save);save.click();save.remove();
     setTimeout(()=>URL.revokeObjectURL(save.href),60000);
     state.textContent='Huella verificada. Busca la APK en las descargas del navegador.'
    }catch{a.hidden=true;retry.hidden=false;state.textContent='No se pudo verificar el archivo. Comprueba la descarga de nuevo.';homeLabel('Descarga aún no verificada. Consulta el estado en la guía.');}
    finally{clearTimeout(timer);busy=false;a.removeAttribute('aria-disabled')}
   }
  }catch{
   retry.hidden=false;a.hidden=true;card.hidden=true;name.textContent='App Android';
   state.textContent='Descarga sin verificar. Puedes usar el comparador y volver a intentarlo más tarde.'
  }finally{clearTimeout(timer);busy=false}
 }
 return check
}
