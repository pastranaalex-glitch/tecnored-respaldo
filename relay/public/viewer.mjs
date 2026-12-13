// Adaptador del visor local. No incluye ninguna vía de subida ni envía el código.
export async function viewerApi(path,{id,reader}){
 if(!['claim','ack'].includes(path))throw Error('Operación no disponible en el visor.');
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12500);
 try{
  const res=await fetch('https://tecnored-piloto.pastranaalex.workers.dev/api/'+path,{
   method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',
   signal:ctrl.signal,referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json','X-TecnoRed-Client':'Viewer-8'},
   body:JSON.stringify({id,reader})
  });
  const result=await res.json();
  if(!res.ok){
   const err=Error(result.error||'El servicio no está disponible.');
   err.rejected=res.status>=400&&res.status<500;err.server=true;throw err
  }
  return result
 }catch(e){
  if(e.server)throw e;
  throw Error('Comprueba Internet y que TecnoRed esté actualizado al Pack 8. Si el navegador bloquea la conexión, abre la web y usa un código nuevo.')
 }finally{clearTimeout(timer)}
}
