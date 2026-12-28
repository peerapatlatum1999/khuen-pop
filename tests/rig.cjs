// node --test tests/rig.cjs   (Node.js + sharp, no network or scene writes)
'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const {plan,target} = require('../tools/rig-sheet.js');

test('M9 · แยกชิ้นจากแผ่นอ้างอิงทั้งหกและตรวจจุดหมุน', async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'khuen-pop-rig-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const run=(...args)=>execFileSync(process.execPath,[path.resolve(__dirname,'../tools/rig-sheet.cjs'),...args]);
  run('refs',dir);
  const source=id=>path.join(dir,'rig-'+id+'.png');
  const split=async image=>{
    const {data,info}=await image.ensureAlpha().raw().toBuffer({resolveWithObject:true});
    return plan(data,info.width,info.height);
  };
  for(const [i,id] of ['1','2','4','5','7','pop'].entries()){
    const sheet=sharp(source(id));
    const resized=await sheet.resize(1024+i*88,768+i*40,{fit:'fill'})
      .extend({top:19,bottom:7,left:37,right:10,background:'#fff'}).jpeg({quality:88}).toBuffer();
    for(const image of [sharp(source(id)),sharp(resized)]){
      const pieces=await split(image);
      assert.equal(pieces.length,37);
      assert.deepEqual(pieces.map(p=>p.key),Object.keys(target));
      for(const s of pieces){
        const [w,h,,,,,u,v]=target[s.key];
        assert.equal(s.w,w);assert.equal(s.h,h);
        assert.ok(Math.abs(s.x+s.dw*s.joint[0]-w*u)<1.1,s.key);
        assert.ok(Math.abs(s.y+s.dh*s.joint[1]-h*v)<1.1,s.key);
      }
    }
  }
  await assert.rejects(split(sharp(source(1)).extract({left:0,top:0,width:2048,height:1220})),/แถว/);
  const out=path.join(dir,'result');
  run('split','1',source(1),out);
  const png=fs.readdirSync(out).filter(f=>f.endsWith('.png'));
  assert.equal(png.length,37);
  for(const key of Object.keys(target)){
    const img=sharp(path.join(out,'rig-1-'+key+'.png'));
    const info=await img.metadata(),alpha=(await img.stats()).channels[3];
    assert.deepEqual([info.width,info.height],target[key].slice(0,2));
    assert.equal(alpha.min,0);assert.equal(alpha.max,255);
  }
  const kit=JSON.parse(fs.readFileSync(path.join(out,'rig-1.json'),'utf8'));
  assert.equal(kit.length,37);
  for(const row of kit){
    const png=fs.readFileSync(path.join(out,row.name+'.png'));
    assert.equal(row.imgs[0],'data:image/png;base64,'+png.toString('base64'));
    assert.deepEqual(row.sz[0],[png.readUInt32BE(16),png.readUInt32BE(20)]);
  }
  const zip=fs.readFileSync(path.join(out,'rig-1.zip'));
  assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length-12),37);
});
