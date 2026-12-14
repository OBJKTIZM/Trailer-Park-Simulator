const E=7322988505747126e-9,G=15e4,q=[-.93,.37],c=512,J={none:[],cirrus:[{h:9e3,cover:.55,tile:26e3,opacity:.7,kind:1,wind:14,shadow:.12}],fair:[{h:9500,cover:.3,tile:3e4,opacity:.45,kind:1,wind:14,shadow:0},{h:2300,cover:.3,tile:9e3,opacity:.95,kind:0,wind:5,shadow:.6}],storm:[{h:9500,cover:.45,tile:34e3,opacity:.55,kind:1,wind:10,shadow:0},{h:2800,cover:.42,tile:11e3,opacity:1,kind:0,wind:7,shadow:.7,dark:.35}]};function Y(e,s,y){const h=new Uint32Array(1024);let m=1/0,v=-1/0;for(const t of e)m=Math.min(m,t),v=Math.max(v,t);const r=t=>Math.min(1023,Math.floor((t-m)/(v-m||1)*1024));for(const t of e)h[r(t)]++;const i=new Float32Array(1024);let p=0;for(let t=0;t<1024;t++)p+=h[t],i[t]=p/e.length;for(let t=0;t<e.length;t++)s[t*4+y]=Math.round(i[r(e[t])]*255)}function ee(e){let s=1234567;const y=()=>((s=s*16807%2147483647)-1)/2147483646,h=new Map,m=(t,u,n)=>{const d=(n*1024+t)*1024+u;return h.has(d)||h.set(d,Float32Array.from({length:t*u},y)),h.get(d)},v=(t,u,n,d,x)=>{const b=m(n,d,x),C=t*n,S=u*d,k=Math.floor(C),O=Math.floor(S);let z=C-k,L=S-O;z=z*z*(3-2*z),L=L*L*(3-2*L);const W=(k%n+n)%n,A=(O%d+d)%d,B=(W+1)%n,V=(A+1)%d,U=b[A*n+W],K=b[A*n+B],I=b[V*n+W],j=b[V*n+B];return U+(K-U)*z+(I-U)*L+(U-K-I+j)*z*L},r=(t,u,n,d,x,b,C)=>{let S=0,k=1,O=0;for(let z=0;z<x;z++){let L=v(t,u,n<<z,d<<z,C*16+z);b&&(L=1-Math.abs(2*L-1)),S+=L*k,O+=k,k*=.5}return S/O};r(0,0,5,5,6,!1,1),r(0,0,10,10,4,!0,2),r(0,0,16,16,4,!0,3);const i=new Float32Array(c*c),p=new Float32Array(c*c);for(let t=0;t<c;t++)for(let u=0;u<c;u++){const n=u/c,d=t/c,x=t*c+u,b=r(n,d,3,3,4,!1,4)-.5,C=r(n,d,4,4,3,!1,7)-.5;i[x]=r(n+.3*b,d+.18*C,3,13,5,!1,5),p[x]=r(n,d,2,2,3,!1,6)}Y(i,e,2),Y(p,e,3)}const te=e=>{let s=e;return()=>((s=s*16807%2147483647)-1)/2147483646},Q=e=>e*e*e*(e*(e*6-15)+10),N=(e,s)=>(e%s+s)%s;function ae(e,s){const y=new Float32Array(e*e*2);for(let h=0;h<e*e;h++){const m=s()*Math.PI*2;y[h*2]=Math.cos(m),y[h*2+1]=Math.sin(m)}return(h,m)=>{const v=h*e,r=m*e,i=Math.floor(v),p=Math.floor(r),t=v-i,u=r-p,n=(O,z,L,W)=>{const A=(N(z,e)*e+N(O,e))*2;return y[A]*L+y[A+1]*W},d=Q(t),x=Q(u),b=n(i,p,t,u),C=n(i+1,p,t-1,u),S=n(i,p+1,t,u-1),k=n(i+1,p+1,t-1,u-1);return b+(C-b)*d+(S-b)*x+(b-C-S+k)*d*x}}function Z(e,s){const y=Float32Array.from({length:e*e*2},s);return(h,m)=>{const v=h*e,r=m*e,i=Math.floor(v),p=Math.floor(r);let t=9;for(let u=-1;u<=1;u++)for(let n=-1;n<=1;n++){const d=(N(p+u,e)*e+N(i+n,e))*2,x=i+n+y[d]-v,b=p+u+y[d+1]-r;t=Math.min(t,x*x+b*b)}return 1-Math.min(Math.sqrt(t),1)}}const oe=(e,s,y,h)=>{const m=Array.from({length:y},(v,r)=>e(s<<r,h));return(...v)=>{let r=0,i=1,p=0;for(const t of m)r+=t(...v)*i,p+=i,i*=.5;return r/p}},P=(e,s,y)=>{const[h,m,v]=[e(s,y),e(s*2,y),e(s*4,y)];return(...r)=>h(...r)*.625+m(...r)*.25+v(...r)*.125},R=(e,s,y,h,m)=>h+(e-s)/(y-s)*(m-h);function re(e){const s=te(424242),y=oe(ae,4,5,s),h=P(Z,4,s),m=P(Z,8,s),v=new Float32Array(c*c),r=new Float32Array(c*c);for(let i=0;i<c;i++)for(let p=0;p<c;p++){const t=p/c,u=i/c,n=i*c+p,d=Math.min(Math.max(y(t,u)*.75+.5,0),1),x=h(t,u);v[n]=R(d,0,1,x,1)*.6+x*.4,r[n]=m(t,u)}Y(v,e,0),Y(r,e,1)}const H=`
float labRemap(float x, float a, float b, float c, float d) { return c + (x - a) / (b - a) * (d - c); }
float labCover(vec2 xz, float cover, float tile, vec2 off, bool detail) {
  vec2 p = (xz + off) / (tile * 2.5);
  vec2 w = vec2(texture2D(airNoise, p * .23 + vec2(.13, .71)).a, texture2D(airNoise, p * .19 + vec2(.57, .29)).a) - .5;
  p += w * .5;
  float n = texture2D(airNoise, p, 1.).r;
  float big = texture2D(airNoise, p * .173 + .31).a * .6 + texture2D(airNoise, p * .0571 + .77).a * .4;
  float c = clamp(cover * (.25 + 1.5 * big), 0., 1.);
  float d = clamp(labRemap(n, 1. - c, 1., 0., 1.), 0., 1.);
  if (detail) {
    float e = texture2D(airNoise, p * 6.1 + vec2(airTime * .0006, 0.)).g;
    d = clamp(labRemap(d, e * .3 * (1. - d), 1., 0., 1.), 0., 1.);
  }
  return d;
}
`,ne=`
float airCirrus(vec2 xz, float cover, float tile, vec2 off) {
  vec2 p = (xz + off) / tile;
  p = mat2(.88, -.47, .47, .88) * p;
  float n = texture2D(airNoise, p).b;
  float big = texture2D(airNoise, p * .21 + .7).a;
  float c = clamp(cover * 2.2 * smoothstep(.25, .85, big), 0., 1.);
  return smoothstep(1. - c, 1. - c + .35, n) * (.55 + .45 * texture2D(airNoise, p * 3.3).g);
}
`,ie=`
  float dens = labCover(xz, cLayer.y, cLayer.z, cOff, true);
  float sunY = max(airSun.y, .05);
  float reach = cLayer.z * .004 * min(1. / sunY, 5.);
  float od = 0.;
  od += labCover(xz + toSun * reach * .6, cLayer.y, cLayer.z, cOff, true) * .6;
  od += labCover(xz + toSun * reach * 1.5, cLayer.y, cLayer.z, cOff, true) * .9;
  od += labCover(xz + toSun * reach * 3., cLayer.y, cLayer.z, cOff, false) * 1.5;
  od += labCover(xz + toSun * reach * 5.5, cLayer.y, cLayer.z, cOff, false) * 2.5;
  float under = smoothstep(.06, .45, rd.y);
  float through = mix(od * .55 + dens * .6, dens * 1.8 / sqrt(sunY) + od * .15, under);
  float sunT = exp(-through * 2.2);
  float powder = 1. - exp(-dens * 6.);
  float edge = 1. - smoothstep(.05, .45, dens);
  float hg = .55 + 2.6 * pow(max(mu, 0.), 8.) * (.35 + .65 * edge);
  vec3 base = mix(vec3(1.), vec3(.74, .73, .74) - cDark * .35, smoothstep(.15, .9, dens) * under);
  vec3 col = sunC * 1.25 * sunT * mix(.65, 1., powder) * hg + amb * base * mix(1.05, .72 - cDark * .3, smoothstep(.1, 1., dens));
  float path = min(1. / max(rd.y, .03), 8.);
  float a = (1. - exp(-dens * 5. * path)) * cLayer.w;
  a *= 1. - smoothstep(cLayer.x - 150., cLayer.x + 150., cameraPosition.y);
`,ce=`
uniform sampler2D airNoise;
uniform float airTime, cVan;
uniform vec3 airSun;
uniform vec4 airShade;   // the shadowing layer: height, cover, tile, strength
uniform vec2 airShadeOff;
varying vec3 vCloudW;
${H}
// the sun's light left after the cumulus layer at a world point, over what it is at the van (the sun is turned
// down by that already)
float cloudShadow(vec3 wp) {
  if (airShade.w <= 0.) return 1.;
  float t = max(airShade.x - wp.y, 0.) / max(airSun.y, .06);
  vec2 xz = wp.xz + airSun.xz * t;
  return (1. - airShade.w * smoothstep(0., .3, labCover(xz, airShade.y, airShade.z, airShadeOff, false)) * smoothstep(-.02, .08, airSun.y)) / cVan;
}
`;function se(){const e=new Uint8Array(c*c*4);return re(e),ee(e),e}function le(e,{preset:s="fair",sunDir:y,sky:h=13621728}={}){const m=J[s]??J.fair,v=performance.now(),r=new Uint8Array(c*c*4),i=new e.DataTexture(r,c,c,e.RGBAFormat);i.wrapS=i.wrapT=e.RepeatWrapping,i.minFilter=e.LinearMipmapLinearFilter,i.magFilter=e.LinearFilter,i.generateMipmaps=!0,i.anisotropy=8,i.needsUpdate=!0;let p=null;const t=c/2,u=new Float32Array(t*t),n=a=>{r.set(a),i.needsUpdate=!0;for(let f=0;f<t;f++)for(let l=0;l<t;l++){const o=(f*2*c+l*2)*4;u[f*t+l]=(r[o]+r[o+4]+r[o+c*4]+r[o+c*4+4])/1020}p=Math.round(performance.now()-v)},d=new Promise(a=>{const f=()=>setTimeout(()=>{n(se()),a()},50);try{const l=new Worker(new URL("./cloudnoise.worker.js",import.meta.url),{type:"module"});l.onmessage=o=>{n(o.data),l.terminate(),a()},l.onerror=()=>{l.terminate(),f()}}catch{f()}}),x=new e.Vector3(...y??[0,1,0]).normalize(),b=new e.Color(h),C=m.find(a=>a.kind===0)??m.find(a=>a.shadow>0),S={airNoise:{value:i},airTime:{value:0},airSun:{value:x},cVan:{value:1},airShade:{value:new e.Vector4(C?.h??0,C?.cover??0,C?.tile??1,C?.shadow??0)},airShadeOff:{value:new e.Vector2},cSun:{value:new e.Color().setHSL(.085,.2,.62).multiplyScalar(3.2*.34*.92)},cAmbUp:{value:new e.Color(10398907).multiplyScalar(1.24)},cAmbHz:{value:new e.Color(13619406).multiplyScalar(1.24)},cSky:{value:b},cHaze:{value:1/18e3}},k=new e.Group;k.name="clouds";const O=m.map(a=>{const f={cLayer:{value:new e.Vector4(a.h,a.cover,a.tile,a.opacity)},cOff:{value:new e.Vector2},cDark:{value:a.dark??0}},l=new e.ShaderMaterial({uniforms:{...S,...f},transparent:!0,depthWrite:!1,side:e.DoubleSide,fog:!1,defines:{KIND:a.kind},vertexShader:`
varying vec3 vW;
void main() {
  vec3 p = position;
  p.y -= dot(p.xz, p.xz) / (2. * ${E.toFixed(1)});   // the Earth's curve: it drops away with distance like the ground
  vec4 w = modelMatrix * vec4(p, 1.);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  gl_Position.z = gl_Position.w * .999999;   // at the far plane: past everything, never clipped
}`,fragmentShader:`
uniform sampler2D airNoise;
uniform float airTime, cDark, cHaze;
uniform vec3 airSun, cSun, cAmbUp, cAmbHz, cSky;
uniform vec4 cLayer;
uniform vec2 cOff;
varying vec3 vW;
${H}
${ne}
void main() {
  vec3 rd = normalize(vW - cameraPosition);
  vec2 xz = vW.xz;
  vec2 toSun = normalize(airSun.xz + 1e-5);
  float mu = dot(rd, airSun);
  vec3 amb = cAmbUp * 1.3 + cAmbHz * .5;
  vec3 sunC = cSun;
#if KIND == 0
${ie}
#else
  float dens = airCirrus(xz, cLayer.y, cLayer.z, cOff);
  float phase = .7 + 2. * pow(max(mu, 0.), 5.);
  vec3 col = sunC * phase * .9 + amb * 1.1;
  float a = dens * cLayer.w;
#endif
  a *= 1. - smoothstep(${(G*.75).toFixed(1)}, ${(G*.98).toFixed(1)}, length(xz - cameraPosition.xz));
  a *= smoothstep(.0, .025, rd.y * sign(cLayer.x - cameraPosition.y));
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  // the haze: toward the sky's colour with distance, after tone mapping (the background isn't tone-mapped)
  gl_FragColor.rgb = mix(cSky, gl_FragColor.rgb, exp(-length(vW - cameraPosition) * cHaze));
  #include <colorspace_fragment>
}`}),o=new e.Mesh(new e.PlaneGeometry(2*G,2*G,48,48).rotateX(-Math.PI/2),l);return o.name=a.kind?"cirrus":"cumulus",o.frustumCulled=!1,o.raycast=()=>{},o.renderOrder=a.kind===1?-2:-1,o.position.y=a.h,o.onBeforeRender=(M,w,g)=>{o.position.x=g.position.x,o.position.z=g.position.z,o.updateMatrixWorld()},k.add(o),{mesh:o,L:a,u:f}}),z=new WeakSet;function L(a){if(!a||z.has(a)||a.isNodeMaterial||a.isShaderMaterial||!(a.isMeshStandardMaterial||a.isMeshPhongMaterial||a.isMeshLambertMaterial))return;z.add(a);const f=a.onBeforeCompile,l=a.customProgramCacheKey;a.onBeforeCompile=(o,M)=>{f?.call(a,o,M),Object.assign(o.uniforms,S),o.vertexShader=o.vertexShader.replace("#include <common>",`#include <common>
varying vec3 vCloudW;`).replace("#include <project_vertex>",`#include <project_vertex>
vCloudW = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;`),o.fragmentShader=o.fragmentShader.replace("#include <common>",`#include <common>
`+ce).replace("#include <lights_fragment_begin>",e.ShaderChunk.lights_fragment_begin.replace("getDirectionalLightInfo( directionalLight, directLight );",`getDirectionalLightInfo( directionalLight, directLight );
		directLight.color *= cloudShadow( vCloudW );`))},a.customProgramCacheKey=()=>(l?l.call(a):"")+"|clouds",a.needsUpdate=!0}const W=a=>a.traverse(f=>{if(f.material)for(const l of[].concat(f.material))L(l)}),A=(a,f,l)=>{const o=a*c-.5,M=f*c-.5,w=Math.floor(o),g=Math.floor(M),D=o-w,F=M-g,_=($,X)=>r[(N(X,c)*c+N($,c))*4+l]/255;return _(w,g)*(1-D)*(1-F)+_(w+1,g)*D*(1-F)+_(w,g+1)*(1-D)*F+_(w+1,g+1)*D*F},B=(a,f)=>{const l=a*t-.5,o=f*t-.5,M=Math.floor(l),w=Math.floor(o),g=l-M,D=o-w,F=(_,$)=>u[N($,t)*t+N(_,t)];return F(M,w)*(1-g)*(1-D)+F(M+1,w)*g*(1-D)+F(M,w+1)*(1-g)*D+F(M+1,w+1)*g*D},V=a=>Math.min(Math.max(a,0),1),U=(a,f,l)=>{const o=V((l-a)/(f-a));return o*o*(3-2*o)};function K(a,f,l,o,M){let w=(a+M.x)/(o*2.5),g=(f+M.y)/(o*2.5);const D=A(w*.23+.13,g*.23+.71,3)-.5,F=A(w*.19+.57,g*.19+.29,3)-.5;w+=D*.5,g+=F*.5;const _=B(w,g),$=A(w*.173+.31,g*.173+.31,3)*.6+A(w*.0571+.77,g*.0571+.77,3)*.4,X=V(l*(.25+1.5*$));return V(R(_,1-X,1,0,1))}function I(a,f,l){const o=S.airShade.value;if(o.w<=0)return 1;const M=Math.max(o.x-f,0)/Math.max(x.y,.06);return 1-o.w*U(0,.3,K(a+x.x*M,l+x.z*M,o.y,o.z,S.airShadeOff.value))*U(-.02,.08,x.y)}let j=1;function T(a,f,l){S.airTime.value=l;for(const{L:M,u:w}of O)w.cOff.value.set(q[0],q[1]).multiplyScalar(-M.wind*l);C&&S.airShadeOff.value.set(q[0],q[1]).multiplyScalar(-C.wind*l);const o=f?I(f.x,f.y,f.z):1;return j+=(o-j)*.25,S.cVan.value=Math.max(j,.05),S.cVan.value}return{group:k,uniforms:S,sheets:O,preset:s,shade:L,shadeAll:W,update:T,shadowAt:I,ready:d,stats:()=>({preset:s,layers:m.length,noiseMs:p,atVan:+S.cVan.value.toFixed(3)})}}export{J as CLOUDS,le as createClouds,se as noiseBytes};
