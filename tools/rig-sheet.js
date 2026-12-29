'use strict';
// Width, height, visible bounds (right/bottom exclusive), normalized joint in the original rig.
// Rebuild from the game's template with rig-sheet.cjs refs <folder> --refresh.
const RigSheet=(()=>{
  const target={"f_head":[136,206,0,0,136,206,0.5,0.89,0.503893],"f_torso":[163,242,0,0,163,242,0.5,1,0.495706],"f_hips":[148,134,0,0,148,134,0.5,0,0.500563],"f_uarm":[62,221,0,0,62,197,0.5,0.11,0.409393],"f_farm":[53,202,0,0,53,202,0.5,0.1,0.515538],"f_thigh":[73,187,0,0,73,187,0.5,0.14,0.494435],"f_shin":[63,227,0,0,63,227,0.5,0.1,0.477861],"s_head":[138,197,0,0,138,197,0.42,0.89,0.369778],"s_torso":[115,247,0,0,115,247,0.5,1,0.585],"s_hips":[107,133,0,0,107,133,0.5,0,0.311137],"s_uarm":[72,214,0,0,72,191,0.5,0.11,0.562908],"s_farm":[61,199,0,0,61,199,0.5,0.1,0.360174],"s_thigh":[80,191,0,0,80,191,0.5,0.14,0.508203],"s_shin":[107,218,0,0,107,218,0.38,0.1,0.337227],"b_head":[135,204,0,0,135,204,0.5,0.89,0.497386],"b_torso":[163,242,0,0,163,242,0.5,1,0.49954],"b_hips":[149,135,0,0,149,135,0.5,0,0.498602],"b_uarm":[67,220,0,0,67,196,0.5,0.11,0.426251],"b_farm":[55,202,0,0,55,202,0.5,0.1,0.464171],"b_thigh":[73,187,0,0,73,187,0.5,0.14,0.499572],"b_shin":[81,221,0,0,81,221,0.5,0.1,0.410494],"f_face0":[133,206,0,0,133,206,0.5,0.89,0.503317],"f_face1":[133,206,0,0,133,206,0.5,0.89,0.503317],"f_face2":[132,206,0,0,132,206,0.5,0.89,0.503788],"f_face3":[133,206,0,0,133,206,0.5,0.89,0.502211],"f_face4":[133,206,0,0,133,206,0.5,0.89,0.502875],"f_face5":[133,206,0,0,133,206,0.5,0.89,0.503759],"f_face6":[133,206,0,0,133,206,0.5,0.89,0.504423],"f_face7":[133,206,0,0,133,206,0.5,0.89,0.50199],"s_face0":[136,197,0,0,136,197,0.42,0.89,0.36981],"s_face1":[136,197,0,0,136,197,0.42,0.89,0.369377],"s_face2":[135,197,0,0,135,197,0.42,0.89,0.371678],"s_face3":[135,197,0,0,135,197,0.42,0.89,0.368845],"s_face4":[136,197,0,0,136,197,0.42,0.89,0.369593],"s_face5":[135,197,0,0,135,197,0.42,0.89,0.370588],"s_face6":[135,197,0,0,135,197,0.42,0.89,0.370588],"s_face7":[136,197,0,0,136,197,0.42,0.89,0.370242]};
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

  // Use whitespace, not fixed cell coordinates. Each row has its own horizontal spacing.
  function bands(profile,n,span,label) {
    const pitch=profile.length/n, groups=[];
    let start=-1,last=-1;
    for(let i=0;i<profile.length;i++){
      if(profile[i]<=Math.max(1,span*.007))continue;
      if(start<0)start=i;
      else if(i-last>pitch*.045+1){groups.push([start,last+1]);start=i}
      last=i;
    }
    if(start>=0)groups.push([start,last+1]);
    const live=groups.filter(([a,b])=>b-a>=pitch*.065&&profile.slice(a,b).reduce((x,y)=>x+y,0)>span*pitch*.004);
    if(live.length!==n)throw Error(label+' พบ '+live.length+' จาก '+n+' ส่วน ตรวจจำนวนชิ้นและช่องว่างสีขาว');
    return live.map(([a,b],i)=>[Math.max(0,a-Math.min(Math.ceil(.06*pitch),i?(a-live[i-1][1])>>1:a)),
      Math.min(profile.length,b+Math.min(Math.ceil(.06*pitch),i+1<n?(live[i+1][0]-b)>>1:profile.length-b))]);
  }

  // Find background from the cell perimeter. Enclosed pale eyes and teeth are retained.
  function extract(rgba,W,rect,threshold,key) {
    const [x0,y0,x1,y1]=rect,w=x1-x0,h=y1-y0,N=w*h;
    const color=new Uint8ClampedArray(N*4),ink=new Uint8Array(N),flags=new Uint8Array(N),fifo=new Int32Array(N);
    let tail=0;
    for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
      const j=4*((y+y0)*W+x+x0);
      color.set(rgba.subarray(j,j+4),i*4);
      ink[i]=(255-Math.min(rgba[j],rgba[j+1],rgba[j+2]))*rgba[j+3]/255;
      if((x===0||x===w-1||y===0||y===h-1)&&ink[i]<=threshold){flags[i]=1;fifo[tail++]=i}
    }
    function add(i,flag){
      if(!flags[i]&&(flag!==1||ink[i]<=threshold)){flags[i]=flag;fifo[tail++]=i}
    }
    function fill(flag){
      for(let head=0;head<tail;head++){
        const i=fifo[head],x=i%w;
        if(x)add(i-1,flag);
        if(x+1<w)add(i+1,flag);
        if(i>=w)add(i-w,flag);
        if(i+w<N)add(i+w,flag);
      }
    }
    fill(1);
    let l=w,r=-1,t=h,b=-1;
    for(let i=0;i<N;i++){
      if(flags[i])continue;
      tail=0;add(i,2);fill(2);
      if(tail<Math.max(5,N*.0008)){
        for(let n=0;n<tail;n++)flags[fifo[n]]=1;
        continue;
      }
      for(let n=0;n<tail;n++){
        const p=fifo[n],x=p%w,y=p/w|0;
        l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
      }
    }
    if(r-l<3||b-t<4)throw Error('ชิ้นไม่สมบูรณ์ '+key);
    const sw=r-l+1,sh=b-t+1,data=new Uint8ClampedArray(sw*sh*4);
    for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
      const p=y*w+x,i=4*((y-t)*sw+x-l);
      if(flags[p]!==2)continue;
      data.set(color.subarray(p*4,p*4+4),i);
      if(data[i+3]===255&&ink[p]<150&&[p-1,p+1,p-w,p+w].some(q=>flags[q]===1)){
        // Remove the white matte at anti-aliased edges, preserving the hue.
        const a=Math.max(.12,ink[p]/150);
        data[i+3]=Math.round(255*a);
        for(let c=i;c<i+3;c++)data[c]=255-(255-data[c])/a;
      }
    }
    return {data,sw,sh,source:[x0+l,y0+t,sw,sh]};
  }

  // Position the visible part around the same joint as the template. Account for
  // asymmetric necks, ankles and transparent padding before fitting it to the canvas.
  function place(key,src){
    const [w,h,l,t,r,b,u,v,center]=target[key];
    const px=u*w,py=v*h;
    const ax=(px-l)/(r-l),ay=(py-t)/(b-t);
    const observed=joint(src.data,src.sw,src.sh,ay);
    const jointX=clamp(ax+clamp(observed-center,-.12,.12),.15,.85);
    const dw=Math.max(1,Math.round(Math.min(r-l,px/jointX,(w-px)/(1-jointX))));
    const dh=b-t;
    const x=clamp(Math.round(px-jointX*dw),0,w-dw),y=clamp(Math.round(py-ay*dh),0,h-dh);
    return {...src,key,w,h,x,y,dw,dh,pivot:[px,py],joint:[jointX,ay]};
  }
  function joint(data,w,h,ay){
    let total=0,count=0;
    const a=clamp(ay,.045,.955);
    for(let y=Math.floor((a-.04)*h);y<Math.ceil((a+.04)*h);y++){
      let l=w,r=-1;
      for(let x=0;x<w;x++)if(data[4*(y*w+x)+3]>=100){l=Math.min(l,x);r=x}
      if(r>l){total+=(l+r+1)/(2*w);count++}
    }
    return count?total/count:.5;
  }
  function plan(rgba,W,H,threshold=32){
    if(W<400||H<300||W*H>50e6||rgba.length!==4*W*H)throw Error('ใช้ภาพอย่างน้อย 400 × 300 และไม่เกิน 50 ล้านพิกเซล');
    const mask=new Uint8Array(W*H),rows=new Uint32Array(H),list=[];
    for(let i=0,j=0;i<mask.length;i++,j+=4){
      if((255-Math.min(rgba[j],rgba[j+1],rgba[j+2]))*rgba[j+3]>255*threshold){
        mask[i]=1;rows[i/W|0]++;
      }
    }
    for(const [n,[t,b]] of bands(rows,5,W,'แถว').entries()){
      const cols=new Uint32Array(W);
      for(let y=t;y<b;y++)for(let x=0;x<W;x++)cols[x]+=mask[y*W+x];
      for(const [l,r] of bands(cols,n<3?7:8,b-t,'แถว '+(n+1))){
        const key=Object.keys(target)[list.length];
        list.push(place(key,extract(rgba,W,[l,t,r,b],threshold,key)));
      }
    }
    return list;
  }

  // PNG data is already compressed. Store entries in a standard portable ZIP.
  function zip(files){
    const table=Uint32Array.from({length:256},(_,i)=>{
      let x=i;
      for(let j=0;j<8;j++)x=x&1?0xedb88320^(x>>>1):x>>>1;
      return x>>>0;
    });
    const names=files.map(f=>new TextEncoder().encode(f.name));
    const bytes=new Uint8Array(files.reduce((sum,f,i)=>sum+76+2*names[i].length+f.image.length,22));
    const dv=new DataView(bytes.buffer);
    let p=0;
    const u16=x=>{dv.setUint16(p,x,true);p+=2},u32=x=>{dv.setUint32(p,x,true);p+=4};
    const put=a=>{bytes.set(a,p);p+=a.length};
    const entries=files.map(({image},i)=>{
      const pos=p;
      let crc=0xffffffff;
      for(const b of image)crc=table[(crc^b)&255]^(crc>>>8);
      const fields=()=>{
        u16(20);u16(0x800);u16(0);u16(0);u16(33);u32(~crc);
        u32(image.length);u32(image.length);u16(names[i].length);u16(0);
      };
      u32(0x04034b50);fields();put(names[i]);put(image);
      return ()=>{u32(0x02014b50);u16(20);fields();u16(0);u16(0);u16(0);u32(0);u32(pos);put(names[i])};
    });
    const start=p;
    for(const write of entries)write();
    const size=p-start;
    u32(0x06054b50);u16(0);u16(0);u16(files.length);u16(files.length);u32(size);u32(start);u16(0);
    return bytes;
  }
  return {plan,target,zip,joint};
})();
if(typeof module!=='undefined')module.exports=RigSheet;
