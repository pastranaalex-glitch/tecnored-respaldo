let writes=false;
export function relayHeaders(){
 if(!writes||!document.getElementById('tr29Consent')?.checked)throw Error('Los envíos requieren habilitar y aceptar el acceso alternativo.');
 return {'X-TecnoRed-Relay-Consent':'1'};
}
const $=id=>document.getElementById(id);
async function probe(){
 const state=$('tr29State'),box=$('tr29Consent'),button=$('tr29Check');
 if(!state||button.disabled)return;
 button.disabled=true;state.textContent='Comprobando conexión segura con la comunidad…';
 try{
  const r=await fetch('/api/status',{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(18000)});
  if(!r.ok)throw Error();const status=await r.json();if(status.pack!==20||status.relay!==29||status.online!==true)throw Error();
  writes=status.relayWrites===true;box.disabled=!writes;if(!writes)box.checked=false;
  state.textContent=writes?'Comunidad conectada. Confirma el uso del intermediario antes de enviar.':'Comunidad conectada · modo consulta. Los envíos están desactivados por el administrador.';
 }catch{writes=false;box.checked=false;box.disabled=true;state.textContent='Comunidad sin conexión. Puedes descargar la APK y abrir informes locales.';}
 finally{button.disabled=false;}
}
if(typeof document!=='undefined'&&$('tr29Check')){$('tr29Check').addEventListener('click',()=>{probe();$('refresh')?.click()});probe();}
