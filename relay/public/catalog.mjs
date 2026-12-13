import {id,title,metrics} from './reports.mjs';
export const rankingLabels={tests:'Más perfiles',name:'Nombre (A–Z)',cpu:'CPU · un hilo',multi:'CPU · cuatro hilos',gpu:'Rendimiento gráfico',hours:'Pantalla proyectada',ram:'RAM visible'};
const normalized=s=>s.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
export function browse(models,{metric='tests',brand='',query='',minimum=5}={}){
 if(!Object.prototype.hasOwnProperty.call(rankingLabels,metric))metric='tests';
 const words=normalized(String(query).trim()).split(/\s+/),n=[5,10,20,50].includes(Number(minimum))?Number(minimum):5;
 return models.filter(r=>(!brand||r.brand===brand)&&r.tests>=n&&
  (metric==='name'||metric==='tests'||Number.isFinite(r[metric])&&r[metric+'_n']>=n)&&
  words.every(w=>normalized(title(r)+' '+r.brand+' '+r.model).includes(w)))
 .sort((a,b)=>(metric==='name'?0:b[metric]-a[metric])||title(a).localeCompare(title(b),'es')||id(a).localeCompare(id(b)));
}
export function coverage(models){return Object.fromEntries(Object.keys(metrics).map(k=>[k,models.filter(r=>Number.isFinite(r[k])&&r[k+'_n']>=5).length]))}
// URL fragments contain ONLY the brand/model IDs of already published models, never a private report.
export function publicFragment(kind,keys,models){
 if(!['ficha','compare'].includes(kind)||!Array.isArray(keys)||keys.length<(kind==='ficha'?1:2)||keys.length>(kind==='ficha'?1:4)||new Set(keys).size!==keys.length)return null;
 const known=new Set(models.map(id));if(keys.some(k=>!known.has(k)))return null;
 return '#'+kind+'='+encodeURIComponent(JSON.stringify(keys));
}
export function parsePublicFragment(hash){
 const m=/^#(ficha|compare)=(.{1,6000})$/.exec(hash);if(!m)return null;
 try{
  const keys=JSON.parse(decodeURIComponent(m[2]));
  if(!Array.isArray(keys)||keys.length<(m[1]==='ficha'?1:2)||keys.length>(m[1]==='ficha'?1:4)||new Set(keys).size!==keys.length)return null;
  for(const k of keys){if(typeof k!=='string'||k.length>430)return null;const p=JSON.parse(k);if(!Array.isArray(p)||p.length!==2||p.some(x=>typeof x!=='string'||!x.trim()||x.length>100)||id({brand:p[0],model:p[1]})!==k)return null}
  return {kind:m[1],keys};
 }catch{return null}
}
// CSV export uses ONLY the frozen public aggregate. Neutralize formula-like model names.
const cell=v=>{if(v==null)return '';let s=String(v);if(typeof v==='string'&&/^[\s\uFEFF]*[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
export function publicCSV(rows,snapshot){
 const keys=Object.keys(metrics);
 const header=['corte_utc','marca','modelo','nombre','perfiles_min',...keys.flatMap(k=>[metrics[k][0]+' ('+metrics[k][1]+')',k+'_perfiles_min'])];
 return '\uFEFF'+[header,...rows.map(r=>[snapshot,r.brand,r.model,title(r),r.tests,...keys.flatMap(k=>Number.isFinite(r[k])&&r[k+'_n']>=5?[r[k],r[k+'_n']]:['',''])])].map(row=>row.map(cell).join(';')).join('\r\n')+'\r\n';
}
