import*as i from"three";import{mergeGeometries as D}from"three/addons/utils/BufferGeometryUtils.js";import{L_FENCE as N,L_DEBRIS as W,DT as Q}from"../../van/world.js";import{windOf as J}from"../../bombay/drops.js";const l={colour:14267450,dark:9071134,big:1.4,collider:{r:.15,sink:.3,solidity:.8},breakAt:2.2,free:.6,cost:2500,force:.25,topMass:70,launch:[9,12],push:.45,spin:9,tops:4,settle:8,noVan:.35,run:1/0,fade:6,geysers:16,thinAt:150,hideAt:500,drops:{high:800,medium:560,low:340},mist:{high:18,medium:12,low:8},power:11,windK:1.2,react:{hearFar:25,kickNear:30,kick:.45},water:15003378},X=.3048,B=.76,V=.09;function q(t,n,s){const d=t.index?t.toNonIndexed():t;d.deleteAttribute("uv"),d.applyMatrix4(s);const r=new i.Color(n),y=d.attributes.position.count,b=new Float32Array(y*3);for(let g=0;g<y;g++)b.set([r.r,r.g,r.b],g*3);return d.setAttribute("color",new i.BufferAttribute(b,3)),d}const L=(t,n,s,d=0,r=0)=>new i.Matrix4().makeRotationFromEuler(new i.Euler(d,0,r)).setPosition(t,n,s),E=(t,n,s,d,r,y)=>q(new i.CylinderGeometry(n,t,d-s,r),y,L(0,(s+d)/2,0));function j(t,n,s,d,r,y,b){const g=r-d,e=(d+r)/2,o=t==="front"?L(0,n,e,Math.PI/2):L(t*e,n,0,0,Math.PI/2),u=t==="front"?L(0,n,r+.014,Math.PI/2):L(t*(r+.014),n,0,0,Math.PI/2);return[q(new i.CylinderGeometry(s,s,g,10),y,o),q(new i.CylinderGeometry(s*1.25,s*1.25,.03,6),b,u)]}function Z(){const t=l.colour,n=l.dark,s=l.big,d=D([E(.17,.17,0,.045,10,t),E(.13,.13,.045,V,14,t)]),r=D([E(.13,.115,V,.56,14,t),E(.15,.15,.56,.6,14,t),E(.14,.065,.6,.69,14,t),E(.034,.028,.69,.76,5,n),...j(1,.44,.046,.08,.2,t,n),...j(-1,.44,.046,.08,.2,t,n),...j("front",.4,.068,.08,.21,t,n)]);return r.translate(0,-(V+B)/2,0),d.scale(s,s,s),r.scale(s,s,s),{stump:d,top:r,topMid:(V+B)/2*s,topH:(B-V)*s,height:B*s,stub:V*s}}const H=16;function $(t,n){const s=Math.round(t*.75),d=t-s,r=t+n+H,y=new Float32Array(r*8),b=new Float32Array(r*16),g=new Float32Array(r*4),e=new Uint32Array(r*6);let o=2654435769;const u=()=>(o^=o<<13,o>>>=0,o^=o>>>17,o^=o<<5,o>>>=0,o/4294967296),p=[-1,-1,1,-1,1,1,-1,1];for(let c=0;c<r;c++){const S=c<s?0:c<t?1:c<t+n?2:3,x=[u(),u(),u(),u()];for(let m=0;m<4;m++){if(S===3){const C=c-t-n;y.set([p[m*2],(C+(p[m*2+1]>0?1:0))/H],(c*4+m)*2)}else y.set([p[m*2],p[m*2+1]],(c*4+m)*2);b.set(x,(c*4+m)*4),g[c*4+m]=S}e.set([c*4,c*4+1,c*4+2,c*4,c*4+2,c*4+3],c*6)}const h=new i.BufferGeometry;return h.setAttribute("position",new i.BufferAttribute(new Float32Array(r*12),3)),h.setAttribute("aCorner",new i.BufferAttribute(y,2)),h.setAttribute("aSeed",new i.BufferAttribute(b,4)),h.setAttribute("aKind",new i.BufferAttribute(g,1)),h.setIndex(new i.BufferAttribute(e,1)),h}const R=`
attribute vec2 aCorner; attribute vec4 aSeed; attribute float aKind;
uniform float uT, uEnd, uFade, uPow, uThin; uniform vec3 uOrigin; uniform vec2 uWind;
varying float vA, vKind, vY; varying vec2 vUv;
#include <fog_pars_vertex>
const float G = 9.8;
float strength(float t) { return clamp(t / 0.25, 0.0, 1.0) * clamp((uEnd + uFade - t) / uFade, 0.0, 1.0); }
float height(float s) { float v = uPow * s; return v * v / (2.0 * G) * 0.85; }
void main() {
  vec3 wind = vec3(uWind.x, 0.0, uWind.y);
  vec4 mv;
  vKind = aKind; vUv = aCorner; vY = 0.0;
  if (aKind > 2.5) {
    // the core: a ribbon turned to the camera about the upright, narrow at the stump and wider as it slows
    float s = strength(uT), f = aCorner.y, H = max(0.01, height(s)), y = f * H, v0 = uPow * s;
    float tUp = (v0 - sqrt(max(0.0, v0 * v0 - 2.0 * G * y))) / G;   // how long the water took to climb this far
    vec3 toCam = cameraPosition - uOrigin;
    vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x) + vec3(1e-4, 0.0, 0.0));
    float w = mix(0.11, 0.4, pow(f, 1.5)) * (0.6 + 0.4 * s);
    vec3 sway = vec3(sin(uT * 5.3 + f * 7.0), 0.0, cos(uT * 4.1 + f * 5.0)) * 0.05 * f;
    vec3 p = uOrigin + vec3(0.0, y, 0.0) + wind * (0.5 * tUp * tUp) + sway + right * aCorner.x * w;
    vY = y;
    vA = s * 0.8 * (1.0 - smoothstep(0.8, 1.0, f));
    mv = viewMatrix * vec4(p, 1.0);
  } else if (aKind > 1.5) {
    // mist: a few faint puffs drifting off the crown and the foot
    float life = 3.0, t0 = aSeed.x * life, age = mod(uT - t0, life), k = age / life;
    float s = uT < t0 ? 0.0 : strength(uT - age), ang = aSeed.y * 6.2831853;
    bool crown = aSeed.w > 0.35;
    vec3 c = uOrigin + vec3(0.0, crown ? height(s) * (0.8 + 0.15 * aSeed.z) : 0.25, 0.0);
    vec3 p = c + vec3(cos(ang), crown ? -0.5 : 0.2, sin(ang)) * age * (0.3 + 0.4 * aSeed.z) + wind * (0.5 * age * age);
    vA = s * (crown ? 0.17 : 0.1) * smoothstep(0.0, 0.2, k) * (1.0 - smoothstep(0.5, 1.0, k));
    mv = viewMatrix * vec4(p, 1.0);
    mv.xy += aCorner * ((crown ? 0.7 : 0.4) + age * (crown ? 0.55 : 0.35));
  } else {
    // the drops: thin streaks along their flight. The jet's leave nearly straight up and are hidden while still in the
    // core (it draws them there); the wider ones make the crown and fall round it. The splash: short, low and wide.
    float life = aKind < 0.5 ? 2.6 : 0.7, t0 = aSeed.x * life, age = mod(uT - t0, life);
    float s = uT < t0 ? 0.0 : strength(uT - age), ang = aSeed.y * 6.2831853;
    float wide = aKind < 0.5 ? 0.2 + 0.85 * sqrt(aSeed.z) : (0.9 + aSeed.z * 2.2) * (0.35 + 0.65 * s);
    float up = aKind < 0.5 ? uPow * s * (0.9 + 0.12 * aSeed.w) : (0.8 + aSeed.w * 2.4) * (0.35 + 0.65 * s);
    vec3 v = vec3(cos(ang) * wide, up, sin(ang) * wide), acc = wind + vec3(0.0, -G, 0.0);
    vec3 p = uOrigin + v * age + acc * (0.5 * age * age), vel = v + acc * age;
    vec4 head = viewMatrix * vec4(p, 1.0), tail = viewMatrix * vec4(p - vel * 0.032, 1.0);
    vec2 d = tail.xy - head.xy; float L = length(d); d = L > 1e-5 ? d / L : vec2(0.0, -1.0);
    float w = aKind < 0.5 ? 0.018 + 0.016 * aSeed.w : 0.014;
    float wv = max(w, 0.0011 * -head.z);   // never thinner than about a pixel far off (and fainter for it)
    mv = mix(head, tail, aCorner.y * 0.5 + 0.5);
    mv.xy += vec2(d.y, -d.x) * aCorner.x * wv + d * aCorner.y * wv;
    float shown = aKind < 0.5 ? smoothstep(0.4, 0.75, age * G / max(uPow * s, 0.5)) : 1.0;
    vA = s * shown * (w / wv) * step(uOrigin.y - 0.3, p.y) * (1.0 - smoothstep(0.8, 1.0, age / life)) * (aKind < 0.5 ? 0.85 : 0.7);
  }
  if (uThin > 0.5 && ((aKind > 1.5 && aKind < 2.5) || (aKind < 1.5 && aSeed.z > 0.2))) vA = 0.0;   // far: a thin jet
  gl_Position = projectionMatrix * mv;
  vec4 mvPosition = mv;
  #include <fog_vertex>
}`,ee=`
uniform vec3 uColor; uniform float uT; varying float vA, vKind, vY; varying vec2 vUv;
#include <common>
#include <fog_pars_fragment>
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  if (vA < 0.004) discard;
  float a; vec3 c = uColor;
  if (vKind > 2.5) {   // the core: streaks running up it, the edges thinner and a touch darker so it reads round
    float u = vUv.x, n = noise2(vec2(u * 4.0, vY * 1.5 - uT * 8.0)) * 0.6 + noise2(vec2(u * 9.0, vY * 3.2 - uT * 12.0)) * 0.4;
    a = sqrt(1.0 - u * u) * (0.5 + 0.7 * n);
    c *= 0.8 + 0.25 * n - 0.25 * u * u;
  } else if (vKind > 1.5) {   // mist
    float r = dot(vUv, vUv); if (r > 1.0) discard;
    a = (1.0 - r) * (1.0 - r);
  } else {   // a streak: soft across, brightest at its head
    a = (1.0 - vUv.x * vUv.x) * (0.4 + 0.6 * (0.5 - 0.5 * vUv.y));
    c *= 0.88;
  }
  gl_FragColor = vec4(c, vA * a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;var le={id:"hydrants",about:"the town's fire hydrants, where Imperial County's hydrant layer has them; the van breaks them and they gush",ported:"the 3D site's app/layers/objects/town.js (hydrant: kind, colour, height) at commit 841aa64; the shape, the break and the geyser made here (the break after bombay/poles.js)",needs:[],async draw(t){if(t.params.get("hydrants")==="off")return null;const n=await t.load("bombay-hydrants/hydrants.json");if(!n)return console.warn("the hydrants aren't copied in: run node vincents-van/tools/bombay-hydrants.mjs"),null;const s=t.P.groundY,d=Z(),r=n.rows.map(([a,f,v,T],K)=>{let M=s(a,f);for(const[A,w]of[[1,0],[-1,0],[0,1],[0,-1]])M=Math.min(M,s(a+A*.24,f+w*.24));let k=0,P=1/0;for(let A=0;A<4;A++){const w=A*Math.PI/2,U=s(a+Math.sin(w)*6,f+Math.cos(w)*6);U<P&&(P=U,k=w)}return{i:K,id:T??null,x:a,z:f,y:M-.02,yaw:k,s:(v||2.5)*X/B,mode:"stand",it:null,held:!1,touch:0,top:null,seed:((K+1)*2654435761>>>0)/4294967296}}),y=new i.MeshStandardMaterial({vertexColors:!0,roughness:.55,metalness:.1,envMapIntensity:.5}),b=(a,f)=>{const v=new i.InstancedMesh(a,y,r.length);return v.name=f,v.castShadow=v.receiveShadow=!1,v.frustumCulled=!1,v},g=b(d.stump,"hydrants: stumps"),e=b(d.top,"hydrants: tops"),o=new i.Matrix4,u=new i.Quaternion,p=new i.Vector3(0,1,0),h=new i.Vector3,c=new i.Vector3;for(const a of r)u.setFromAxisAngle(p,a.yaw),c.setScalar(a.s),g.setMatrixAt(a.i,o.compose(h.set(a.x,a.y,a.z),u,c)),a.rest=[a.x,a.y+d.topMid*a.s,a.z],a.q0=u.toArray(),e.setMatrixAt(a.i,o.compose(h.set(...a.rest),u,c));const S=new i.Group;S.name="bombay hydrants",S.add(g,e);const x=new i.Group;x.name="bombay hydrant geysers",t.scene.add(x);const m=l.drops[t.quality]??l.drops.high,C=l.mist[t.quality]??l.mist.high,z=$(m,C),I=[];t.scene.traverse(a=>{(a.isDirectionalLight||a.isHemisphereLight)&&a.parent===t.scene&&I.push(a)});const F=()=>I.reduce((a,f)=>a+f.intensity*(f.isDirectionalLight?.4*Math.max(0,f.position.y/(f.position.length()||1)):1),0),Y=Math.max(.05,F()),G={group:S,items:r,G:d,stumps:g,tops:e,spray:x,sprayGeo:z,geysers:[],depthHide:[x],on:null,weather:null,wind:[0,0],shown:!0,stats:()=>({items:r.length,broken:r.filter(a=>a.mode==="top").length,geysers:G.geysers.length,drops:m,mist:C})},O=new i.ShaderMaterial({uniforms:i.UniformsUtils.merge([i.UniformsLib.fog,{uT:{value:0},uEnd:{value:l.run},uFade:{value:l.fade},uPow:{value:l.power},uThin:{value:0},uOrigin:{value:new i.Vector3},uWind:{value:new i.Vector2},uColor:{value:new i.Color(l.water)}}]),vertexShader:R,fragmentShader:ee,transparent:!0,depthWrite:!1,fog:!0,side:i.DoubleSide});return G.sprayMat=O,G.warm=a=>{G.warm=null;try{const f=new i.Scene,v=new i.Mesh(z,O);v.frustumCulled=!1,f.add(v),t.renderer.compile(f,a,t.scene)}catch(f){console.warn("hydrants: the geyser shader not built ahead",f)}},G.gush=a=>{const f=O.clone();f.uniforms.uOrigin.value.set(a.x,a.y+d.stub*a.s,a.z);const v=new i.Mesh(z,f);v.name=`hydrant ${a.i} geyser`,v.frustumCulled=!1,v.renderOrder=6,x.add(v),G.geysers.push({it:a,mesh:v,mat:f,t:0,end:l.run});const T=G.geysers.filter(K=>K.end===1/0||K.end>K.t);T.length>l.geysers&&(T[0].end=T[0].t)},G.attach=({sound:a,shake:f,camera:v})=>{const T=l.react,K=M=>{const k=v?.position;return k?1/(1+Math.hypot(M[0]-k.x,M[1]-k.y,M[2]-k.z)/T.hearFar):1};G.on=M=>{if(M.type!=="break")return;const k=K(M.at),P=Math.min(1.2,.55+.1*M.speed),A=a?.running?a.synth:null;if(A){const w=A.now(),U=(M.at[0]*7.31+M.at[2]*3.17)%1,_=Math.abs(U);A.burst(w,"highpass",2800+600*_,1,.05,.8*P*k,.001),A.burst(w+.004,"bandpass",1500+500*_,3,.14,.5*P*k,.001),A.ping(w,520+160*_,.22*P*k,.55),A.ping(w+.012,1130+260*_,.12*P*k,.35),A.ping(w+.05,340+80*_,.1*P*k,.4),A.thump(w+.02,120,45,.25,.7*P*k),A.burst(w+.06,"bandpass",1800,.7,.7,.4*P*k,.12)}if(f&&v){const w=v.position,U=Math.hypot(M.at[0]-w.x,M.at[1]-w.y,M.at[2]-w.z);U<T.kickNear&&f(T.kick*(1-U/T.kickNear))}}},G.light=()=>Math.min(1.15,Math.max(.06,F()/Y)),console.info(`hydrants: ${r.length}`),G},physics(t,n,s){const{J:d,bodies:r,V:y}=s,b=l.collider,g=l.big;n.world=s;for(const e of n.items){const o=e.y-b.sink,u=e.y+n.G.height*e.s,p=(u-o)/2;e.it=s.addBody(s.cylinder(p,b.r*g),[e.x,o+p,e.z],null,{friction:.5,sensor:!0,layer:N},{kind:"pole",solidity:b.solidity,behaviour:"breakaway",structure:"hydrant"}),e.it.onHit=h=>n.hit(e,h),e.it.onTouch=()=>{e.held&&(e.touch=s.time)}}s.physics.OptimizeBroadPhase(),n.setSensor=(e,o)=>{!e.it||e.it.removed||(r.SetIsSensor(e.it.id,o),e.held=!o,o||(e.touch=s.time))},n.hit=(e,o)=>{if(e.mode!=="stand")return;const u=s.info[o.L.index],p=u.body.GetMotionProperties().GetInverseMass(),h=p>0?1/p:2086,c=Math.max(0,o.approach);if(!e.held&&o.depth>.15+2*c*Q)return;if(c<l.breakAt){e.held||n.setSensor(e,!1),e.touch=s.time;return}let S=-o.n[0],x=-o.n[2];const m=Math.hypot(S,x)||1;S/=m,x/=m;const C=c-Math.sqrt(Math.max(0,c*c-2*l.cost/h));r.AddImpulse(u.id,y(h*C*o.n[0],h*C*o.n[1]*.3,h*C*o.n[2]),s.R(o.p[0],o.p[1],o.p[2])),o.force=Math.min(o.force,l.force),o.broke=!0,n.break(e,[S,x],c,o.L.index)},n.break=(e,o,u,p=-1)=>{if(e.mode!=="stand")return;e.held&&n.setSensor(e,!0),e.mode="top";const h=e.it;e.it=null,s.after.push(()=>{s.remove(h);const c=n.G.topH*e.s,S=.13*g*e.s,x=s.addBody(s.cylinder(c/2,S,.03),e.rest,e.q0,{motion:"dynamic",mass:l.topMass,layer:W,quality:"linear",friction:.6,restitution:.25,damping:[.02,.1]},{kind:"hydrantTop",solidity:.5,behaviour:"push",structure:"hydrant"});p>=0&&s.skipPair(p,x.i);const m=e.seed,C=l.launch[0]+(l.launch[1]-l.launch[0])*m,z=l.spin;r.SetLinearVelocity(x.id,y(o[0]*u*l.push,C,o[1]*u*l.push)),r.SetAngularVelocity(x.id,y((m-.5)*2*z,(.5-m)*z,(m*7%1-.5)*2*z)),e.top={it:x,t0:s.time,still:!1,done:!1,vanIndex:p,skipVan:p>=0?p:null};const I=n.items.filter(F=>F.top&&!F.top.still).sort((F,Y)=>F.top.t0-Y.top.t0);I.length>l.tops&&n.still(I[0])}),n.gush(e),n.on?.({type:"break",hydrant:e.i,id:e.id,at:[e.x,e.y+.3,e.z],speed:u})},n.still=e=>{!e.top||e.top.still||(e.top.still=!0,r.SetMotionType(e.top.it.id,d.EMotionType_Static,d.EActivation_DontActivate))}},bodyItems:t=>t.items.flatMap(n=>[n.it,n.top?.it]).filter(Boolean),setShown(t,n){t.shown=n,t.spray.visible=n},update(t,{dt:n,camera:s}){t.warm&&s&&t.warm(s);const d=t.world;if(!d)return;for(const e of t.items)e.held&&d.time-e.touch>l.free&&t.setSensor(e,!0);let r=!1;for(const e of t.items){if(!e.top||e.top.done)continue;const o=e.top;o.skipVan!==null&&d.time-o.t0>l.noVan&&(d.skipPair(o.skipVan,o.it.i,!1),o.skipVan=null);const u=e.top.it.body,p=u.GetPosition(),h=u.GetRotation();t.tops.setMatrixAt(e.i,te.compose(ne.set(p.GetX(),p.GetY(),p.GetZ()),oe.set(h.GetX(),h.GetY(),h.GetZ(),h.GetW()),se.setScalar(e.s))),r=!0,e.top.still?e.top.done=!0:(d.time-e.top.t0>l.settle||d.time-e.top.t0>1.5&&!u.IsActive())&&t.still(e)}if(r&&(t.tops.instanceMatrix.needsUpdate=!0),!t.geysers.length)return;const y=t.light();J(t.weather?.state,t.wind);const b=t.wind[0]*l.windK,g=t.wind[1]*l.windK;for(const e of t.geysers){e.t+=n;const o=e.mat.uniforms,u=Math.hypot(s.position.x-e.it.x,s.position.y-e.it.y,s.position.z-e.it.z);e.mesh.visible=u<l.hideAt,o.uThin.value=u>l.thinAt?1:0,o.uT.value=e.t,o.uWind.value.set(b,g),o.uEnd.value=Math.min(e.end,e.t+100),e.mat.uniforms.uColor.value.set(l.water).multiplyScalar(y)}for(let e=t.geysers.length-1;e>=0;e--){const o=t.geysers[e];o.t>o.end+l.fade+2.5&&(o.mesh.removeFromParent(),o.mat.dispose(),t.geysers.splice(e,1))}},dispose(t){for(const n of t.items)n.it&&t.world?.remove(n.it),n.top&&(n.top.skipVan!==null&&t.world?.skipPair(n.top.skipVan,n.top.it.i,!1),t.world?.remove(n.top.it));for(const n of t.geysers)n.mat.dispose();t.sprayMat.dispose(),t.spray.removeFromParent(),t.sprayGeo.dispose(),t.group.traverse(n=>n.isMesh&&n.geometry.dispose())}};const te=new i.Matrix4,ne=new i.Vector3,oe=new i.Quaternion,se=new i.Vector3;export{l as HYDRANTS,le as default,Z as hydrantGeo};
