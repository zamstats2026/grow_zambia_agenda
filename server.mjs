import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import vm from 'node:vm';
const root=path.dirname(fileURLToPath(import.meta.url)), pub=path.join(root,'public');
const read=name=>fs.readFileSync(path.join(pub,name),'utf8');
const BASE=JSON.parse(read('baseline.json')), common=read('common.js'), css=read('ui.css');
const model=vm.runInNewContext(common+'\n({validate,baseRelease,summarize,provinces,districtList})',{BASE});
const email=(process.env.ADMIN_EMAIL||'').trim().toLowerCase(),password=process.env.ADMIN_PASSWORD||'';
if(!email.includes('@')||password.length<12||password.includes('CHANGE_ME')){console.error('Set ADMIN_EMAIL and a private ADMIN_PASSWORD of at least 12 characters in .env or your hosting environment.');process.exit(1)}
const host=process.env.GROW_HOST||'127.0.0.1',port=Number(process.env.PORT||3000),secure=process.env.GROW_SECURE_COOKIE==='1';
const publicOrigin=process.env.PUBLIC_ORIGIN?.replace(/\/$/,'')||'';
if(host!=='127.0.0.1'&&!publicOrigin){console.error('Set PUBLIC_ORIGIN to the exact HTTPS URL of your site (or HTTP origin for local development).');process.exit(1)}
const dbPath=process.env.GROW_DB||path.join(root,'data','grow-zambia.sqlite3');
fs.mkdirSync(path.dirname(path.resolve(dbPath)),{recursive:true});
const db=new DatabaseSync(dbPath);
db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS releases(id INTEGER PRIMARY KEY AUTOINCREMENT,indicator INTEGER NOT NULL,period TEXT NOT NULL,period_end TEXT NOT NULL,basis TEXT NOT NULL,status TEXT NOT NULL,source TEXT NOT NULL,rows_json TEXT NOT NULL,published_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS release_lookup ON releases(indicator,period_end DESC,id DESC);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS login_attempts(addr TEXT PRIMARY KEY, attempts INTEGER NOT NULL, reset INTEGER NOT NULL);`);
const sha=x=>createHash('sha256').update(x).digest(),hash=x=>sha(x).toString('hex');
const eq=(a,b)=>timingSafeEqual(sha(a),sha(b));
const credentialVersion=hash(email+'\0'+password);
const sessionHash=token=>hash(credentialVersion+':'+token);
const cookieName='grow_session';
const cookie=(val,maxAge)=>cookieName+'='+val+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(secure?'; Secure':'');
const tokenFrom=req=>{let t=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);return t&&/^[a-f0-9]{64}$/.test(t)?t:null};
const authed=req=>{const t=tokenFrom(req);return !!(t&&db.prepare('SELECT 1 FROM sessions WHERE token_hash=? AND expires>?').get(sessionHash(t),Date.now()))};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const render=(name,script)=>read(name).replace('/*CSS*/',()=>css).replace('/*BASE*/',()=> 'const BASE='+JSON.stringify(BASE).replace(/</g,'\\u003c')+';').replace('/*COMMON*/',()=>common).replace(script?'/*'+script.toUpperCase()+'*/':'__NONE__',()=>script?read(script+'.js'):'');
const viewer=render('viewer.html','viewer'),admin=render('admin.html','admin'),guide=render('guide.html');
const login=(message='')=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Grow Zambia | Sign in</title><style>'+css+'</style></head><body><header><h1>Grow Zambia | Data administration</h1><a href="/">Public dashboard</a></header><main><section style="max-width:520px;margin:40px auto"><h2>Administrator sign in</h2><p>Only the authorised updating officer may publish data.</p>'+(message?'<p class="warning">'+esc(message)+'</p>':'')+'<form method="post" action="/login"><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button class="primary" style="margin-top:16px">Sign in</button></form></section></main></body></html>';
function reply(res,status,body,type='text/html; charset=utf-8',extra={}){res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",...extra});res.end(body)}
const json=(res,status,value)=>reply(res,status,JSON.stringify(value),'application/json; charset=utf-8');
const redirect=(res,to,extra={})=>reply(res,303,'','text/plain; charset=utf-8',{Location:to,...extra});
async function body(req,limit){let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>limit){const e=new Error('Upload too large.');e.status=413;throw e;}chunks.push(chunk)}return Buffer.concat(chunks).toString('utf8')}
const sameOrigin=req=>req.headers.origin===(publicOrigin||'http://'+req.headers.host);
const loginKey=req=>req.socket.remoteAddress||'unknown';
const getReleases=db.prepare('SELECT * FROM releases WHERE indicator=? ORDER BY period_end DESC,id DESC');
const insert=db.prepare('INSERT INTO releases(indicator,period,period_end,basis,status,source,rows_json,published_at) VALUES(?,?,?,?,?,?,?,?)');
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'),p=url.pathname;
  if(req.method==='GET'){
   if(p==='/'||p==='/index.html')return reply(res,200,viewer);
   if(p==='/guide')return reply(res,200,guide);
   if(p==='/admin')return reply(res,200,authed(req)?admin:login());
   if(p==='/health')return json(res,200,{ok:true});
   if(p==='/api/data'){
    const raw=url.searchParams.get('indicator');if(raw===null||!/^[0-7]$/.test(raw))return json(res,400,{error:'Invalid indicator'});
    const releases=getReleases.all(Number(raw)).map(({rows_json,...r})=>({...r,rows:JSON.parse(rows_json)}));
    return json(res,200,{releases})
   }
  }
  if(req.method==='POST'&&['/login','/logout','/api/publish'].includes(p)){
   if(!sameOrigin(req))return json(res,403,{error:'Invalid request origin. Check PUBLIC_ORIGIN in your hosting settings.'});
   if(p==='/login'){
    const k=loginKey(req),now=Date.now(),old=db.prepare('SELECT * FROM login_attempts WHERE addr=?').get(k);
    if(old&&old.reset>now&&old.attempts>=8)return reply(res,429,login('Too many attempts. Wait 15 minutes.'));
    const f=new URLSearchParams(await body(req,8192));
    const valid=eq((f.get('email')||'').trim().toLowerCase(),email)&eq(f.get('password')||'',password);
    if(!valid){db.prepare('INSERT OR REPLACE INTO login_attempts VALUES(?,?,?)').run(k,old&&old.reset>now?old.attempts+1:1,old&&old.reset>now?old.reset:now+900000);return reply(res,401,login('Email or password is incorrect.'))}
    db.prepare('DELETE FROM login_attempts WHERE addr=?').run(k);db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);
    const t=randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions VALUES(?,?)').run(sessionHash(t),now+8*3600000);
    return redirect(res,'/admin',{'Set-Cookie':cookie(t,28800)});
   }
   if(p==='/logout'){const t=tokenFrom(req);if(t)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sessionHash(t));return redirect(res,'/admin',{'Set-Cookie':cookie('',0)})}
   if(!authed(req))return json(res,403,{error:'Administrator sign-in required.'});
   if(!req.headers['content-type']?.startsWith('application/json'))return json(res,415,{error:'Submit JSON only.'});
   let v;try{v=model.validate(JSON.parse(await body(req,600000)))}catch(e){return json(res,e.status||400,{error:e.message})}
   const result=insert.run(v.indicator,v.period,v.period_end,v.basis,v.status,v.source,JSON.stringify(v.rows),new Date().toISOString());
   return json(res,201,{ok:true,id:Number(result.lastInsertRowid)});
  }
  return json(res,404,{error:'Not found'});
 }catch(e){console.error('Request failed:',e.message);if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:'Server error. Please try again.'});else res.end()}
});
server.requestTimeout=30000;server.headersTimeout=15000;
server.listen(port,host,()=>console.log('Grow Zambia running on http://'+host+':'+port+' • database: '+dbPath));
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>server.close(()=>{db.close();process.exit(0)}));
