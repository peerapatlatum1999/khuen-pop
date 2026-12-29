// เซิร์ฟเวอร์ "หนีอย่างไทย": ส่งตัวเกมให้ผู้เล่น และส่งต่อข้อมูลระหว่างคนในห้อง
const http=require('http'),fs=require('fs'),zlib=require('zlib'),crypto=require('crypto'),{Server}=require('socket.io');
const {playerSource}=require('./player-build');
// Reuse the original recordings without downloading the retired image sheets.
// Publish every immutable response at its own content hash, on both routes.
const files=new Map();
function bundle(name,b){files.set('/'+name,{b,gz:zlib.gzipSync(b,{level:6})})}
const sound=[];
for(const file of ['a-415a84ad.js','a-344555eb.js','a-1ec60d1e.js']){
 const code=fs.readFileSync(__dirname+'/'+file,'utf8');
 for(const [line] of code.matchAll(/__A\[(?:34[89]|35[0-6]|59[01])\]="[A-Za-z0-9+/=]+";/g))sound.push(line)
}
if(sound.length!==11)throw Error('Missing audio');
const audioBytes=Buffer.from('window.__A=window.__A||[];\n'+sound.join('\n'));
const soundName='a-'+crypto.createHash('sha256').update(audioBytes).digest('hex').slice(0,12)+'.js';
bundle(soundName,audioBytes);
const source=fs.readFileSync(__dirname+'/game.html','utf8').replace('<!-- sound -->','<script src="'+soundName+'"></script>');
for(const [,file] of source.matchAll(/<script src="(a-[a-f0-9]+\.js)"/g)){
 if(!files.has('/'+file))bundle(file,fs.readFileSync(__dirname+'/art/'+file))
}
function makePage(body){
 const page=Buffer.from('<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no"><script src="/socket.io/socket.io.js"></script><style>html,body{margin:0;background:#000}</style></head><body>'+body+'</body></html>');
const gz=zlib.gzipSync(page,{level:9}),tag='"'+crypto.createHash('sha1').update(page).digest('hex')+'"';
 return {page,gz,tag}
}
const owner=makePage(source);
const player=makePage(playerSource(source));
// ---- ฉากจากโหมดจัดฉาก: เก็บเป็น layout.json ใน GitHub (ดิสก์ Render ฟรีหายทุกครั้งที่รีสตาร์ต) ----
// ตั้งใน Render > Environment: EDIT_PASSWORD (รหัสบันทึก) และ GITHUB_TOKEN (สิทธิ์ Contents อ่านเขียน เฉพาะ repo นี้)
const REPO=process.env.GITHUB_REPO||'peerapatlatum1999/khuen-pop',BRANCH=process.env.GITHUB_BRANCH||'main',LFILE='layout.json';
let layout=null;try{layout=fs.readFileSync(__dirname+'/'+LFILE,'utf8');JSON.parse(layout)}catch(e){layout=null}
const gh=(path,o={})=>fetch((process.env.GITHUB_API||'https://api.github.com')+'/repos/'+REPO+'/contents/'+path,{...o,headers:{Authorization:'Bearer '+process.env.GITHUB_TOKEN,'User-Agent':'khuen-pop','X-GitHub-Api-Version':'2022-11-28',...(o.headers||{})}});
// ตอนเปิดเซิร์ฟเวอร์ ดึงฉากล่าสุดจาก GitHub เพราะการบันทึกไม่ได้สั่ง deploy ใหม่
const boot=!process.env.GITHUB_TOKEN?Promise.resolve():Promise.race([gh(LFILE+'?ref='+BRANCH,{headers:{Accept:'application/vnd.github.raw'}}).then(async x=>{if(!x.ok)return;const t=await x.text();JSON.parse(t);layout=t;console.log('layout from github')}),new Promise(ok=>setTimeout(ok,6000))]).catch(e=>console.log('layout fetch failed',e.message));
// ---- ภาพที่อัปโหลดจากโหมดจัดฉาก: เก็บเป็น assets/<id>.json ใน GitHub ----
const rigName=/^rig-(1|2|4|5|7|pop)-sheet$/;
let assets=[],assetsJson='[]',rigsJson='[]',rigsGz;
const setAssets=()=>{
  const latest=new Map(),scene=[];
  for(const a of assets.sort((a,b)=>a.t-b.t)){
    if(rigName.test(a.name)&&a.imgs?.length===37)latest.set(a.name,a);
    else scene.push(a)
  }
  assetsJson=JSON.stringify(scene);
  rigsJson=JSON.stringify([...latest.values()]);rigsGz=null
};
try{for(const f of fs.readdirSync(__dirname+'/assets'))if(/^u\w+\.json$/.test(f))assets.push(JSON.parse(fs.readFileSync(__dirname+'/assets/'+f,'utf8')))}catch(e){}setAssets();
const bootAssets=!process.env.GITHUB_TOKEN?Promise.resolve():gh('assets?ref='+BRANCH).then(async x=>{if(!x.ok)return;const list=(await x.json()).filter(f=>/^u\w+\.json$/.test(f.name));const got=[];
  for(const f of list){const r=await gh('assets/'+f.name+'?ref='+BRANCH,{headers:{Accept:'application/vnd.github.raw'}});if(r.ok)got.push(JSON.parse(await r.text()))}
  if(got.length){const ids=new Set(got.map(a=>a.id));assets=got.concat(assets.filter(a=>!ids.has(a.id)));setAssets();console.log('assets from github',got.length)}}).catch(e=>console.log('assets fetch failed',e.message));
let ghChain=Promise.resolve();
const pushFile=(path,text,msg)=>ghChain=ghChain.then(async()=>{const cur=await gh(path+'?ref='+BRANCH);let sha;if(cur.ok)sha=(await cur.json()).sha;else if(cur.status!=404)throw new Error('github '+cur.status);
  const put=await gh(path,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:msg,content:Buffer.from(text).toString('base64'),branch:BRANCH,...(sha?{sha}:{})})});if(!put.ok)throw new Error('github '+put.status)});
const pushLayout=text=>ghChain=ghChain.then(async()=>{
  const cur=await gh(LFILE+'?ref='+BRANCH);let sha;if(cur.ok)sha=(await cur.json()).sha;else if(cur.status!=404)throw new Error('github '+cur.status);
  const put=await gh(LFILE,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:'ฉากจากโหมดจัดฉาก [skip render]',content:Buffer.from(text).toString('base64'),branch:BRANCH,...(sha?{sha}:{})})});
  if(!put.ok)throw new Error('github '+put.status)});
const pwOk=p=>{const a=crypto.createHash('sha256').update(String(p||'')).digest(),b=crypto.createHash('sha256').update(process.env.EDIT_PASSWORD||'').digest();return crypto.timingSafeEqual(a,b)};
let lastBad=0;
function readJson(q,r,max,done){const chunks=[];let n=0,big=false;
  q.on('data',c=>{n+=c.length;if(n>max){big=true;r.writeHead(413);r.end();q.destroy();return}chunks.push(c)});
  q.on('end',()=>{if(big)return;let d;try{d=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch(e){r.writeHead(400,{'Content-Type':'application/json; charset=utf-8'});return r.end(JSON.stringify({error:'ข้อมูลเสีย'}))}done(d)});q.on('error',()=>{})}
function saveAsset(q,r){const out=(c,o)=>{r.writeHead(c,{'Content-Type':'application/json; charset=utf-8'});r.end(JSON.stringify(o))};
  if(!process.env.EDIT_PASSWORD)return out(503,{error:'เซิร์ฟเวอร์ยังไม่ได้ตั้งรหัส EDIT_PASSWORD ใน Render'});
  readJson(q,r,4e6,async d=>{if(Date.now()-lastBad<1500)return out(429,{error:'รอสักครู่แล้วลองใหม่'});if(!pwOk(d.pw)){lastBad=Date.now();return out(403,{error:'รหัสไม่ถูกต้อง'})}
    const a=d.asset||{},imgs=Array.isArray(a.imgs)?a.imgs:[],sz=Array.isArray(a.sz)?a.sz:[];
    // Keep 37 transparent pieces together so clients cannot load a half-updated character.
    const kit=typeof a.name==='string'&&rigName.test(a.name);
    if(kit){
      const {target}=require('./tools/rig-sheet.js');
      const keys=Object.keys(target).sort();
      if(imgs.length!==keys.length||sz.length!==keys.length||keys.some((k,i)=>{
        const [w,h]=target[k],u=imgs[i];
        if(sz[i]?.[0]!==w||sz[i]?.[1]!==h||typeof u!=='string'||!u.startsWith('data:image/png;base64,'))return true;
        const header=Buffer.from(u.slice(22,54),'base64');
        return header.length!==24||header.toString('hex',0,8)!=='89504e470d0a1a0a'||header.readUInt32BE(16)!==w||header.readUInt32BE(20)!==h
      }))return out(400,{error:'ขนาดหรือจำนวนชิ้นส่วนตัวละครไม่ตรงกับโครง'});
    }
    if(!imgs.length||(!kit&&imgs.length>4)||imgs.length!==sz.length||imgs.some(u=>typeof u!='string'||!/^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/.test(u)||u.length>1.5e6)||sz.some(v=>!Array.isArray(v)||!(v[0]>0&&v[0]<=1200&&v[1]>0&&v[1]<=1200)))return out(400,{error:'ภาพไม่ถูกต้อง'});
    const id='u'+Date.now().toString(36)+crypto.randomBytes(3).toString('hex'),item={id,t:Date.now(),name:String(a.name||'ภาพใหม่').slice(0,40),cat:Math.max(0,Math.min(40,a.cat|0)),imgs,sz:sz.map(v=>[Math.round(v[0]),Math.round(v[1])])};
    assets.push(item);setAssets();const text=JSON.stringify(item);try{fs.mkdirSync(__dirname+'/assets',{recursive:true});fs.writeFileSync(__dirname+'/assets/'+id+'.json',text)}catch(e){}
    if(!process.env.GITHUB_TOKEN)return out(200,{ok:true,id,github:false});
    try{await pushFile('assets/'+id+'.json',text,'ภาพใหม่จากโหมดจัดฉาก: '+item.name+' [skip render]');out(200,{ok:true,id,github:true})}catch(e){console.log('asset push failed',e.message);out(200,{ok:true,id,github:false})}})}
function saveLayout(q,r){const out=(c,o)=>{r.writeHead(c,{'Content-Type':'application/json; charset=utf-8'});r.end(JSON.stringify(o))};
  if(!process.env.EDIT_PASSWORD)return out(503,{error:'เซิร์ฟเวอร์ยังไม่ได้ตั้งรหัส EDIT_PASSWORD ใน Render'});
  const chunks=[];let n=0,big=false;
  q.on('data',c=>{n+=c.length;if(n>4e6){big=true;q.destroy();return}chunks.push(c)});
  q.on('end',async()=>{if(big)return;let d;try{d=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch(e){return out(400,{error:'ข้อมูลเสีย'})}
    if(Date.now()-lastBad<1500)return out(429,{error:'รอสักครู่แล้วลองใหม่'});
    if(!pwOk(d.pw)){lastBad=Date.now();return out(403,{error:'รหัสไม่ถูกต้อง'})}
    if(!d.layout||d.layout.v!==1||typeof d.layout!=='object')return out(400,{error:'ข้อมูลฉากไม่ถูกต้อง'});
    const text=JSON.stringify({t:Number(d.t)||Date.now(),layout:d.layout});layout=text;
    try{fs.writeFileSync(__dirname+'/'+LFILE,text)}catch(e){}
    if(!process.env.GITHUB_TOKEN)return out(200,{ok:true,github:false});
    try{await pushLayout(text);out(200,{ok:true,github:true})}catch(e){console.log('layout push failed',e.message);out(200,{ok:true,github:false})}});
  q.on('error',()=>{})}
const web=http.createServer((q,r)=>{const u=q.url.split('?')[0];
  if(u=='/healthz'){r.end('ok');return}
  if(u=='/layout.json'&&q.method=='GET'){if(!layout){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});return r.end(layout)}
  if(u=='/layout'&&q.method=='POST')return saveLayout(q,r);
  if(u=='/rigs.json'&&q.method=='GET'){
    const z=/gzip/.test(q.headers['accept-encoding']||'');
    r.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...(z?{'Content-Encoding':'gzip'}:{})});
    if(z&&!rigsGz)rigsGz=zlib.gzipSync(rigsJson,{level:1});
    return r.end(z?rigsGz:rigsJson)
  }
  if(u=='/assets.json'&&q.method=='GET'){const z=/gzip/.test(q.headers['accept-encoding']||'');r.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...(z?{'Content-Encoding':'gzip'}:{})});return r.end(z?zlib.gzipSync(assetsJson):assetsJson)}
  if(u=='/asset'&&q.method=='POST')return saveAsset(q,r);
  const f=files.get(u);if(f){const z=/gzip/.test(q.headers['accept-encoding']||'');r.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'public,max-age=31536000,immutable',...(z?{'Content-Encoding':'gzip'}:{})});return r.end(z?f.gz:f.b)}
  if(u!=='/'&&u!=='/play'&&u!=='/play/'){r.writeHead(404);return r.end()}
  const {page,gz,tag}=u==='/'?owner:player;
  if(q.headers['if-none-match']==tag){r.writeHead(304);return r.end()}
  const z=/gzip/.test(q.headers['accept-encoding']||'');
  r.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache',ETag:tag,...(z?{'Content-Encoding':'gzip'}:{})});r.end(z?gz:page)});
const io=new Server(web,{perMessageDeflate:{threshold:600},maxHttpBufferSize:1e5}),rooms=new Map();
const send=r=>{for(const p of r.players)io.to(p.id).emit('room',{code:r.code,you:p.id,started:r.started,players:r.players.map(o=>({id:o.id,name:o.name,role:o.role,host:o.id==r.host}))})};
io.on('connection',s=>{let r=null;
  const leave=()=>{if(!r)return;const room=r;r=null;s.leave(room.code);room.players=room.players.filter(p=>p.id!=s.id);
    if(room.host==s.id){s.to(room.code).emit('closed');rooms.delete(room.code);io.in(room.code).socketsLeave(room.code);return}
    io.to(room.host).emit('left',s.id);send(room)};
  s.on('join',(d,ack)=>{if(typeof ack!='function')return;leave();d=d||{};const code=String(d.code||'').toUpperCase();let room=rooms.get(code);
    if(code&&!room)return ack({error:'ไม่พบห้องนี้'});
    if(!room){let c;do c=Math.random().toString(36).slice(2,7).toUpperCase().padEnd(5,'X');while(rooms.has(c));room={code:c,host:s.id,players:[],started:false};rooms.set(c,room)}
    if(room.started)return ack({error:'ห้องนี้กำลังเล่นอยู่'});
    if(room.players.length>=5)return ack({error:'ห้องเต็ม'});
    let name=String(d.name||'ผู้เล่น').slice(0,10),n=2;const base=name;while(room.players.some(p=>p.name==name))name=base+' '+n++;
    const used=room.players.map(p=>p.role);const k=[1,2,4,5,7].find(n=>!used.includes('s'+n));
    const survivors=used.filter(v=>v[0]=='s').length;
    room.players.push({id:s.id,name,role:survivors<4?'s'+k:'k0'});r=room;s.join(room.code);ack({});send(room)});
  s.on('role',v=>{if(!r||r.started||!/^(s[12457]|k0)$/.test(v))return;const me=r.players.find(p=>p.id==s.id),others=r.players.filter(p=>p!=me);
    // ห้องเต็ม 5 คนก็ยังเปลี่ยนคนเป็นผีได้: สลับบทกับคนที่เป็นผีอยู่
    const g=others.find(p=>p.role[0]=='k');if(v[0]=='k'&&g&&me.role[0]=='s'){g.role=me.role;me.role=v;return send(r)}
    const ok=v[0]=='k'?!g:!others.some(p=>p.role==v)&&others.filter(p=>p.role[0]=='s').length<4;
    if(ok)me.role=v;send(r)});
  s.on('start',()=>{if(!r||r.host!=s.id||r.started)return;r.started=true;const players=r.players.map(o=>({id:o.id,name:o.name,role:o.role,host:o.id==r.host}));
    const seed=crypto.randomInt(1,2**31),scene=layout?JSON.parse(layout).layout:null;
    for(const p of r.players)io.to(p.id).emit('go',{you:p.id,players,seed,layout:scene});send(r)});
  s.on('in',d=>{if(r&&r.started&&r.host!=s.id&&d)io.to(r.host).emit('in',s.id,d)});
  s.on('st',d=>{if(r&&r.host==s.id)s.to(r.code).volatile.emit('st',d)});
  s.on('over',d=>{if(r&&r.host==s.id){s.to(r.code).emit('st',d);r.started=false;send(r)}});
  s.on('leave',leave);s.on('disconnect',leave);
});
Promise.race([Promise.all([boot,bootAssets]),new Promise(ok=>setTimeout(ok,8000))]).then(()=>web.listen(process.env.PORT||3000,()=>console.log('ready')));
