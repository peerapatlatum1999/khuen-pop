// เซิร์ฟเวอร์ "หนีอย่างไทย": ส่งตัวเกมให้ผู้เล่น และส่งต่อข้อมูลระหว่างคนในห้อง
const http=require('http'),fs=require('fs'),zlib=require('zlib'),crypto=require('crypto'),{Server}=require('socket.io');
const page=Buffer.from('<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no"><script src="/socket.io/socket.io.js"></script><style>html,body{margin:0;background:#000}</style></head><body>'+fs.readFileSync(__dirname+'/game.html','utf8')+'</body></html>');
const gz=zlib.gzipSync(page,{level:9}),tag='"'+crypto.createHash('sha1').update(page).digest('hex')+'"';
// ไฟล์รูป/เสียงที่แยกออกมา (a-xxxx.js) ชื่อเปลี่ยนตามเนื้อหา จึงให้เบราว์เซอร์จำไว้ได้ยาว
const files=new Map(fs.readdirSync(__dirname).filter(f=>/^a-\w+\.js$/.test(f)).map(f=>{const b=fs.readFileSync(__dirname+'/'+f);return['/'+f,{b,gz:zlib.gzipSync(b,{level:9})}]}));
const web=http.createServer((q,r)=>{const u=q.url.split('?')[0];
  if(u=='/healthz'){r.end('ok');return}
  const f=files.get(u);if(f){const z=/gzip/.test(q.headers['accept-encoding']||'');r.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'public,max-age=31536000,immutable',...(z?{'Content-Encoding':'gzip'}:{})});return r.end(z?f.gz:f.b)}
  if(u!='/'){r.writeHead(404);return r.end()}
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
    const seed=crypto.randomInt(1,2**31);for(const p of r.players)io.to(p.id).emit('go',{you:p.id,players,seed});send(r)});
  s.on('in',d=>{if(r&&r.started&&r.host!=s.id&&d)io.to(r.host).emit('in',s.id,d)});
  s.on('st',d=>{if(r&&r.host==s.id)s.to(r.code).volatile.emit('st',d)});
  s.on('over',d=>{if(r&&r.host==s.id){s.to(r.code).emit('st',d);r.started=false;send(r)}});
  s.on('leave',leave);s.on('disconnect',leave);
});
web.listen(process.env.PORT||3000,()=>console.log('ready'));
