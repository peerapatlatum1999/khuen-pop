(function(G){
const N=60,map=[...Array(N)].map(()=>Array(N).fill('.'));
const fill=(x,y,w,h,t)=>{for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)map[j][i]=t};
fill(2,44,57,15,'r');fill(2,16,15,25,'g');fill(44,16,15,25,'g');fill(19,1,23,13,'t');
for(let y=17;y<41;y+=3)for(let x=3;x<58;x+=3)if(x<16||x>44)fill(x,y+(x%2),1,1,'b');
for(let y=47;y<57;y+=5)for(let x=7;x<56;x+=9)fill(x,y,2,2,'h');
fill(0,0,60,1,'#');fill(0,59,60,1,'#');fill(0,0,1,60,'#');fill(59,0,1,60,'#');
fill(18,1,1,14,'#');fill(42,1,1,14,'#');fill(18,14,25,1,'#');fill(29,14,3,1,'t');fill(18,6,1,3,'t');fill(42,6,1,3,'t');
const house=(x,y,s)=>{fill(x,y,6,5,'#');fill(x+1,y+1,4,3,'f');if(s){fill(x,y+1,1,2,'f');fill(x+5,y+2,1,2,'f')}else{fill(x+1,y,2,1,'f');fill(x+3,y+4,2,1,'f')}};
[[20,24,1],[35,18,0],[20,34,0],[36,35,1],[27,18,1],[36,26,0],[27,3,0]].forEach(h=>house(...h));
fill(22,31,6,1,'#');fill(32,45,1,4,'#');fill(14,23,4,1,'#');fill(43,42,6,1,'#');
const marks={shrine:[[11,13],[49,13],[11,30],[34,30],[49,38],[11,47],[26,55]],pole:[[26,21],[49,30],[11,38],[34,47],[49,55]],gate:[[11,1],[49,1]],dog:[[30,26],[11,22],[42,50]]};
for(const k in marks)for(const[x,y]of marks[k])map[y][x]=k=='gate'?'#':'.';
const solid=(x,y)=>{const t=(map[y|0]||[])[x|0];return !t||t=='#'||t=='h'};
const free=(x,y)=>[[-.3,-.3],[.3,-.3],[-.3,.3],[.3,.3]].every(([a,b])=>!solid(x+a,y+b));
function move(p,dx,dy,dt){const l=Math.hypot(dx,dy);if(!l)return;const s=(p.role=='killer'?4.4:4)*Math.min(dt,.1)/l;
 if(free(p.x+dx*s,p.y))p.x+=dx*s;if(free(p.x,p.y+dy*s))p.y+=dy*s}
function sees(p,tx,ty){const k=p.role=='killer',dx=tx+.5-p.x,dy=ty+.5-p.y,d=Math.hypot(dx,dy);
 if(d>(k?10:5))return false;
 if(k&&d>1.5&&Math.cos(Math.atan2(dy,dx)-p.face)<Math.cos(50*Math.PI/180))return false;
 for(let s=.2;s<d;s+=.2){const x=(p.x+dx*s/d)|0,y=(p.y+dy*s/d)|0;if(x==tx&&y==ty)break;if(solid(x,y)||map[y][x]=='b')return false}
 return true}
G.M={N,map,marks,move,sees};
})(typeof module=='object'?module.exports:window);
