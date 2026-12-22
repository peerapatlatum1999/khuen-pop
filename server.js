const http=require('http'),fs=require('fs'),{Server}=require('socket.io'),{M}=require('./map.js');
const files={'/':['index.html','text/html'],'/map.js':['map.js','text/javascript']};
const web=http.createServer((q,r)=>{const f=files[q.url.split('?')[0]];if(!f){r.writeHead(404);return r.end()}
 r.writeHead(200,{'Content-Type':f[1]+';charset=utf-8'});fs.createReadStream(__dirname+'/'+f[0]).pipe(r)});
const io=new Server(web),rooms=new Map();
const spawns=[[5.5,20.5],[54.5,20.5],[5.5,54.5],[54.5,54.5]];
const num=v=>Number.isFinite(v)?v:0;
const lobby=r=>io.to(r.code).emit('lobby',{code:r.code,started:r.started,players:[...r.players.values()].map(p=>({name:p.name,role:p.role,ready:p.ready,on:!!p.sid}))});
io.on('connection',s=>{let r,p;
 s.on('join',(d,ack)=>{if(typeof ack!='function'||p)return;d=d||{};
  const token=String(d.token||''),code=String(d.code||'').toUpperCase();
  let room=code?rooms.get(code):null;
  if(code&&!room)return ack({error:'ไม่พบห้องนี้'});
  if(!room){let c;do c=Math.random().toString(36).slice(2,7).toUpperCase().padEnd(5,'X');while(rooms.has(c));room={code:c,players:new Map(),started:false};rooms.set(c,room)}
  let me=room.players.get(token);
  if(!me){if(room.started)return ack({error:'ห้องนี้เริ่มเกมแล้ว'});if(room.players.size>=5)return ack({error:'ห้องเต็ม'});
   me={name:String(d.name||'ผู้เล่น').slice(0,12),role:'survivor',ready:false,x:0,y:0,face:0,dx:0,dy:0};room.players.set(token||s.id,me)}
  clearTimeout(me.timer);me.sid=s.id;r=room;p=me;s.join(r.code);ack({code:r.code});lobby(r)});
 s.on('role',v=>{if(!p||r.started)return;if(v=='killer'&&[...r.players.values()].some(o=>o!==p&&o.role=='killer'))return;
  p.role=v=='killer'?'killer':'survivor';p.ready=false;lobby(r)});
 s.on('ready',()=>{if(!p||r.started)return;p.ready=!p.ready;const all=[...r.players.values()];
  const k=all.filter(o=>o.role=='killer').length;
  if(all.length>=2&&k==1&&all.length-k<=4&&all.every(o=>o.ready&&o.sid)){r.started=true;let i=0;
   for(const o of all){const at=o.role=='killer'?[30.5,34.5]:spawns[i++];o.x=at[0];o.y=at[1]}}
  lobby(r)});
 s.on('input',d=>{if(!p||!d)return;p.dx=num(d.dx);p.dy=num(d.dy);p.face=num(d.face)});
 s.on('disconnect',()=>{if(!p||p.sid!==s.id)return;const room=r,me=p;me.sid=null;me.ready=false;me.dx=me.dy=0;lobby(room);
  me.timer=setTimeout(()=>{for(const[k,o]of room.players)if(o===me)room.players.delete(k);
   if(!room.players.size)rooms.delete(room.code);else lobby(room)},30000)});
});
let last=Date.now();
setInterval(()=>{const now=Date.now(),dt=(now-last)/1000;last=now;
 for(const r of rooms.values()){if(!r.started)continue;const all=[...r.players.values()];
  for(const p of all)M.move(p,p.dx,p.dy,dt);
  for(const p of all)if(p.sid)io.to(p.sid).volatile.emit('state',{me:{x:p.x,y:p.y,role:p.role},
   others:all.filter(o=>o!==p&&M.sees(p,o.x|0,o.y|0)).map(o=>({name:o.name,role:o.role,x:o.x,y:o.y}))})}},50);
web.listen(process.env.PORT||3000,()=>console.log('ready'));
