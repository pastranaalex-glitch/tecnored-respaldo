const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
function validateReport(x){if(!x||typeof x!=='object'||Array.isArray(x)||!['tecnored-2','tecnored-3','tecnored-4','tecnored-5'].includes(x.schema))throw Error('Formato TecnoRed no válido');const r={schema:x.schema};for(const k of ['brand','model']){if(typeof x[k]!=='string'||!x[k].trim()||x[k].length>100||/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(x[k]))throw Error('Marca/modelo no válidos');r[k]=x[k].trim()}if(typeof x.android==='string'&&x.android.length<=30)r.android=x.android;const ranges={energy_mwh:[0,100000],screen_drop:[5,15],copy_mbs:[0,1e7],write_mbs:[0,1e7],read_mbs:[0,1e7],change_pct:[-100,1e6],end_c:[-40,100],cores:[1,256],ram_gib:[0.01,1024],battery_percent:[0,100],battery_c:[-40,100],cpu_mops:[0.01,100000],cpu_multi_mops:[0.01,100000],gpu_fps:[0.01,100000],battery_drop_pct:[0,100],battery_used_uah:[0,10000000]};for(const [k,[min,max]] of Object.entries(ranges)){if(own(x,k)){if(typeof x[k]!=='number'||!Number.isFinite(x[k])||x[k]<min||x[k]>max)throw Error('Medición no válida: '+k);r[k]=x[k]}}if(own(r,'cpu_mops')){if(x.cpu_test!=='java-xorshift-40m-v1')throw Error('Protocolo CPU desconocido');r.cpu_test=x.cpu_test}if(typeof x.plugged==='boolean')r.plugged=x.plugged;
 if(r.screen_drop&&(!Number.isInteger(r.screen_drop)||r.schema!=='tecnored-5'||r.plugged===true))throw Error('Sesión de pantalla no válida.');
 if((r.gpu_fps||r.cpu_multi_mops)&&!['tecnored-4','tecnored-5'].includes(r.schema))throw Error('Protocolo de prueba incompatible.');
 if(!Object.keys(ranges).some(k=>own(r,k)))throw Error('Selecciona alguna medición en la app.');
 return r}



const names={'SM-S921B':'Samsung Galaxy S24','SM-S931B':'Samsung Galaxy S25','2510EPC8BG':'POCO M8 Pro 5G'};
const title=r=>(own(names,r.model.toUpperCase().replace(/\/DS$/,''))?names[r.model.toUpperCase().replace(/\/DS$/,'')]:null)||(r.model.toUpperCase().startsWith(r.brand.toUpperCase()+' ')?r.model:r.brand+' '+r.model);
const id=r=>JSON.stringify([r.brand,r.model].map(s=>s.trim().replace(/ +/g,' ').toUpperCase()));
const metrics={cpu:['CPU · un hilo','M iter/s','cpu_mops'],multi:['CPU · cuatro hilos','M iter/s','cpu_multi_mops'],gpu:['GPU · GLES2','cuadros/s','gpu_fps'],temp:['Temperatura de batería','°C','battery_c'],hours:['Pantalla · proyección','h','screen_drop'],ram:['RAM visible','GiB','ram_gib']};
const labels={android:'Android',ram_gib:'RAM (GiB)',plugged:'Conectado',screen_drop:'Caída en 30 min (puntos)',cpu_mops:'CPU 1H (M iter/s)',cpu_multi_mops:'CPU 4H (M iter/s)',gpu_fps:'GPU (cuadros/s)',battery_c:'Batería (°C)'};
const extra={energy_mwh:'Energía (mWh)',battery_percent:'Carga (%)',cores:'Hilos disponibles',battery_drop_pct:'Caída en 3 min (puntos)',battery_used_uah:'Carga usada (µAh)',copy_mbs:'Copia (MiB/s)',write_mbs:'Escritura (MiB/s)',read_mbs:'Lectura en caché (MiB/s)',change_pct:'Variación CPU (%)',end_c:'Temperatura final (°C)'};
const display=v=>typeof v==='boolean'?(v?'Sí':'No'):v;

export {validateReport,title,id,metrics,labels,extra,display};
const num=new Intl.NumberFormat('es-ES',{maximumFractionDigits:2});
export const fmt=(v,u='')=>Number.isFinite(v)?num.format(v)+(u?' '+u:''):'—';
export function localMetrics(r){
 const x={};
 for(const [key,[,,field]] of Object.entries(metrics))
  x[key]=key==='hours'?(r.screen_drop&&r.plugged===false?Math.round(5000/r.screen_drop)/100:null):r[field];
 return x
}
export function scale(numbers){
 const values=numbers.filter(Number.isFinite);
 const min=Math.min(0,...values),max=Math.max(0,...values),span=max-min||1;
 const zero=-min/span*100;
 return v=>Number.isFinite(v)?{left:v>=0?zero:(v-min)/span*100,width:Math.abs(v)/span*100,zero}:null;
}
