// node --test tests/m9.cjs  · local fixtures, no writes to the shared scene
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require('playwright');

function checkRooms() {
  const reports=[];
  for(const [name,label] of M.wings){
    newGame('survivor',RIG.cast[reports.length%5]);
    const b=M.edi.ZD[name], [x,y]=b.door, me=G.me, w=b.window;
    const errors=[],check=(v,msg)=>{if(!v)errors.push(msg)};
    const near=(p,a)=>Math.hypot(p.x-a[0],p.y-a[1]);
    const use=(actor,title)=>{
      const a=M.zact(actor);
      check(a?.[0]===title,title+' / '+a?.[0]);
      if(a?.[0]===title)a[1]();
    };
    for(const s of [...G.S,G.K])Object.assign(s,{bot:false,x:20,y:23});
    const walk=(p,dx,dy,n)=>{for(let j=0;j<n;j++)M.zmove(p,dx,dy,.05)};
    const approach=p=>Object.assign(p,{x,y:y+1.35,in:null});
    approach(me);
    check(M.zfree(me.x,me.y),'outside');
    walk(me,0,-1,10);
    check(!me.in && me.y>=y-.01 && me.y<y+.88,'closed threshold');
    use(me,'เปิดประตู');
    walk(me,0,-1,8);
    check(me.in===name&&me.y<y-.7,'enter');
    use(me,'ปิดประตู');
    walk(me,0,1,12);
    check(me.in===name && me.y<y,'closed from inside');
    use(me,'เปิดประตู');
    walk(me,0,1,12);
    check(!me.in && me.y>y+.48 && M.zfree(me.x,me.y),'leave');
    approach(me);walk(me,0,-1,12);
    check(me.in===name,'re-enter');
    const dirs=[[0,-1],[0,1],[-1,0],[1,0]],seen=new Set(),queue=[{x:me.x,y:me.y,prev:null}];
    // Walk the real collision engine on a 0.2-cell grid, then replay that route.
    const key=p=>Math.round(5*p.x)+','+Math.round(5*p.y);
    let dest;
    for(let i=0;i<queue.length && i<5000;i++){
      const p=queue[i];
      if(near(p,w.at)<.25){dest=p;break}
      for(const [dx,dy] of dirs){
        const q={x:p.x,y:p.y,in:name,role:'survivor',st:'ok',prev:p,dx,dy};
        if(seen.has(key({x:q.x+.2*dx,y:q.y+.2*dy})))continue;
        walk(q,dx,dy,1);
        if(q.in===name && !seen.has(key(q))){seen.add(key(q));queue.push(q)}
      }
    }
    check(dest,'path to window');
    let steps=0;
    if(dest){
      const path=[];
      for(let p=dest;p.prev;p=p.prev)path.push(p);
      steps=path.length;
      for(const p of path.reverse())walk(me,p.dx,p.dy,1);
      check(near(me,w.at)<.25,'follow path');
      use(me,'เปิดหน้าต่าง');use(me,'ปีนออกหน้าต่าง');
      check(me.jump,'start jump');
      for(let i=0;i<12;i++)step(.05,{dx:0,dy:0});
      check(!me.jump&&!me.in&&M.zfree(me.x,me.y)&&near(me,w.out)<.5,'land');
      use(me,'ปิดหน้าต่าง');
    }
    approach(me);me.y=y+.55;use(me,'ปิดประตู');
    approach(G.K);use(G.K,'พังประตู');
    check(M.zpack().d[name]===2,'broken');
    walk(G.K,0,-1,13);
    check(G.K.in===name,'enter broken');
    walk(G.K,0,1,18);
    check(!G.K.in,'leave broken');
    check(!M.zfree(...w.at),'wall from outside');
    reports.push({name,label,steps,errors});
  }
  return reports;
}

test('M9 · เดินผ่านประตูและปีนหน้าต่างทั้ง 8 หลัง', {timeout:120000}, async t=>{
  const port=process.env.M9_PORT||'3279';
  const server=spawn(process.execPath,['server.js'],{cwd:__dirname+'/..',env:{PORT:port,PATH:process.env.PATH}});
  t.after(()=>{server.kill()});
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server failed')})]);
  const browser=await chromium.launch({executablePath:process.env.M1_CHROME||undefined});
  t.after(()=>browser.close());
  for(const touch of [false,true]){
    const viewport=touch?{width:390,height:844}:{width:1920,height:1080}, errors=[];
    const page=await browser.newPage({viewport,isMobile:touch,hasTouch:touch});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    await page.goto('http://127.0.0.1:'+port+(touch?'/play':'/'));
    const tap=s=>touch?page.locator(s).tap():page.locator(s).click();
    await tap('#btap');
    await page.waitForFunction(()=>typeof ED!=='undefined' && (ED.open||M.sceneReady) && M.zfree &&
       !document.getElementById('boot')?.getClientRects().length);
    for(const id of ['#solo','#rs','#p1','#start'])await tap(id);
    await page.waitForFunction(()=>G?.time<599.9 && RIG.custom.size===6 && M.wings.every(([,label])=>
      ['หลังคาปกติ','ภายใน','ประตูปิด','ประตูเปิด','ประตูพัง','หน้าต่างปิด','หน้าต่างเปิด'].every(state=>
       M.edi.I2()['u_'+window.__UPL.find(a=>a.name===label+' '+state)?.id]?.naturalWidth)),null,{timeout:60000});
    const rooms=await page.evaluate(checkRooms);
    for(const r of rooms)console.log(viewport.width,r.name,r.steps,r.errors.join(',')||'OK');
    assert.equal(rooms.length,8);assert.deepEqual(rooms.flatMap(r=>r.errors),[]);
    assert.deepEqual(errors,[]);await page.close();
  }
});
