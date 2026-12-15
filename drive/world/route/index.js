import*as b from"three";import{loadGraph as ve}from"./graph.js";import{createAutopilot as pe}from"../../van/autopilot.js";const m={colour:3116031,edge:802713,chevron:14216447,lot:16767050,marker:16730955,width:.8,widen:80,lift:.14,step:1,gap:6,speed:7,reroute:{off:14,after:.7,every:1.5},arrive:9,beam:{h:70,r:.45},ring:{r0:.6,r1:7,base:2.6}},me=`
attribute float aS; attribute float aSide; attribute vec2 aN; attribute float aKind;
uniform float uW; uniform float uWiden;
varying float vS; varying float vSide; varying float vKind; varying float vHW;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float d = distance(wp.xyz, cameraPosition);
  float far = max(1.0, d / uWiden);
  float hw = (aKind > 2.5 ? 0.24 : uW) * far;
  wp.xz += aN * aSide * hw;
  wp.y += 0.0012 * d;
  vS = aS; vSide = aSide; vKind = aKind; vHW = hw;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,ge=`
uniform float uTime; uniform float uFrom; uniform float uGap; uniform float uSpeed;
uniform vec3 uCol; uniform vec3 uEdge; uniform vec3 uHi; uniform vec3 uLot;
varying float vS; varying float vSide; varying float vKind; varying float vHW;
void main() {
  float a = abs(vSide), alpha = 1.0;
  vec3 col;
  if (vKind > 2.5) {   // the lot's outline
    col = uLot; alpha = 0.8 + 0.2 * sin(uTime * 3.0);
  } else {
    if (vS < uFrom) discard;
    alpha = smoothstep(uFrom, uFrom + 3.0, vS);
    if (vKind > 0.5 && vKind < 1.5) {   // on the streets: solid, an edge, chevrons running to the goal
      float edge = smoothstep(0.6, 0.75, a);
      col = mix(uCol, uEdge, edge);
      float ph = fract((vS - a * 1.6 - uTime * uSpeed) / uGap);
      float chev = (smoothstep(0.0, 0.03, ph) - smoothstep(0.16, 0.2, ph)) * (1.0 - edge);
      col = mix(col, uHi, chev * 0.9);
    } else {   // off the streets: dots
      float cell = 2.4, ph = fract(vS / cell) - 0.5;
      float r = length(vec2(ph * cell, vSide * vHW)) / vHW;
      if (r > 0.85) discard;
      col = mix(uCol, uEdge, smoothstep(0.55, 0.7, r));
    }
  }
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}`,be=`
attribute float aPart; attribute float aU;
uniform float uR;
varying float vPart; varying float vU; varying vec3 vN; varying vec3 vV;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float d = distance(c, cameraPosition);
  if (aPart < 0.5) wp.xz = c.xz + (wp.xz - c.xz) * uR * max(1.0, d / 60.0);   // the beam: wider far off
  vPart = aPart; vU = aU; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,xe=`
uniform float uTime; uniform float uBase; uniform float uR1; uniform vec3 uCol;
varying float vPart; varying float vU; varying vec3 vN; varying vec3 vV;
void main() {
  float alpha;
  if (vPart < 0.5) {   // the beam: soft at its sides, fading upward
    float side = abs(dot(normalize(vec2(vN.x, vN.z)), normalize(vec2(vV.x, vV.z))));
    alpha = pow(side, 1.5) * pow(1.0 - vU, 1.4) * (0.75 + 0.15 * sin(uTime * 4.0));
  } else {   // the ring: a steady band, and a wave running out from it
    float r = vU, band = smoothstep(0.35, 0.0, abs(r - uBase));
    float t = fract(uTime * 0.6), wr = mix(uBase, uR1, t);
    float wave = smoothstep(0.4, 0.0, abs(r - wr)) * (1.0 - t);
    alpha = max(band * 0.95, wave * 0.8);
    if (alpha < 0.01) discard;
  }
  gl_FragColor = vec4(uCol, alpha);
  #include <colorspace_fragment>
}`;function ye(a,P){const z=a.length/2,S=new Uint8Array(z);S[0]=S[z-1]=1;const n=[[0,z-1]];for(;n.length;){const[g,l]=n.pop(),d=a[2*g],c=a[2*g+1],k=a[2*l]-d,v=a[2*l+1]-c,T=Math.hypot(k,v)||1;let J=0,X=-1;for(let x=g+1;x<l;x++){const p=Math.abs((a[2*x]-d)*v-(a[2*x+1]-c)*k)/T;p>J&&(J=p,X=x)}J>P&&(S[X]=1,n.push([g,X],[X,l]))}const N=[];for(let g=0;g<z;g++)S[g]&&N.push(a[2*g],a[2*g+1]);return N}function we(a,P=4,z=1){a=ye(a,z);const S=[a[0]],n=[a[1]];for(let l=2;l<a.length;l+=2){const d=S[S.length-1],c=n[n.length-1],k=Math.hypot(a[l]-d,a[l+1]-c),v=Math.floor(k);for(let T=1;T<=v;T++)S.push(d+(a[l]-d)*T/k),n.push(c+(a[l+1]-c)*T/k);(k-v>.05||l===a.length-2)&&(S.push(a[l]),n.push(a[l+1]))}const N=S.length,g=[];for(let l=0;l<N;l++){const d=Math.min(P,l,N-1-l);let c=0,k=0;for(let v=l-d;v<=l+d;v++)c+=S[v],k+=n[v];g.push(c/(2*d+1),k/(2*d+1))}return g}const $=(a,P,z)=>({x:(P-a.bx)/a.ax,y:(z-a.bz)/a.az});function Me(a,P,z){let S=!1;for(let n=0,N=a.length/2,g=N-1;n<N;g=n++){const l=a[2*n],d=a[2*n+1],c=a[2*g],k=a[2*g+1];d>z!=k>z&&P<(c-l)*(z-d)/(k-d)+l&&(S=!S)}return S}var ke={id:"route",about:"find a place: the search, the route line on the ground, the marker, and the drive there (E6)",ported:"new (2026-12-15)",needs:["structures"],async draw(a){if(a.params.get("route")==="off")return null;const[P,z,S]=await Promise.all([a.load("bombay-route/graph.json"),a.load("bombay-lots/lots.json"),a.load("bombay-landmarks/landmarks.json")]);if(!P)return console.warn("the street graph isn't copied in: run node vincents-van/tools/bombay-route.mjs"),null;const n=a.P.meta.frame.viewer,N=ve(P,{lots:z,landmarks:S,viewer:n}),g=a.heightAt||a.P.groundY,l=t=>new b.Color(t),d=new b.ShaderMaterial({vertexShader:me,fragmentShader:ge,transparent:!0,depthWrite:!1,fog:!1,side:b.DoubleSide,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-4,uniforms:{uW:{value:m.width},uWiden:{value:m.widen},uTime:{value:0},uFrom:{value:0},uGap:{value:m.gap},uSpeed:{value:m.speed},uCol:{value:l(m.colour)},uEdge:{value:l(m.edge)},uHi:{value:l(m.chevron)},uLot:{value:l(m.lot)}}});d.userData.clay="keep";const c=new b.Mesh(new b.BufferGeometry,d);c.name="route line",c.frustumCulled=!1,c.renderOrder=3,c.visible=!1,c.raycast=()=>{};const k=new b.ShaderMaterial({vertexShader:be,fragmentShader:xe,transparent:!0,depthWrite:!1,fog:!1,side:b.DoubleSide,uniforms:{uR:{value:m.beam.r},uTime:{value:0},uBase:{value:m.ring.base},uR1:{value:m.ring.r1},uCol:{value:l(m.marker)}}});k.userData.clay="keep";const v=new b.Mesh(new b.BufferGeometry,k);v.name="route marker",v.frustumCulled=!1,v.renderOrder=4,v.visible=!1,v.raycast=()=>{};const T=new b.Group;T.name="route",T.add(c,v);function J(t){const r=[],e=[],o=[],s=[],w=[],M=[];for(let[u,G,U,R]of t){R&&(u[0]!==u[u.length-2]||u[1]!==u[u.length-1])&&(u=[...u,u[0],u[1]]);const A=[],O=[],_=[];let B=U;for(let i=0;i+3<u.length;i+=2){const F=u[i],H=u[i+1],K=u[i+2],L=u[i+3],Z=Math.hypot(K-F,L-H),q=Math.max(1,Math.ceil(Z/m.step));for(let I=i?1:0;I<=q;I++)A.push(F+(K-F)*I/q),O.push(H+(L-H)*I/q),_.push(B+Z*I/q);B+=Z}const W=A.length;if(W<2)continue;const j=r.length/3;for(let i=0;i<W;i++){const F=R?(i-1+W-1)%(W-1):Math.max(0,i-1),H=R?(i+1)%(W-1):Math.min(W-1,i+1);let K=A[H]-A[F],L=O[H]-O[F];const Z=Math.hypot(K,L)||1;K/=Z,L/=Z;const q=L,I=-K,le=G===3?.24:m.width;for(const E of[-1,1]){const he=Math.max(g(A[i],O[i]),g(A[i]+q*E*le,O[i]+I*E*le))+m.lift;r.push(A[i],he,O[i]),e.push(_[i]),o.push(E),s.push(q,I),w.push(G)}if(i){const E=j+2*i;M.push(E-2,E-1,E,E-1,E+1,E)}}}const f=new b.BufferGeometry;f.setAttribute("position",new b.Float32BufferAttribute(r,3)),f.setAttribute("aS",new b.Float32BufferAttribute(e,1)),f.setAttribute("aSide",new b.Float32BufferAttribute(o,1)),f.setAttribute("aN",new b.Float32BufferAttribute(s,2)),f.setAttribute("aKind",new b.Float32BufferAttribute(w,1)),f.setIndex(M),c.geometry.dispose(),c.geometry=f}function X(t,r){const e=[],o=[],s=[],w=[],M=[],u=g(t,r),G=m.beam.h;for(let B=0;B<=32;B++){const W=B/32*Math.PI*2,j=Math.cos(W),i=Math.sin(W);if(e.push(j,0,i,j,G,i),o.push(j,0,i,j,0,i),s.push(0,0),w.push(0,1),B){const F=2*B;M.push(F-2,F-1,F,F-1,F+1,F)}}const U=e.length/3,R=14,{r0:A,r1:O}=m.ring;for(let B=0;B<=R;B++){const W=A+(O-A)*B/R;for(let j=0;j<=32;j++){const i=j/32*Math.PI*2,F=Math.cos(i)*W,H=Math.sin(i)*W;if(e.push(F,g(t+F,r+H)-u+m.lift,H),o.push(0,1,0),s.push(1),w.push(W),B&&j){const K=U+B*33+j,L=K-33;M.push(L-1,K-1,L,L,K-1,K)}}}const _=new b.BufferGeometry;_.setAttribute("position",new b.Float32BufferAttribute(e,3)),_.setAttribute("normal",new b.Float32BufferAttribute(o,3)),_.setAttribute("aPart",new b.Float32BufferAttribute(s,1)),_.setAttribute("aU",new b.Float32BufferAttribute(w,1)),_.setIndex(M),v.geometry.dispose(),v.geometry=_,v.position.set(t,u,r),v.updateMatrixWorld()}const x={group:T,G:N,onChange:null,ms:0};let p=null,h=null,V=!1,ee=0,oe=-1e9,te=0,C=[0,0],y=null,Y=null,re=null,ne=null,Q="idle";const D=()=>x.onChange?.(),ue=t=>{const r=[];for(let e=0;e<t.length;e+=2)r.push(n.ax*t[e]+n.bx,n.az*t[e+1]+n.bz);return r};function se(){if(!p)return;const t=$(n,C[0],C[1]),r=N.route(t,{x:p.x,y:p.y});if(oe=te,ee=0,!r){h=null,c.visible=!1;return}const e=ue(r.pts),o=e.length,s=[e[0],e[1],...we(e.slice(2,o-2)),e[o-2],e[o-1]],w=s.length,M=[],f=[0];for(let A=2;A<w;A+=2)M.push(Math.hypot(s[A]-s[A-2],s[A+1]-s[A-1])),f.push(f[f.length-1]+M[M.length-1]);const u=s.slice(0,4),G=s.slice(2,w-2),U=s.slice(w-4),R=[[u,0,0],[G,1,f[1]],[U,0,f[f.length-2]]];p.ring&&R.push([p.ring,3,0,!0]),J(R),h={v:s,total:f[f.length-1],cum:f,feet:r.length,streets:r.streets,drive:s.slice(0,w-2)},d.uniforms.uFrom.value=0,c.visible=!0,y?.on&&y.setPath(h.drive)}let ae=0;function fe(t,r){const e=h.v;let o=null;for(let s=0;s+3<e.length;s+=2){const w=e[s],M=e[s+1],f=e[s+2]-w,u=e[s+3]-M,G=f*f+u*u,U=G?Math.max(0,Math.min(1,((t-w)*f+(r-M)*u)/G)):0,R=Math.hypot(t-w-f*U,r-M-u*U);(!o||R<o.d-.01||Math.abs(R-o.d)<=.01&&Math.abs(h.cum[s/2]-ae)<Math.abs(o.s-ae))&&(o={d:R,s:h.cum[s/2]+U*Math.sqrt(G)})}return ae=o.s,o}x.suggest=t=>N.suggest(t,6),x.go=t=>{if(!t)return;const r=$(n,C[0],C[1]);let e;if(t.kind==="street"){const o=N.nearestOnGraph(r.x,r.y,t.label);if(!o)return;e={label:t.label,kind:"street",x:o.x,y:o.y}}else{e={label:t.label,kind:t.kind,x:t.x,y:t.y};let o=t.i>=0&&z?.rings[t.i];if(!o&&z){const s=n.ax*t.x+n.bx,w=n.az*t.y+n.bz;o=z.rings.find(M=>Me(M,s,w))||null}o&&(e.ring=o)}return e.vx=n.ax*e.x+n.bx,e.vz=n.az*e.y+n.bz,p=e,V=!1,ae=0,y?.on||(Q="idle"),X(e.vx,e.vz),v.visible=!0,se(),D(),x.state},x.clear=()=>{y?.on&&y.stop("cleared"),p=null,h=null,V=!1,c.visible=!1,v.visible=!1,D()},x.drive=t=>!y||!h?!1:t?V?!1:(Y.active||ne?.(!0),y.start(h.drive),Q=y.status,Y.source=ie,D(),!0):(y.stop("cleared"),D(),!1),Object.defineProperty(x,"state",{get:()=>({goal:p&&{label:p.label,kind:p.kind},arrived:V,pilot:y?y.on?y.status:Q:"none",info:h&&{metres:Math.max(0,h.total-d.uniforms.uFrom.value),streets:h.streets}})}),x.mapRoute=()=>{if(!p)return null;let t=null;if(h&&!V){const r=d.uniforms.uFrom.value,e=h.v;t=[];for(let o=0;o<e.length;o+=2){const s=h.cum[o/2];if(s<r){const M=h.cum[o/2+1];if(M!==void 0&&M>r){const f=(r-s)/(M-s),u=$(n,e[o]+(e[o+2]-e[o])*f,e[o+1]+(e[o+3]-e[o+1])*f);t.push(u.x,u.y)}continue}const w=$(n,e[o],e[o+1]);t.push(w.x,w.y)}}return{pts:t,lot:p.ring?Array.from({length:p.ring.length/2},(r,e)=>{const o=$(n,p.ring[2*e],p.ring[2*e+1]);return[o.x,o.y]}):null,goal:[p.x,p.y]}};const ce=()=>(a.layer("structures")?.items||[]).filter(r=>r.shape==="car"||r.shape==="pickup"||r.shape==="van");let de=null;const ie={get on(){return!!y?.on},step:t=>y.step(t,re.state),stop:t=>y.stop(t)};return x.attach=t=>{({input:Y,drive:re,setDriving:ne}=t),y=pe({obstacles:()=>(de||=ce()).map(r=>({x:r.x,z:r.z,dx:Math.cos(r.yaw),dz:-Math.sin(r.yaw),hl:r.L/2,hw:r.W/2}))}),y.onStop=r=>{Q=r,Y.source===ie&&(Y.source=null),D()},Y.nav=x},x.autopilot=()=>y,x.update=t=>{if(te+=t.dt,C=[t.vanPos.x,t.vanPos.z],d.uniforms.uTime.value=k.uniforms.uTime.value=te,!p||!h||V)return;const r=fe(C[0],C[1]);r.s>d.uniforms.uFrom.value&&(d.uniforms.uFrom.value=r.s);const e=Math.hypot(C[0]-p.vx,C[1]-p.vz),o=Math.hypot(C[0]-h.drive[h.drive.length-2],C[1]-h.drive[h.drive.length-1]);if(e<m.arrive||o<m.arrive&&r.s>h.total-40||y&&!y.on&&Q==="arrived"&&o<15){V=!0,c.visible=!1,D();return}ee=r.d>m.reroute.off?ee+t.dt:0,ee>m.reroute.after&&te-oe>m.reroute.every&&(se(),D())},x.stats=()=>({places:N.places.length,edges:N.edges.length,route:h?Math.round(h.total):0,verts:c.geometry.attributes.position?.count??0}),x},update(a,P){a.update(P)},dispose(a){a.group.traverse(P=>{P.geometry?.dispose(),P.material?.dispose()})}};export{m as ROUTE,ke as default};
