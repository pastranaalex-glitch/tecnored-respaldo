// Se conserva la derivación de Pack 7 para que sigan funcionando los códigos en tránsito.
const utf8=new TextEncoder();
const derive=(label,code)=>crypto.subtle.digest('SHA-256',utf8.encode('TecnoRed/7/'+label+'/'+code));
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const readerKey=()=>hex(random(24));
export function normalize(raw){
 const code=raw.replace(/[\s-]/g,'').toUpperCase();
 if(!/^[A-HJ-NP-Z2-9]{20}$/.test(code))throw Error('El código tiene cuatro grupos de cinco caracteres.');
 if(!globalThis.crypto?.subtle)throw Error('Abre TecnoRed en un navegador actualizado con soporte para cifrado.');
 return code
}
async function resolveCode(code){
 const id=hex(await derive('id',code));
 const key=await crypto.subtle.importKey('raw',await derive('key',code),'AES-GCM',false,['encrypt','decrypt']);
 return {id,key}
}
export async function seal(report){
 const raw=normalize(Array.from(random(20),b=>alphabet[b&31]).join(''));
 const {id,key}=await resolveCode(raw),iv=random(12);
 const data=utf8.encode(JSON.stringify(report));
 if(data.length>3044)throw Error('Hay demasiados campos. Reduce la selección.');
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,data);
 const packet=btoa(String.fromCharCode(...iv,...new Uint8Array(encrypted)));
 return {code:raw.match(/.{5}/g).join(' '),id,packet}
}
export async function openPacket(raw,packet){
 const {key}=await resolveCode(normalize(raw));
 try{
  if(typeof packet!=='string'||packet.length>4096)throw Error();
  const bytes=Uint8Array.from(atob(packet),c=>c.charCodeAt(0));
  const msg=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12));
  return new TextDecoder('utf-8',{fatal:true}).decode(msg);
 }catch{throw Error('No se pudo verificar el informe. Crea otro código en el dispositivo de origen.');}
}
export async function retryOnce(operation){
 try{return await operation()}
 catch(e){
  if(e.rejected||e.name==='AbortError'||e.name==='SyntaxError')throw e;
  await new Promise(resolve=>setTimeout(resolve,450));
  return operation()
 }
}
export async function reserve(raw,api,reader){
 const code=normalize(raw);
 const id=hex(await derive('id',code));
 const ticket={id,reader};
 const {packet}=await retryOnce(()=>api('claim',ticket));
 return {ticket,text:await openPacket(code,packet)}
}
export async function acknowledge(ticket,api){
 const ack=await retryOnce(()=>api('ack',ticket));
 if(ack.confirmed!==true)throw Error('El servidor no ha confirmado la recepción.')
}
