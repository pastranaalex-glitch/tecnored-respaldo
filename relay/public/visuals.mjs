import {metrics,extra,scale,fmt} from './reports.mjs';
export const $=id=>document.getElementById(id);
export function el(parent,tag,text='',cls=''){
 const e=document.createElement(tag);e.textContent=text;
 if(cls)e.className=cls;
 parent.append(e);return e
}
export function clear(parent){parent.textContent='';return parent}
export function button(parent,txt,fn,cls=''){
 const b=el(parent,'button',txt,cls);b.onclick=fn;return b
}
export function blank(parent,heading,txt,action,link){
 const b=el(parent,'div','','blank');
 const img=el(b,'img');img.src='/media/chip.webp';img.alt='';
 el(b,'h3',heading);el(b,'p',txt);
 if(link)el(b,'a',action,'inline').href=link
}
const colors=[['var(--accent)','var(--blue)'],['var(--purple)','#8970ff'],['var(--hot)','#ff725a'],['var(--blue)','#617afb']];
function color(e,i){
 e.style.setProperty('--c',colors[i%4][0]);e.style.setProperty('--end',colors[i%4][1])
}
export function bar(parent,label,value,units,axis,index,desc=''){
 const row=el(parent,'div'),head=el(row,'div','','barlabel');
 if(label)el(head,'span',label);
 el(head,'b',fmt(value,units));
 const pos=axis(value);
 if(pos){
  const track=el(row,'div','','track');track.setAttribute('aria-hidden','true');
  const fill=el(track,'div','','ink');
  color(fill,index);fill.style.left=pos.left+'%';fill.style.width=pos.width+'%';
  if(pos.zero>0&&pos.zero<100)el(track,'span','','zero').style.left=pos.zero+'%'
 }
 if(desc)el(row,'small',desc);
 return row
}
const sample=(r,k)=>'n ≥ '+r[k+'_n'];
function extent(r,k,u){
 const a=r[k+'_range'];return Array.isArray(a)?'Rango de '+fmt(a[0])+' a '+fmt(a[1],u):'';
}
export function readings(parent,r,local){
 clear(parent);
 for(const [k,[name,u]] of Object.entries(metrics)){
  if(!Number.isFinite(r[k]))continue;
  const cell=el(parent,'div');el(cell,'small',name);el(cell,'b',fmt(r[k],u));
  if(!local)el(cell,'small',[sample(r,k),extent(r,k,u)].filter(Boolean).join(' · '))
 }
}
export function compare(opts,selection,onChange){
 const controls=clear($('slots')),out=clear($('bars'));
 const chosen=[];
 for(let i=0;opts.size&&i<4;i++){
  const label=el(controls,'label','Móvil '+(i+1));color(label,i);
  const s=el(label,'select');s.setAttribute('aria-label','Móvil '+(i+1));
  s.add(new Option('Elegir móvil',''));
  for(const [key,r] of opts){
   const o=new Option(r.name,key);
   o.disabled=selection.includes(key)&&selection[i]!==key;
   s.add(o)
  }
  s.value=opts.has(selection[i])?selection[i]:'';
  s.onchange=()=>{
   onChange(i,s.value);
   // El gráfico sustituye los selectores. Conserva el foco del teclado.
   const replacement=controls.querySelectorAll('select')[i];
   if(replacement)replacement.focus({preventScroll:true})
  };
  if(s.value)chosen.push({...opts.get(s.value),index:i})
 }
 $('reset').hidden=$('reset').disabled=!chosen.length;
 const filters=clear($('chartGroups'));filters.hidden=true;
 if(!chosen.length){
  blank(out,'Elige un modelo o abre tu informe',opts.size?'Usa los selectores para reunir hasta cuatro móviles.':'Todavía no hay modelos con muestra suficiente. También puedes comparar varias pruebas de tu móvil en privado.','Abrir Mis informes','#real');
  return
 }
 const overview=el(out,'div','','compare-overview');
 for(const r of chosen){
  const tile=el(overview,'div','','compare-tile');color(tile,r.index);
  const pic=el(tile,'img');pic.src='/media/phone.webp';pic.alt='';pic.loading='lazy';
  const words=el(tile,'div');el(words,'small','MÓVIL '+(r.index+1));el(words,'b',r.short);
  el(words,'small',r.raw?'Informe privado':'Mediana comunitaria');
 }
 const grid=el(out,'div','','chartgrid');
 const charts=[];
 const groupName=k=>['temp','hours','end_c','battery_percent','battery_used_uah','battery_drop_pct','energy_mwh'].includes(k)?'Batería':
  ['ram','copy_mbs','write_mbs','read_mbs'].includes(k)?'Memoria y disco':'Rendimiento';
 function plot(k,name,unit,localOnly){
  const group=localOnly?chosen.filter(r=>r.raw):chosen;
  const nums=group.map(r=>localOnly?r.raw[k]:r[k]);
  if(!nums.some(Number.isFinite))return;
  const a=el(grid,'section','','chart');
  charts.push({node:a,category:groupName(k)});
  el(a,'h4',name);
  if(localOnly)el(a,'small','Solo en informes privados','hint');
  if(!localOnly&&['cpu','multi','gpu'].includes(k)){
   for(const median of group.filter(r=>!r.raw&&Number.isFinite(r[k])&&r[k]>0)){
    const peers=group.filter(r=>r.raw&&r.identity===median.identity&&Number.isFinite(r[k]));
    for(const result of peers){
     const delta=100*(result[k]/median[k]-1);
     el(a,'small',result.short+' · '+(delta>0?'+':'')+fmt(delta,'%')+' frente a la mediana de su modelo.','hint')
    }
   }
  }
  if(k==='hours')el(a,'small','Proyección de pantalla con la misma carga de trabajo.','hint');
  if(k==='temp')el(a,'small','Temperatura de la batería al tomar la lectura.','hint');
  const axis=scale(nums);
  group.forEach((r,j)=>{
   const desc=r.raw?'Informe privado':Number.isFinite(r[k])?['Mediana',sample(r,k),extent(r,k,unit)].filter(Boolean).join(' · '):'Muestra insuficiente';
   bar(a,r.short,nums[j],unit,axis,r.index,desc).className='measure'
  });
 }
 for(const [k,[name,unit]] of Object.entries(metrics))plot(k,name,unit,false);
 for(const [k,label] of Object.entries(extra))plot(k,label,'',true);
 // Cambiar de grupo solo oculta gráficos completos. Conserva los ejes y los valores.
 const categories=[...new Set(charts.map(row=>row.category))];
 const keys=['Todos',...categories];
 const available=categories.length>=2;
 if(available){
  filters.hidden=false;
  const tabs=keys.map(label=>button(filters,label,()=>show(label),'groupButton'));
  function show(label){
   filters.dataset.active=label;
   tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(keys[i]===label)));
   for(const {node,category} of charts)node.hidden=label!=='Todos'&&label!==category
  }
  show(keys.includes(filters.dataset.active)?filters.dataset.active:'Todos')
 }else filters.dataset.active='Todos';
 if(!grid.children.length)el(out,'p','Aún no hay cinco perfiles con medidas de un mismo indicador. Puedes comparar informes privados.');
 if(chosen.some(x=>x.raw)){
  const note=el(out,'details');el(note,'summary','Contexto de los informes privados');
  for(const {raw,short} of chosen.filter(x=>x.raw)){
   const labels=[];
   if(raw.android)labels.push('Android '+raw.android);
   if(raw.plugged!=null)labels.push(raw.plugged?'En carga':'Desenchufado');
   if(raw.screen_drop)labels.push(fmt(raw.screen_drop,'puntos en 30 min'));
   el(note,'p',short+' · '+(labels.join(' · ')||'Sin datos de contexto'))
  }
 }
}
function series(parent,items,k,version){
 const box=el(parent,'div','','chart');
 el(box,'h4',version?'Por versión de Android':'Evolución mensual');
 const a=items.filter(x=>Number.isFinite(x[k]));
 if(a.length<2){el(box,'p','Se necesitan muestras suficientes; los desgloses no se publican en el Pack 20.');return}
 const [name,u]=metrics[k],ys=a.map(x=>x[k]);
 const bottom=Math.min(0,...ys),top=Math.max(0,...ys),span=top-bottom||1;
 const point=i=>[40+340*i/(a.length-1),149-122*(ys[i]-bottom)/span];
 const svg=(root,tag,attrs,txt='')=>{
  const v=document.createElementNS('http://www.w3.org/2000/svg',tag);
  Object.entries(attrs).forEach(([key,value])=>v.setAttribute(key,value));
  v.textContent=txt;root.append(v);return v
 };
 const graph=svg(box,'svg',{viewBox:'0 0 420 184','class':'graph',role:'img','aria-label':name+'. '+a.map(t=>t.label+' · '+fmt(t[k],u)+' · '+sample(t,k)).join('. ')});
 for(let j=0;j<=4;j++)svg(graph,'path',{d:'M24 '+(27+j*30.5)+'H397',stroke:'var(--grid)','stroke-dasharray':'3 4'});
 const coords=a.map((r,i)=>point(i).join(',')).join(' ');
 if(!version){
  const zero=149+122*bottom/span;
  svg(graph,'polygon',{points:'40,'+zero+' '+coords+' 380,'+zero,fill:'var(--accent)',opacity:'.08'});
  svg(graph,'polyline',{points:coords,fill:'none',stroke:'var(--accent)','stroke-width':3});
 }
 const buttons=el(box,'div','','series'),key=el(box,'p','','plotkey');
 key.setAttribute('aria-live','polite');
 const marks=[],choices=[];
 const select=i=>{
  const x=a[i];
  key.textContent=(version?'Android ':'')+x.label+' · '+fmt(x[k],u)+' · '+sample(x,k)+' · '+extent(x,k,u);
  choices.forEach((b,j)=>{
   b.setAttribute('aria-pressed',String(i===j));marks[j].setAttribute('fill',j===i?'var(--accent)':'var(--purple)');
   marks[j].setAttribute('r',i===j?7:4.5)
  })
 };
 a.forEach((r,i)=>{
  const [x,y]=point(i);
  if(version){
   const y0=149+122*bottom/span;
   const width=Math.min(43,240/a.length);
   svg(graph,'rect',{x:x-width/2,y:Math.min(y,y0),width,height:Math.abs(y-y0),rx:4,fill:'var(--purple)',opacity:'.32'})
  }
  const dot=svg(graph,'circle',{cx:x,cy:y,r:5,stroke:'var(--field)','stroke-width':2});marks.push(dot);
  svg(dot,'title',{},r.label+' · '+fmt(r[k],u)+' · '+sample(r,k));
  if(a.length<=5||!i||i===a.length-1){
   svg(graph,'text',{x,y:y-12,fill:'var(--ink)','text-anchor':'middle','font-size':13},fmt(r[k]));
   svg(graph,'text',{x,y:175,fill:'var(--dim)','text-anchor':'middle','font-size':12},r.label);
  }
  const pick=()=>select(i);
  const hit=svg(graph,'circle',{cx:x,cy:y,r:Math.min(18,158/a.length),fill:'transparent',cursor:'pointer'});
  hit.onclick=pick;hit.onmouseenter=pick;
  choices.push(button(buttons,r.label,pick))
 });
 select(a.length-1);
 if(version&&['cpu','multi','gpu'].includes(k)){
  const [before,after]=a.slice(-2);
  if(after[k]<before[k])el(box,'p','La mediana en Android '+after.label+' es un '+fmt(100*(1-after[k]/before[k]),'%')+' inferior a la de Android '+before.label+'. Las muestras pueden ser distintas. Por sí sola esta diferencia no demuestra un problema de actualización.','hint')
 }
}
export function detailCharts(parent,x,preferred){
 const card=el(parent,'div','','readings');readings(card,x,false);
 el(parent,'p','Medianas aproximadas y tamaños mínimos de muestra. Las series por mes y versión no se publican en esta edición para proteger los datos individuales.','hint');
}
