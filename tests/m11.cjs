// node --test tests/m11.cjs · inspect exactly the art scripts delivered by the two builds.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {runInNewContext}=require('node:vm');
const sharp=require('sharp');
const {playerSource}=require('../player-build');
const read=name=>readFileSync(__dirname+'/../'+name,'utf8');
const game=read('game.html');
const scripts=html=>[...html.matchAll(/<script src="\/?(a-[0-9a-f]+\.js)"/g)].map(m=>m[1]);
const metadata=src=>sharp(Buffer.from(src.replace(/^.*?base64,/,''),'base64')).metadata();

test('M11 · ตรวจภาพทั้งสองหน้าและขอบเขตแผ่นภาพ',async()=>{
 const names=scripts(game);
 assert.deepEqual(names,scripts(playerSource(game)));
 assert.deepEqual(names.slice().sort(),readdirSync(__dirname+'/../art').filter(n=>n.endsWith('.js')).sort());
 const context={};context.window=context;
 for(const name of names){
  const body=read('art/'+name);
  assert.equal(name,'a-'+createHash('sha256').update(body).digest('hex').slice(0,12)+'.js');
  runInNewContext(body,context,{timeout:3000})
 }
 const A=context.__A,images=new Map();
 for(let i=0;i<=613;i++){
  if(i>=348&&i<=356||[450,576,590,591].includes(i)||i>=595&&i<600)continue;
  assert.ok(A[i],'Missing art '+i);
  const meta=await metadata(A[i]);
  assert.equal(meta.format,'webp','Asset '+i);
  images.set(i,meta)
 }
 for(const [i,name]of [[0,'R'],[1,'R3'],[2,'R4'],[4,'R2'],[5,'R5']]){
  const coords=JSON.parse(game.match(new RegExp('const '+name+'=(\\{.*?\\}),IMG'))[1]);
  const {width,height}=images.get(i);
  for(const [tag,[x,y,w,h]]of Object.entries(coords))
   assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=width&&y+h<=height,name+'/'+tag)
 }
 for(let i=490;i<=508;i++){
  if(i===499)continue;
  const {width,height}=images.get(i);
  assert.deepEqual([width,height],i<499?[8*141,192]:[5*322,2*362])
 }
});
test('M11 · ตรวจชิ้นส่วนตัวละคร สีหน้า และไอคอนควบคุมในคลัง',async()=>{
 const assets=readdirSync(__dirname+'/../assets').filter(n=>n.endsWith('.json')).map(n=>JSON.parse(read('assets/'+n)));
 const keys=Object.keys(require('../tools/rig-sheet').target).sort();
 for(const id of [1,2,4,5,7,'pop','pad']){
  const name=id==='pad'?'ไอคอนควบคุม M10':'rig-'+id+'-sheet';
  const item=assets.filter(a=>a.name===name).sort((a,b)=>b.t-a.t)[0];
  assert.equal(item.imgs.length,id==='pad'?1:37);
  for(const [i,src]of item.imgs.entries()){
   const {width,height,hasAlpha}=await metadata(src);
   const size=id==='pad'?[576,672]:require('../tools/rig-sheet').target[keys[i]].slice(0,2);
   assert.deepEqual([width,height],size,name+' '+keys[i]);assert.ok(hasAlpha,name+' '+keys[i])
  }
 }
});
