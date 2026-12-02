// Local-only preview. There is no request parameter or production env to override time.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {handleRequest} from '../worker.mjs';

const root = path.resolve(import.meta.dirname, '../public');
const port = Number(process.env.PORT || 7836);
const at = process.env.PREVIEW_AT ? Date.parse(process.env.PREVIEW_AT) : undefined;
if(at !== undefined && !Number.isFinite(at)) throw new Error('Invalid PREVIEW_AT');
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.txt':'text/plain; charset=utf-8','.xml':'application/xml; charset=utf-8'};
const env = {ASSETS:{async fetch(request) {
  let pathname=decodeURIComponent(new URL(request.url).pathname);
  if(pathname.includes('..')) return new Response('Bad request',{status:400});
  let file=path.join(root,pathname);
  try {if((await fs.stat(file)).isDirectory()) file=path.join(file,'index.html');
    return new Response(request.method==='HEAD'?null:await fs.readFile(file),{headers:{'content-type':types[path.extname(file)]||'application/octet-stream'}});
  } catch {return new Response('Not found',{status:404});}
}}};
http.createServer(async (req,res)=>{
  try {
    const request=new Request(`http://127.0.0.1:${port}${req.url}`,{method:req.method,headers:req.headers});
    const response=await handleRequest(request,env,at);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch(e) {res.writeHead(500);res.end(String(e));}
}).listen(port,'127.0.0.1',()=>console.log(`Preview http://127.0.0.1:${port} at ${at===undefined?'real time':new Date(at).toISOString()}`));
