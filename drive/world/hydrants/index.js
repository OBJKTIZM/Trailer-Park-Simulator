import*as l from"three";import{mergeGeometries as q}from"three/addons/utils/BufferGeometryUtils.js";import{L_FENCE as D,L_DEBRIS as H,DT as W}from"../../van/world.js";const d={colour:14267450,dark:9071134,big:1.4,collider:{r:.15,sink:.3,solidity:.8},breakAt:2.2,free:.6,cost:2500,force:.25,topMass:70,launch:[9,12],push:.45,spin:9,tops:4,settle:8,run:1/0,fade:6,geysers:16,thinAt:150,hideAt:500,drops:{high:800,medium:560,low:340},mist:{high:18,medium:12,low:8},power:11,wind:[.5,.25],water:15003378},N=.3048,E=.76,T=.09;function B(e,n,o){const c=e.index?e.toNonIndexed():e;c.deleteAttribute("uv"),c.applyMatrix4(o);const a=new l.Color(n),v=c.attributes.position.count,r=new Float32Array(v*3);for(let f=0;f<v;f++)r.set([a.r,a.g,a.b],f*3);return c.setAttribute("color",new l.BufferAttribute(r,3)),c}const F=(e,n,o,c=0,a=0)=>new l.Matrix4().makeRotationFromEuler(new l.Euler(c,0,a)).setPosition(e,n,o),P=(e,n,o,c,a,v)=>B(new l.CylinderGeometry(n,e,c-o,a),v,F(0,(o+c)/2,0));function L(e,n,o,c,a,v,r){const f=a-c,t=(c+a)/2,s=e==="front"?F(0,n,t,Math.PI/2):F(e*t,n,0,0,Math.PI/2),p=e==="front"?F(0,n,a+.014,Math.PI/2):F(e*(a+.014),n,0,0,Math.PI/2);return[B(new l.CylinderGeometry(o,o,f,10),v,s),B(new l.CylinderGeometry(o*1.25,o*1.25,.03,6),r,p)]}function Q(){const e=d.colour,n=d.dark,o=d.big,c=q([P(.17,.17,0,.045,10,e),P(.13,.13,.045,T,14,e)]),a=q([P(.13,.115,T,.56,14,e),P(.15,.15,.56,.6,14,e),P(.14,.065,.6,.69,14,e),P(.034,.028,.69,.76,5,n),...L(1,.44,.046,.08,.2,e,n),...L(-1,.44,.046,.08,.2,e,n),...L("front",.4,.068,.08,.21,e,n)]);return a.translate(0,-(T+E)/2,0),c.scale(o,o,o),a.scale(o,o,o),{stump:c,top:a,topMid:(T+E)/2*o,topH:(E-T)*o,height:E*o,stub:T*o}}const j=16;function J(e,n){const o=Math.round(e*.75),c=e-o,a=e+n+j,v=new Float32Array(a*8),r=new Float32Array(a*16),f=new Float32Array(a*4),t=new Uint32Array(a*6);let s=2654435769;const p=()=>(s^=s<<13,s>>>=0,s^=s>>>17,s^=s<<5,s>>>=0,s/4294967296),b=[-1,-1,1,-1,1,1,-1,1];for(let u=0;u<a;u++){const x=u<o?0:u<e?1:u<e+n?2:3,g=[p(),p(),p(),p()];for(let h=0;h<4;h++){if(x===3){const M=u-e-n;v.set([b[h*2],(M+(b[h*2+1]>0?1:0))/j],(u*4+h)*2)}else v.set([b[h*2],b[h*2+1]],(u*4+h)*2);r.set(g,(u*4+h)*4),f[u*4+h]=x}t.set([u*4,u*4+1,u*4+2,u*4,u*4+2,u*4+3],u*6)}const y=new l.BufferGeometry;return y.setAttribute("position",new l.BufferAttribute(new Float32Array(a*12),3)),y.setAttribute("aCorner",new l.BufferAttribute(v,2)),y.setAttribute("aSeed",new l.BufferAttribute(r,4)),y.setAttribute("aKind",new l.BufferAttribute(f,1)),y.setIndex(new l.BufferAttribute(t,1)),y}const X=`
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
}`,Z=`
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
}`;var se={id:"hydrants",about:"the town's fire hydrants, where Imperial County's hydrant layer has them; the van breaks them and they gush",ported:"the 3D site's app/layers/objects/town.js (hydrant: kind, colour, height) at commit 841aa64; the shape, the break and the geyser made here (the break after bombay/poles.js)",needs:[],async draw(e){if(e.params.get("hydrants")==="off")return null;const n=await e.load("bombay-hydrants/hydrants.json");if(!n)return console.warn("the hydrants aren't copied in: run node vincents-van/tools/bombay-hydrants.mjs"),null;const o=e.P.groundY,c=Q(),a=n.rows.map(([i,m,w],C)=>{let G=o(i,m);for(const[K,U]of[[1,0],[-1,0],[0,1],[0,-1]])G=Math.min(G,o(i+K*.24,m+U*.24));let Y=0,O=1/0;for(let K=0;K<4;K++){const U=K*Math.PI/2,V=o(i+Math.sin(U)*6,m+Math.cos(U)*6);V<O&&(O=V,Y=U)}return{i:C,x:i,z:m,y:G-.02,yaw:Y,s:(w||2.5)*N/E,mode:"stand",it:null,held:!1,touch:0,top:null,seed:((C+1)*2654435761>>>0)/4294967296}}),v=new l.MeshStandardMaterial({vertexColors:!0,roughness:.55,metalness:.1,envMapIntensity:.5}),r=(i,m)=>{const w=new l.InstancedMesh(i,v,a.length);return w.name=m,w.castShadow=w.receiveShadow=!1,w.frustumCulled=!1,w},f=r(c.stump,"hydrants: stumps"),t=r(c.top,"hydrants: tops"),s=new l.Matrix4,p=new l.Quaternion,b=new l.Vector3(0,1,0),y=new l.Vector3,u=new l.Vector3;for(const i of a)p.setFromAxisAngle(b,i.yaw),u.setScalar(i.s),f.setMatrixAt(i.i,s.compose(y.set(i.x,i.y,i.z),p,u)),i.rest=[i.x,i.y+c.topMid*i.s,i.z],i.q0=p.toArray(),t.setMatrixAt(i.i,s.compose(y.set(...i.rest),p,u));const x=new l.Group;x.name="bombay hydrants",x.add(f,t);const g=new l.Group;g.name="bombay hydrant geysers",e.scene.add(g);const h=d.drops[e.quality]??d.drops.high,M=d.mist[e.quality]??d.mist.high,S=J(h,M),I=[];e.scene.traverse(i=>{(i.isDirectionalLight||i.isHemisphereLight)&&i.parent===e.scene&&I.push(i)});const k=()=>I.reduce((i,m)=>i+m.intensity*(m.isDirectionalLight?.4*Math.max(0,m.position.y/(m.position.length()||1)):1),0),z=Math.max(.05,k()),A={group:x,items:a,G:c,stumps:f,tops:t,spray:g,sprayGeo:S,geysers:[],depthHide:[g],on:null,stats:()=>({items:a.length,broken:a.filter(i=>i.mode==="top").length,geysers:A.geysers.length,drops:h,mist:M})},_=new l.ShaderMaterial({uniforms:l.UniformsUtils.merge([l.UniformsLib.fog,{uT:{value:0},uEnd:{value:d.run},uFade:{value:d.fade},uPow:{value:d.power},uThin:{value:0},uOrigin:{value:new l.Vector3},uWind:{value:new l.Vector2(...d.wind)},uColor:{value:new l.Color(d.water)}}]),vertexShader:X,fragmentShader:Z,transparent:!0,depthWrite:!1,fog:!0,side:l.DoubleSide});return A.sprayMat=_,A.warm=i=>{A.warm=null;try{const m=new l.Scene,w=new l.Mesh(S,_);w.frustumCulled=!1,m.add(w),e.renderer.compile(m,i,e.scene)}catch(m){console.warn("hydrants: the geyser shader not built ahead",m)}},A.gush=i=>{const m=_.clone();m.uniforms.uOrigin.value.set(i.x,i.y+c.stub*i.s,i.z);const w=new l.Mesh(S,m);w.name=`hydrant ${i.i} geyser`,w.frustumCulled=!1,w.renderOrder=6,g.add(w),A.geysers.push({it:i,mesh:w,mat:m,t:0,end:d.run});const C=A.geysers.filter(G=>G.end===1/0||G.end>G.t);C.length>d.geysers&&(C[0].end=C[0].t)},A.light=()=>Math.min(1.15,Math.max(.06,k()/z)),console.info(`hydrants: ${a.length}`),A},physics(e,n,o){const{J:c,bodies:a,V:v}=o,r=d.collider,f=d.big;n.world=o;for(const t of n.items){const s=t.y-r.sink,p=t.y+n.G.height*t.s,b=(p-s)/2;t.it=o.addBody(o.cylinder(b,r.r*f),[t.x,s+b,t.z],null,{friction:.5,sensor:!0,layer:D},{kind:"pole",solidity:r.solidity,behaviour:"breakaway",structure:"hydrant"}),t.it.onHit=y=>n.hit(t,y),t.it.onTouch=()=>{t.held&&(t.touch=o.time)}}o.physics.OptimizeBroadPhase(),n.setSensor=(t,s)=>{!t.it||t.it.removed||(a.SetIsSensor(t.it.id,s),t.held=!s,s||(t.touch=o.time))},n.hit=(t,s)=>{if(t.mode!=="stand")return;const p=o.info[s.L.index],b=p.body.GetMotionProperties().GetInverseMass(),y=b>0?1/b:2086,u=Math.max(0,s.approach);if(!t.held&&s.depth>.15+2*u*W)return;if(u<d.breakAt){t.held||n.setSensor(t,!1),t.touch=o.time;return}let x=-s.n[0],g=-s.n[2];const h=Math.hypot(x,g)||1;x/=h,g/=h;const M=u-Math.sqrt(Math.max(0,u*u-2*d.cost/y));a.AddImpulse(p.id,v(y*M*s.n[0],y*M*s.n[1]*.3,y*M*s.n[2]),o.R(s.p[0],s.p[1],s.p[2])),s.force=Math.min(s.force,d.force),s.broke=!0,n.break(t,[x,g],u,s.L.index)},n.break=(t,s,p,b=-1)=>{if(t.mode!=="stand")return;t.held&&n.setSensor(t,!0),t.mode="top";const y=t.it;t.it=null,o.after.push(()=>{o.remove(y);const u=n.G.topH*t.s,x=.13*f*t.s,g=o.addBody(o.cylinder(u/2,x,.03),t.rest,t.q0,{motion:"dynamic",mass:d.topMass,layer:H,quality:"linear",friction:.6,restitution:.25,damping:[.02,.1]},{kind:"hydrantTop",solidity:.5,behaviour:"push",structure:"hydrant"});b>=0&&o.skipPair(b,g.i);const h=t.seed,M=d.launch[0]+(d.launch[1]-d.launch[0])*h,S=d.spin;a.SetLinearVelocity(g.id,v(s[0]*p*d.push,M,s[1]*p*d.push)),a.SetAngularVelocity(g.id,v((h-.5)*2*S,(.5-h)*S,(h*7%1-.5)*2*S)),t.top={it:g,t0:o.time,still:!1,done:!1};const I=n.items.filter(k=>k.top&&!k.top.still).sort((k,z)=>k.top.t0-z.top.t0);I.length>d.tops&&n.still(I[0])}),n.gush(t),n.on?.({type:"break",hydrant:t.i,at:[t.x,t.y+.3,t.z],speed:p})},n.still=t=>{!t.top||t.top.still||(t.top.still=!0,a.SetMotionType(t.top.it.id,c.EMotionType_Static,c.EActivation_DontActivate))}},bodyItems:e=>e.items.flatMap(n=>[n.it,n.top?.it]).filter(Boolean),setShown(e,n){e.spray.visible=n},update(e,{dt:n,camera:o}){e.warm&&o&&e.warm(o);const c=e.world;if(!c)return;for(const r of e.items)r.held&&c.time-r.touch>d.free&&e.setSensor(r,!0);let a=!1;for(const r of e.items){if(!r.top||r.top.done)continue;const f=r.top.it.body,t=f.GetPosition(),s=f.GetRotation();e.tops.setMatrixAt(r.i,$.compose(R.set(t.GetX(),t.GetY(),t.GetZ()),ee.set(s.GetX(),s.GetY(),s.GetZ(),s.GetW()),te.setScalar(r.s))),a=!0,r.top.still?r.top.done=!0:(c.time-r.top.t0>d.settle||c.time-r.top.t0>1.5&&!f.IsActive())&&e.still(r)}if(a&&(e.tops.instanceMatrix.needsUpdate=!0),!e.geysers.length)return;const v=e.light();for(const r of e.geysers){r.t+=n;const f=r.mat.uniforms,t=Math.hypot(o.position.x-r.it.x,o.position.y-r.it.y,o.position.z-r.it.z);r.mesh.visible=t<d.hideAt,f.uThin.value=t>d.thinAt?1:0,f.uT.value=r.t,f.uEnd.value=Math.min(r.end,r.t+100),r.mat.uniforms.uColor.value.set(d.water).multiplyScalar(v)}for(const r of e.geysers.filter(f=>f.t>f.end+d.fade+2.5))r.mesh.removeFromParent(),r.mat.dispose(),e.geysers.splice(e.geysers.indexOf(r),1)},dispose(e){for(const n of e.items)n.it&&e.world?.remove(n.it),n.top&&e.world?.remove(n.top.it);for(const n of e.geysers)n.mat.dispose();e.sprayMat.dispose(),e.spray.removeFromParent(),e.sprayGeo.dispose(),e.group.traverse(n=>n.isMesh&&n.geometry.dispose())}};const $=new l.Matrix4,R=new l.Vector3,ee=new l.Quaternion,te=new l.Vector3;export{d as HYDRANTS,se as default,Q as hydrantGeo};
