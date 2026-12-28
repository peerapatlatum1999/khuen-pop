// node --test tests/m10.cjs · real local game on both routes, no scene writes
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {chromium}=require('playwright');

function renderCast(){
  const m=G.me,pose=m.rigPose,original=g.drawImage,actions=Object.keys(RIG.actions);
  let renders=0,pieces=0;
  g.drawImage=function(img,...args){
    if(!(img.width&&img.height)||!args.every(Number.isFinite)||!Array.from(this.getTransform().toFloat64Array()).every(Number.isFinite))
      throw Error('bad joint '+JSON.stringify(m.rigPose));
    pieces++;
    return original.call(this,img,...args);
  };
  function render(id,n,view,t,face){
    const before=pieces;
    m.rigPose={id,n,view,t,face};
    if(!RIG.custom.has(id)||!RIG.man(m)||pieces-before<10)throw Error(JSON.stringify(m.rigPose));
    renders++;
  }
  g.save();
  try{
    for(const id of RIG.cast){
      for(const n of actions)for(let i=0;i<=8;i++)render(id,n,'sfb'[i%3],i/8);
      for(const v of 'sf')for(let face=0;face<RIG.faces.length;face++)render(id,'stand',v,0,face);
    }
  }finally{g.restore();g.drawImage=original;m.rigPose=pose}
  return [RIG.cast.length,actions.length,RIG.faces.length,renders];
}

function scenarios(){
  let checks=0;
  const verify=(ok,msg)=>{if(!ok)throw Error(msg)};
  function check(expected){
    pad.sync(true);
    const stage=$('stage').getBoundingClientRect(),seen=[],active={};
    for(const b of document.querySelectorAll('#stage>.command')){
      const r=b.getBoundingClientRect();
      if(!r.width||!r.height)continue;
      verify(b.ariaLabel&&b.title&&b.querySelector('kbd')?.textContent,b.id+' missing hint');
      verify(r.width>=44&&r.height>=44&&r.left>=stage.left&&r.top>=stage.top&&r.right<=stage.right&&r.bottom<=stage.bottom,b.id+' bounds');
      for(const [id,a] of seen)verify(r.right<=a.left||r.left>=a.right||r.bottom<=a.top||r.top>=a.bottom,id+' overlaps '+b.id);
      seen.push([b.id,r]);active[b.id]=b.dataset.icon;
    }
    for(const [id,icon] of Object.entries(expected))verify((active[id]||null)===icon,JSON.stringify({expected,active}));
    checks++;
  }
  const at=(p,a)=>Object.assign(p,{x:a[0]??a.x,y:a[1]??a.y});
  const clear=role=>{
    newGame(role,4);
    for(const p of [G.K,...G.S])Object.assign(p,{x:22,y:24,bot:false});
    const door=M.edi.ZD.z4_stilt.door;
    return at(G.me,[door[0],door[1]+.7]);
  };
  const scale=prefs.buttons;
  for(const size of [80,100,110]){
    prefs.buttons=size;
    const m=clear('survivor'),o=G.S[1];
    check({movePad:'move',act:null,b1:null,b2:null,b3:'pose',mapbtn:'map',gear:'gear',zbtn:'door'});
    G.K.x=m.x+4.01;G.K.y=m.y;check({b1:null});
    G.K.x=m.x+3.99;check({b1:'rice'});
    G.K.in='monk';check({b1:null});G.K.in=null;
    at(o,m);
    for(const [st,icon] of [['hurt','heal'],['down','lift'],['pole','free']]){
      o.st=st;check({act:icon,b1:'rice',zbtn:'door'});
    }
    o.st='ok';m.boost=1;check({movePad:'run'});
    m.st='down';check({movePad:'crawl',b1:null,b3:null,act:null});
    m.st='ok';m.boost=0;
    at(m,G.shr.find(h=>!h.idle));check({act:'incense'});
    m.in='monk';at(m,M.altar(m.in).spot);check({act:'pray'});
    m.in=null;for(const h of G.shr)if(!h.idle)h.p=1;
    at(m,gates[0]);check({act:'gate'});gates[0].p=1;check({act:'escape'});
    G.secret={x:m.x,y:m.y,key:'secret1'};check({act:'secret'});
    const k=clear('killer'),s=G.S[0];
    check({act:'strike',b1:'skill',b2:'track',b3:'pose',zbtn:'break'});
    disguise();check({act:null,b1:'revert',b2:null});undis();k.cd=0;
    at(s,k);s.st='down';check({act:'carry'});
    G.secret={x:k.x,y:k.y,key:'secret1'};check({act:'seal'});G.secret=null;
    killerAct();verify(G.carry===s,'carry');check({act:null,b1:null,b3:null});
    at(k,poles[0]);k.cd=0;check({act:'trap'});killerAct();verify(s.st==='pole','trap');
    at(k,G.jars[0]);check({act:'search'});
  }
  prefs.buttons=scale;const me=clear('survivor');
  for(const a of M.edi.ZLU){
    at(me,a);check({zbtn:a[2]});
  }
  for(const j of G.jars){
    at(me,j);if(job(me)||nearJar(me)!==j)continue;
    check({act:'hide'});control(me,{act:true},.05);verify(me.jar===j,'hide '+j.name);
    check({act:null});control(me,{act:false},.05);me.jt=M.JDUR;check({act:'out'});
    control(me,{act:true},.05);verify(!me.jar&&j.cd>0,'leave');me.jo=null;me.pa=false;
  }
  clear('survivor');check({act:null,zbtn:'door'});return checks;
}

test('M10 · rigs, context, touch and keyboard', {timeout:210000},async t=>{
  const port=process.env.M10_PORT||'3280';
  const server=spawn(process.execPath,['server.js'],{cwd:__dirname+'/..',env:{PORT:port,PATH:process.env.PATH}});
  t.after(()=>server.kill());
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server failed')})]);
  const browser=await chromium.launch({executablePath:process.env.M1_CHROME||undefined});
  t.after(()=>browser.close());
  for(const touch of [false,true]){
    const viewport=touch?{width:390,height:844}:{width:1920,height:1080},errors=[];
    const p=await browser.newPage({viewport,isMobile:touch,hasTouch:touch});
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    const tap=s=>touch?p.locator(s).tap():p.locator(s).click();
    const until=f=>p.waitForFunction(f,null,{timeout:8000});
    await p.goto('http://127.0.0.1:'+port+(touch?'/play':'/'));
    await tap('#btap');await p.waitForFunction(()=>typeof ED!=='undefined'&&(ED.open||M.sceneReady)&&M.zfree&&!$('boot')?.offsetWidth);
    for(const s of ['#solo','#rs','#p1','#start'])await tap(s);
    await p.waitForFunction(()=>G?.time<599.95&&RIG.custom.size===6,null,{timeout:60000});
    assert.deepEqual(await p.evaluate(renderCast),[6,25,8,1446]);
    const n=await p.evaluate(scenarios);
    console.log(viewport.width,'1446 renders and',n,'panel states');
    assert.ok(n>=75);
    if(touch)await tap('#zbtn');else await p.keyboard.press('e');
    await until(()=>$('zbtn').dataset.icon==='shut');
    await p.evaluate(()=>{const m=G.me;Object.assign(G.S[1],{st:'hurt',x:m.x-.8,y:m.y});G.K.x=m.x+2;G.K.y=m.y});
    await until(()=>$('act').dataset.icon==='heal'&&$('b1').offsetWidth>0);
    if(touch)await tap('#b1');else await p.keyboard.press('q');
    await until(()=>G.me.rice>0&&G.K.stun>0&&$('b1').getAttribute('aria-disabled')==='true');
    const c=await p.context().newCDPSession(p);
    const pointer=async(type,x,y)=>{
      if(touch)return c.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:x==null?[]:[{x,y,id:1}]});
      if(type==='End')return p.mouse.up();
      await p.mouse.move(x,y);if(type==='Start')await p.mouse.down();
    };
    const center=async sel=>{const r=await p.locator(sel).boundingBox();return [r.x+r.width/2,r.y+r.height/2]};
    const [x,y]=await center('#act');
    await pointer('Start',x,y);await until(()=>G.me.prog>.12);
    await pointer('Move',x-120,y-80);await until(()=>!btn&&!G.me.prog);await pointer('End');
    const [a,b]=await center('#movePad');
    await pointer('Start',a,b);await pointer('Move',a,b+33);await until(()=>drag?.dy>20);
    await pointer('End');await until(()=>!drag);
    const [tx,ty]=await center('#b3');await pointer('Start',tx,ty);await p.waitForSelector('#emw .ems');
    const dances=await p.locator('#emw .ems').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().toJSON()));
    assert.equal(dances.length,3);
    for(const [i,r] of dances.entries()){
      assert.ok(r.width>=44&&r.left>=0&&r.top>=0&&r.right<=viewport.width&&r.bottom<=viewport.height);
      for(const a of dances.slice(i+1))assert.ok(Math.hypot(r.x-a.x,r.y-a.y)>=r.width);
    }
    const choice=await center('#emw [data-e="2"]');
    await pointer('Move',...choice);await pointer('End');await until(()=>G.me.emo?.[0]==='dance2');
    if(!touch){await p.keyboard.press('3');await until(()=>G.me.emo?.[0]==='dance3')}
    if(touch)await tap('#mapbtn');else await p.keyboard.press('m');
    await until(()=>$('mapov').style.display==='flex');
    if(touch)await tap('#mapov');else await p.keyboard.press('Escape');
    await until(()=>$('mapov').style.display==='none'&&!paused);
    await tap('#gear');await until(()=>paused);await tap('#go');await until(()=>!paused);
    await p.evaluate(()=>{newGame('killer');for(const actor of [G.K,...G.S])actor.bot=false});
    await until(()=>$('b2').offsetWidth>0);
    await tap('#b2');await until(()=>G.K.smell>0);
    await tap('#b1');await until(()=>G.K.dis&&$('b1').dataset.icon==='revert');
    await tap('#b1');await until(()=>!G.K.dis);
    assert.deepEqual(errors,[]);await p.close();
  }
});
