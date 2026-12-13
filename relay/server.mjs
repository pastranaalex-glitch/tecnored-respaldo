import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const ROOT=dirname(fileURLToPath(import.meta.url));
export const UPSTREAM='https://tecnored-piloto.pastranaalex.workers.dev';
const GET=new Set(['status','stats']);
const POST=new Set(['enroll','submit','receipt','delete','feedback','transfer','take','claim','ack','delivery','cancel']);
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.woff':'font/woff','.txt':'text/plain; charset=utf-8','.json':'application/json; charset=utf-8','.apk':'application/vnd.android.package-archive'};
const sec={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Resource-Policy':'same-origin','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",'Cache-Control':'no-store'};
const err=(res,status,msg)=>{res.writeHead(status,{...sec,'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:msg}));};
async function bounded(body,max){if(!body)return Buffer.alloc(0);const chunks=[];let n=0;for await(const chunk of body){n+=chunk.length;if(n>max)throw Error('limit');chunks.push(Buffer.from(chunk));}return Buffer.concat(chunks,n);}
export function createRelay({publicDir=resolve(ROOT,'public'),files,origin,writes=false,request=fetch}={}){
 const o=new URL(origin);if(o.origin!==origin||(!['https:'].includes(o.protocol)&&!(o.protocol==='http:'&&['127.0.0.1','localhost'].includes(o.hostname))))throw Error('Origen de respaldo inválido.');
 const assets=new Set(files);let inflight=0;
 return http.createServer({requestTimeout:25000,headersTimeout:12000,maxHeaderSize:8192},async(req,res)=>{
  let u;try{u=new URL(req.url,origin);if(u.origin!==origin||!req.url.startsWith('/')||req.url.startsWith('//'))return err(res,400,'Ruta no válida.');}catch{return err(res,400,'Ruta no válida.');}
  if(req.method==='GET'&&u.pathname==='/healthz'&&!u.search){res.writeHead(200,{...sec,'Content-Type':'application/json; charset=utf-8'});return res.end(JSON.stringify({service:'tecnored-relay',web:29,writes,upstream:UPSTREAM}));}
  if(!u.pathname.startsWith('/api/')){
   if(!['GET','HEAD'].includes(req.method))return err(res,405,'Método no admitido.');
   const rel=u.pathname==='/'?'index.html':u.pathname.slice(1);
   if(!assets.has(rel))return err(res,404,'Recurso no disponible.');
   try{const p=resolve(publicDir,rel);if(!p.startsWith(resolve(publicDir)+sep))throw Error();const info=await stat(p);if(!info.isFile()||info.size>25*1024*1024)throw Error();const body=req.method==='HEAD'?null:await readFile(p);res.writeHead(200,{...sec,'Content-Type':TYPES[extname(p)]||'application/octet-stream','Content-Length':info.size,...(rel.endsWith('.apk')?{'Content-Disposition':'attachment; filename="TecnoRed_0.25.apk"'}:{})});res.end(body);}catch{return err(res,404,'Recurso no disponible.');}return;
  }
  const route=u.pathname.slice(5),post=req.method==='POST';
  if(req.url.length>2048)return err(res,414,'Consulta demasiado larga.');
  if(route==='status'&&u.search)return err(res,400,'Consulta no válida.');
  if(!(req.method==='GET'&&GET.has(route)||post&&POST.has(route)))return err(res,404,'Ruta no disponible.');
  if(post){
   if(!writes)return err(res,503,'Envíos de respaldo desactivados. Conserva tu informe y prueba más tarde.');
   if(req.headers.origin!==origin||u.search||req.headers.cookie||req.headers.authorization)return err(res,403,'Origen o solicitud no autorizados.');
   if(req.headers['x-tecnored-relay-consent']!=='1')return err(res,403,'Confirma el uso del servidor alternativo antes de enviar.');
   if((req.headers['content-type']||'').split(';')[0].trim().toLowerCase()!=='application/json')return err(res,415,'Se requiere JSON.');
   const len=req.headers['content-length'];if(len!==undefined&&(!/^\d+$/.test(len)||Number(len)>8192))return err(res,413,'Solicitud demasiado grande.');
  }
  if(inflight>=8)return err(res,503,'Respaldo ocupado. Inténtalo más tarde.');inflight++;
  try{
   const headers={'Accept':'application/json','Cache-Control':'no-cache'};let body;
   if(post){try{body=await bounded(req,8192);}catch{return err(res,413,'Solicitud demasiado grande.');}try{JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body));}catch{return err(res,400,'JSON no válido.');}
    headers['Content-Type']='application/json';headers.Origin=UPSTREAM;
    for(const k of ['x-pilot-code','x-report-key','x-community-profile']){const v=req.headers[k];if(typeof v==='string'&&v.length<=256)headers[k]=v;}
   }
   // Fixed upstream and no arbitrary URL, redirects, cookies, IP forwarding or admin credentials.
   const remote=await request(UPSTREAM+u.pathname+u.search,{method:req.method,headers,body,redirect:'error',signal:AbortSignal.timeout(14000)});
   if(remote.status<200||remote.status>=600||remote.status>=300&&remote.status<400||!(remote.headers.get('content-type')||'').includes('application/json'))throw Error();
   const bytes=await bounded(remote.body,2*1024*1024);let data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
   if(route==='status'&&remote.ok)data={...data,relay:29,relayWrites:writes,...(!writes?{submissions:false,enrollment:false,authorization:false,feedback:false,transfer:false}:{})};
   if(route==='stats'&&!writes&&remote.ok)data={...data,submissions:false,enrollment:false,authorization:false};
   const retry=remote.headers.get('retry-after');res.writeHead(remote.status,{...sec,'Content-Type':'application/json; charset=utf-8',...(retry&&/^\d{1,6}$/.test(retry)?{'Retry-After':retry}:{})});res.end(JSON.stringify(data));
  }catch{err(res,503,'El servidor original no responde de forma segura. No se ha confirmado la operación.');}finally{inflight--;}
 });
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const origin=process.env.MIRROR_ORIGIN||process.env.RENDER_EXTERNAL_URL||'http://127.0.0.1:8790';
 const files=JSON.parse(await readFile(resolve(ROOT,'assets.json'),'utf8'));
 const server=createRelay({origin,writes:process.env.ENABLE_RELAY_WRITES==='1',files});
 server.listen(Number(process.env.PORT||8790),process.env.RENDER==='true'||process.env.RENDER_EXTERNAL_URL?'0.0.0.0':'127.0.0.1',()=>console.log('TecnoRed respaldo: '+origin));
}
