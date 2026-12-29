// node --test tests/foliage.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {chromium}=require('playwright');

// Inspect the actual decoded alpha and record the transforms used by the game
// at three instants. Isolate one object at a time without saving the scene.
function checkWind(){
 const clock=performance.now,original=g.drawImage,report=[],I=M.edi,Z=I.Z,tile=T/48;
 const ids=['5','33','34','35','36','37','38','39','40','41','42','43','44','45','46','47','48','49','50','202','banana','z3_tamarind','z4_mango','z4_banana','z5_palms','z6_takhian','z6_bamboo','z6_bush1','z6_bush2','z6_bush3','zb','z5_rice1','z5_rice2','z5_rice3'];
 const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true});
 const kept=Z.items;let time=0,ops=[];
 const before=JSON.stringify(kept);g.save();
 try{
  performance.now=()=>time;
  g.drawImage=function(img,...p){if(img instanceof HTMLCanvasElement&&img.width!==128){
    const m=this.getTransform();ops.push([m.a,m.b,m.c,m.d,m.e,m.f])
   }
   return original.call(this,img,...p)
  };
  for(const id of ids){
   const it=kept.find(item=>String(item[0])===id&&!item.del);
   if(!it)throw Error('Missing item '+id);
   const [s,x,y]=it,[ax,ay,w,h]=Z.rect[s],src=I.I2()[s]||I.A();
   c.width=w;c.height=h;
   ctx.drawImage(src,ax,ay,w,h,0,0,w,h);
   const a=ctx.getImageData(0,0,w,h).data;let pixels=0,white=0,border=0;
   for(let p=0;p<a.length;p+=4)if(a[p+3]>52){
    pixels++;if(Math.min(a[p],a[p+1],a[p+2])>179)white++;
    const u=p/4%w,v=Math.floor(p/4/w);
    if(u===0||u===w-1||v===0||v===h-1)border++
   }
   Z.items=[it];
   const frames=[];
   for(const t of [3211,4137,5329]){
    time=t;ops=[];
    g.setTransform(1/tile,0,0,1/tile,-x,-y);
    M.zdraw(G.me,[]);frames.push(ops)
   }
   const data=frames[0].length,still=frames.every(f=>JSON.stringify(f[0])===JSON.stringify(frames[0][0]));
   const moving=data>=3&&frames.slice(1).some(f=>f[1]&&Math.abs(f[1][1]-frames[0][1][1])>.0001);
   report.push({id,pixels,border,white,data,moving,still})
  }
 }finally{Z.items=kept;g.drawImage=original;g.restore();performance.now=clock}
 return {report,same:before===JSON.stringify(kept)}
}
function checkCast(){
 const {me}=G,source=g.drawImage,views=[];
 let frames;
 try{
  g.drawImage=function(img,...args){
   if(img instanceof HTMLImageElement&&img.src===__A[614]){
    const tr=this.getTransform();
    frames.add([args[0],args[1],Math.sign(tr.a)].join('/'))
   }
   return source.call(this,img,...args)
  };
  for(const skin of RIG.cast){
   frames=new Set();
   for(let i=0;i<8;i++){
    const p={...me,skin,face:Math.PI*i/4,am:0,lx:me.x,ly:me.y};
    if(skin==='pop')Object.assign(G.K,{face:p.face,lx:G.K.x,ly:G.K.y,stun:0,cd:0});
    RIG.man(skin==='pop'?G.K:p)
   }
   views.push(frames.size)
  }
 }finally{g.drawImage=source}
 return views
}

test('M11.1 · ขอบภาพพืช โคนต้น เรือนยอด และตัวละครแปดทิศ', {timeout:120000}, async t=>{
 const port=process.env.WIND_PORT||'3284';
 const server=spawn(process.execPath,['server.js'],{cwd:__dirname+'/..',env:{PORT:port,PATH:process.env.PATH}});
 t.after(()=>server.kill());
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server failed')})]);
 const browser=await chromium.launch({executablePath:process.env.M1_CHROME||undefined});
 t.after(()=>browser.close());
 for(const touch of [false,true]){
  const viewport=touch?{width:390,height:844}:{width:1920,height:1080};
  const page=await browser.newPage({viewport,isMobile:touch,hasTouch:touch});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+port+(touch?'/play':'/'));
  for(const selector of ['#btap','#solo','#rs','#p1','#start'])await (touch?page.tap(selector):page.click(selector));
  await page.waitForFunction(()=>G?.time<599.9&&RIG.custom.size===6&&M.edi.A().complete,null,{timeout:45000});
  await page.evaluate(()=>{paused=true});
  const {same,report}=await page.evaluate(checkWind);
  assert.ok(same);
  assert.equal(report.length,34);
  for(const r of report){
   assert.ok(r.pixels>200&&r.border===0&&r.white===0,JSON.stringify(r));
   assert.ok(r.still&&r.moving,JSON.stringify(r))
  }
  assert.deepEqual(await page.evaluate(checkCast),[8,8,8,8,8,8]);
  assert.deepEqual(errors,[]);
  console.log(viewport.width,'wind',report.length,'alpha, anchored roots, branch motion and 48 directions OK');
  await page.close()
 }
});
