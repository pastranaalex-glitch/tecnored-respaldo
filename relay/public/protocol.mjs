const allowed=new Set(['schema','brand','model','android','cpu_mops','cpu_test','cpu_multi_mops','gpu_fps','battery_c','ram_gib','plugged','screen_drop']);
export function validate(x){
 if(!x||typeof x!=='object'||Array.isArray(x)||!['tecnored-2','tecnored-3','tecnored-4','tecnored-5'].includes(x.schema)||Object.keys(x).some(k=>!allowed.has(k)))throw Error('Formato o campos no permitidos.');
 const norm=k=>{if(typeof x[k]!=='string'||!/^\p{L}[\p{L}\p{N} ._()+/-]{0,59}$/u.test(x[k].trim())&&!/^\p{N}[\p{L}\p{N} ._()+/-]{0,59}$/u.test(x[k].trim()))throw Error('Marca/modelo no válidos.');return x[k].trim().replace(/ +/g,' ').toUpperCase()};
 const r={brand:norm('brand'),model:norm('model'),android:null,cpu:null,multi:null,gpu:null,temp:null,ram:null,plugged:null};
 if('android'in x){if(typeof x.android!=='string'||!/^\d{1,2}(\.\d{1,3}){0,2}$/.test(x.android))throw Error('Versión Android no válida.');r.android=x.android;}
 for(const [k,d,lo,hi] of [['cpu_mops','cpu',0.01,100000],['cpu_multi_mops','multi',0.01,100000],['gpu_fps','gpu',0.01,100000],['battery_c','temp',-40,100],['ram_gib','ram',0.01,1024]])if(k in x){if(typeof x[k]!=='number'||!Number.isFinite(x[k])||x[k]<lo||x[k]>hi)throw Error('Medición no válida: '+k);r[d]=Math.round(x[k]*100)/100;}
 if(!['tecnored-4','tecnored-5'].includes(x.schema)&&(r.multi!==null||r.gpu!==null))throw Error('Protocolo de prueba no válido.');
 if((r.cpu!==null&&x.cpu_test!=='java-xorshift-40m-v1')||(r.cpu===null&&'cpu_test'in x))throw Error('Protocolo CPU no válido.');
 if('plugged'in x){if(typeof x.plugged!=='boolean')throw Error('Estado de carga no válido.');r.plugged=Number(x.plugged);}
 r.hours=null;
 if(r.multi!==null&&r.cpu!==null&&r.multi>r.cpu*8)throw Error('Relación CPU 4H/1H fuera del margen admitido; repite la prueba.');
 if('screen_drop' in x){
  if(x.schema!=='tecnored-5'||!Number.isInteger(x.screen_drop)||x.screen_drop<5||x.screen_drop>15||r.plugged!==0)throw Error('Sesión de pantalla no válida.');
  r.hours=Math.round(5000/x.screen_drop)/100;
 }
 if(r.hours===null&&r.cpu===null&&r.multi===null&&r.gpu===null&&r.temp===null&&r.ram===null)throw Error('Selecciona al menos una medición.');return r;
}
