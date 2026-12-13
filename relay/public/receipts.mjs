// Solo recibos y estado en esta pestaña. Nunca se guarda una invitación ni un informe.
const slot='tecnored.receipts.v1';
export function receiptVault(storage){
 const saved=new Map();
 try{
  for(const entry of JSON.parse(storage.getItem(slot)||'[]')){
   if(Array.isArray(entry)&&typeof entry[0]==='string'&&/^[a-f0-9]{48}$/.test(entry[0])&&typeof entry[1]==='boolean')
    saved.set(entry[0],entry[1])
  }
 }catch{}
 function persist(){
  try{
   if(!saved.size)storage.removeItem(slot);
   else storage.setItem(slot,JSON.stringify([...saved]));
   return true
  }catch{return false}
 }
 return {
  entries:()=>[...saved],
  set(key,uncertain){saved.set(key,uncertain);return persist()},
  forget(key){saved.delete(key);return persist()},
  clear(){saved.clear();return persist()}
 }
}
