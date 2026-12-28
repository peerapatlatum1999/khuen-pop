// node --test tests/m1.cjs   (Playwright + Chromium, see docs/ASTRA-LOG.md)
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require('playwright');
const port = process.env.M1_PORT || '3217';
let server, browser;

before(async () => {
  // Isolate the server from any deployment or editor credentials.
  const env = {PORT: port, PATH: process.env.PATH};
  server = spawn(process.execPath, ['server.js'], {cwd: __dirname + '/..', env});
  await Promise.race([
    once(server.stdout, 'data').then(([line]) => assert.match(String(line), /ready/)),
    once(server, 'exit').then(() => {throw new Error('Server exited before ready')})
  ]);
  browser = await chromium.launch({executablePath:process.env.M1_CHROME || undefined});
  console.log('Chromium', browser.version());
}, {timeout: 30000});
after(async () => {
  server?.kill();
  await browser?.close();
});

async function openGame(t, touch=false, player=false) {
  const viewport = touch ? {width:390, height:844} : {width:1920, height:1080};
  const context = await browser.newContext({viewport, hasTouch:touch, isMobile:touch});
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {if (m.type()==='error') errors.push(m.text())});
  t.after(async () => {await context.close(); assert.deepEqual(errors, [])});
  if (player) await page.addInitScript(() => {
    localStorage.setItem('nee-dev', '1');
    localStorage.setItem('nee-resume', JSON.stringify({x:50,y:20,z:1}));
  });
  const route = player ? (touch ? '/play/?dev=1#gm' : '/play') : '/';
  await page.goto('http://127.0.0.1:' + port + route, {timeout:60000});
  const tap = sel => touch ? page.locator(sel).tap() : page.locator(sel).click();
  await tap('#btap');
  await page.waitForFunction(player => typeof ED!=='undefined' && (player ? M.sceneReady : ED.open) && M.zfree &&
    !document.getElementById('boot')?.getClientRects().length, player);
  return {page,tap};
}

for (const player of [false,true]) {
test((player?'M8 /play':'M1 /')+' · เส้นตาย ประตู วงอาคม บ่อน้ำ และทางลับ', async t => {
  const {page} = await openGame(t,false,player);
  // One synchronous browser task avoids frame timers advancing the fixtures.
  const results = await page.evaluate(player => {
    const passed=[];
    function check(ok, text) {
      if(!ok) throw new Error(text);
      passed.push(text);
    }
    function fresh(n=0,ghost=false) {
      newGame(ghost?'killer':'survivor',1);
      for(const p of [G.K,...G.S]) p.bot=false;
      G.shr.forEach((s,i)=>s.p=i<n?1:0);
      return G.me;
    }
    const at=(p,q)=>{p.x=q.x;p.y=q.y};
    function tick(count=1,act=false) {
      for(let i=0;i<count;i++) step(.05,{dx:0,dy:0,act});
    }
    function last() {
      G.S.slice(1).forEach(s=>s.st='dead');
      tick();
    }
    let m=fresh(4);
    at(m,gates[0]);tick(305,true);
    check(gates[0].p===0&&!G.over,'4 ศาลยังเปิดไม่ได้');
    G.shr[4].p=1;tick(299,true);
    check(G.gate<1&&G.end===0,'ยังไม่ครบ 15 วินาที');
    tick(1,true);
    check(G.gate===1&&G.end===90&&!G.over,'เปิดประตูแรกหลังครบ 5 ศาล');
    at(m,gates[1]);gates[1].p=.999;tick(1,true);
    check(gates[1].p===1&&G.end<90,'ประตูที่สองไม่ต่อเวลา');
    tick(1798);
    check(!G.over&&G.end>0,'ยังไม่หมด 90 วินาที');
    tick(1,true);
    check(G.reason==='gateTime'&&G.end===0&&m.st!=='out','ตัดคำสั่งที่เส้นตาย 90 วินาที');
    for(const n of [4,5]) {
      m=fresh(n);G.time=.025;tick(2,true);
      check(G.time===0&&G.reason==='time','หมด 10 นาทีเมื่อจุด '+n+' ศาล');
    }
    m=fresh(5);at(m,gates[0]);G.time=3;tick(302,true);
    check(G.time===0&&G.reason==='time'&&G.gate<1,'เวลาไม่พอเปิดประตู');
    m=fresh(5);at(m,gates[0]);G.time=17;tick(300,true);
    check(G.end===90&&G.time<2.001&&!G.over,'นับเวลาหนีแม้เหลือเวลารวมน้อยกว่า');
    tick(40);check(G.reason==='time'&&G.end>0,'ใช้เส้นตายที่ถึงก่อน');
    m=fresh(5);last();at(m,gates[0]);tick(301,true);
    check(G.reason==='gate'&&m.route==='gate'&&m.st==='out','หนีทางประตูเมื่อเหลือหนึ่งคน');
    m=fresh(0,true);at(m,poles[0]);
    const s=G.S[0];
    for(let i=1;i<=2;i++){
      G.carry=s;s.st='carried';killerAct();
      check(s.hooks===i&&s.st===(i===1?'pole':'dead'),'ขังครั้งที่ '+i);
    }
    G.S.slice(1).forEach(p=>p.st='dead');tick();
    check(G.reason==='dead','ตายหมด');
    m=fresh(0,true);m.in='monk';[m.x,m.y]=M.edi.ZD.monk.door;
    M.zact(m)[1]();tick(59);
    check(m.slow>0&&!M.zact(m)&&M.zpack().d.monk===2,'พังครั้งเดียวและยังช้าก่อน 3 วินาที');
    tick();check(m.slow===0,'หายช้าเมื่อครบ 3 วินาที');
    m=fresh();[m.x,m.y]=M.edi.WEL.at;m.y+=.66;
    const start={x:m.x,y:m.y};M.zact(m)[1]();tick(199);
    check(!!m.well,'ยังเกาะบ่อวัดได้ก่อน 10 วินาที');
    tick();check(!m.well&&D(start,m)===0,'ขึ้นบ่อวัดที่เดิม');
    const wells=G.jars.filter(j=>j.name==='บ่อน้ำ');
    check(wells.length===2,'บ่อน้ำโซน 4 และ 5');
    for(const j of wells){
      const from={x:j.x,y:j.y+.64};at(m,from);tick(1,true);tick(199);
      check(m.jar===j,'ยังซ่อนก่อน 10 วินาที โซน '+M.zno(m));
      tick();check(!m.jar&&D(m,from)===0&&j.cd>0,'ออกบ่อที่เดิม โซน '+M.zno(m));
    }
    m=fresh();const hay=G.jars.find(j=>j.name==='กองฟาง');at(m,hay);tick(1,true);tick(201);
    check(m.jar===hay,'กองฟางยังซ่อนได้หลัง 10 วินาที');
    tick(199);check(!m.jar,'กองฟางออกเมื่อครบ 20 วินาที');
    m=fresh();G.S[1].st='out';G.S[2].st='dead';G.S[3].st='down';G.S[3].t=8;tick();
    check(!G.secret,'คนล้มที่ยังช่วยได้ยังนับอยู่');
    G.S[3].st='out';tick();const pin=G.secret;
    check(pin&&!pin.closed&&secretFloor(pin),'เปิดทางลับให้ผู้หนีที่เหลือคนเดียว');
    at(m,pin);tick(1,true);
    check(G.reason==='secret'&&m.route==='secret'&&G.secret.used,'หนีทางลับโดยไม่ต้องครบศาล');
    for(const p of secretPins){
      m=fresh();G.S.slice(1).forEach(s=>s.st='out');
      const original=Math.random;
      try{Math.random=()=>(p.zone-.5)/6;revealSecret()}finally{Math.random=original}
      check(G.secret?.zone===p.zone&&D(G.secret,p)===0,'สุ่มตรงหมุดโซน '+p.zone);
    }
    m=fresh(5,true);last();const exit=G.secret;at(m,exit);tick(1,true);tick(80);
    check(G.secret===exit&&exit.closed&&!G.over,'ปิดทางลับแล้วไม่สุ่มซ้ำ');
    at(G.S[0],exit);check(!job(G.S[0]),'หนีผ่านทางลับที่ปิดไม่ได้');
    at(G.S[0],gates[0]);gates[0].p=G.gate=1;G.end=90;work(G.S[0],.05);
    check(G.S[0].route==='gate','ประตูยังใช้ได้เมื่อปิดทางลับ');
    m=fresh(0,true);last();at(G.S[0],G.secret);G.S[0].bot=true;tick();
    check(G.reason==='secret','บอทผู้หนีใช้ทางลับ');
    m=fresh();last();at(G.K,G.secret);G.K.bot=true;tick();
    check(G.secret.closed,'บอทปอบปิดทางลับ');
    m=fresh(5);
    Reflect.set(G,'gm',true);
    G.time=.01;G.gate=1;G.end=.01;last();tick(3);
    if(player) check(!G.gm&&!!G.over,'หน้าผู้เล่นเปิดเดินอิสระไม่ได้และยังจบเกมตามเวลา');
    else check(!G.over&&!G.secret&&G.time===600,'เดินอิสระไม่มีเส้นตายหรือทางลับ');
    return passed;
  },player);
  console.log(results.length,'checks passed');
});
}

for (const touch of [false,true]) {
  test('M8 · เล่นโดยไม่มีเครื่องมือจัดฉาก '+(touch?'390×844':'1920×1080'), async t => {
    const {page,tap} = await openGame(t,touch,true);
    await tap('#gear');
    assert.equal(await page.locator('#devbtn,#devbox,#devpw,#gmp,#edx,#mkbar').count(),0);
    await tap('#oclose');
    for (const id of ['#solo',touch?'#rg':'#rs',touch?'#pk':'#p1','#start']) await tap(id);
    await page.waitForFunction(() => G?.time<599.9);
    for (const n of '0123456789') await page.keyboard.press('Alt+Digit'+n);
    await page.keyboard.press('Alt+KeyH');
    assert.ok(await page.evaluate(() => !G.gm && !G.zone && !G.noclip && !G.reveal &&
      !ED.on && !ED.open && !ED.hudSet && !M.gmPut && !window.__hudEdit && !window.__edclose));
    await tap('#gear');
    await tap('#go');
    await page.waitForFunction(() => !paused && !G.over && G.time<599.5);
  });
}

// UI tests use the existing developer login only when a tester supplies it.
for (const touch of [false,true]) {
  const screen = touch ? '390×844 touch' : '1920×1080 keyboard';
  test('M1 · สถานการณ์ทดสอบ '+screen, {skip:!process.env.M1_DEV_PIN}, async t => {
    const {page,tap}=await openGame(t,touch);
    const wait=fn=>page.waitForFunction(fn,null,{timeout:25000});
    const button=async text=>{
      const b=page.locator('#gmp button:visible').getByText(text,{exact:true});
      const match=await b.count() ? b.first() :
        page.getByRole('button',{name:text,exact:true}).first();
      await (touch ? match.tap() : match.click());
    };
    const hold=async seal=>{
      const session=touch ? await page.context().newCDPSession(page) : null;
      if(touch){
        const r=await page.locator('#act').boundingBox();
        const point={x:r.x+r.width/2,y:r.y+r.height/2,id:1};
        await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
      }else await page.keyboard.down('KeyE');
      try {await wait(seal ? ()=>G.secret?.closed : ()=>!!G.over)}
      finally {
        if(touch){
          await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          await session.detach();
        }else await page.keyboard.up('KeyE');
      }
    };
    await tap('#gear');await tap('#devbtn');
    await page.fill('#devpw',process.env.M1_DEV_PIN);
    await tap('#devok');await page.waitForSelector('#gmp');
    await page.waitForFunction(touch=>document.body.classList.contains('devpc')!==touch,touch);
    await tap('#gmp [title^="สถานการณ์ทดสอบ"]');
    const rect=await page.locator('#stage').boundingBox();
    assert.ok(Math.abs(rect.width/rect.height-9/16)<.0001);
    assert.ok(Math.abs(2*rect.x+rect.width-page.viewportSize().width)<1);
    assert.ok(Math.abs(2*rect.y+rect.height-page.viewportSize().height)<1);
    for(const [id,label] of [['gate','หนีทางประตู'],['secret','หนีทางลับ'],
      ['dead','ตายหมด'],['time','หมดเวลา'],['seal','ปอบปิดทางลับ']]) {
      await button(label);
      await page.waitForFunction(k=>G?.testEnd===k,id);
      if(touch)await page.waitForSelector('#gmp',{state:'hidden'});
      if(id==='gate'||id==='secret'||id==='seal'){
        if(id==='secret'){
          await tap('#mapbtn');await page.waitForSelector('#mapsecret');await tap('#mapov');
        }
        await hold(id==='seal');
      }
      if(id==='seal'){
        assert.ok(await page.evaluate(()=>G.secret.closed&&!G.over));
        if(touch)await tap('#gmo');
        await button('ล้างสถานการณ์');
      }else{
        await page.waitForSelector('#summary');
        assert.equal(await page.evaluate(()=>G.reason),id);
        assert.ok((await page.innerText('#summary')).includes(label));
        if(id==='gate')assert.ok(await page.evaluate(()=>G.S.every(s=>s.route==='gate')&&G.end>0));
        if(id==='dead')assert.ok(await page.evaluate(()=>G.S.every(s=>s.st==='dead'&&s.hooks===2)));
        await tap('#summary');
      }
      await wait(()=>G.gm&&!G.testEnd&&!G.over&&!G.secret&&G.time===600);
      console.log(screen,label,'passed');
    }
    await button('ประตูพร้อมให้เปิด');
    await wait(()=>G.gm&&G.done()===5&&!G.testEnd&&!G.over);
  });
}
