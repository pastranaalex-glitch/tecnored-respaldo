// Cada lado usa el mismo cristal que la app. Sin lecturas de sensores.
export function phoneControl(node){
 if(!node||typeof node.addEventListener!=='function')return;
 const initial=-28;
 let turn=0,active=null,skipClick=false,timer;
 const setAngle=v=>node.style.setProperty('--yaw',v+'deg');
 function settle(next){
  clearTimeout(timer);
  turn=next;
  node.classList.add('settle');
  setAngle(initial+turn*180);
  node.setAttribute('aria-label','Girar el móvil 3D para ver la parte '+(turn%2?'delantera':'trasera'));
  timer=setTimeout(()=>node.classList.remove('settle'),730)
 }
 node.addEventListener('pointerdown',e=>{
  if(active||!e.isPrimary||e.button!==0)return;
  skipClick=false;
  active={id:e.pointerId,x:e.clientX,y:e.clientY,angle:0,drag:false};
  node.setPointerCapture?.(e.pointerId)
 });
 node.addEventListener('pointermove',e=>{
  if(!active||active.id!==e.pointerId)return;
  const x=e.clientX-active.x,y=e.clientY-active.y;
  if(!active.drag&&(Math.abs(x)<6||Math.abs(x)<=Math.abs(y)))return;
  active.drag=true;
  active.angle=Math.max(-270,Math.min(270,x*220/Math.max(1,node.clientWidth)));
  node.classList.remove('settle');
  setAngle(initial+turn*180+active.angle)
 });
 function release(e){
  if(!active||active.id!==e.pointerId)return;
  if(active.drag){
   const delta=e.type==='pointerup'?active.angle:0;
   skipClick=true;
   settle(turn+(Math.abs(delta)>51?Math.sign(delta):0))
  }
  active=null
 }
 for(const type of ['pointerup','pointercancel','lostpointercapture'])node.addEventListener(type,release);
 node.addEventListener('click',e=>{
  if(!skipClick||!e.detail)settle(turn+1);
  skipClick=false
 });
 node.addEventListener('keydown',e=>{
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
   e.preventDefault();
   if(!e.repeat&&!active)settle(turn+(e.key==='ArrowRight'?1:-1))
  }
 })
}

// Efectos locales y decorativos. Las mediciones y sus escalas se dibujan en visuals.mjs.
export function initEffects(){
 const byId=id=>document.getElementById(id);
 phoneControl(byId('spinPhone'));
 const canvas=byId('aurora');
 if(!canvas||!canvas.getContext||typeof window.requestAnimationFrame!=='function')return;
 const root=document.documentElement;
 const ctx=canvas.getContext('2d'),hero=byId('inicio'),toggle=byId('motion');
 const scene=hero.querySelector('.scene'),fly=scene.querySelector('.fly');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const saveData=()=>!!navigator.connection?.saveData;
 const compact=matchMedia('(pointer: coarse)');
 const limited=()=>saveData()||compact.matches||(navigator.deviceMemory>0&&navigator.deviceMemory<=4);
 const visible=new Set();
 const decorative=Array.from(document.querySelectorAll('.sub,.scenelet,.dataLink,.dot,em'));
 let decorObserver;
 let enabled=false,within=typeof IntersectionObserver==='undefined',raf=0,last=0,animationTime=0,preferred='auto';
 let width=0,height=0,origin=0,scale=0,center=0,range=0,aimX=0,aimY=0,dx=0,dy=0;
 try{preferred=localStorage.getItem('tecnored.motion')||'auto'}catch{}
 const stars=Array.from({length:48},(_,i)=>({x:((i*71)%103)/103,y:((i*59)%101)/101,r:(i%4)*.35+.6}));
 function size(){
  if(hero.hidden||!ctx)return;
  width=hero.clientWidth;height=hero.clientHeight;
  const r=hero.getBoundingClientRect(),s=scene.getBoundingClientRect();
  const dpi=Math.min(window.devicePixelRatio||1,limited()?1:1.35,Math.sqrt(1000000/Math.max(1,width*height)));
  origin=s.left+s.width*.5-r.left;
  scale=s.width;
  center=s.top+s.height*.45-r.top;
  range=s.height*.83;
  const w=Math.round(width*dpi),h=Math.round(height*dpi);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  ctx.setTransform(dpi,0,0,dpi,0,0)
 }
 function glow(x,y,r,c){
  const light=ctx.createRadialGradient(x,y,0,x,y,r*6);
  light.addColorStop(0,c);light.addColorStop(1,'transparent');
  ctx.fillStyle=light;ctx.fillRect(x-6*r,y-6*r,r*12,r*12);
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill()
 }
 function paint(t){
  if(!ctx||!width||!height)return;
  ctx.clearRect(0,0,width,height);
  const cyan=root.classList.contains('light')?'#0878b4':'#53fbea';
  const purple=root.classList.contains('light')?'#614ac9':'#b296ff';
  for(let i=0;i<(limited()?24:stars.length);i++){
   const p=stars[i],x=origin+(p.x-.5)*scale*1.35+dx*14*Math.sin(i),y=center+(p.y-.5)*range+Math.sin(t*.62+i)*12+dy*8;
   ctx.globalAlpha=.42+.31*Math.sin(t*1.5+i*13);
   if(i%5===0)glow(x,y,p.r,i%2?purple:cyan);
   else{ctx.fillStyle=i%2?purple:cyan;ctx.beginPath();ctx.arc(x,y,p.r,0,Math.PI*2);ctx.fill()}
  }
  // Tres haces cruzan a distintas alturas. Se ralentizan cerca de cada extremo.
  for(let j=0;j<3;j++){
   const u=(t*(.078+j*.012)+.33*j)%1;
   const point=v=>{
    const f=j===1?1-v:v;
    return [origin+scale*(f-.5)*1.62,center+range*(.1+(.5-j*.28)*.47*Math.sin(f*5.6+.7*j)+.07*Math.cos(j+t*.45+f*10))]
   };
   const head=point(u),tail=point(u-.19);
   const gradient=ctx.createLinearGradient(...tail,...head);
   gradient.addColorStop(0,'transparent');gradient.addColorStop(1,j===1?purple:cyan);
   ctx.strokeStyle=gradient;ctx.lineWidth=1.35;
   ctx.globalAlpha=Math.min(.75,u*6,(1-u)*7);
   ctx.beginPath();
   for(let p=0;p<=24;p++)ctx.lineTo(...point(u-.19+.19*p/24));
   ctx.stroke();glow(...head,2.4,j===1?purple:cyan)
  }
  ctx.globalAlpha=1
 }
 function run(now){
  if(!enabled||document.hidden||hero.hidden||!within){raf=0;last=0;return}
  if(!last||now-last>=(limited()?100:50)){
   if(last)animationTime+=Math.min(.1,(now-last)/1000);
   last=now;dx+=(aimX-dx)*.125;dy+=(aimY-dy)*.125;

   fly.style.setProperty('--tiltX',(-dy*5).toFixed(2)+'deg');
   fly.style.setProperty('--tiltY',(dx*9).toFixed(2)+'deg');
   fly.style.setProperty('--offset',(dx*9).toFixed(1)+'px');
   paint(animationTime)
  }
  raf=requestAnimationFrame(run)
 }
 function update(){
  const moving=enabled&&!document.hidden&&within&&!hero.hidden;
  hero.classList.toggle('still',!moving);
  root.classList.toggle('page-hidden',document.hidden);
  for(const node of decorative)node.classList.toggle('effect-paused',!enabled||document.hidden||(decorObserver&&!visible.has(node))); 
  if(moving){size();if(!raf)raf=requestAnimationFrame(run)}
  else{
   cancelAnimationFrame(raf);raf=last=0;
   if(ctx)ctx.clearRect(0,0,width,height);
   dx=dy=aimX=aimY=0;
   for(const prop of ['--tiltX','--tiltY','--offset'])fly.style.removeProperty(prop)
  }
 }
 function mode(){
  enabled=preferred!=='off'&&!reduce.matches&&!saveData();
  root.classList.toggle('economy',limited());
  root.classList.toggle('animated',enabled);
  root.classList.toggle('quiet',!enabled);
  toggle.setAttribute('aria-pressed',String(enabled));toggle.disabled=reduce.matches||saveData();
  toggle.title=reduce.matches?'Movimiento reducido por el sistema':saveData()?'Ahorro de datos activo':enabled?'Pausar efectos':'Activar efectos';
  toggle.setAttribute('aria-label',toggle.title);
  update()
 }
 toggle.onclick=()=>{
  preferred=enabled?'off':'on';
  try{localStorage.setItem('tecnored.motion',preferred)}catch{}
  mode()
 };
 if(reduce.addEventListener)reduce.addEventListener('change',mode);else if(reduce.addListener)reduce.addListener(mode);
 if(typeof IntersectionObserver!=='undefined'){
  const observer=new IntersectionObserver(entries=>{within=entries[0].isIntersecting;update()});
  observer.observe(hero);
  decorObserver=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting)visible.add(entry.target);else visible.delete(entry.target);}update()});
  for(const node of decorative)decorObserver.observe(node);
 }
 compact.addEventListener?.('change',mode);
 navigator.connection?.addEventListener?.('change',mode);
 window.addEventListener('resize',()=>{if(enabled&&within&&!document.hidden)size()},{passive:true});
 window.addEventListener('pageshow',update);
 window.addEventListener('hashchange',()=>requestAnimationFrame(update));
 document.addEventListener('visibilitychange',update);
 hero.addEventListener('pointermove',e=>{
  if(!enabled||limited()||e.pointerType==='touch'||!scale||e.buttons)return;
  aimX=Math.max(-1,Math.min(1,(e.clientX-origin)*2/scale));
  aimY=Math.max(-1,Math.min(1,(e.clientY-hero.getBoundingClientRect().top)/height*2-1))
 },{passive:true});
 hero.addEventListener('pointerleave',()=>{aimX=aimY=0});
 document.addEventListener('pointermove',event=>{
  if(!enabled||limited()||document.hidden||event.pointerType==='touch')return;
  const node=event.target.closest('.panel,.chart,.totals,.readings>div,.btn,button:not(.spinPhone)');
  if(!node)return;
  const b=node.getBoundingClientRect();
  node.style.setProperty('--px',Math.round(event.clientX-b.left)+'px');
  node.style.setProperty('--py',Math.round(event.clientY-b.top)+'px')
 },{passive:true});
 document.addEventListener('pointerdown',e=>{
  if(!enabled||limited()||document.hidden)return;
  const b=e.target.closest('button,.btn');
  if(!b||b.disabled||b.id==='spinPhone')return;
  const r=b.getBoundingClientRect(),wave=document.createElement('span');
  wave.className='touchWave';wave.setAttribute('aria-hidden','true');
  wave.style.left=(e.clientX-r.left)+'px';wave.style.top=(e.clientY-r.top)+'px';
  b.append(wave);setTimeout(()=>wave.remove(),610)
 },{passive:true});
 // Un solo destello al cambiar el valor, sin inventar cifras durante la transición.
 const observer=new MutationObserver(records=>{
  if(!enabled||limited()||document.hidden)return;
  for(const entry of records){
   const item=entry.target;
   if(!item.textContent||!item.animate||item.dataset.last===item.textContent)continue;
   item.dataset.last=item.textContent;
   item.animate([{opacity:.55,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:320,easing:'ease-out'})
  }
 });
 for(const key of ['total','models','published','receiveState','transferState','result','removed','importStatus']){
  const node=byId(key);if(node)observer.observe(node,{childList:true})
 }
 mode()
}
