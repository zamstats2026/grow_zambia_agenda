import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'grow-test-'));
const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
const origin='http://127.0.0.1:'+port;
const env={...process.env,PORT:String(port),GROW_HOST:'127.0.0.1',PUBLIC_ORIGIN:origin,GROW_DB:path.join(dir,'test.sqlite3'),GROW_SECURE_COOKIE:'0',ADMIN_EMAIL:'test@example.com',ADMIN_PASSWORD:'test-only-password-123'};
let proc;
async function start(){proc=spawn(process.execPath,['server.mjs'],{env,stdio:['ignore','pipe','inherit']});await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Server startup timed out')),10000);proc.once('exit',c=>reject(Error('server exited '+c)));proc.stdout.on('data',b=>{if(String(b).includes('Grow Zambia running')){clearTimeout(t);resolve()}})})}
async function stop(){if(proc?.exitCode===null){proc.kill('SIGTERM');await new Promise(r=>proc.once('exit',r))}}
const get=(p,headers={})=>fetch(origin+p,{headers});
const post=(p,body,cookie='',origin0=origin,type='application/json')=>fetch(origin+p,{method:'POST',headers:{origin:origin0,'content-type':type,cookie},body,redirect:'manual'});
const draft=(indicator,basis,period_end,csv)=>({indicator,basis,period_end,period:'Test '+period_end,status:'Final',source:'Test only',csv:'level,province,district,metric,value\n'+csv});
try{
 await start();
 assert.equal((await get('/health')).status,200);
 assert.match(await (await get('/')).text(),/geographic-map/);
 assert.match(await (await get('/admin')).text(),/Administrator sign in/);
 const crop=draft(0,'Season','2027-06-30','district,Central,Chibombo,value,100\nnational,,,value,1000');
 assert.equal((await post('/api/publish',JSON.stringify(crop))).status,403);
 assert.equal((await post('/login','email=test%40example.com&password=wrong','','http://evil.example','application/x-www-form-urlencoded')).status,403);
 const bad=await post('/login','email=test%40example.com&password=wrong','',origin,'application/x-www-form-urlencoded');assert.equal(bad.status,401);
 const auth=await post('/login','email=test%40example.com&password=test-only-password-123','',origin,'application/x-www-form-urlencoded');assert.equal(auth.status,303);const cookie=auth.headers.get('set-cookie').split(';')[0];
 assert.match(await (await get('/admin',{cookie})).text(),/Publish validated release/);
 assert.equal((await post('/api/publish',JSON.stringify(crop),cookie)).status,201);
 let records=(await (await get('/api/data?indicator=0')).json()).releases;assert.equal(records[0].rows[0].value,100);
 assert.equal((await post('/api/publish',JSON.stringify(draft(3,'Annual','2026-12-31','province,Central,,value,100')),cookie)).status,400);
 assert.equal((await post('/api/publish',JSON.stringify(draft(7,'Month','2026-09-30','national,,,value,81000\nnational,,,large,70000\nnational,,,processing,11000')),cookie)).status,201);
 assert.equal((await post('/api/publish',JSON.stringify(draft(7,'Month','2026-09-30','national,,,value,82000')),cookie)).status,201);
 assert.equal((await post('/api/publish',JSON.stringify(draft(6,'Annual','2026-12-31','national,,,value,2500000')),cookie)).status,201);
 await stop();await start();
 records=(await (await get('/api/data?indicator=7')).json()).releases;assert.equal(records.length,2);assert.equal(records[0].rows[0].value,82000);
 assert.equal((await post('/logout','',cookie,origin,'application/x-www-form-urlencoded')).status,303);
 assert.equal((await post('/api/publish',JSON.stringify(crop),cookie)).status,403);
 console.log('PASS: public viewer, protected admin, origin check, crop publish, noncrop geography rejection, trend correction history, database persistence and logout.');
}finally{await stop();fs.rmSync(dir,{recursive:true,force:true})}
