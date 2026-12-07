// Vayro sync server. No packages needed: node server/server.js
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), crypto=require('crypto');
const ROOT=path.resolve(__dirname,'..');
const DATA=process.env.LUMA_DATA||process.env.VAYRO_DATA||path.join(__dirname,'data');
const PORT=process.env.PORT||3000;
const HOST=process.env.HOST||'127.0.0.1';
const MAX_BYTES=5*1024*1024;
const MAX_WORKSPACES=Number(process.env.LUMA_MAX_WORKSPACES||process.env.VAYRO_MAX_WORKSPACES||5);
const TYPES={'.html':'text/html','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json'};
fs.mkdirSync(DATA,{recursive:true});

function send(res,status,body){
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',
    'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, PUT, OPTIONS'});
  res.end(body?JSON.stringify(body):'');
}
const read=file=>fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;

function api(req,res){
  if(req.method==='OPTIONS')return send(res,204);
  const code=(req.headers.authorization||'').replace(/^Bearer /,'');
  if(!/^[A-Za-z0-9_-]{32,128}$/.test(code))return send(res,401,{error:'Sync code must be 32 to 128 letters or numbers'});
  // Only a hash of the code is used as the file name.
  const file=path.join(DATA,crypto.createHash('sha256').update(code).digest('hex')+'.json');
  if(req.method==='GET'){const saved=read(file);return saved?send(res,200,saved):send(res,404,{error:'empty'})}
  if(req.method!=='PUT')return send(res,405,{error:'Method not allowed'});
  const chunks=[];let size=0;
  req.on('data',c=>{size+=c.length;if(size<=MAX_BYTES)chunks.push(c)});
  req.on('end',()=>{
    try{
      if(size>MAX_BYTES)return send(res,413,{error:'Workspace is over 5 MB'});
      const {baseRev,data}=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(!data||!Array.isArray(data.nodes))return send(res,400,{error:'Not a Vayro workspace'});
      const saved=read(file);
      if(!saved&&fs.readdirSync(DATA).filter(f=>f.endsWith('.json')).length>=MAX_WORKSPACES)return send(res,403,{error:'This server has reached its workspace limit'});
      // Refuse to overwrite changes the sender hasn't seen.
      if(saved&&saved.rev!==baseRev)return send(res,409,saved);
      const rev=(saved?saved.rev:0)+1;
      if(saved)fs.copyFileSync(file,file+'.previous');
      fs.writeFileSync(file+'.tmp',JSON.stringify({rev,data}));
      fs.renameSync(file+'.tmp',file);
      send(res,200,{rev});
    }catch(e){send(res,400,{error:'Could not save'})}
  });
}

// Serves only the app's own files, never the data folder or this server.
function files(req,res){
  let name;
  try{name=decodeURIComponent(req.url.split('?')[0])}catch(e){return send(res,400)}
  if(name==='/')name='/index.html';
  const full=path.join(ROOT,path.normalize(name));
  const rel=path.relative(ROOT,full).split(path.sep).join('/');
  if(!/^(index\.html|script\.js|sw\.js|manifest\.webmanifest|(css|js)\/.+\.(css|js)|icons\/[\w-]+\.png|assets\/typewriter\/[\w-]+\.webp)$/.test(rel)||!fs.existsSync(full))return send(res,404,{error:'Not found'});
  res.writeHead(200,{'Cache-Control':'no-cache','Content-Type':TYPES[path.extname(full)]+(path.extname(full)==='.webp'?'':'; charset=utf-8')});
  fs.createReadStream(full).pipe(res);
}

http.createServer((req,res)=>req.url.split('?')[0]==='/api/state'?api(req,res):files(req,res))
  .listen(PORT,HOST,()=>console.log(`Vayro is running at http://${HOST}:${PORT}`));
