import*as S from"three";import{placePower as Q}from"../../bombay/power.js";const g={n:240,near:150,draw:170,seat:[70,150],first:28,flush:[16,25],speed:[4,18],land:[50,150],awayVan:40,fly:[12,16],hov:.6,idle:[8,22],rows:[6,14],colour:1777447,scale:1.2},N=.3048,X=.35,Z=.7,q=14;function R(){const t=[0,.03,.17],l=[-.055,.04,-.2],r=[.055,.04,-.2],f=[0,-.04,-.01],a=[[t,r,l,0,[1,.85,.85]],[t,l,f,0,[.8,.7,.45]],[t,f,r,0,[.8,.45,.7]],[[.03,.04,.05],[.34,.04,-.06],[.03,.04,-.07],1,[1,.95,1]],[[-.03,.04,.05],[-.03,.04,-.07],[-.34,.04,-.06],-1,[1,1,.95]]],y=[],u=[];for(const[h,p,c,i,w]of a)[h,p,c].forEach((x,U)=>{y.push(...x),u.push(i,i&&Math.abs(x[0])>.2?1:0,w[U])});const v=new S.InstancedBufferGeometry;return v.setAttribute("position",new S.Float32BufferAttribute(y,3)),v.setAttribute("aW",new S.Float32BufferAttribute(u,3)),v}const tt=`
attribute vec3 aW;
attribute vec4 iFrom, iTo, iF0, iF1, iFly, iSeed, iMode;
uniform float uT, uFar, uScale, uHov; uniform vec3 uVan;
varying float vShade, vWing;
#include <fog_pars_vertex>
const float PI = 3.14159265, HOVH = ${Z.toFixed(2)};
float h1(float n) { return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
vec3 bez(vec3 a, vec3 b, vec3 c, vec3 d, float u) { float v = 1.0 - u; return v * v * v * a + 3.0 * v * v * u * b + 3.0 * v * u * u * c + u * u * u * d; }
float wrap(float a) { return mod(a + PI, 2.0 * PI) - PI; }
// the flock's path at u (0 take-off, 1 over the new perch): the same for every bird of one flight (iF0.w its start)
vec3 flock(float u) {
  vec3 F0 = iF0.xyz, F1 = iF1.xyz + vec3(0.0, HOVH, 0.0), fl = vec3(iFly.x, 0.0, iFly.y);
  vec2 d = F1.xz - F0.xz; float L = max(length(d), 1.0); d /= L;
  float fr = h1(iF0.w * 0.37);
  vec3 side = vec3(-d.y, 0.0, d.x) * sign(iFly.z + 1e-4);
  vec3 b1 = F0 + fl * 14.0 + vec3(0.0, 6.0 + 7.0 * fr, 0.0);   // the burst: up and away from what flushed them
  vec3 b2 = F1 + normalize(side * 0.8 + vec3(d.x, 0.0, d.y) * 0.6) * (10.0 + 0.08 * L) + vec3(0.0, 4.0 + 4.0 * fr, 0.0);
  vec3 p = bez(F0, b1, b2, F1, u);
  float env = sin(PI * u); env *= env;
  float th = 2.0 * PI * iFly.z * u + fr * 6.283;               // the wheel: a loop the flock swings through
  p.xz += iFly.w * env * vec2(cos(th) - cos(fr * 6.283), sin(th) - sin(fr * 6.283));
  return p;
}
// one bird: the flock's path, its own perches' offsets eased in and out, a loose spread and a wander
vec3 bird(float u) {
  float s = smoothstep(0.0, 1.0, u), env = smoothstep(0.0, 0.2, u) * (1.0 - smoothstep(0.75, 0.97, u));
  vec3 p = flock(u) + (iFrom.xyz - iF0.xyz) * (1.0 - s) + (iTo.xyz - iF1.xyz) * s;
  p += (iSeed.xyz - 0.5) * vec3(5.0, 2.0, 5.0) * env;
  p += vec3(sin(uT * 0.7 + iSeed.w * 9.0), 0.5 * sin(uT * 1.3 + iSeed.x * 7.0), cos(uT * 0.8 + iSeed.y * 8.0)) * 1.1 * env;
  return p;
}
void main() {
  vWing = abs(aW.x); vShade = aW.z;
  if (iMode.y < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float t = uT - iF0.w - iMode.z, D = iF1.w, sd = iSeed.x * 17.0 + iSeed.y * 5.0;
  vec3 pos; float yaw, pitch = 0.0, roll = 0.0, open = 0.0, th = 0.0;
  if (t < 0.0 || t > D + uHov) {
    // ---- sitting
    bool after = t >= 0.0;
    vec4 P = after ? iTo : iFrom;
    float k = after ? iMode.x : iMode.w, tl = after ? t - D - uHov : 1e4;
    float T = 6.0, wf = uT / T + iSeed.y * 7.0, n = floor(wf), f = fract(wf) * T;
    // turning round (on a wire: face the other way; elsewhere: a look aside too), not just after landing
    float a0 = h1(n - 1.0 + sd), a1 = h1(n + sd);
    float turn0 = a0 < 0.22 ? PI : (k > 0.5 && a0 > 0.85 ? (a0 - 0.92) * 9.0 : 0.0);
    float turn1 = a1 < 0.22 ? PI : (k > 0.5 && a1 > 0.85 ? (a1 - 0.92) * 9.0 : 0.0);
    yaw = P.w + mix(turn0, turn1, smoothstep(0.0, 0.35, f)) * smoothstep(1.5, 3.0, tl);
    // the odd one hops along a step and back
    float b0 = h1(n * 1.7 + sd + 3.0), b1 = h1(n * 1.7 - 1.7 + sd + 3.0);
    float o1 = b0 < 0.07 ? -0.28 : (b0 > 0.93 ? 0.28 : 0.0), o0 = b1 < 0.07 ? -0.28 : (b1 > 0.93 ? 0.28 : 0.0);
    float along = mix(o0, o1, smoothstep(0.05, 0.3, f)) * smoothstep(2.0, 3.0, tl), y = 0.0;
    if (o0 != o1 && f < 0.35) { float hp = sin(PI * clamp(f / 0.35, 0.0, 1.0)); y += 0.12 * hp; open = max(open, 0.45 * hp); pitch += 0.3 * hp; }
    // landed: a shuffle along the perch, the wings folding with a flick
    along += 0.11 * exp(-tl * 3.0) * sin(tl * 13.0) * (iSeed.z - 0.5) * 2.0;
    open = max(open, exp(-tl * 7.0) + 0.75 * exp(-pow((tl - 0.6) / 0.07, 2.0)));
    // bobbing (cooing): some, sometimes, a quick run of nods
    float coo = step(0.72, h1(floor(uT / 4.0 + iSeed.w * 9.0) + sd));
    pitch -= 0.55 * coo * pow(max(0.0, sin(uT * 9.0 + sd)), 6.0);
    // a stretch now and then
    float st = uT / 2.5 + iSeed.z * 11.0;
    open = max(open, 0.7 * step(0.985, h1(floor(st) + sd * 1.3)) * sin(PI * fract(st)));
    // the perch moves: the wire sways as one wave along the span, a branch less
    y += k < 0.5 ? 0.035 * sin(uT * 1.6 + dot(P.xz, vec2(0.21, 0.13))) : 0.02 * sin(uT * 1.1 + sd);
    // flushed and waiting its turn: crouched, wings half up
    if (!after && uT >= iF0.w) { float al = smoothstep(0.0, 0.15, uT - iF0.w); y -= 0.03 * al; pitch -= 0.15 * al; open = max(open, 0.3 * al); }
    float yb = P.w;
    pos = P.xyz + vec3(cos(yb), 0.0, -sin(yb)) * along + vec3(0.0, y, 0.0);
    th = 0.55 + 0.45 * sin(uT * 38.0 + sd) * step(0.3, open);
  } else if (t < D) {
    // ---- flying
    float tau = t / D, u = 0.5 * (tau + 1.0 - (1.0 - tau) * (1.0 - tau));   // fast off the perch, slow onto it
    vec3 pa = bird(max(u - 0.012, 0.0)), pb = bird(min(u + 0.012, 1.0));
    pos = bird(u);
    vec3 v = pb - pa, v1 = pos - pa, v2 = pb - pos;
    yaw = atan(v.x, v.z);
    float lv = max(length(v), 1e-4), clim = v.y / lv;
    pitch = asin(clamp(clim, -1.0, 1.0)) * 0.7;
    float turn = (v1.x * v2.z - v1.z * v2.x) / max(length(v1.xz) * length(v2.xz), 1e-6);
    roll = clamp(turn * 9.0, -1.0, 1.0);
    float burst = 1.0 - smoothstep(0.9, 1.7, t);
    float g = fract(uT * 0.3 + iSeed.x);   // beats in bursts, glides between
    float glideV = smoothstep(0.8, 0.88, u);
    float flap = max(burst, max(smoothstep(0.05, 0.3, clim), step(g, 0.55)));
    flap = max(flap * (1.0 - glideV), smoothstep(0.95, 0.99, u));
    float fq = mix(7.0, 11.0, burst), amp = mix(0.85, 1.1, burst);
    th = mix(mix(0.08, 0.5, glideV) + 0.04 * sin(uT * 3.0 + sd), 0.2 + amp * sin(6.2832 * fq * uT + iSeed.y * 6.0), flap);
    open = smoothstep(0.0, 0.1, t);
    pitch += 0.5 * burst;
  } else {
    // ---- the hover down onto the perch, turning to face its way
    float h = (t - D) / uHov, e = h * h * (3.0 - 2.0 * h);
    vec3 ve = bird(1.0) - bird(0.97);
    pos = iTo.xyz + vec3(0.0, HOVH * (1.0 - e), 0.0);
    float y0 = atan(ve.x, ve.z);
    yaw = y0 + wrap(iTo.w - y0) * smoothstep(0.1, 0.9, h);
    pitch = 0.9 * (1.0 - 0.6 * h);
    th = 0.3 + 1.1 * sin(6.2832 * 13.0 * uT + iSeed.y * 6.0);
    open = 1.0;
  }
  // the wings: the tip folded back along the body, or out and turned about the body's axis by th
  vec3 p = position;
  if (aW.y > 0.5) {
    float sx = aW.x, a = sx * th;
    vec2 r = vec2(p.x - sx * 0.03, p.y - 0.04);
    vec3 opened = vec3(sx * 0.03 + r.x * cos(a) - r.y * sin(a), 0.04 + r.x * sin(a) + r.y * cos(a), p.z);
    p = mix(vec3(sx * 0.05, 0.055, -0.19), opened, open);
  }
  p *= uScale;
  // pitch (nose up +), roll, yaw (forward = (sin yaw, 0, cos yaw))
  p = vec3(p.x, p.y * cos(pitch) + p.z * sin(pitch), -p.y * sin(pitch) + p.z * cos(pitch));
  p = vec3(p.x * cos(roll) - p.y * sin(roll), p.x * sin(roll) + p.y * cos(roll), p.z);
  p = vec3(p.x * cos(yaw) + p.z * sin(yaw), p.y, -p.x * sin(yaw) + p.z * cos(yaw));
  vec3 w = pos + p;
  if (distance(w.xz, uVan.xz) > uFar) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vShade *= 0.8 + 0.4 * iSeed.w;
  vec4 mvPosition = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,et=`
uniform vec3 uColor, uUnder; uniform float uLight;
varying float vShade, vWing;
#include <common>
#include <fog_pars_fragment>
void main() {
  vec3 c = (vWing > 0.5 && !gl_FrontFacing ? uUnder : uColor) * vShade * uLight;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,ot=["iFrom","iTo","iF0","iF1","iFly","iSeed","iMode"];var lt={id:"birds",about:"pigeons on the wires, pole tops and bigger trees; the van and pole hits flush them in flocks that wheel round and settle again",ported:"made here (D5); perches from bombay/power.js placePower and the plants snapshot",needs:["power"],async draw(t){if(t.params.get("birds")==="off")return null;const[l,r]=await Promise.all([t.load("bombay-power/power.json"),t.load("bombay-plants/plants.json")]);if(!l&&!r)return console.warn("birds: neither the power lines nor the plants are copied in"),null;let f=625341585;const a=()=>(f^=f<<13,f>>>=0,f^=f>>>17,f^=f<<5,f>>>=0,f/4294967296),y=([e,n])=>e+(n-e)*a(),u=[],v=[],h=(e,n,m,o,z,s)=>{const d={i:u.length,kind:e,x:n,y:m,z:o,poles:z,slots:[],dead:!1};for(const[b,F,M,k]of s)d.slots.push(v.length),v.push({x:b,y:F,z:M,yaw:k,c:d.i,bird:-1});u.push(d)};if(l){const e=t.layer("power")?.W??Q(t.P,l);e.spans.forEach((o,z)=>{const s=e.spanLines[z];if(!s.length)return;const d=a()<.35?2:1;for(let b=0;b<d;b++){const F=e.lines[s[Math.floor(a()*s.length)]],[M,k]=[F.A,F.B],D=k[0]-M[0],A=k[2]-M[2],B=Math.hypot(D,A),I=.3+.08*a(),V=Math.min(Math.round(y(g.rows)),Math.floor(B*.5/I));if(V<2)continue;const W=.25+.5*a(),K=Math.atan2(-A,D)+(a()<.5?Math.PI:0),$=[];for(let G=0;G<V;G++){const C=W+(G-(V-1)/2)*I/B;$.push([M[0]+D*C,M[1]+(k[1]-M[1])*C-4*F.sag*C*(1-C)+.01,M[2]+A*C,K+(a()<.2?Math.PI:0)])}const j=$[V>>1];h(0,j[0],j[1],j[2],[F.a,F.b],$)}});let n=2654435769;const m=()=>(n^=n<<13,n>>>=0,n^=n>>>17,n^=n<<5,n>>>=0,n/4294967296);for(const o of e.drops??[]){if(m()>.15)continue;const z=e.lines[o],[s,d]=[z.A,z.B],b=d[0]-s[0],F=d[2]-s[2],M=Math.hypot(b,F),k=2+Math.floor(m()*3),D=.3,A=.35+.3*m(),B=Math.atan2(-F,b)+(m()<.5?Math.PI:0);if(M<4)continue;const I=[];for(let V=0;V<k;V++){const W=A+(V-(k-1)/2)*D/M;I.push([s[0]+b*W,s[1]+(d[1]-s[1])*W-4*z.sag*W*(1-W)+.01,s[2]+F*W,B])}h(0,I[k>>1][0],I[k>>1][1],I[k>>1][2],[z.a],I)}e.poles.forEach((o,z)=>{if(a()>.6)return;const s=o.y+o.h-X+.06,d=Math.atan2(o.arm[1],-o.arm[0]);h(1,o.x,o.y+o.h,o.z,[z],[[o.x+o.arm[0]*.95,s,o.z+o.arm[1]*.95,d],[o.x-o.arm[0]*.95,s,o.z-o.arm[1]*.95,d+Math.PI],[o.x+o.arm[0]*.5,s,o.z+o.arm[1]*.5,d+Math.PI],[o.x,o.y+o.h+.02,o.z,a()*6.283]])})}if(r){const e=t.P.meta.frame.viewer;for(const[n,m,o,,z,s]of r.plants.rows){if(o>3||s<q)continue;const d=e.ax*n+e.bx,b=e.az*m+e.bz,F=t.P.groundY(d,b),M=z*N*(o===3?.15:.25),k=[],D=2+Math.floor(a()*3);for(let A=0;A<D;A++){const B=a()*6.283,I=.4+.6*a();k.push([d+Math.cos(B)*M*I,F+s*N*(.97-.08*I),b+Math.sin(B)*M*I,a()*6.283])}h(2,d,F+s*N,b,[],k)}}const p=g.n,c=R(),i={};for(const e of ot)i[e]=new S.InstancedBufferAttribute(new Float32Array(p*4),4),i[e].setUsage(S.DynamicDrawUsage),c.setAttribute(e,i[e]);c.instanceCount=p;for(let e=0;e<p;e++)i.iSeed.array.set([a(),a(),a(),a()],e*4),i.iF0.array[e*4+3]=-1e5;const w=[];t.scene.traverse(e=>{(e.isDirectionalLight||e.isHemisphereLight)&&e.parent===t.scene&&w.push(e)});const x=()=>w.reduce((e,n)=>e+n.intensity*(n.isDirectionalLight?.4*Math.max(0,n.position.y/(n.position.length()||1)):1),0),U=Math.max(.05,x()),H=new S.ShaderMaterial({uniforms:S.UniformsUtils.merge([S.UniformsLib.fog,{uT:{value:0},uFar:{value:g.draw},uScale:{value:g.scale},uHov:{value:g.hov},uVan:{value:new S.Vector3},uColor:{value:new S.Color(g.colour)},uUnder:{value:new S.Color(5922406)},uLight:{value:1}}]),vertexShader:tt,fragmentShader:et,fog:!0,side:S.DoubleSide}),_=new S.Mesh(c,H);_.name="birds",_.frustumCulled=!1;const L=new S.Group;L.name="bombay birds",L.add(_);const E=Array.from({length:p},(e,n)=>({i:n,slot:-1,state:"idle",end:0,away:!1})),T={group:L,mesh:_,mat:H,geo:c,A:i,birds:E,clusters:u,slots:v,t:0,shown:!0,started:!1,nextIdle:y(g.idle),nextSeat:0,flights:0,poles:null,power:t.layer("power"),van:new S.Vector3,vanSpeed:0,light:()=>Math.min(1.2,Math.max(.05,x()/U)),rnd:a,range:y,stats:()=>({birds:p,sitting:E.filter(e=>e.state==="sit").length,flying:E.filter(e=>e.state==="fly").length,perches:v.length,clusters:u.length,dead:u.filter(e=>e.dead).length,flights:T.flights})};return T.setShown=e=>{T.shown=!!e,L.visible=T.shown&&!T.power?.hidden},T.flushAt=(e,n,m=10)=>{for(const o of u)Math.hypot(o.x-e,o.z-n)<m&&Y(T,o,[e,n])},console.info(`birds: ${p} in the pool, ${v.length} perches in ${u.length} clusters`),T},setShown(t,l){t?.setShown(l)},update(t,{dt:l,vanPos:r}){if(!t.shown||!r)return;t.t+=l;const f=!t.power?.hidden;f!==t.group.visible&&(t.group.visible=f),l>0&&(t.vanSpeed=t.van.distanceTo(r)/l),t.van.copy(r);const a=t.mat.uniforms;if(a.uT.value=t.t,a.uVan.value.copy(r),a.uLight.value=t.light(),!t.poles&&t.power?.poleBodies){const c=t.poles=t.power.poleBodies,i=c.on;c.on=w=>{i?.(w),nt(t,w)}}const y=new Set;for(const c of t.birds)if(c.state==="fly"&&t.t>c.end)if(c.away)J(t,c);else{c.state="sit";const i=t.clusters[t.slots[c.slot].c];i.dead&&y.add(i)}for(const c of y)Y(t,c,[t.van.x,t.van.z],.3);const u=Math.min(1,Math.max(0,(Math.min(t.vanSpeed,60)-g.speed[0])/(g.speed[1]-g.speed[0]))),v=g.flush[0]+(g.flush[1]-g.flush[0])*u,h=r.x,p=r.z;for(const c of t.birds){if(c.state!=="sit")continue;const i=t.slots[c.slot];Math.abs(i.x-h)<v&&Math.abs(i.z-p)<v&&Math.hypot(i.x-h,i.z-p)<v&&Y(t,t.clusters[i.c],[h,p])}if(t.t>t.nextIdle){t.nextIdle=t.t+t.range(g.idle);const c=t.birds.filter(i=>i.state==="sit"&&Math.hypot(t.slots[i.slot].x-h,t.slots[i.slot].z-p)<120);if(c.length){const i=t.slots[c[Math.floor(t.rnd()*c.length)].slot],w=t.rnd()*6.283;Y(t,t.clusters[i.c],[i.x+Math.cos(w)*5,i.z+Math.sin(w)*5],2.5)}}t.t>t.nextSeat&&(t.nextSeat=t.t+.3,st(t))},dispose(t){t.geo.dispose(),t.mat.dispose()}};function P(t,l,r,f){t.A[r].array.set(f,l.i*4),t.A[r].needsUpdate=!0}function J(t,l){l.slot>=0&&t.slots[l.slot].bird===l.i&&(t.slots[l.slot].bird=-1),l.slot=-1,l.state="idle",l.away=!1,P(t,l,"iMode",[0,0,0,0])}function O(t,l){return l.slots.filter(r=>t.slots[r].bird<0)}function st(t){const l=t.van.x,r=t.van.z;for(const u of t.birds)if(u.state==="sit"){const v=t.slots[u.slot];Math.hypot(v.x-l,v.z-r)>g.near+15&&J(t,u)}const f=t.birds.filter(u=>u.state==="idle"),a=t.started?g.seat[0]:g.first,y=g.seat[1];t.started=!0;for(let u=0;f.length&&u<(a===g.first?400:25);u++){const v=t.clusters[Math.floor(t.rnd()*t.clusters.length)];if(v.dead)continue;const h=Math.hypot(v.x-l,v.z-r);if(h<a||h>y)continue;const p=O(t,v);if(!p.length)continue;const c=v.kind===0?Math.ceil(p.length*(.6+.4*t.rnd())):1+Math.floor(t.rnd()*p.length);for(const i of p.slice(0,c)){const w=f.pop();if(!w)break;const x=t.slots[i];x.bird=w.i,w.slot=i,w.state="sit",w.end=0,P(t,w,"iTo",[x.x,x.y,x.z,x.yaw]),P(t,w,"iFrom",[x.x,x.y,x.z,x.yaw]),P(t,w,"iF0",[x.x,x.y,x.z,-1e5]),P(t,w,"iF1",[x.x,x.y,x.z,0]),P(t,w,"iMode",[v.kind,1,0,v.kind])}}}function Y(t,l,r,f=1){const a=t.birds.filter(e=>e.state==="sit"&&t.slots[e.slot].c===l.i);if(!a.length)return;const y=t.rnd,u=t.van.x,v=t.van.z,h=[0,0,0];for(const e of a){const n=t.slots[e.slot];h[0]+=n.x/a.length,h[1]+=n.y/a.length,h[2]+=n.z/a.length}let p=h[0]-r[0],c=h[2]-r[1],i=Math.hypot(p,c);if(i<.5){const e=y()*6.283;p=Math.cos(e),c=Math.sin(e),i=1}const w=(y()-.5)*1.2,x=Math.cos(w),U=Math.sin(w);[p,c]=[p/i*x-c/i*U,p/i*U+c/i*x],a.sort((e,n)=>Math.hypot(t.slots[e.slot].x-r[0],t.slots[e.slot].z-r[1])-Math.hypot(t.slots[n.slot].x-r[0],t.slots[n.slot].z-r[1]));const H=t.clusters.filter(e=>{if(e.dead||e===l)return!1;const n=e.x-h[0],m=e.z-h[2],o=Math.hypot(n,m);if(o<g.land[0]||o>g.land[1])return!1;const z=Math.hypot(e.x-u,e.z-v);return z>g.awayVan&&z<g.near-5&&(n*p+m*c)/o>-.3&&O(t,e).length}),_=t.t,L=(y()<.5?-1:1)*(.5+.7*y()),E=8+14*y();for(const e of a)t.slots[e.slot].bird=-1;let T=a.slice();for(;T.length;){let e=null;for(;H.length&&!e;){const s=Math.floor(y()*H.length),d=H[s];O(t,d).length?e=d:H.splice(s,1)}const n=[],m=[];if(e)for(const s of O(t,e)){if(!T.length)break;n.push(T.shift()),m.push(t.slots[s])}else n.push(...T),T=[];const o=[0,0,0];n.forEach((s,d)=>{const b=m[d]?[m[d].x,m[d].y,m[d].z]:[h[0]+p*160+(y()-.5)*8,h[1]+35+y()*6,h[2]+c*160+(y()-.5)*8];s.to=b,s.toYaw=m[d]?m[d].yaw:0,o[0]+=b[0]/n.length,o[1]+=b[1]/n.length,o[2]+=b[2]/n.length});const z=(Math.hypot(o[0]-h[0],o[2]-h[2])+2*Math.PI*E*Math.abs(L)*.6+25)/t.range(g.fly);n.forEach((s,d)=>{const b=t.slots[s.slot],F=t.clusters[b.c].kind;P(t,s,"iFrom",[b.x,b.y,b.z,b.yaw]),P(t,s,"iTo",[...s.to,s.toYaw]),P(t,s,"iF0",[...h,_]),P(t,s,"iF1",[...o,z]),P(t,s,"iFly",[p,c,L,E]);const M=(a.indexOf(s)*.07+y()*.22)*f;P(t,s,"iMode",[e?e.kind:0,1,M,F]),s.state="fly",s.end=_+M+z+g.hov,s.away=!e,m[d]?(m[d].bird=s.i,s.slot=t.slots.indexOf(m[d])):s.slot=-1})}t.flights++}function nt(t,l){if(l?.pole==null)return;const r=l.at?[l.at[0],l.at[2]]:[t.van.x,t.van.z];for(const f of t.clusters)f.poles.includes(l.pole)&&(Y(t,f,r,.5),l.type!=="hit"&&(f.dead=!0,at(t,f)))}function at(t,l){for(const r of t.birds){if(r.state!=="fly"||r.away||r.slot<0||t.slots[r.slot].c!==l.i)continue;const f=t.slots[r.slot];let a=-1,y=60;for(const h of t.clusters)if(!(h.dead||Math.abs(h.x-f.x)>y||Math.abs(h.z-f.z)>y))for(const p of O(t,h)){const c=t.slots[p],i=Math.hypot(c.x-f.x,c.y-f.y,c.z-f.z);i<y&&(y=i,a=p)}if(a<0)continue;f.bird=-1;const u=t.slots[a];u.bird=r.i,r.slot=a,P(t,r,"iTo",[u.x,u.y,u.z,u.yaw]);const v=t.A.iMode.array;v[r.i*4]=t.clusters[u.c].kind,t.A.iMode.needsUpdate=!0}}export{g as BIRDS,lt as default};
