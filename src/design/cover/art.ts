// @ts-nocheck
import { TXT } from "./glyphs";
// Dessin des couvertures : chaque outil laisse un relief (H), de l'or (G) et une teinte de fond (B).
export const W=340,HT=500,S=3,CX=160,CY=250,TAU=Math.PI*2;
const mk=()=>{const c=document.createElement('canvas');c.width=W*S;c.height=HT*S;const x=c.getContext('2d',{willReadFrequently:true});x.scale(S,S);x.lineJoin='round';x.lineCap='round';return x};
let H,G,B;
const all=f=>[H,G,B].forEach(f), g=v=>`rgb(${v},${v},${v})`;
const begin=()=>{H=mk();G=mk();B=mk();H.fillStyle=g(128);H.fillRect(0,0,W,HT);[G,B].forEach(c=>{c.fillStyle='#000';c.fillRect(0,0,W,HT)})};
const clip=(p,f)=>{all(c=>{c.save();c.clip(p)});f();all(c=>c.restore())};
const flat=(p,h,gold,ink)=>{H.fillStyle=g(h);H.fill(p);if(gold!=null){G.fillStyle=g(gold);G.fill(p)}if(ink!=null){B.fillStyle=g(ink);B.fill(p)}};
// un filet bombé : creux autour, puis relief en couches
const line=(p,w,{gold=255,top=205,gap=.5,low=92,cap='round',ink}={})=>{
  H.lineCap=G.lineCap=B.lineCap=cap;
  if(gap){H.strokeStyle=g(low);H.lineWidth=w+gap*2;H.stroke(p);G.strokeStyle='#000';G.lineWidth=w+gap*2;G.stroke(p)}
  for(let i=0;i<5;i++){const k=i/5;H.strokeStyle=g(Math.round(128+(top-128)*Math.sqrt(1-(1-(i+1)/5)**2)));H.lineWidth=w*(1-k);H.stroke(p)}
  G.strokeStyle=g(gold);G.lineWidth=w;G.stroke(p);if(ink!=null){B.strokeStyle=g(ink);B.lineWidth=w;B.stroke(p)}
};
// une forme pleine, bombée du bord vers le centre
const boss=(p,r,{gold=255,top=205,gap=.7,low=88}={})=>{
  H.save();if(gap){H.strokeStyle=g(low);H.lineWidth=gap*2;H.stroke(p);G.strokeStyle='#000';G.lineWidth=gap*2;G.stroke(p)}
  H.fillStyle=g(top);H.fill(p);H.clip(p);
  for(let i=0;i<5;i++){H.strokeStyle=g(Math.round(128+(top-128)*Math.sqrt(1-(1-(5-i)/5.5)**2)));H.lineWidth=2*r*(5-i)/5;H.stroke(p)}
  H.restore();G.fillStyle=g(gold);G.fill(p)};
const P=(pts,close)=>{const p=new Path2D();pts.forEach(([x,y],i)=>i?p.lineTo(x,y):p.moveTo(x,y));if(close)p.closePath();return p};
const circ=(x,y,r)=>{const p=new Path2D();p.arc(x,y,r,0,TAU);return p};
const rect=(x,y,w,h,r=0)=>{const p=new Path2D();if(r){p.moveTo(x+r,y);p.arcTo(x+w,y,x+w,y+h,r);p.arcTo(x+w,y+h,x,y+h,r);p.arcTo(x,y+h,x,y,r);p.arcTo(x,y,x+w,y,r);p.closePath()}else p.rect(x,y,w,h);return p};
const polar=(cx,cy,f,n=720)=>P(Array.from({length:n},(_,i)=>{const t=i/n*TAU,r=f(t);return[cx+r*Math.cos(t),cy+r*Math.sin(t)]}),1);
// calligraphie, tracée depuis le contour des lettres : rien n'est redessiné
const word=(k,cx,cy,w)=>{const[d,[a,b,c,e]]=TXT[k],s=w/(c-a),p=new Path2D();p.addPath(new Path2D(d),new DOMMatrix([s,0,0,s,cx-(a+c)/2*s,cy-(b+e)/2*s]));return{p,h:(e-b)*s}};
const write=(k,cx,cy,w,o={})=>{const q=word(k,cx,cy,w);boss(q.p,o.r||1.6,{gap:o.gap??.9,top:o.top||215,low:o.low||80,gold:o.gold??255});return q.h};

// --- Entrelacs : polygones, rayons au milieu des côtés, brins dessus-dessous
const ngon=(cx,cy,n,a,t0)=>{const R=a/(2*Math.sin(Math.PI/n));return Array.from({length:n},(_,i)=>{const t=t0+(i-.5)*TAU/n;return[cx+R*Math.cos(t),cy+R*Math.sin(t)]})};
const girih=(polys,deg,w,o={})=>{const c=Math.cos(deg*Math.PI/180),s=Math.sin(deg*Math.PI/180),strands=new Path2D(),overs=[];
  for(const q of polys){const n=q.length,e=q.map((A,i)=>{const Z=q[(i+1)%n],l=Math.hypot(Z[0]-A[0],Z[1]-A[1]),t=[(Z[0]-A[0])/l,(Z[1]-A[1])/l];return{m:[(A[0]+Z[0])/2,(A[1]+Z[1])/2],u:[t[0]*c-t[1]*s,t[1]*c+t[0]*s],v:[-t[0]*c-t[1]*s,-t[1]*c+t[0]*s]}});
    e.forEach((a,i)=>{const b=e[(i+1)%n],D=a.u[0]*b.v[1]-a.u[1]*b.v[0],k=((b.m[0]-a.m[0])*b.v[1]-(b.m[1]-a.m[1])*b.v[0])/D,X=[a.m[0]+a.u[0]*k,a.m[1]+a.u[1]*k];
      strands.moveTo(...a.m);strands.lineTo(...X);strands.lineTo(...b.m);const L=w*.95;overs.push(P([[a.m[0]-a.u[0]*L,a.m[1]-a.u[1]*L],[a.m[0]+a.u[0]*L,a.m[1]+a.u[1]*L]]))})}
  H.lineJoin=G.lineJoin='miter';line(strands,w,o);overs.forEach(p=>line(p,w,{...o,gap:Math.min(o.gap??.5,w*.17),cap:'butt'}));H.lineJoin=G.lineJoin='round'};
const tile12=(cx,cy,a,R)=>{const A=a/(2*Math.tan(Math.PI/12)),d=2*A+a,out=[],c12=[];
  for(let i=-4;i<5;i++)for(let j=-4;j<5;j++){const x=cx+d*(i+j/2),y=cy+d*j*Math.sqrt(3)/2;if(Math.hypot(x-cx,y-cy)>R+d)continue;c12.push([x,y]);out.push(ngon(x,y,12,a,0));
    for(const t of[0,60,120]){const k=t*Math.PI/180;out.push(ngon(x+d/2*Math.cos(k),y+d/2*Math.sin(k),4,a,k))}
    for(const t of[30,90]){const k=t*Math.PI/180,r=d/Math.sqrt(3);out.push(ngon(x+r*Math.cos(k),y+r*Math.sin(k),6,a,Math.PI/6))}}
  return[out,c12]};
const tile8=(cx,cy,a,nx,ny)=>{const d=a*(1+Math.SQRT2),out=[],c8=[],c4=[];for(let i=-nx;i<=nx;i++)for(let j=-ny;j<=ny;j++){const x=cx+i*d,y=cy+j*d;c8.push([x,y]);c4.push([x+d/2,y+d/2]);out.push(ngon(x,y,8,a,0),ngon(x+d/2,y+d/2,4,a,Math.PI/4))}return[out,c8,c4]};
const star=(x,y,n,R,r,t0=0)=>P(Array.from({length:n*2},(_,i)=>{const t=t0+i*Math.PI/n,q=i%2?r:R;return[x+q*Math.cos(t),y+q*Math.sin(t)]}),1);
const rosette=(x,y,n,R,o={})=>{for(let i=0;i<n;i++){const t=i*TAU/n+(o.t||0),p=new Path2D(),c=Math.cos(t),s=Math.sin(t),q=(u,v)=>[x+u*c-v*s,y+u*s+v*c],w=R*Math.tan(Math.PI/n)*.95;
  p.moveTo(...q(R*.22,0));p.bezierCurveTo(...q(R*.4,w*1.1),...q(R*.85,w*1.1),...q(R,0));p.bezierCurveTo(...q(R*.85,-w*1.1),...q(R*.4,-w*1.1),...q(R*.22,0));boss(p,R*.14,{gap:.4,...o})}boss(circ(x,y,R*.2),R*.12,{gap:.4,...o})};
// tresse à deux brins
const braid=(x,y,len,ang,n,amp,w,o)=>{const c=Math.cos(ang),s=Math.sin(ang),at=(u,f)=>{const v=amp*Math.sin(u/len*n*Math.PI+f);return[x+u*c-v*s,y+u*s+v*c]},run=(a,b,f)=>P(Array.from({length:Math.ceil((b-a)*2)+2},(_,i,q=Math.ceil((b-a)*2)+1)=>at(a+(b-a)*i/q,f)));
  line(run(0,len,0),w,o);line(run(0,len,Math.PI),w,o);const h=len/n;for(let k=0;k<=n;k+=2)line(run(Math.max(0,k*h-h*.3),Math.min(len,k*h+h*.3),0),w,{...o,cap:'butt'});
  for(let k=0;k<n;k++)boss(circ(x+(k+.5)*h*c,y+(k+.5)*h*s,amp*.26),.7,{...o,gap:.3})};
const braidFrame=(x,y,w,h,nx,ny,amp,t,o)=>{const m=amp+4;braid(x+m,y,w-2*m,0,nx,amp,t,o);braid(x+m,y+h,w-2*m,0,nx,amp,t,o);braid(x,y+m,h-2*m,Math.PI/2,ny,amp,t,o);braid(x+w,y+m,h-2*m,Math.PI/2,ny,amp,t,o);
  for(const[a,b]of[[x,y],[x+w,y],[x,y+h],[x+w,y+h]])boss(star(a,b,8,amp+1.8,(amp+1.8)*.765,Math.PI/8),1.4,o)};
// rinceau : une tige en spirale, ses demi-palmettes, une fleur au cœur
const leaf=(x,y,t,L,f,o)=>{const c=Math.cos(t),s=Math.sin(t),q=(u,v)=>[x+(u*c-v*f*s)*L,y+(u*s+v*f*c)*L],p=new Path2D();p.moveTo(...q(0,0));p.bezierCurveTo(...q(.15,.42),...q(.62,.52),...q(1,.12));p.bezierCurveTo(...q(1.02,.3),...q(1.2,.36),...q(1.28,.2));p.bezierCurveTo(...q(1.2,-.12),...q(.8,-.06),...q(.62,.08));p.bezierCurveTo(...q(.42,.16),...q(.2,.1),...q(0,0));boss(p,L*.13,{gap:.35,...o})};
const vine=(cx,cy,R,t0,dir,o={})=>{const T=Math.PI*3.1,at=u=>{const r=R*(1-.74*u),t=t0+dir*u*T;return[cx+r*Math.cos(t),cy+r*Math.sin(t),t,r]};
  line(P(Array.from({length:90},(_,i)=>at(i/89))),R*.055+.35,{gap:.35,...o});
  for(let i=0;i<8;i++){const u=.02+i*.115,[x,y,t,r]=at(u),tan=t+dir*Math.PI/2;leaf(x,y,tan+(i%2?-1:1)*dir*.7,R*(.5-.022*i),(i%2?-1:1)*dir,o)}
  rosette(cx,cy,6,R*.26,{t:t0,...o})};
const mandorla=(cx,cy,a,b,lobes,d)=>P(Array.from({length:960},(_,i)=>{const t=i/960*TAU,c=Math.cos(t),s=Math.sin(t),x=a*Math.sign(c)*Math.abs(c)**1.22,y=b*s,k=1+d*Math.abs(Math.sin(lobes*t/2))/Math.hypot(x,y);return[cx+x*k,cy+y*k]}),1);
const mirror=(f)=>{for(const[a,d]of[[1,1],[-1,1],[1,-1],[-1,-1]]){all(c=>{c.save();c.translate(CX,CY);c.scale(a,d);c.translate(-CX,-CY)});f();all(c=>c.restore())}};
const frame=(i,w,o)=>line(rect(10+i,10+i,300-2*i,480-2*i),w,o);

const ART={
 mamelouk(){ // cuir grenat : tresse, médaillon étoilé, deux cartouches
  frame(0,1.6);frame(3.4,.5);flat(rect(16,16,288,468),118,0,0);braidFrame(25,25,270,450,24,40,4.6,1.7,{});frame(24.2,.5);frame(27,1.5);
  const cy=250,R=101,edge=polar(CX,cy,t=>R+7*Math.abs(Math.sin(8*t)));
  line(polar(CX,cy,t=>R+4+7*Math.abs(Math.sin(8*t))),.6);line(edge,2);
  for(let i=0;i<16;i++){const t=(i+.5)*TAU/16;if(Math.abs(Math.cos(t))>.9)continue;boss(circ(CX+(R+17)*Math.cos(t),cy+(R+17)*Math.sin(t),1.5),1,{gap:.3})}
  const ring=circ(CX,cy,R-6);flat(ring,84,0,255);clip(ring,()=>{const a=15.2,[q,c]=tile12(CX,cy,a,R);girih(q,63,2.5);c.forEach(([x,y])=>rosette(x,y,12,a*.62))});line(ring,1.6);
  for(const[y,k,w]of[[92,'v',132],[408,'a',178]]){const w2=106,h=31,n=11,cart=d=>{const p=new Path2D(),a=w2-d,b=h-d,m=n+d*.35;p.moveTo(CX-a+m,y-b);p.lineTo(CX+a-m,y-b);p.arc(CX+a,y-b,m,Math.PI,Math.PI/2,true);p.lineTo(CX+a,y+b-m);p.arc(CX+a,y+b,m,-Math.PI/2,Math.PI,true);p.lineTo(CX-a+m,y+b);p.arc(CX-a,y+b,m,0,-Math.PI/2,true);p.lineTo(CX-a,y-b+m);p.arc(CX-a,y-b,m,Math.PI/2,0,true);p.closePath();return p},c=cart(3.4);line(cart(0),.6);
   flat(c,90,0,255);line(c,1.8);write(k,CX,y,w,{r:k=='a'?.8:1.3,gap:.5})}
 },
 shamsa(){ // maroquin nuit : amande ottomane, pendentifs, écoinçons
  frame(0,.6);frame(2.6,2);frame(5.4,.5);frame(15,.5);frame(17,1.1);
  for(let i=0;i<44;i++){const x=22.5+i*275/43;for(const y of[20.7,479.3])boss(circ(x,y,1.5),1,{gap:.3})}for(let i=1;i<71;i++){const y=20.7+i*458.6/71;for(const x of[20.7,299.3])boss(circ(x,y,1.5),1,{gap:.3})}
  const field=rect(29,29,262,442);
  const m=mandorla(CX,CY,86,132,28,5.5);flat(m,82,0,255);
  clip(m,()=>mirror(()=>{vine(CX+31,CY-72,23,2.2,1);vine(CX+13,CY-107,12,2,-1);vine(CX+63,CY-38,17,2.6,-1);leaf(CX+66,CY-3,-.9,17,1);leaf(CX+59,CY-66,-1.2,15,-1);leaf(CX+36,CY-104,-1.6,13,-1);rosette(CX,CY-76,8,8);rosette(CX,CY-122,6,5)}));
  line(m,2.2);line(mandorla(CX,CY,92,139,28,5.5),.6);
  const c=polar(CX,CY,t=>48+3*Math.abs(Math.sin(6*t)));flat(c,128,0,0);line(c,1.7);write('v1',CX,CY-20,52,{r:1,gap:.4});write('v2',CX,CY+17,52,{r:1,gap:.4});
  for(const s of[-1,1]){const y=CY+s*168,q=mandorla(CX,y,13,20,12,2.2);flat(q,84,0,255);line(q,1.3);rosette(CX,y,8,8.5);line(P([[CX,CY+s*146],[CX,CY+s*149]]),1.4)}
  clip(field,()=>mirror(()=>{const e=mandorla(29,29,78,112,28,5.5);flat(e,82,0,255);clip(e,()=>{vine(54,57,24,.6,1);vine(41,101,15,-1,-1);vine(82,41,14,1.8,-1);vine(36,128,8,-1,1);rosette(33,33,8,9)});line(e,2);line(mandorla(29,29,84,119,28,5.5),.6)}));
  line(field,1.5);
 },
 fes(){ // cuir fauve : entrelacs à froid sur tout le plat, un seul médaillon doré
  frame(0,.9);frame(3,2.2,{gold:0,top:170});frame(12,.7);
  const f=rect(26,26,268,448),a=20.2,[q,c8,c4]=tile8(CX,CY,a,4,6);
  clip(f,()=>{flat(f,104,0,0);girih(q,67.5,3.9,{gold:0,top:196,low:62,gap:.7});c8.forEach(([x,y])=>boss(star(x,y,8,4.6,3.5,Math.PI/8),1.3,{gap:.5}));c4.forEach(([x,y])=>boss(circ(x,y,1.5),1,{gap:.4}))});line(f,1.4);
  const e=(r)=>star(CX,CY,8,r,r*.7654,Math.PI/8);flat(e(100),128,0,0);line(e(96),.7);line(e(91.5),2.4);flat(e(86),118,0,0);
  const c=circ(CX,CY,61);line(c,.7);write('k1',CX,CY-20,86,{r:1.6});write('k2',CX,CY+22,88,{r:1.6});
 },
 kiswa(){ // soie noire tissée ton sur ton, bandeau brodé au fil d'or
  B.fillStyle='#000';
  const chev=(y0,h)=>{for(let y=y0;y<y0+h+40;y+=19){const z=(d)=>P(Array.from({length:30},(_,i)=>[-10+i*13,y+d+(i%2?0:10)]));B.strokeStyle='#fff';B.lineCap='butt';B.lineJoin='miter';B.lineWidth=5.5;B.stroke(z(0));B.lineWidth=1.2;B.stroke(z(6));B.stroke(z(-6));H.lineJoin='miter';H.strokeStyle=g(139);H.lineWidth=5.5;H.stroke(z(0));H.lineWidth=1.2;H.stroke(z(6));H.stroke(z(-6))}};
  chev(-20,540);
  const y=116,h=128,b=rect(-2,y,W+4,h);flat(b,112,0,0);
  for(const[d,w]of[[3,3.2],[8,.9],[h-3,3.2],[h-8,.9]])line(P([[-5,y+d],[W+5,y+d]]),w);
  const n=17,st=W/n;for(let i=-1;i<=n;i++)for(const yy of[y+15,y+h-15]){boss(P([[i*st+st/2,yy-4.6],[i*st+st/2+6.4,yy],[i*st+st/2,yy+4.6],[i*st+st/2-6.4,yy]],1),1.6,{gap:.3})}
  for(const d of[22.5,h-22.5])line(P([[-5,y+d],[W+5,y+d]]),1.3);
  write('v',CX+6,y+h/2+1,190,{r:2.1,top:235,gap:.4});
  const px=CX+6,py=366,s=(r)=>star(px,py,8,r,r*.7654,Math.PI/8);flat(s(62),112,0,0);line(s(59),2.6);line(s(53),.8);clip(s(51),()=>{const[q]=tile8(px,py,15,3,3);girih(q,67.5,2.4)});
 },
 epure(){ // maroquin vert, un double filet, le titre et rien d'autre
  frame(6,.55);frame(9,1.5);
  write('n1',CX+4,184,142,{r:2,gap:.7,low:98});write('n2',CX-2,322,122,{r:2,gap:.7,low:98});
 }};
export const drawArt=id=>{begin();ART[id]();const o=H.getImageData(0,0,W*S,HT*S),a=o.data,b=G.getImageData(0,0,W*S,HT*S).data,c=B.getImageData(0,0,W*S,HT*S).data;for(let i=0;i<a.length;i+=4){a[i+1]=b[i];a[i+2]=c[i]}return o};
