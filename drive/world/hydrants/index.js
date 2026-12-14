import*as l from"three";import{mergeGeometries as q}from"three/addons/utils/BufferGeometryUtils.js";import{L_FENCE as H,L_DEBRIS as j,DT as W}from"../../van/world.js";const c={colour:14267450,dark:9071134,big:1.4,collider:{r:.15,sink:.3,solidity:.8},breakAt:2.2,free:.6,cost:2500,force:.25,topMass:70,launch:[9,12],push:.45,spin:9,tops:4,settle:8,run:25,fade:6,geysers:4,drops:{high:800,medium:560,low:340},mist:{high:18,medium:12,low:8},power:11,wind:[.5,.25],water:15003378},N=.3048,E=.76,G=.09;function L(e,n,o){const d=e.index?e.toNonIndexed():e;d.deleteAttribute("uv"),d.applyMatrix4(o);const s=new l.Color(n),v=d.attributes.position.count,i=new Float32Array(v*3);for(let f=0;f<v;f++)i.set([s.r,s.g,s.b],f*3);return d.setAttribute("color",new l.BufferAttribute(i,3)),d}const F=(e,n,o,d=0,s=0)=>new l.Matrix4().makeRotationFromEuler(new l.Euler(d,0,s)).setPosition(e,n,o),C=(e,n,o,d,s,v)=>L(new l.CylinderGeometry(n,e,d-o,s),v,F(0,(o+d)/2,0));function B(e,n,o,d,s,v,i){const f=s-d,t=(d+s)/2,r=e==="front"?F(0,n,t,Math.PI/2):F(e*t,n,0,0,Math.PI/2),m=e==="front"?F(0,n,s+.014,Math.PI/2):F(e*(s+.014),n,0,0,Math.PI/2);return[L(new l.CylinderGeometry(o,o,f,10),v,r),L(new l.CylinderGeometry(o*1.25,o*1.25,.03,6),i,m)]}function Q(){const e=c.colour,n=c.dark,o=c.big,d=q([C(.17,.17,0,.045,10,e),C(.13,.13,.045,G,14,e)]),s=q([C(.13,.115,G,.56,14,e),C(.15,.15,.56,.6,14,e),C(.14,.065,.6,.69,14,e),C(.034,.028,.69,.76,5,n),...B(1,.44,.046,.08,.2,e,n),...B(-1,.44,.046,.08,.2,e,n),...B("front",.4,.068,.08,.21,e,n)]);return s.translate(0,-(G+E)/2,0),d.scale(o,o,o),s.scale(o,o,o),{stump:d,top:s,topMid:(G+E)/2*o,topH:(E-G)*o,height:E*o,stub:G*o}}const D=16;function J(e,n){const o=Math.round(e*.75),d=e-o,s=e+n+D,v=new Float32Array(s*8),i=new Float32Array(s*16),f=new Float32Array(s*4),t=new Uint32Array(s*6);let r=2654435769;const m=()=>(r^=r<<13,r>>>=0,r^=r>>>17,r^=r<<5,r>>>=0,r/4294967296),b=[-1,-1,1,-1,1,1,-1,1];for(let u=0;u<s;u++){const x=u<o?0:u<e?1:u<e+n?2:3,g=[m(),m(),m(),m()];for(let h=0;h<4;h++){if(x===3){const S=u-e-n;v.set([b[h*2],(S+(b[h*2+1]>0?1:0))/D],(u*4+h)*2)}else v.set([b[h*2],b[h*2+1]],(u*4+h)*2);i.set(g,(u*4+h)*4),f[u*4+h]=x}t.set([u*4,u*4+1,u*4+2,u*4,u*4+2,u*4+3],u*6)}const y=new l.BufferGeometry;return y.setAttribute("position",new l.BufferAttribute(new Float32Array(s*12),3)),y.setAttribute("aCorner",new l.BufferAttribute(v,2)),y.setAttribute("aSeed",new l.BufferAttribute(i,4)),y.setAttribute("aKind",new l.BufferAttribute(f,1)),y.setIndex(new l.BufferAttribute(t,1)),y}const X=`
attribute vec2 aCorner; attribute vec4 aSeed; attribute float aKind;
uniform float uT, uEnd, uFade, uPow; uniform vec3 uOrigin; uniform vec2 uWind;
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
}`;var re={id:"hydrants",about:"the town's fire hydrants, where Imperial County's hydrant layer has them; the van breaks them and they gush",ported:"the 3D site's app/layers/objects/town.js (hydrant: kind, colour, height) at commit 841aa64; the shape, the break and the geyser made here (the break after bombay/poles.js)",needs:[],async draw(e){if(e.params.get("hydrants")==="off")return null;const n=await e.load("bombay-hydrants/hydrants.json");if(!n)return console.warn("the hydrants aren't copied in: run node vincents-van/tools/bombay-hydrants.mjs"),null;const o=e.P.groundY,d=Q(),s=n.rows.map(([a,p,w],z)=>{let _=o(a,p);for(const[P,U]of[[1,0],[-1,0],[0,1],[0,-1]])_=Math.min(_,o(a+P*.24,p+U*.24));let Y=0,O=1/0;for(let P=0;P<4;P++){const U=P*Math.PI/2,V=o(a+Math.sin(U)*6,p+Math.cos(U)*6);V<O&&(O=V,Y=U)}return{i:z,x:a,z:p,y:_-.02,yaw:Y,s:(w||2.5)*N/E,mode:"stand",it:null,held:!1,touch:0,top:null,seed:((z+1)*2654435761>>>0)/4294967296}}),v=new l.MeshStandardMaterial({vertexColors:!0,roughness:.55,metalness:.1,envMapIntensity:.5}),i=(a,p)=>{const w=new l.InstancedMesh(a,v,s.length);return w.name=p,w.castShadow=w.receiveShadow=!1,w.frustumCulled=!1,w},f=i(d.stump,"hydrants: stumps"),t=i(d.top,"hydrants: tops"),r=new l.Matrix4,m=new l.Quaternion,b=new l.Vector3(0,1,0),y=new l.Vector3,u=new l.Vector3;for(const a of s)m.setFromAxisAngle(b,a.yaw),u.setScalar(a.s),f.setMatrixAt(a.i,r.compose(y.set(a.x,a.y,a.z),m,u)),a.rest=[a.x,a.y+d.topMid*a.s,a.z],a.q0=m.toArray(),t.setMatrixAt(a.i,r.compose(y.set(...a.rest),m,u));const x=new l.Group;x.name="bombay hydrants",x.add(f,t);const g=new l.Group;g.name="bombay hydrant geysers",e.scene.add(g);const h=c.drops[e.quality]??c.drops.high,S=c.mist[e.quality]??c.mist.high,A=J(h,S),T=[];e.scene.traverse(a=>{(a.isDirectionalLight||a.isHemisphereLight)&&a.parent===e.scene&&T.push(a)});const k=()=>T.reduce((a,p)=>a+p.intensity*(p.isDirectionalLight?.4*Math.max(0,p.position.y/(p.position.length()||1)):1),0),I=Math.max(.05,k()),M={group:x,items:s,G:d,stumps:f,tops:t,spray:g,sprayGeo:A,geysers:[],depthHide:[g],on:null,stats:()=>({items:s.length,broken:s.filter(a=>a.mode==="top").length,geysers:M.geysers.length,drops:h,mist:S})},K=new l.ShaderMaterial({uniforms:l.UniformsUtils.merge([l.UniformsLib.fog,{uT:{value:0},uEnd:{value:c.run},uFade:{value:c.fade},uPow:{value:c.power},uOrigin:{value:new l.Vector3},uWind:{value:new l.Vector2(...c.wind)},uColor:{value:new l.Color(c.water)}}]),vertexShader:X,fragmentShader:Z,transparent:!0,depthWrite:!1,fog:!0,side:l.DoubleSide});return M.sprayMat=K,M.warm=a=>{M.warm=null;try{const p=new l.Scene,w=new l.Mesh(A,K);w.frustumCulled=!1,p.add(w),e.renderer.compile(p,a,e.scene)}catch(p){console.warn("hydrants: the geyser shader not built ahead",p)}},M.gush=a=>{const p=K.clone();p.uniforms.uOrigin.value.set(a.x,a.y+d.stub*a.s,a.z);const w=new l.Mesh(A,p);w.name=`hydrant ${a.i} geyser`,w.frustumCulled=!1,w.renderOrder=6,g.add(w),M.geysers.push({it:a,mesh:w,mat:p,t:0}),M.geysers.length>c.geysers&&(M.geysers[0].t=Math.max(M.geysers[0].t,c.run))},M.light=()=>Math.min(1.15,Math.max(.06,k()/I)),console.info(`hydrants: ${s.length}`),M},physics(e,n,o){const{J:d,bodies:s,V:v}=o,i=c.collider,f=c.big;n.world=o;for(const t of n.items){const r=t.y-i.sink,m=t.y+n.G.height*t.s,b=(m-r)/2;t.it=o.addBody(o.cylinder(b,i.r*f),[t.x,r+b,t.z],null,{friction:.5,sensor:!0,layer:H},{kind:"pole",solidity:i.solidity,behaviour:"breakaway",structure:"hydrant"}),t.it.onHit=y=>n.hit(t,y),t.it.onTouch=()=>{t.held&&(t.touch=o.time)}}o.physics.OptimizeBroadPhase(),n.setSensor=(t,r)=>{!t.it||t.it.removed||(s.SetIsSensor(t.it.id,r),t.held=!r,r||(t.touch=o.time))},n.hit=(t,r)=>{if(t.mode!=="stand")return;const m=o.info[r.L.index],b=m.body.GetMotionProperties().GetInverseMass(),y=b>0?1/b:2086,u=Math.max(0,r.approach);if(!t.held&&r.depth>.15+2*u*W)return;if(u<c.breakAt){t.held||n.setSensor(t,!1),t.touch=o.time;return}let x=-r.n[0],g=-r.n[2];const h=Math.hypot(x,g)||1;x/=h,g/=h;const S=u-Math.sqrt(Math.max(0,u*u-2*c.cost/y));s.AddImpulse(m.id,v(y*S*r.n[0],y*S*r.n[1]*.3,y*S*r.n[2]),o.R(r.p[0],r.p[1],r.p[2])),r.force=Math.min(r.force,c.force),r.broke=!0,n.break(t,[x,g],u,r.L.index)},n.break=(t,r,m,b=-1)=>{if(t.mode!=="stand")return;t.held&&n.setSensor(t,!0),t.mode="top";const y=t.it;t.it=null,o.after.push(()=>{o.remove(y);const u=n.G.topH*t.s,x=.13*f*t.s,g=o.addBody(o.cylinder(u/2,x,.03),t.rest,t.q0,{motion:"dynamic",mass:c.topMass,layer:j,quality:"linear",friction:.6,restitution:.25,damping:[.02,.1]},{kind:"hydrantTop",solidity:.5,behaviour:"push",structure:"hydrant"});b>=0&&o.skipPair(b,g.i);const h=t.seed,S=c.launch[0]+(c.launch[1]-c.launch[0])*h,A=c.spin;s.SetLinearVelocity(g.id,v(r[0]*m*c.push,S,r[1]*m*c.push)),s.SetAngularVelocity(g.id,v((h-.5)*2*A,(.5-h)*A,(h*7%1-.5)*2*A)),t.top={it:g,t0:o.time,still:!1,done:!1};const T=n.items.filter(k=>k.top&&!k.top.still).sort((k,I)=>k.top.t0-I.top.t0);T.length>c.tops&&n.still(T[0])}),n.gush(t),n.on?.({type:"break",hydrant:t.i,at:[t.x,t.y+.3,t.z],speed:m})},n.still=t=>{!t.top||t.top.still||(t.top.still=!0,s.SetMotionType(t.top.it.id,d.EMotionType_Static,d.EActivation_DontActivate))}},update(e,{dt:n,camera:o}){e.warm&&o&&e.warm(o);const d=e.world;if(!d)return;for(const i of e.items)i.held&&d.time-i.touch>c.free&&e.setSensor(i,!0);let s=!1;for(const i of e.items){if(!i.top||i.top.done)continue;const f=i.top.it.body,t=f.GetPosition(),r=f.GetRotation();e.tops.setMatrixAt(i.i,$.compose(R.set(t.GetX(),t.GetY(),t.GetZ()),ee.set(r.GetX(),r.GetY(),r.GetZ(),r.GetW()),te.setScalar(i.s))),s=!0,i.top.still?i.top.done=!0:(d.time-i.top.t0>c.settle||d.time-i.top.t0>1.5&&!f.IsActive())&&e.still(i)}if(s&&(e.tops.instanceMatrix.needsUpdate=!0),!e.geysers.length)return;const v=e.light();for(const i of e.geysers)i.t+=n,i.mat.uniforms.uT.value=i.t,i.mat.uniforms.uColor.value.set(c.water).multiplyScalar(v);for(const i of e.geysers.filter(f=>f.t>c.run+c.fade+2.5))i.mesh.removeFromParent(),i.mat.dispose(),e.geysers.splice(e.geysers.indexOf(i),1)},dispose(e){for(const n of e.items)n.it&&e.world?.remove(n.it),n.top&&e.world?.remove(n.top.it);for(const n of e.geysers)n.mat.dispose();e.sprayMat.dispose(),e.spray.removeFromParent(),e.sprayGeo.dispose(),e.group.traverse(n=>n.isMesh&&n.geometry.dispose())}};const $=new l.Matrix4,R=new l.Vector3,ee=new l.Quaternion,te=new l.Vector3;export{c as HYDRANTS,re as default,Q as hydrantGeo};
