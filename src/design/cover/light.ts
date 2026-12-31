// @ts-nocheck
import { drawArt, HT, S, W } from "./art";
// Lumière : une passe calcule le relief et le grain, l'autre éclaire le cuir et l'or.
const VS=`#version 300 es
in vec2 p;out vec2 v;uniform float fl;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5*fl);gl_Position=vec4(p,0,1);}`;
const NOISE=`
vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
float n1(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i).x,h2(i+vec2(1,0)).x,f.x),mix(h2(i+vec2(0,1)).x,h2(i+vec2(1)).x,f.x),f.y);}
float fbm(vec2 p){return n1(p)*.5+n1(p*2.1+7.)*.27+n1(p*4.3+3.)*.15+n1(p*8.7)*.08;}
float cell(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y),r=g+h2(i+g)*.85-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}return sqrt(b)-sqrt(a);}`;
const F1=`#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D t;uniform float silk,grain;${NOISE}
float relief(vec2 u){vec4 a=texture(t,u,.6);vec2 q=u*vec2(340,500);float r=a.r*5.2;
 if(silk<.5){vec2 w=q+vec2(fbm(q*.05),fbm(q*.05+9.))*7.;float c=smoothstep(0.,.42,cell(w*.62*grain)),d=smoothstep(0.,.5,cell(w*1.7*grain+4.));r+=(c*.34+d*.12+fbm(q*.03)*3.)*mix(1.,.16,a.g)+a.g*fbm(q*.35)*.16;}
 else{float k=6.2832;float weave=sin(q.x*k*.9)*sin(q.y*k*.9);r+=(1.-a.g)*weave*.11;r+=a.g*.42*abs(sin((q.x*.55+q.y)*k*.42));r+=fbm(q*.02)*5.;}
 float e=min(min(q.x,340.-q.x),min(q.y,500.-q.y));r-=2.6*pow(1.-clamp(e/5.,0.,1.),2.);
 float j=(q.x-323.)/3.6;r-=2.6*exp(-j*j);return r;}
void main(){vec2 e=vec2(.42/340.,.42/500.);float c=relief(v);
 float x=relief(v+vec2(e.x,0))-relief(v-vec2(e.x,0)),y=relief(v+vec2(0,e.y))-relief(v-vec2(0,e.y));
 vec3 n=normalize(vec3(-x,-y,1.5));float s=texture(t,v,.6).r,b=texture(t,v,3.6).r;
 float ao=clamp(1.-(b-s)*2.3,.25,1.);o=vec4(n.xy*.5+.5,ao,fract(c*.5+.5));}`;
const F2=`#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D t,m;uniform vec3 col,ink;uniform vec2 light;uniform float silk;${NOISE}
void main(){vec4 a=texture(t,v,.0),k=texture(m,v);vec3 n=vec3(k.xy*2.-1.,0);n.z=sqrt(max(.05,1.-dot(n.xy,n.xy)));
 vec2 q=vec2(v.x*.68,v.y);vec3 L=normalize(vec3(light.x*.68-q.x,light.y-q.y,.62)),V=normalize(vec3(.34-q.x,.5-q.y,2.2)),h=normalize(L+V);
 float fall=1./(.55+1.1*dot(vec2(light.x*.68,light.y)-q,vec2(light.x*.68,light.y)-q)),d=max(dot(n,L),0.),nh=max(dot(n,h),0.);
 float mott=fbm(q*9.)*.5+fbm(q*34.)*.22;vec3 base=mix(col,ink,a.b*(1.-silk));base*=.5+mott*.42;
 vec3 lea=base*(.3+1.05*d*fall*1.25)*k.z;lea+=(vec3(.9,.93,1.)*.10+base*.5)*pow(nh,14.)*fall*k.z*.3+vec3(1.,.96,.9)*pow(nh,70.)*.07*fall;
 if(silk>.5){float sa=a.b;lea=col*(.3+.8*d*fall)*k.z+vec3(.62,.64,.7)*mix(.008,.075,sa)*pow(nh,mix(6.,16.,sa))*fall;}
 vec3 r=reflect(-V,n);float env=.07+.42*smoothstep(-.5,.75,-r.y+.25*(light.x-.5))+.95*exp(-pow((r.x*.9+r.y*.55+.5*(q.x-light.x*.68)+.12)*3.1,2.));
 vec3 au=vec3(.9,.56,.19);vec3 gold=au*(env*.62+.38*d*fall)*mix(.62,1.,k.z)+vec3(1.,.82,.5)*(pow(nh,34.)*.5*fall);
 gold*=.9+.18*fbm(q*46.);float wear=smoothstep(.76,.9,fbm(q*120.)+.12*fbm(q*7.));
 float g=smoothstep(.35,.75,a.g)*(1.-wear*.35*(1.-silk));vec3 c=mix(lea,gold,g);
 float dl=min(min(v.x*340.,(1.-v.x)*340.),min(v.y,1.-v.y)*500.);c*=mix(.72,1.,smoothstep(0.,3.5,dl));
 c=c/(1.+max(max(c.r,c.g),c.b)*.12);o=vec4(pow(max(c,0.),vec3(1./2.2)),1);}`;
const lin=h=>[1,3,5].map(i=>(parseInt(h.slice(i,i+2),16)/255)**2.2);
let gl,cv,p1,p2,cache={};
export const setup=()=>{cv=document.createElement('canvas');cv.width=W*S;cv.height=HT*S;gl=cv.getContext('webgl2',{antialias:false,preserveDrawingBuffer:true});if(!gl)return false;
 const prog=f=>{const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(h));gl.attachShader(p,h)}gl.bindAttribLocation(p,0,'p');gl.linkProgram(p);return{p,u:n=>gl.getUniformLocation(p,n)}};
 p1=prog(F1);p2=prog(F2);const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 cv.addEventListener('webglcontextlost',e=>{e.preventDefault();gl=null});return true};
const tex=(d)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);if(d)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,d);else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W*S,HT*S,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 if(d)gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,d?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t};
// rend la couverture dans le contexte 2D donné ; light : position de la lampe, 0 à 1
export const render=(D,tint,light,ctx)=>{if(!gl)return false;const silk=D.silk?1:0;gl.viewport(0,0,W*S,HT*S);let c=cache[D.id];
 if(!c){c=cache[D.id]={art:tex(drawArt(D.id)),map:tex()};const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,c.map,0);gl.useProgram(p1.p);gl.bindTexture(gl.TEXTURE_2D,c.art);gl.uniform1i(p1.u('t'),0);gl.uniform1f(p1.u('silk'),silk);gl.uniform1f(p1.u('grain'),D.grain||1);gl.uniform1f(p1.u('fl'),-1);gl.drawArrays(gl.TRIANGLES,0,3);gl.bindFramebuffer(gl.FRAMEBUFFER,null)}
 gl.useProgram(p2.p);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,c.map);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,c.art);gl.uniform1i(p2.u('t'),0);gl.uniform1i(p2.u('m'),1);gl.uniform1f(p2.u('silk'),silk);gl.uniform1f(p2.u('fl'),1);
 gl.uniform3fv(p2.u('col'),lin(tint[1]));gl.uniform3fv(p2.u('ink'),lin(tint[2]));gl.uniform2fv(p2.u('light'),light);gl.drawArrays(gl.TRIANGLES,0,3);ctx.drawImage(cv,0,0,ctx.canvas.width,ctx.canvas.height);return true};
// rend la mémoire graphique au téléphone quand le livre est rouvert
export const release=()=>{gl?.getExtension("WEBGL_lose_context")?.loseContext();gl=null;cache={}};
