const T={scorch:0,gouge:1,scuff:2,soil:3,burn:4,collar:5},H=`
attribute vec4 aA;   // centre x, z; half-axis x, z (along the length)
attribute vec4 aB;   // half-width, type, strength, seed
uniform vec4 uWin;   // the window: x0, z0, span
varying vec2 vUv;
varying vec4 vB;
void main() {
  vB = aB; vUv = position.xy;   // -1..1 across the stamp (x along its axis, y across)
  if (aB.z <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }   // an empty slot
  vec2 ax = aA.zw, side = normalize(vec2(-ax.y, ax.x)) * aB.x;
  vec2 w = aA.xy + ax * position.x + side * position.y;
  gl_Position = vec4((w - uWin.xy) / uWin.z * 2.0 - 1.0, 0.0, 1.0);
}`,E=`
varying vec2 vUv;
varying vec4 vB;
float h1(float n) { return fract(sin(n) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return n2(p) * 0.55 + n2(p * 2.3 + 7.1) * 0.3 + n2(p * 5.1 + 3.3) * 0.15; }
void main() {
  float type = vB.y, k = vB.z, seed = vB.w * 97.0;
  vec2 p = vUv;
  vec4 o = vec4(0.0);
  if (type < 0.5) {
    // scorch: a ragged black blob, a darker core, streaks flung out from it
    float r = length(p), a = atan(p.y, p.x);
    float edge = 0.62 + 0.28 * (fbm(vec2(a * 1.6, seed)) - 0.5) * 2.0 + 0.12 * (fbm(p * 3.0 + seed) - 0.5);
    float core = 1.0 - smoothstep(edge * 0.25, edge * 0.75, r);
    float halo = (1.0 - smoothstep(edge * 0.4, 1.0, r)) * (0.35 + 0.4 * fbm(p * 4.0 + seed));
    float body = 1.0 - smoothstep(edge * 0.55, edge, r);
    float streak = pow(n2(vec2(a * 11.0 + seed, seed)), 6.0) * (1.0 - smoothstep(0.35, 0.95, r)) * smoothstep(0.25, 0.5, r);
    float spots = smoothstep(0.8, 0.9, n2(p * 9.0 + seed)) * (1.0 - smoothstep(0.5, 1.0, r));
    float soot = max(core * (0.8 + 0.2 * fbm(p * 6.0 + seed)), max(halo, max(streak * 0.8, spots * 0.45)));
    o.r = clamp(soot, 0.0, 1.0) * k;
    o.a = body * 0.5 * k;
  } else if (type < 1.5) {
    // a gouge: a groove along x, its ends tapered, the edge ragged; chipped lighter edges either side (B)
    float along = p.x, w = abs(p.y + (n2(vec2(along * 14.0 + seed, seed)) - 0.5) * 0.35);
    float taper = smoothstep(1.0, 0.75, abs(along));
    float groove = (1.0 - smoothstep(0.3, 0.6, w)) * (0.75 + 0.25 * n2(vec2(along * 40.0, seed)));
    float chip = smoothstep(0.45, 0.65, w) * (1.0 - smoothstep(0.7, 1.0, w)) * step(0.45, n2(vec2(along * 30.0, seed)));
    o.g = groove * taper * k;
    o.b = chip * taper * k * 0.6;
  } else if (type < 2.5) {
    // a scuff: a soft band of fine light streaks along x
    float along = p.x, w = abs(p.y);
    float band = (1.0 - smoothstep(0.55, 1.0, w)) * smoothstep(1.0, 0.6, abs(along));
    float lines = smoothstep(0.35, 0.85, n2(vec2(p.y * 22.0 + seed, along * 0.6)));
    o.b = band * (0.35 + 0.65 * lines) * k;
  } else if (type > 4.5) {
    // a pole's collar: the dirt turned and trodden round its foot, its edge ragged, crumbs; the shade where it meets the pole
    float r = length(p), a = atan(p.y, p.x);
    float edge = 0.78 + 0.32 * (fbm(vec2(a * 2.2, seed)) - 0.5);
    float soil = 1.0 - smoothstep(edge * 0.4, edge, r);
    float crumbs = smoothstep(0.66, 0.8, n2(p * 16.0 + seed)) * (1.0 - smoothstep(0.65, 1.0, r));
    o.a = max(soil * (0.7 + 0.3 * fbm(p * 6.0 + seed)), crumbs * 0.6) * k;
    o.r = (1.0 - smoothstep(0.25, 0.75 + 0.12 * (fbm(vec2(a * 3.0, seed + 2.0)) - 0.5), r)) * 0.38 * k;
  } else if (type > 3.5) {
    // a high-voltage burn: the current spreading out through the ground in branching, forking channels (a Lichtenberg figure)
    float r = length(p), a = atan(p.y, p.x);
    float aw = a + 0.55 * (fbm(p * 2.6 + seed) - 0.5) + 0.25 * (n2(p * 9.0 - seed) - 0.5);   // the angle bent, so the rays wander
    float core = 1.0 - smoothstep(0.12, 0.34, r + 0.08 * (fbm(vec2(a * 2.0, seed)) - 0.5));
    float body = (1.0 - smoothstep(0.22, 0.68, r + 0.18 * (fbm(vec2(a * 3.0, seed + 1.0)) - 0.5))) * (0.7 + 0.3 * fbm(p * 5.0 + seed));
    float big = pow(n2(vec2(aw * 7.0, seed)), 3.0) * (1.0 - smoothstep(0.4, 1.0, r));               // the main channels
    float mid = pow(n2(vec2(aw * 19.0 + r * 3.0, seed + 3.0)), 6.0) * (1.0 - smoothstep(0.3, 0.85, r)); // their branches
    float fine = pow(n2(vec2(aw * 47.0 + r * 9.0, seed + 7.0)), 9.0) * (1.0 - smoothstep(0.25, 0.7, r)) * smoothstep(0.1, 0.3, r);   // forks
    float rays = clamp(big * 1.3 + mid + fine * 0.9, 0.0, 1.0) * smoothstep(0.08, 0.2, r);
    float speck = smoothstep(0.78, 0.92, n2(p * 14.0 + seed)) * (1.0 - smoothstep(0.55, 1.0, r));   // flung soot
    float soot = max(core, max(body, max(rays, speck * 0.5)));
    // the glass: fused streaks along the main channels near the core, and the glazed pit where it struck
    float glassRay = pow(n2(vec2(aw * 7.0, seed)), 9.0) * smoothstep(0.1, 0.18, r) * (1.0 - smoothstep(0.3, 0.55, r));
    float glassPit = (1.0 - smoothstep(0.03, 0.09, r)) * (0.25 + 0.35 * n2(p * 30.0 + seed));   // a small glazed spot, not a glare
    float glint = smoothstep(0.6, 0.85, n2(p * 40.0 + seed * 2.0));
    float glass = clamp(max(glassRay * (0.6 + 0.4 * glint), glassPit), 0.0, 1.0);
    o.r = clamp(soot * (1.0 - glass * 0.8), 0.0, 1.0) * k;
    o.b = glass * 0.95 * k;
    o.a = (1.0 - smoothstep(0.3, 0.8, r)) * 0.7 * k;
  } else {
    // turned soil round a crater: dug-up ground in the bowl and a ring of clods thrown over its lip
    float r = length(p), a = atan(p.y, p.x);
    float bowl = 1.0 - smoothstep(0.55, 0.72, r + (n2(vec2(a * 3.0, seed)) - 0.5) * 0.12);
    vec2 cq = p * 26.0 + seed + vec2(n2(p * 5.0 + seed), n2(p * 5.0 - seed)) * 3.0;   // clods: small, round, warped
    float clods = smoothstep(0.62, 0.72, n2(cq)) * smoothstep(1.0, 0.7, r + 0.15 * h2(floor(cq))) * smoothstep(0.45, 0.65, r);
    float rays = pow(n2(vec2(a * 7.0 + seed, 1.0)), 3.0) * smoothstep(1.0, 0.6, r) * smoothstep(0.5, 0.7, r);
    o.a = max(bowl * 0.85, max(clods, rays * 0.8)) * k;
    o.b = bowl * 0.12 * k;
  }
  gl_FragColor = o;
}`;function ee(t,n,l){const U=l.res,p=l.span,u=l.blobs,v=l.segments,G=l.fixed??0,N=u+v+G,b=new t.WebGLRenderTarget(U,U,{type:t.UnsignedByteType,format:t.RGBAFormat,depthBuffer:!1,generateMipmaps:!0,minFilter:t.LinearMipmapLinearFilter,magFilter:t.LinearFilter});b.texture.name="ground marks";const z=new t.PlaneGeometry(2,2),f=new t.InstancedBufferGeometry;f.index=z.index,f.setAttribute("position",z.attributes.position);const w=new Float32Array(N*4),x=new Float32Array(N*4),L=new t.InstancedBufferAttribute(w,4).setUsage(t.DynamicDrawUsage),O=new t.InstancedBufferAttribute(x,4).setUsage(t.DynamicDrawUsage);f.setAttribute("aA",L),f.setAttribute("aB",O),f.instanceCount=N;const y=new t.Vector4(0,0,p,0),V=new t.ShaderMaterial({vertexShader:H,fragmentShader:E,uniforms:{uWin:{value:y}},depthTest:!1,depthWrite:!1,transparent:!0,toneMapped:!1,blending:t.CustomBlending,blendEquation:t.MaxEquation,blendEquationAlpha:t.MaxEquation,blendSrc:t.OneFactor,blendDst:t.OneFactor,blendSrcAlpha:t.OneFactor,blendDstAlpha:t.OneFactor}),I=new t.Mesh(f,V);I.frustumCulled=!1;const _=new t.Scene,Y=new t.Camera;_.add(I);const d=[],j=Array.from({length:l.near},()=>new t.Vector4(0,0,1,0)),k={gdMarkT:{value:b.texture},gdMarkW:{value:new t.Vector4(0,0,p,0)},gdCrater:{value:j},gdCraterN:{value:0}};let W=0,B=0,F=0,A=0,M=0,C=!1,J=!1,q=[1e9,1e9],D=!1,K=0,S=0;const P=(a,o,s,e,r,h,c,g,m)=>{const i=a*4;w[i]=o,w[i+1]=s,w[i+2]=e,w[i+3]=r,x[i]=h,x[i+1]=c,x[i+2]=g,x[i+3]=m,C=!0};function Z(){L.needsUpdate=O.needsUpdate=!0;const a=n.getRenderTarget(),o=n.autoClear,s=n.getClearColor(new t.Color),e=n.getClearAlpha();n.setRenderTarget(b),n.setClearColor(0,0),n.clear(!0,!1,!1),n.autoClear=!1,n.render(_,Y),n.autoClear=o,n.setClearColor(s,e),n.setRenderTarget(a),C=!1,K++}function $(a,o){q=[a,o];const s=d.map(e=>[Math.hypot(e.x-a,e.z-o),e]).filter(([e])=>e<p).sort((e,r)=>e[0]-r[0]).slice(0,l.near);s.forEach(([,e],r)=>j[r].set(e.x,e.z,e.r,e.d)),S=s.length,k.gdCraterN.value=S,D=!1}return{uniforms:k,rt:b,blob(a,o,s,e,r,{aspect:h=1,angle:c=0,seed:g=Math.random()}={}){const m=W;W=(W+1)%u,A=Math.max(A,m+1),P(m,o,s,Math.cos(c)*e,Math.sin(c)*e,e*h,a,Math.min(1,r),g)},segment(a,o,s,e,r,h,c=T.gouge,g=Math.random()){const m=s-a,i=e-o,Q=Math.hypot(m,i);if(Q<.02)return;const X=1+.25*r/Q,R=u+B;B=(B+1)%v,M=Math.max(M,B===0?v:B),P(R,(a+s)/2,(o+e)/2,m/2*X,i/2*X,r,c,Math.min(1,h),g)},fixed(a,o,s,e,r,{aspect:h=1,angle:c=0,seed:g=Math.random()}={}){return F>=G?!1:(P(u+v+F++,o,s,Math.cos(c)*e,Math.sin(c)*e,e*h,a,Math.min(1,r),g),!0)},crater(a,o,s,e){d.push({x:a,z:o,r:s,d:e}),d.length>l.craters&&d.shift(),D=!0},update(a,o){const s=y.x+p/2,e=y.y+p/2;(!J||Math.abs(a-s)>l.move||Math.abs(o-e)>l.move)&&(y.set(a-p/2,o-p/2,p,1),J=!0,k.gdMarkW.value.set(y.x,y.y,p,0),C=A+M+F>0,C||n.initRenderTarget?.(b)),C&&(Z(),k.gdMarkW.value.w=1),d.length&&(D||Math.hypot(a-q[0],o-q[1])>l.move/2)&&$(a,o)},stats:()=>({fixed:F,scorches:A,gouges:M,craters:d.length,near:S,redraws:K,gpuMB:+(U*U*4*4/3/1048576).toFixed(1)}),get counts(){return{blobs:A,segments:M,craters:d.length}},clear(){w.fill(0,0,(u+v)*4),x.fill(0,0,(u+v)*4),W=B=A=M=0,d.length=0,k.gdCraterN.value=0,S=0,C=!0,k.gdMarkW.value.w=F?1:0},dispose(){b.dispose(),f.dispose(),z.dispose(),V.dispose()}}}export{T as STAMP,ee as makeMarkWindow};
