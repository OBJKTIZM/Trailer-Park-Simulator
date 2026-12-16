import*as M from"three";import{placePower as J}from"../../bombay/power.js";const g={n:240,near:150,draw:170,seat:[70,150],first:28,flush:[16,25],speed:[4,18],land:[50,150],awayVan:40,fly:[12,16],hov:.6,idle:[8,22],rows:[6,14],colour:1777447,scale:1.2},G=.3048,K=.35,Q=.7,X=14;function Z(){const t=[0,.03,.17],a=[-.055,.04,-.2],i=[.055,.04,-.2],r=[0,-.04,-.01],s=[[t,i,a,0,[1,.85,.85]],[t,a,r,0,[.8,.7,.45]],[t,r,i,0,[.8,.45,.7]],[[.03,.04,.05],[.34,.04,-.06],[.03,.04,-.07],1,[1,.95,1]],[[-.03,.04,.05],[-.03,.04,-.07],[-.34,.04,-.06],-1,[1,1,.95]]],p=[],h=[];for(const[f,d,l,n,w]of s)[f,d,l].forEach((x,_)=>{p.push(...x),h.push(n,n&&Math.abs(x[0])>.2?1:0,w[_])});const u=new M.InstancedBufferGeometry;return u.setAttribute("position",new M.Float32BufferAttribute(p,3)),u.setAttribute("aW",new M.Float32BufferAttribute(h,3)),u}const q=`
attribute vec3 aW;
attribute vec4 iFrom, iTo, iF0, iF1, iFly, iSeed, iMode;
uniform float uT, uFar, uScale, uHov; uniform vec3 uVan;
varying float vShade, vWing;
#include <fog_pars_vertex>
const float PI = 3.14159265, HOVH = ${Q.toFixed(2)};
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
}`,R=`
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
}`,tt=["iFrom","iTo","iF0","iF1","iFly","iSeed","iMode"];var at={id:"birds",about:"pigeons on the wires, pole tops and bigger trees; the van and pole hits flush them in flocks that wheel round and settle again",ported:"made here (D5); perches from bombay/power.js placePower and the plants snapshot",needs:["power"],async draw(t){if(t.params.get("birds")==="off")return null;const[a,i]=await Promise.all([t.load("bombay-power/power.json"),t.load("bombay-plants/plants.json")]);if(!a&&!i)return console.warn("birds: neither the power lines nor the plants are copied in"),null;let r=625341585;const s=()=>(r^=r<<13,r>>>=0,r^=r>>>17,r^=r<<5,r>>>=0,r/4294967296),p=([e,o])=>e+(o-e)*s(),h=[],u=[],f=(e,o,m,v,z,c)=>{const y={i:h.length,kind:e,x:o,y:m,z:v,poles:z,slots:[],dead:!1};for(const[b,k,T,P]of c)y.slots.push(u.length),u.push({x:b,y:k,z:T,yaw:P,c:y.i,bird:-1});h.push(y)};if(a){const e=t.layer("power")?.W??J(t.P,a);e.spans.forEach((o,m)=>{const v=e.spanLines[m];if(!v.length)return;const z=s()<.35?2:1;for(let c=0;c<z;c++){const y=e.lines[v[Math.floor(s()*v.length)]],[b,k]=[y.A,y.B],T=k[0]-b[0],P=k[2]-b[2],C=Math.hypot(T,P),L=.3+.08*s(),H=Math.min(Math.round(p(g.rows)),Math.floor(C*.5/L));if(H<2)continue;const W=.25+.5*s(),N=Math.atan2(-P,T)+(s()<.5?Math.PI:0),O=[];for(let $=0;$<H;$++){const B=W+($-(H-1)/2)*L/C;O.push([b[0]+T*B,b[1]+(k[1]-b[1])*B-4*y.sag*B*(1-B)+.01,b[2]+P*B,N+(s()<.2?Math.PI:0)])}const Y=O[H>>1];f(0,Y[0],Y[1],Y[2],[y.a,y.b],O)}}),e.poles.forEach((o,m)=>{if(s()>.6)return;const v=o.y+o.h-K+.06,z=Math.atan2(o.arm[1],-o.arm[0]);f(1,o.x,o.y+o.h,o.z,[m],[[o.x+o.arm[0]*.95,v,o.z+o.arm[1]*.95,z],[o.x-o.arm[0]*.95,v,o.z-o.arm[1]*.95,z+Math.PI],[o.x+o.arm[0]*.5,v,o.z+o.arm[1]*.5,z+Math.PI],[o.x,o.y+o.h+.02,o.z,s()*6.283]])})}if(i){const e=t.P.meta.frame.viewer;for(const[o,m,v,,z,c]of i.plants.rows){if(v>3||c<X)continue;const y=e.ax*o+e.bx,b=e.az*m+e.bz,k=t.P.groundY(y,b),T=z*G*(v===3?.15:.25),P=[],C=2+Math.floor(s()*3);for(let L=0;L<C;L++){const H=s()*6.283,W=.4+.6*s();P.push([y+Math.cos(H)*T*W,k+c*G*(.97-.08*W),b+Math.sin(H)*T*W,s()*6.283])}f(2,y,k+c*G,b,[],P)}}const d=g.n,l=Z(),n={};for(const e of tt)n[e]=new M.InstancedBufferAttribute(new Float32Array(d*4),4),n[e].setUsage(M.DynamicDrawUsage),l.setAttribute(e,n[e]);l.instanceCount=d;for(let e=0;e<d;e++)n.iSeed.array.set([s(),s(),s(),s()],e*4),n.iF0.array[e*4+3]=-1e5;const w=[];t.scene.traverse(e=>{(e.isDirectionalLight||e.isHemisphereLight)&&e.parent===t.scene&&w.push(e)});const x=()=>w.reduce((e,o)=>e+o.intensity*(o.isDirectionalLight?.4*Math.max(0,o.position.y/(o.position.length()||1)):1),0),_=Math.max(.05,x()),I=new M.ShaderMaterial({uniforms:M.UniformsUtils.merge([M.UniformsLib.fog,{uT:{value:0},uFar:{value:g.draw},uScale:{value:g.scale},uHov:{value:g.hov},uVan:{value:new M.Vector3},uColor:{value:new M.Color(g.colour)},uUnder:{value:new M.Color(5922406)},uLight:{value:1}}]),vertexShader:q,fragmentShader:R,fog:!0,side:M.DoubleSide}),A=new M.Mesh(l,I);A.name="birds",A.frustumCulled=!1;const V=new M.Group;V.name="bombay birds",V.add(A);const D=Array.from({length:d},(e,o)=>({i:o,slot:-1,state:"idle",end:0,away:!1})),F={group:V,mesh:A,mat:I,geo:l,A:n,birds:D,clusters:h,slots:u,t:0,shown:!0,started:!1,nextIdle:p(g.idle),nextSeat:0,flights:0,poles:null,power:t.layer("power"),van:new M.Vector3,vanSpeed:0,light:()=>Math.min(1.2,Math.max(.05,x()/_)),rnd:s,range:p,stats:()=>({birds:d,sitting:D.filter(e=>e.state==="sit").length,flying:D.filter(e=>e.state==="fly").length,perches:u.length,clusters:h.length,dead:h.filter(e=>e.dead).length,flights:F.flights})};return F.setShown=e=>{F.shown=!!e,V.visible=F.shown&&!F.power?.hidden},F.flushAt=(e,o,m=10)=>{for(const v of h)Math.hypot(v.x-e,v.z-o)<m&&E(F,v,[e,o])},console.info(`birds: ${d} in the pool, ${u.length} perches in ${h.length} clusters`),F},setShown(t,a){t?.setShown(a)},update(t,{dt:a,vanPos:i}){if(!t.shown||!i)return;t.t+=a;const r=!t.power?.hidden;r!==t.group.visible&&(t.group.visible=r),a>0&&(t.vanSpeed=t.van.distanceTo(i)/a),t.van.copy(i);const s=t.mat.uniforms;if(s.uT.value=t.t,s.uVan.value.copy(i),s.uLight.value=t.light(),!t.poles&&t.power?.poleBodies){const l=t.poles=t.power.poleBodies,n=l.on;l.on=w=>{n?.(w),ot(t,w)}}const p=new Set;for(const l of t.birds)if(l.state==="fly"&&t.t>l.end)if(l.away)j(t,l);else{l.state="sit";const n=t.clusters[t.slots[l.slot].c];n.dead&&p.add(n)}for(const l of p)E(t,l,[t.van.x,t.van.z],.3);const h=Math.min(1,Math.max(0,(Math.min(t.vanSpeed,60)-g.speed[0])/(g.speed[1]-g.speed[0]))),u=g.flush[0]+(g.flush[1]-g.flush[0])*h,f=i.x,d=i.z;for(const l of t.birds){if(l.state!=="sit")continue;const n=t.slots[l.slot];Math.abs(n.x-f)<u&&Math.abs(n.z-d)<u&&Math.hypot(n.x-f,n.z-d)<u&&E(t,t.clusters[n.c],[f,d])}if(t.t>t.nextIdle){t.nextIdle=t.t+t.range(g.idle);const l=t.birds.filter(n=>n.state==="sit"&&Math.hypot(t.slots[n.slot].x-f,t.slots[n.slot].z-d)<120);if(l.length){const n=t.slots[l[Math.floor(t.rnd()*l.length)].slot],w=t.rnd()*6.283;E(t,t.clusters[n.c],[n.x+Math.cos(w)*5,n.z+Math.sin(w)*5],2.5)}}t.t>t.nextSeat&&(t.nextSeat=t.t+.3,et(t))},dispose(t){t.geo.dispose(),t.mat.dispose()}};function S(t,a,i,r){t.A[i].array.set(r,a.i*4),t.A[i].needsUpdate=!0}function j(t,a){a.slot>=0&&t.slots[a.slot].bird===a.i&&(t.slots[a.slot].bird=-1),a.slot=-1,a.state="idle",a.away=!1,S(t,a,"iMode",[0,0,0,0])}function U(t,a){return a.slots.filter(i=>t.slots[i].bird<0)}function et(t){const a=t.van.x,i=t.van.z;for(const h of t.birds)if(h.state==="sit"){const u=t.slots[h.slot];Math.hypot(u.x-a,u.z-i)>g.near+15&&j(t,h)}const r=t.birds.filter(h=>h.state==="idle"),s=t.started?g.seat[0]:g.first,p=g.seat[1];t.started=!0;for(let h=0;r.length&&h<(s===g.first?400:25);h++){const u=t.clusters[Math.floor(t.rnd()*t.clusters.length)];if(u.dead)continue;const f=Math.hypot(u.x-a,u.z-i);if(f<s||f>p)continue;const d=U(t,u);if(!d.length)continue;const l=u.kind===0?Math.ceil(d.length*(.6+.4*t.rnd())):1+Math.floor(t.rnd()*d.length);for(const n of d.slice(0,l)){const w=r.pop();if(!w)break;const x=t.slots[n];x.bird=w.i,w.slot=n,w.state="sit",w.end=0,S(t,w,"iTo",[x.x,x.y,x.z,x.yaw]),S(t,w,"iFrom",[x.x,x.y,x.z,x.yaw]),S(t,w,"iF0",[x.x,x.y,x.z,-1e5]),S(t,w,"iF1",[x.x,x.y,x.z,0]),S(t,w,"iMode",[u.kind,1,0,u.kind])}}}function E(t,a,i,r=1){const s=t.birds.filter(e=>e.state==="sit"&&t.slots[e.slot].c===a.i);if(!s.length)return;const p=t.rnd,h=t.van.x,u=t.van.z,f=[0,0,0];for(const e of s){const o=t.slots[e.slot];f[0]+=o.x/s.length,f[1]+=o.y/s.length,f[2]+=o.z/s.length}let d=f[0]-i[0],l=f[2]-i[1],n=Math.hypot(d,l);if(n<.5){const e=p()*6.283;d=Math.cos(e),l=Math.sin(e),n=1}const w=(p()-.5)*1.2,x=Math.cos(w),_=Math.sin(w);[d,l]=[d/n*x-l/n*_,d/n*_+l/n*x],s.sort((e,o)=>Math.hypot(t.slots[e.slot].x-i[0],t.slots[e.slot].z-i[1])-Math.hypot(t.slots[o.slot].x-i[0],t.slots[o.slot].z-i[1]));const I=t.clusters.filter(e=>{if(e.dead||e===a)return!1;const o=e.x-f[0],m=e.z-f[2],v=Math.hypot(o,m);if(v<g.land[0]||v>g.land[1])return!1;const z=Math.hypot(e.x-h,e.z-u);return z>g.awayVan&&z<g.near-5&&(o*d+m*l)/v>-.3&&U(t,e).length}),A=t.t,V=(p()<.5?-1:1)*(.5+.7*p()),D=8+14*p();for(const e of s)t.slots[e.slot].bird=-1;let F=s.slice();for(;F.length;){let e=null;for(;I.length&&!e;){const c=Math.floor(p()*I.length),y=I[c];U(t,y).length?e=y:I.splice(c,1)}const o=[],m=[];if(e)for(const c of U(t,e)){if(!F.length)break;o.push(F.shift()),m.push(t.slots[c])}else o.push(...F),F=[];const v=[0,0,0];o.forEach((c,y)=>{const b=m[y]?[m[y].x,m[y].y,m[y].z]:[f[0]+d*160+(p()-.5)*8,f[1]+35+p()*6,f[2]+l*160+(p()-.5)*8];c.to=b,c.toYaw=m[y]?m[y].yaw:0,v[0]+=b[0]/o.length,v[1]+=b[1]/o.length,v[2]+=b[2]/o.length});const z=(Math.hypot(v[0]-f[0],v[2]-f[2])+2*Math.PI*D*Math.abs(V)*.6+25)/t.range(g.fly);o.forEach((c,y)=>{const b=t.slots[c.slot],k=t.clusters[b.c].kind;S(t,c,"iFrom",[b.x,b.y,b.z,b.yaw]),S(t,c,"iTo",[...c.to,c.toYaw]),S(t,c,"iF0",[...f,A]),S(t,c,"iF1",[...v,z]),S(t,c,"iFly",[d,l,V,D]);const T=(s.indexOf(c)*.07+p()*.22)*r;S(t,c,"iMode",[e?e.kind:0,1,T,k]),c.state="fly",c.end=A+T+z+g.hov,c.away=!e,m[y]?(m[y].bird=c.i,c.slot=t.slots.indexOf(m[y])):c.slot=-1})}t.flights++}function ot(t,a){if(a?.pole==null)return;const i=a.at?[a.at[0],a.at[2]]:[t.van.x,t.van.z];for(const r of t.clusters)r.poles.includes(a.pole)&&(E(t,r,i,.5),a.type!=="hit"&&(r.dead=!0,st(t,r)))}function st(t,a){for(const i of t.birds){if(i.state!=="fly"||i.away||i.slot<0||t.slots[i.slot].c!==a.i)continue;const r=t.slots[i.slot];let s=-1,p=60;for(const f of t.clusters)if(!(f.dead||Math.abs(f.x-r.x)>p||Math.abs(f.z-r.z)>p))for(const d of U(t,f)){const l=t.slots[d],n=Math.hypot(l.x-r.x,l.y-r.y,l.z-r.z);n<p&&(p=n,s=d)}if(s<0)continue;r.bird=-1;const h=t.slots[s];h.bird=i.i,i.slot=s,S(t,i,"iTo",[h.x,h.y,h.z,h.yaw]);const u=t.A.iMode.array;u[i.i*4]=t.clusters[h.c].kind,t.A.iMode.needsUpdate=!0}}export{g as BIRDS,at as default};
