#!/usr/bin/env node
// Offline build tool. Install sharp separately, not needed by the game or web cutter.
'use strict';
const fs=require('node:fs'), path=require('node:path'), sharp=require('sharp');
const repo=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(repo,f),'utf8');
const ids=['1','2','4','5','7','pop'];
const views=['f','s','b'], parts=['head','torso','hips','uarm','farm','thigh','shin'];
const rows=views.map(v=>parts.map(p=>v+'_'+p)).concat(views.slice(0,2).map(v=>Array.from({length:8},(_,i)=>v+'_face'+i)));
const parse=s=>JSON.parse(s.replace(/__A\[(\d+)\]/g,'$1'));
function source(){
  const html=read('game.html'), files=fs.readdirSync(repo).filter(f=>/^a-\w+\.js$/.test(f));
  const sets=parse(html.match(/const PARTSX=({.*?});/)[1]);
  sets.template=parse(html.match(/const PARTS=({.*?});/)[1]);
  const wanted=new Set([2,...['template',...ids.slice(0,-1)].flatMap(id=>Object.values(sets[id]))]);
  const images=new Map();
  for(const file of files){
    for(const [,i,b] of read(file).matchAll(/__A\[(\d+)\]\s*=\s*"data:image\/\w+;base64,([A-Za-z0-9+/=]+)"/g)){
      if(wanted.has(+i))images.set(+i,Buffer.from(b,'base64'));
    }
  }
  const atlas=JSON.parse(html.match(/const R4=({.*?}),IMG4/)[1]);
  // Match the live fallback crops, including the different attack frames used for faces.
  const cuts=JSON.parse(html.match(/const popCut=({[\s\S]*?});/)[1].replace(/(\w+):/g,'"$1":'));
  const pivots=Object.fromEntries([...html.match(/const P=\{head:.*?\};/)[0].matchAll(/(\w+):\[([^\]]+)\]/g)]
    .map(([,key,val])=>[key,val.split(',').map(Number).slice(2)]));
  function crop(key){
    const [v,p]=key.split('_'),side=v==='s',row=side?2:0;
    const [a,b,w,h]=cuts[v][p.startsWith('face')?'head':p];
    const face=p.startsWith('face')&&[null,[row,1,side?26:24],[row,2,side?30:27],[3,1,44],[3,3,44],[row,3,side?30:27],[3,0,40],[3,2,46]][+p.at(-1)];
    const [r,i,x]=face||[views.indexOf(v)===1?2:v==='b'?1:0,0,a];
    const [left,top]=atlas['k'+r+'_'+i];
    return {left:left+x,top:top+b,width:w,height:h};
  }
  return {sets,images,crop,pivots};
}
async function refs(dir){
  const {sets,images,crop,pivots}=source();
  const target={};
  for(const key of rows.flat()){
    const [v,p]=key.split('_'),kind=p.startsWith('face')?'head':p;
    const [px,py]=pivots[kind];
    const {data,info:{width:w,height:h}}=await sharp(images.get(sets.template[key])).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    let l=w,r=0,t=h,b=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      if(data[4*(y*w+x)+3]<40)continue;
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
    }
    const pivotX=v==='s'?(kind==='head'?.42:kind==='shin'?.38:px):px;
    const tw=r-l+1,th=b-t+1,trimmed=Buffer.alloc(tw*th*4);
    for(let y=0;y<th;y++)data.copy(trimmed,4*y*tw,4*((y+t)*w+l),4*((y+t)*w+r+1));
    const center=require('./rig-sheet.js').joint(trimmed,tw,th,(py*h-t)/th);
    target[key]=[w,h,l,t,r+1,b+1,pivotX,py,+center.toFixed(6)];
  }
  if(process.argv.includes('--refresh')){
    const file=path.join(__dirname,'rig-sheet.js');
    const js=fs.readFileSync(file,'utf8').replace(/^  const target=.*$/m,'  const target='+JSON.stringify(target)+';');
    fs.writeFileSync(file,js);
    delete require.cache[require.resolve(file)];
  }
  const core=require('./rig-sheet.js');
  if(JSON.stringify(core.target)!==JSON.stringify(target))throw Error('Template changed. Review pivots and rebuild with refs <folder> --refresh');
  fs.mkdirSync(dir,{recursive:true});
  const atlas=await sharp(images.get(2)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  for(const id of ids){
    const layers=[];
    for(const [j,row] of rows.entries())for(const [i,key] of row.entries()){
      let src;
      if(id==='pop'){
        const {width,height,channels}=atlas.info;
        src=sharp(atlas.data,{raw:{width,height,channels}}).extract(crop(key)).resize(target[key][0],target[key][1],{fit:'fill',kernel:'nearest'});
      }else src=sharp(images.get(sets[id][key]));
      const {data:input,info}=await src.png().toBuffer({resolveWithObject:true});
      layers.push({input,left:Math.round(256*(i+.5)-info.width/2),top:Math.round(1536*(j+.5)/5-info.height/2)});
    }
    if(layers.length!==37)throw Error('Incomplete reference '+id);
    await sharp({create:{width:2048,height:1536,channels:3,background:'#fff'}})
      .composite(layers).flatten({background:'#fff'}).png().toFile(path.join(dir,'rig-'+id+'.png'));
    console.log('reference',id,layers.length);
  }
}
async function split(id,file,folder){
  if(!ids.includes(id)||!file||!folder)throw Error('split <1|2|4|5|7|pop> image.png <new-folder>');
  const core=require('./rig-sheet.js');
  const {data,info}=await sharp(file,{limitInputPixels:50e6}).rotate().toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const list=core.plan(data,info.width,info.height);
  if(fs.existsSync(folder))throw Error('Choose a new output folder');
  const results=await Promise.all(list.map(async s=>{
    const input={raw:{width:s.sw,height:s.sh,channels:4}};
    const buf=await sharp(s.data,input).resize(s.dw,s.dh,{fit:'fill',kernel:'lanczos3'}).png().toBuffer();
    const image=await sharp({create:{width:s.w,height:s.h,channels:4,background:'#00000000'}})
      .composite([{input:buf,left:s.x,top:s.y}]).png().toBuffer();
    return {name:'rig-'+id+'-'+s.key+'.png',image};
  }));
  fs.mkdirSync(folder,{recursive:true});
  for(const r of results)fs.writeFileSync(path.join(folder,r.name),r.image);
  fs.writeFileSync(path.join(folder,'rig-'+id+'.zip'),core.zip(results));
  const items=results.map(({name,image},i)=>({name:name.slice(0,-4),imgs:['data:image/png;base64,'+image.toString('base64')],sz:[[list[i].w,list[i].h]]}));
  fs.writeFileSync(path.join(folder,'rig-'+id+'.json'),JSON.stringify(items));
  fs.writeFileSync(path.join(folder,'pivots.json'),JSON.stringify(list.map(({data,...s})=>s),null,2)+'\n');
  console.log('split',id,list.length,'pieces');
}
const [cmd,...args]=process.argv.slice(2);
(async()=>{
  if(cmd==='refs'&&args[0])await refs(args[0]);
  else if(cmd==='split')await split(...args);
  else throw Error('Use refs <folder> or split <id> <file> <new-folder>');
})().catch(e=>{console.error(e.message);process.exitCode=1});
