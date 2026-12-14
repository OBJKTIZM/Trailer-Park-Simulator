import{SHADE_FT as et,basePlants as tt,coverPixels as nt,setupPlants as ot,grownList as at}from"./plantsetup.js";const ke=.3048,rt={block:120,near:260,far:1300,drop:520,buildsPerFrame:2,farEvery:4,farSize:1.9},st={tree:{c:[.27,.36,.19],size:.34,per:9},tamarisk:{c:[.33,.4,.31],size:.3,per:11},mesquite:{c:[.36,.43,.21],size:.3,per:9},palm:{c:[.42,.47,.25],size:.3,per:9},dead:{c:[.5,.45,.39],size:.16,per:6},shrub:{c:[.4,.44,.27],size:.2,per:16},grey:{c:[.56,.57,.49],size:.18,per:16},low:{c:[.58,.55,.38],size:.12,per:20}},it=[.3,.24,.18],Le=.8,lt=[.62,.76,.52],ct={ring:0,soft:1,leaf:2,clump:3,fleck:4},dt=[.5,.53,.49],ft={green:0,shadow:1},ut=t=>{let _=t>>>0||1;return()=>(_=Math.imul(_^_>>>15,739982445)+1831565813>>>0)/4294967296};async function wt(t,{P:_,grow:M=2}){const A=_.meta.frame.map_ft,[v,F]=await Promise.all([fetch(t+"plants.json").then(k=>k.ok?k.text():Promise.reject(new Error("plants.json"))),fetch(t+"scan.bin").then(k=>k.ok?k.arrayBuffer():new ArrayBuffer(0)).then(k=>new Uint8Array(k))]),C=JSON.parse(v),P=new URL(t+"cover.webp",location.href).href,ce=C.cover?.ft||4;let te,q;try{const k=new Worker(new URL("./plants.worker.js",import.meta.url),{type:"module"}),de=c=>new Promise((I,W)=>{k.onmessage=x=>x.data.error?W(new Error(x.data.error)):I(x.data),k.onerror=x=>W(x.error||new Error("plants worker")),k.postMessage(c)});te=await de({text:v,coverUrl:P,ft:ce,FR:A,grow:M}),q=c=>de({grow:c}).then(I=>I.grown)}catch(k){console.warn("plants: setup on the main thread",k);const de=await nt(await fetch(P).then(I=>I.blob()),ce),c=ot(v,de,A,M);te=c,q=I=>Promise.resolve(c.regrow(I))}return{data:C,scan:F,grow:M,grown:te.grown,shade:te.shade,regrow:q}}function gt(t,_){const M=_.meta.frame.map_ft,A=_.meta.frame.viewer,v=et,F=Math.round((M.x1-M.x0)/v),C=Math.round((M.y1-M.y0)/v),P=new t.DataTexture(new Uint8Array(F*C*2),F,C,t.RGFormat,t.UnsignedByteType);P.unpackAlignment=1,P.magFilter=P.minFilter=t.LinearFilter,P.needsUpdate=!0;const ce={pGreen:{value:P},pGreenOn:{value:1},pTint:{value:new t.Vector3(...lt)},pMode:{value:1},pShade:{value:new t.Vector3(...dt)},pGreenUv:{value:new t.Vector4(1/(A.ax*F*v),(-A.bx/A.ax-M.x0)/(F*v),-1/(A.az*C*v),(M.y1+A.bz/A.az)/(C*v))}},te=new WeakSet;function q(c){if(!c||te.has(c)||!c.isMeshStandardMaterial)return;te.add(c);const I=c.onBeforeCompile,W=c.customProgramCacheKey;c.onBeforeCompile=(x,ne)=>{I?.call(c,x,ne),Object.assign(x.uniforms,ce),x.vertexShader=x.vertexShader.replace("#include <common>",`#include <common>
varying vec2 vPlW;`).replace("#include <project_vertex>",`#include <project_vertex>
vPlW = (modelMatrix * vec4(transformed, 1.0)).xz;`),x.fragmentShader=x.fragmentShader.replace("#include <common>",`#include <common>
varying vec2 vPlW;
uniform sampler2D pGreen;
uniform float pGreenOn, pMode;
uniform vec3 pTint, pShade;
uniform vec4 pGreenUv;`).replace("#include <map_fragment>",`#include <map_fragment>
        { // the plants' shade on the ground (bombay/plants.js)
          vec2 guv = vec2(vPlW.x * pGreenUv.x + pGreenUv.y, vPlW.y * pGreenUv.z + pGreenUv.w);
          vec2 gt = texture2D(pGreen, guv).rg;
          // one solid shape: the outline's edge sharpened (the 4 ft texels blended), as dark as its crown's kind
          float gk = pGreenOn * smoothstep(0.35, 0.65, gt.r) * gt.g;
          diffuseColor.rgb *= mix(vec3(1.0), pMode < 0.5 ? pTint : pShade, gk);
        }`)},c.customProgramCacheKey=()=>(W?W.call(c):"")+"|plantgreen",c.needsUpdate=!0}function k(c){c?.length===F*C*2&&(P.image.data.set(c),P.needsUpdate=!0)}function de(c,I,W){const x=(c-M.x0)/v,ne=(M.y1-I)/v,j=W/v+.5,pe=P.image.data;for(let u=Math.max(0,Math.floor(ne-j));u<=Math.min(C-1,Math.ceil(ne+j));u++)for(let Q=Math.max(0,Math.floor(x-j));Q<=Math.min(F-1,Math.ceil(x+j));Q++)Math.hypot(Q+.5-x,u+.5-ne)<j&&(pe[(u*F+Q)*2]=0);P.needsUpdate=!0}return{shade:q,fill:k,erase:de,uniforms:ce,size:[F,C]}}let Be=null;function xt({THREE:t,scene:_,P:M,D:A,sun:v=null,hemi:F=null,ref:C=null,green:P=null,grow:ce=2,opts:te={}}){const q={...rt,...te},k=M.meta.frame.viewer,de=M.meta.frame.map_ft,c=(e,n)=>[k.ax*e+k.bx,k.az*n+k.bz],{data:I,scan:W}=A,x=tt(I),ne=new Map;for(const e of I.scan?.rows||[])e[2]&&ne.set(x[e[0]],e);Be??={round:new t.CylinderGeometry(.7,1.3,1,7,1).translate(0,.5,0),three:new t.CylinderGeometry(.7,1.3,1,3,1).translate(0,.5,0)};const j={pFoot:{value:null},pState:{value:null},pNow:{value:0}};let pe=null,u=null,Q=0;function Ke(){const e=ae.length,n=Math.max(1,Math.ceil(e/256)),a=Math.max(1,Math.ceil(e*4/1024));pe=new Float32Array(256*n*4),u=new Float32Array(1024*a*4);for(const o of ae){const[d,p]=c(o.x,o.y);pe.set([d,M.groundY(d,p),p,o.H*ke],o.id*4)}const r=(o,d,p)=>{const h=new t.DataTexture(o,d,p,t.RGBAFormat,t.FloatType);return h.needsUpdate=!0,h};j.pFoot.value?.dispose(),j.pState.value?.dispose(),j.pFoot.value=r(pe,256,n),j.pState.value=r(u,1024,a)}const be=e=>{j.pState.value.addUpdateRange(e*16,12),j.pState.value.needsUpdate=!0},We=(e,n)=>e<n?e/n*(e/n):1,Ue=e=>{const n=e*16+4;return u[n]>0?u[n+3]+(u[n+1]-u[n+3])*We(Q-u[n],u[n+1]>1?Ve:Ne):0},$e={get count(){return ae.length},get now(){return Q},foot:e=>pe.subarray(e*4,e*4+4),poke(e,n,a,r){const o=e*16;u[o]=Q,u[o+1]=n,u[o+2]=a,u[o+3]=r,be(e)},angle:Ue,lean(e,n,a,r){const o=e*16,d=Ue(e);u[o+4]>0||(u[o+8]=n,u[o+9]=a),u[o+4]=Q,u[o+5]=r,u[o+7]=d,be(e)},flatten(e){const n=e*16;u[n+6]>0||(u[n+6]=Q,be(e))},flat:e=>u[e*16+6]>0,fallen:e=>u[e*16+5]>1},je=mt(t,j),R={style:{value:2},time:{value:0},sun:{value:new t.Vector3(.3,.8,.2)},rim:{value:1},swayOn:{value:1},scale:{value:800},light:{value:1}},Ye=pt(t,Object.assign(R,j)),H=new t.Group;H.name="plants",_.add(H);function Je(e,n){let a=0,r=4096;const o=ae.length>65535?Float32Array:Uint16Array;let d=new Float32Array(r*3),p=new Int8Array(r*3),h=new Uint8Array(r*4),B=new Uint8Array(r*2),ye=new o(r);const Ze=()=>{r*=2;const s=(L,N)=>{const V=new L.constructor(r*N);return V.set(L),V};d=s(d,3),p=s(p,3),h=s(h,4),B=s(B,2),ye=s(ye,1)},ve=[];let qe=0;for(const s of e){const[L,N]=c(s.x,s.y),V=M.groundY(L,N),w=st[s.kind],g=ut(Math.round(s.x*31+s.y*7)|0),X=(i,m,f,y,D,U,S,Y,re,Z)=>{a>=r&&Ze();const T=.88+g()*.24,se=g()-.5,J=Math.hypot(y,D,U)||1;d[a*3]=L+i,d[a*3+1]=V+m,d[a*3+2]=N+f,ye[a]=s.id,p[a*3]=y/J*127,p[a*3+1]=D/J*127,p[a*3+2]=U/J*127,h[a*4]=Math.min(255,S[0]*Z*T*(1+se*.12)*255),h[a*4+1]=Math.min(255,S[1]*Z*T*255),h[a*4+2]=Math.min(255,S[2]*Z*T*(1-se*.18)*255),h[a*4+3]=re*255,B[a*2]=Math.min(255,Y*(.8+g()*.4)/Le*255),B[a*2+1]=g()*255,a++},E=(i,m,f,y,D,U,S,Y)=>ve.push([L+i,V+m,N+f,L+y,V+D,N+U,S,Y,s.id]),l=s.H*ke,K=s.hd*Math.PI/180,b=Math.cos(K),z=Math.sin(K),O=s.L*ke/2,$=s.W*ke/2,ee=Math.min(.3,Math.max(.05,l*.022)),we=n&&ne.get(s);if(we&&we[2]>=12){qe++;const[,i,m,,f,y,D,U,S,Y]=we,re=l*.55;s.kind==="tree"||s.kind==="mesquite"||s.kind==="dead"?E(0,0,0,0,l*.5,0,ee,ee*.6):s.kind==="palm"&&E(0,0,0,0,l*.86,0,.22,.18);for(let Z=0;Z<m;Z++){const T=(i+Z)*4,se=(f+W[T]/255*(U-f))/100,J=(y+W[T+1]/255*(S-y))/100,ie=(D+W[T+2]/255*(Y-D))/100,ge=W[T+3]/255,le=Math.min(1,J/Math.max(l,.5));X(se,J,ie,se,J-re,ie,w.c,w.size,le,(.55+.45*le)*(.8+.4*ge))}continue}const ue=(i,m,f,y,D,U,S,Y=0)=>{for(let re=0;re<D;re++){const Z=g()*2-1,T=g()*Math.PI*2,se=Math.sqrt(1-Z*Z),J=.55+.45*Math.cbrt(g());let ie=se*Math.cos(T)*J,ge=Z*J,le=se*Math.sin(T)*J;Y&&(ge-=Y*(ie*ie+le*le));const Pe=i+ge*m;if(Pe<.03)continue;const Re=ie*f*b+le*y*z,He=-(-ie*f*z+le*y*b),Ee=.5+.5*Math.min(1,Math.max(0,(ge+1)/2*.7+J*.45));X(Re,Pe,He,ie,ge,le,U,S,Math.min(1,Pe/Math.max(l,.5)),Ee)}},me=(i,m=0,f=0,y=ee)=>E(0,0,0,m*i,i,f*i,y,y*.6),Fe=(i,m,f,y,D)=>{for(let U=0;U<i;U++){const S=U/i*6.2832+g()*.8;E(0,m,0,Math.cos(S)*O*y,f,Math.sin(S)*$*y,D,D*.35)}},Te=(i,m,f)=>4*Math.PI*Math.pow((i*m)**1.6/3+(i*f)**1.6/3+(m*f)**1.6/3,1/1.6),Me=(i,m,f)=>Math.max(10,Math.min(900,Math.round(Te(i,m,f)*w.per)));if(s.kind==="shrub"||s.kind==="grey"||s.kind==="low"){const i=l*.6;ue(l*.4,i,O,$,Me(O,i,$)*(s.tuft?.5:1),w.c,w.size)}else if(s.kind==="tree"){const i=l*.36;me(l*.5),Fe(3,l*.4,l*.7,.45,ee*.6),ue(l*.64,i,O,$,Me(O,i,$),w.c,w.size)}else if(s.kind==="mesquite"){for(let m=0;m<3;m++){const f=m/3*6.2832+g();me(l*.6,Math.cos(f)*.3,Math.sin(f)*.3,ee*.7)}const i=l*.24;ue(l*.72,i,O,$,Me(O,i,$),w.c,w.size)}else if(s.kind==="tamarisk"){const i=l*.5;me(l*.35,0,0,ee*.8),ue(l*.52,i,O,$,Me(O,i,$),w.c,w.size,.35)}else if(s.kind==="palm"){me(l*.86,.02,0,.22);const i=14,m=Math.max(O,$,1.5);for(let f=0;f<i;f++){const y=f/i*Math.PI*2+g()*.3,D=g()*.6-.1;for(let U=1;U<=14;U++){const S=U/14,Y=S*m,re=l*.86+D*Y-S*S*m*.55;X(Math.cos(y)*Y,re,Math.sin(y)*Y,Math.cos(y),.3,Math.sin(y),w.c,w.size*(1-S*.4),1,.65+.35*(1-S))}}}else if(s.kind==="dead"){me(l*.75);for(let i=0;i<6;i++){const m=g()*6.2832,f=l*(.35+g()*.4);E(0,f,0,Math.cos(m)*O,f+O*.6,Math.sin(m)*O,ee*.5,ee*.15)}}}const Ie=(s=1,L=1)=>{const N=Math.ceil(a/s),V=new Float32Array(N*3),w=new Int8Array(N*3),g=new Uint8Array(N*4),X=new Uint8Array(N*2),E=new o(N);for(let b=0,z=0;b<a;b+=s,z++)V[z*3]=d[b*3],V[z*3+1]=d[b*3+1],V[z*3+2]=d[b*3+2],w[z*3]=p[b*3],w[z*3+1]=p[b*3+1],w[z*3+2]=p[b*3+2],g[z*4]=h[b*4],g[z*4+1]=h[b*4+1],g[z*4+2]=h[b*4+2],g[z*4+3]=h[b*4+3],X[z*2]=Math.min(255,B[b*2]*L),X[z*2+1]=B[b*2+1],E[z]=ye[b];const l=new t.BufferGeometry;l.setAttribute("position",new t.BufferAttribute(V,3)),l.setAttribute("normal",new t.BufferAttribute(w,3,!0)),l.setAttribute("cs",new t.BufferAttribute(g,4,!0)),l.setAttribute("sr",new t.BufferAttribute(X,2,!0)),l.setAttribute("pid",new t.BufferAttribute(E,1)),l.computeBoundingSphere();const K=new t.Points(l,Ye);return K.raycast=()=>{},K.matrixAutoUpdate=!1,K};let fe=null;if(ve.length){const s=Be[G.trunk]??Be.three,L=new t.BufferGeometry;for(const K in s.attributes)L.setAttribute(K,s.attributes[K]);L.setIndex(s.index),L.setAttribute("pid",new t.InstancedBufferAttribute(new Float32Array(ve.map(K=>K[8])),1)),fe=new t.InstancedMesh(L,je,ve.length),fe.customDepthMaterial=je.userData.depth;const N=new t.Matrix4,V=new t.Quaternion,w=new t.Vector3,g=new t.Vector3,X=new t.Vector3,E=new t.Vector3,l=new t.Vector3(0,1,0);ve.forEach(([K,b,z,O,$,ee,we,ue],me)=>{w.set(K,b,z),g.set(O,$,ee),X.subVectors(g,w);const Fe=X.length();V.setFromUnitVectors(l,X.normalize()),fe.setMatrixAt(me,N.compose(w,V,E.set((we+ue)/2,Fe,(we+ue)/2)))}),fe.computeBoundingSphere(),fe.castShadow=!0,fe.raycast=()=>{}}return{near:Ie(),far:Ie(q.farEvery,q.farSize),trunks:fe,dots:a,scanned:qe,segs:ve.length}}const G={look:"scan",grow:ce,rim:!0,sway:!0,dot:"leaf",trunk:"three",green:!0,shade:"shadow"},he=q.block;let oe=new Map,ae=[],ze=0;function Ae(e){if(e.made){for(const n of["near","far"])e.made[n]&&(H.remove(e.made[n]),e.made[n].geometry.dispose());e.made.trunks&&(H.remove(e.made.trunks),e.made.trunks.geometry.dispose(),e.made.trunks.dispose()),e.made=null,e.on="",e.trunksOn=!1}}function Ge(e){for(const n of oe.values())Ae(n);ae=x.concat(at(e)),ae.forEach((n,a)=>n.id=a),Ke(),oe=new Map;for(const n of ae){const[a,r]=c(n.x,n.y),o=Math.floor(a/he),d=Math.floor(r/he),p=o*4096+d;let h=oe.get(p);h||oe.set(p,h={x0:o*he,z0:d*he,plants:[],made:null,on:"",trunksOn:!1}),h.plants.push(n)}ze=0}Ge(A.grown),P?.fill(A.shade);let Se=A.grow;function Oe(e,n,a){const r=e.made;r.near&&a>q.drop&&(e.on==="near"&&(H.remove(r.near),e.on=""),r.near.geometry.dispose(),r.near=null);const o=n==="near"&&!r.near?"far":n;o!==e.on&&(e.on&&H.remove(r[e.on]),o&&H.add(r[o]),e.on=o);const d=!!(r.trunks&&o&&a<q.drop);d!==e.trunksOn&&(d?H.add(r.trunks):H.remove(r.trunks),e.trunksOn=d)}const xe=new t.Vector3,Qe=new t.Vector3;function Xe(e,n,a){R.time.value=n,Q=j.pNow.value=n,v&&R.sun.value.copy(Qe.copy(v.position).sub(v.target.position).normalize()),v&&F&&C&&(R.light.value=Math.max(.06,.45*(F.intensity/C.hemi)+.55*(v.intensity/C.sun)*Math.max(0,Math.min(1,R.sun.value.y*3)))),a&&(R.scale.value=a.getContext().drawingBufferHeight*e.projectionMatrix.elements[5]/2),e.getWorldPosition(xe);const r=[];for(const o of oe.values()){const d=Math.max(o.x0-xe.x,0,xe.x-o.x0-he),p=Math.max(o.z0-xe.z,0,xe.z-o.z0-he),h=Math.hypot(d,p),B=h<q.near?"near":h<q.far?"far":"";B&&(!o.made||B==="near"&&!o.made.near)?r.push([h,o,B]):o.made&&Oe(o,B,h)}r.sort((o,d)=>o[0]-d[0]);for(let o=0;o<Math.min(r.length,q.buildsPerFrame);o++){const[d,p,h]=r[o],B=Je(p.plants,G.look==="scan");p.made?(p.made.near=B.near,B.far.geometry.dispose(),B.trunks?.dispose()):(p.made=B,ze++),Oe(p,h,d)}}function _e(e={}){const n={...G};if(Object.assign(G,e),R.rim.value=G.rim?1:0,R.swayOn.value=G.sway?1:0,R.style.value=ct[G.dot]??2,P&&(P.uniforms.pGreenOn.value=G.green?1:0,P.uniforms.pMode.value=ft[G.shade]??1),G.grow!==Se){const a=Se=G.grow;A.regrow(a).then(r=>a===Se&&Ge(r))}else if(G.look!==n.look)for(const a of oe.values())Ae(a);if(G.trunk!==n.trunk)for(const a of oe.values())Ae(a);return Ce()}function Ce(){let e=0,n=0,a=0;for(const r of oe.values())r.on&&(n++,e+=r.made[r.on].geometry.attributes.position.count),r.trunksOn&&(a+=r.made.trunks.count);return{...G,plants:ae.length,detected:x.length,scanned:ne.size,blocks:oe.size,built:ze,shown:n,dots:e,limbs:a}}return _e({}),{group:H,set:_e,update:Xe,info:Ce,base:x,all:()=>ae,state:G,hit:$e,uniforms:R,toV:c}}const Ne=.35,Ve=1.5,De=`
  uniform sampler2D pFoot, pState; uniform float pNow;
  vec3 plantMove(vec3 p, float id, inout vec3 col) {
    int i = int(id + 0.5), j = i * 4;
    vec4 F = texelFetch(pFoot, ivec2(i % 256, i / 256), 0);
    vec4 A = texelFetch(pState, ivec2(j % 1024, j / 1024), 0);
    vec4 B = texelFetch(pState, ivec2((j + 1) % 1024, j / 1024), 0);
    vec3 d = p - F.xyz;
    float up = clamp(d.y / max(F.w, 0.5), 0.0, 1.0), age = pNow - A.x;
    if (A.x > 0.0 && age < 3.0) {
      float w = A.w * up * exp(-age * 2.2);
      d.xz += A.yz * w * (0.35 + 0.65 * sin(age * 13.0 + p.x * 3.1 + p.z * 2.3));
      d.y += w * 0.15 * sin(age * 17.0 + p.z * 4.0);
    }
    if (B.z > 0.0) {
      float f = smoothstep(0.0, 0.6, pNow - B.z);
      d.y *= mix(1.0, 0.2, f); d.xz *= mix(1.0, 1.3, f);
      col = mix(col, vec3(dot(col, vec3(0.333))) * vec3(1.18, 1.0, 0.78), 0.8 * f);
    }
    if (B.x > 0.0) {
      float t = pNow - B.x, T = B.y > 1.0 ? ${Ve.toFixed(2)} : ${Ne.toFixed(2)};
      float a = mix(B.w, B.y, t < T ? (t / T) * (t / T) : 1.0);
      if (t > T) a -= (B.y - B.w) * 0.05 * sin((t - T) * 10.0) * exp(-(t - T) * 4.0);
      vec2 dir = texelFetch(pState, ivec2((j + 2) % 1024, j / 1024), 0).xy;
      vec3 k = vec3(dir.y, 0.0, -dir.x);
      d = d * cos(a) + cross(k, d) * sin(a) + k * dot(k, d) * (1.0 - cos(a));
    }
    return F.xyz + d;
  }`;function mt(t,_){const M=v=>(v.onBeforeCompile=F=>{Object.assign(F.uniforms,_),F.vertexShader=F.vertexShader.replace("#include <common>",`#include <common>
attribute float pid;
`+De).replace("#include <project_vertex>",`vec4 mvPosition = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            mvPosition = instanceMatrix * mvPosition;
          #endif
          vec3 hcol = vec3(0.0);
          mvPosition.xyz = plantMove(mvPosition.xyz, pid, hcol);
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;`)},v.customProgramCacheKey=()=>"plantbark",v),A=M(new t.MeshStandardMaterial({color:new t.Color(...it),roughness:.95,flatShading:!0}));return A.userData.depth=M(new t.MeshDepthMaterial({depthPacking:t.RGBADepthPacking})),A}function pt(t,_){return new t.ShaderMaterial({uniforms:_,vertexShader:`
      attribute vec4 cs; attribute vec2 sr; attribute float pid;
      uniform float time, scale, swayOn, style, light; uniform vec3 sun;
      varying vec3 vCol; varying float vRot;
      ${De}
      void main() {
        vec3 hc = cs.rgb;
        vec3 p = plantMove(position, pid, hc);
        // a breeze: the tops lean and wobble, each plant out of step with its neighbours
        float ph = dot(position.xz, vec2(0.37, 0.53));
        p.xz += cs.a * swayOn * vec2(sin(time * 1.3 + ph), cos(time * 1.1 + ph * 1.3)) * 0.04;
        float lit = length(normal) > 0.01 ? 0.62 + 0.38 * max(dot(normalize(normal), sun), 0.0) : 0.75;
        vCol = hc * lit * light; vRot = sr.y * 6.2832;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        // leaves and clumps fill less of their square: drawn a little bigger
        gl_PointSize = clamp(sr.x * ${Le.toFixed(2)} * scale / -mv.z * (style > 1.5 && style < 3.5 ? 1.35 : 1.0), 1.5, 56.0);
      }`,fragmentShader:`
      uniform float rim, style;
      varying vec3 vCol; varying float vRot;
      // the light on a dot from up and to the left of the screen (gl_PointCoord's y runs down)
      const vec3 LD = vec3(-0.45, 0.65, 0.62);
      float ball(vec2 q, float d) { return max(dot(vec3(q.x, -q.y, sqrt(max(0.0, 1.0 - d))), LD), 0.0); }
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float d = dot(q, q), shade = 1.0, edge = 0.0;
        vec2 r = mat2(cos(vRot), sin(vRot), -sin(vRot), cos(vRot)) * q;   // the dot's own turn
        if (style < 0.5) {
          // 0 ring: a flat disc with a dark rim
          if (d > 1.0) discard;
          edge = smoothstep(0.42, 0.62, d);
        } else if (style < 1.5) {
          // 1 soft: a little lit ball, its edge only a touch darker
          if (d > 1.0) discard;
          shade = 0.62 + 0.5 * ball(q, d);
          edge = 0.45 * smoothstep(0.6, 1.0, d);
        } else if (style < 2.5) {
          // 2 leaf: a pointed oval, turned its own way, lit on one half of its fold, a darker midrib
          float w = 0.46 * pow(max(0.0, 1.0 - r.y * r.y), 0.75);
          if (abs(r.x) > w) discard;
          shade = (r.x > 0.0 ? 1.06 : 0.84) * (0.9 + 0.12 * -r.y);
          edge = 0.55 * smoothstep(0.55, 1.0, abs(r.x) / max(w, 1e-3)) + 0.35 * (1.0 - smoothstep(0.0, 0.06, abs(r.x)));
        } else if (style < 3.5) {
          // 3 clump: three small lobes round the middle, each its own shade (a sprig of leaves)
          float best = 9.0, k = 0.0;
          for (int i = 0; i < 3; i++) {
            float a = vRot + float(i) * 2.0944;
            vec2 c = vec2(cos(a), sin(a)) * 0.42;
            float e2 = dot(q - c, q - c) / 0.3;
            if (e2 < best) { best = e2; k = float(i); }
          }
          if (best > 1.0) discard;
          shade = (0.82 + 0.13 * k) * (0.75 + 0.35 * ball((q - vec2(cos(vRot + k * 2.0944), sin(vRot + k * 2.0944)) * 0.42) / 0.55, best));
          edge = 0.5 * smoothstep(0.65, 1.0, best);
        } else {
          // 4 fleck: a ragged blob (its outline wobbles), lit like the soft ball, no rim
          float a = atan(q.y, q.x);
          float rr = 0.78 + 0.13 * sin(a * 5.0 + vRot * 3.0) + 0.09 * sin(a * 3.0 - vRot * 2.0);
          if (d > rr * rr) discard;
          shade = 0.66 + 0.45 * ball(q / rr, d / (rr * rr));
        }
        if (rim < 0.5) edge *= 0.25;
        gl_FragColor = vec4(mix(vCol * shade, vCol * 0.3, edge), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`})}export{st as LOOK,rt as PLANTS,gt as createGreen,xt as createPlants,wt as loadPlants};
