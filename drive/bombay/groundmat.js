const ee=512,j={lot:[0,2.6],verge:[0,2.6],open:[0,2.6],asphalt:[1,2.6],roadbed:[1,2.6],paved:[2,4],rail:[3,2.2],berm:[3,2.2],lakebed:[4,5],crust:[4,5],wet:[5,3],water:[5,3]},K={asphalt:.74,paved:.8,roadbed:.82},V=.7;function X(r){let e=r>>>0;return()=>(e=e*1664525+1013904223>>>0)/4294967296}function C(r,e){const o=new Float32Array(e*e).map(()=>r());return(u,c)=>{const a=u*e,n=c*e,i=Math.floor(a),l=Math.floor(n),h=a-i,F=n-l,I=D=>D*D*(3-2*D),s=(i%e+e)%e,g=(l%e+e)%e,y=(s+1)%e,Z=(g+1)%e,M=o[g*e+s],b=o[g*e+y],L=o[Z*e+s],E=o[Z*e+y];return M+(b-M)*I(h)+(L+(E-L)*I(h)-(M+(b-M)*I(h)))*I(F)-.5}}function G(r,e,o){const u=o.map(([c,a])=>[C(e,c),a]);for(let c=0;c<512;c++)for(let a=0;a<512;a++){let n=0;for(const[i,l]of u)n+=i(a/512,c/512)*l;r[c*512+a]+=n}}function W(r,e,o,u,c,a=.35){const n=Math.ceil(u+1);for(let i=-n;i<=n;i++)for(let l=-n;l<=n;l++){const h=Math.hypot(l,i)/u;if(h>=1)continue;const F=h<1-a?1:(1-h)/a,I=((Math.round(e)+l)%512+512)%512,s=((Math.round(o)+i)%512+512)%512;r[s*512+I]+=c*F}}function O(r,e,o,u,c,a,n){for(let i=0;i<o;i++)W(r,e()*512,e()*512,u+(c-u)*e()**2,a+(n-a)*e())}function Y(r,e,o,u){let c=e()*512,a=e()*512,n=e()*6.283;for(let i=0;i<o;i++)n+=(e()-.5)*.5,c+=Math.cos(n),a+=Math.sin(n),W(r,c,a,.9+e()*.7,u/3,.6)}function J(r,e,o,u,c){const a=Array.from({length:o},()=>[e()*512,e()*512,(e()-.5)*c]);for(let n=0;n<512;n++)for(let i=0;i<512;i++){let l=1e9,h=1e9,F=0;for(const[s,g,y]of a){const Z=Math.abs(i-s),M=Math.abs(n-g),b=Math.hypot(Math.min(Z,512-Z),Math.min(M,512-M));b<l?(h=l,l=b,F=y):b<h&&(h=b)}const I=h-l;r[n*512+i]+=F+(I<2.5?u*(1-I/2.5):0)}}function Q(r){const e=X(101+r*7919),o=new Float32Array(512*512);if(r===0)G(o,e,[[3,.07],[6,.06],[12,.05],[32,.04],[96,.05],[256,.06]]),O(o,e,1400,1.2,4.5,-.16,.12),O(o,e,90,4,9,-.12,.1);else if(r===1)G(o,e,[[4,.05],[10,.04],[40,.04],[128,.05],[256,.05]]),O(o,e,2600,1,3.5,-.18,.1);else if(r===2){G(o,e,[[3,.04],[16,.03],[128,.04],[256,.05]]);for(let a=0;a<7;a++)Y(o,e,150+e()*300,-.35);O(o,e,6,25,60,-.07,-.03)}else if(r===3){G(o,e,[[6,.04],[64,.03]]);for(let a=0;a<512*512;a++)o[a]-=.1;O(o,e,2600,3,11,.04,.24)}else if(r===4)J(o,e,70,-.3,.1),G(o,e,[[8,.03],[64,.03],[256,.04]]);else{G(o,e,[[4,.04],[24,.02],[200,.02]]);const a=C(e,5);for(let n=0;n<512;n++)for(let i=0;i<512;i++)o[n*512+i]+=Math.sin((i/512*24+a(i/512,n/512)*3)*6.283)*.03}let u=0;for(const a of o)u+=a;u/=o.length;const c=new Uint8Array(512*512);for(let a=0;a<o.length;a++)c[a]=Math.max(0,Math.min(255,Math.round((.5+o[a]-u)*255)));return c}const $=`
uniform sampler2D gdSurf;
uniform mediump sampler2DArray gdDet;
uniform vec4 gdGrid;          // world x, z of cell (0, 0); the cell's size (m); the grid's width in cells
uniform float gdGridH;
uniform float gdLayer[16];
uniform float gdScale[16];
uniform sampler2D gdRoadT;   // r: how much road (the surface map blurred), g: its target share
uniform float gdRoadOn;
uniform float gdOn;
uniform float gdBump;
varying vec2 vGdW;
float gdH = 0.5;
float gdHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gdNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gdHash(i), gdHash(i + vec2(1, 0)), f.x), mix(gdHash(i + vec2(0, 1)), gdHash(i + vec2(1, 1)), f.x), f.y);
}
int gdId(ivec2 c) {
  c = clamp(c, ivec2(0), ivec2(int(gdGrid.w) - 1, int(gdGridH) - 1));
  return int(texelFetch(gdSurf, c, 0).r * 255.0 + 0.5);
}
float gdDetail(int id) {
  float L = gdLayer[id], s = gdScale[id];
  float a = texture(gdDet, vec3(vGdW / s, L)).r;
  float b = texture(gdDet, vec3(vGdW / (s * 2.71) + 0.37, L)).r;   // the same ground larger, against the repeat
  return a * 0.62 + b * 0.38;
}
vec3 gdPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection) {   // three's perturbNormalArb
  vec3 vSigmaX = normalize(dFdx(surf_pos.xyz)), vSigmaY = normalize(dFdy(surf_pos.xyz)), vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN), R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDirection;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}
`,T=`
if (gdOn > 0.5) {
  vec2 tp = (vGdW - gdGrid.xy) / gdGrid.z;
  vec2 wq = vGdW * 0.7;
  tp += (vec2(gdNoise(wq), gdNoise(wq + 17.3)) - 0.5) * 0.9 + (vec2(gdNoise(wq * 4.1 + 3.1), gdNoise(wq * 4.1 + 9.7)) - 0.5) * 0.3;
  vec2 b = floor(tp), f = tp - b;
  ivec2 B = ivec2(b);
  int i00 = gdId(B), i10 = gdId(B + ivec2(1, 0)), i01 = gdId(B + ivec2(0, 1)), i11 = gdId(B + ivec2(1, 1));
  if (i00 == i10 && i00 == i01 && i00 == i11) gdH = gdDetail(i00);
  else {
    vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
    w = w * w * w; w /= dot(w, vec4(1.0));
    gdH = w.x * gdDetail(i00) + w.y * gdDetail(i10) + w.z * gdDetail(i01) + w.w * gdDetail(i11);
  }
  // the roads kept apart (ROAD): the darkening worked out per cell on load, read smoothly
  float k = 1.0;
  #ifdef USE_MAP
  vec2 rt = texture(gdRoadT, (tp + 0.5) / vec2(gdGrid.w, gdGridH)).rg;
  k = mix(1.0, rt.g, rt.r * gdRoadOn);
  #endif
  float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, 1.0 - (1.0 - k) * 1.5) * k * 2.0 * gdH;
}
`,P=`
if (gdOn > 0.5) {
  float near = smoothstep(45.0, 6.0, length(vViewPosition));
  normal = gdPerturb(-vViewPosition, normal, vec2(dFdx(gdH), dFdy(gdH)) * gdBump * near, faceDirection);
}
`;function te(r,e,o,u=null){const c=performance.now(),a=new r.DataTexture(e.surf,e.w,e.h,r.RedFormat,r.UnsignedByteType);a.minFilter=a.magFilter=r.NearestFilter,a.generateMipmaps=!1,a.needsUpdate=!0;const n=6,i=new Uint8Array(512*512*n);for(let t=0;t<n;t++)i.set(Q(t),t*512*512);const l=new r.DataArrayTexture(i,512,512,n);l.format=r.RedFormat,l.type=r.UnsignedByteType,l.wrapS=l.wrapT=r.RepeatWrapping,l.minFilter=r.LinearMipmapLinearFilter,l.magFilter=r.LinearFilter,l.generateMipmaps=!0,l.anisotropy=o.capabilities.getMaxAnisotropy(),l.needsUpdate=!0;const h=new Array(16).fill(0),F=new Array(16).fill(2.6),I=new Array(16).fill(0);for(const[t,d]of Object.entries(e.meta.surface.ids))+t<16&&(j[d.id]&&([h[+t],F[+t]]=j[d.id]),I[+t]=K[d.id]||0);const s=e.w*e.h,g=e.w,y=e.h,Z=new Float32Array(s),M=new Float32Array(s),b=new Float32Array(s);for(let t=0;t<s;t++){const d=I[e.surf[t]]||0;d?(Z[t]=1,b[t]=d):e.surf[t]<=5&&(M[t]=1)}const L=(t,d)=>{const S=new Float32Array(s),v=new Float32Array(s);for(let m=0;m<y;m++){const x=m*g;let f=0;for(let p=-d;p<=d;p++)f+=t[x+Math.min(g-1,Math.max(0,p))];for(let p=0;p<g;p++)S[x+p]=f/(2*d+1),f+=t[x+Math.min(g-1,p+d+1)]-t[x+Math.max(0,p-d)]}for(let m=0;m<g;m++){let x=0;for(let f=-d;f<=d;f++)x+=S[Math.min(y-1,Math.max(0,f))*g+m];for(let f=0;f<y;f++)v[f*g+m]=x/(2*d+1),x+=S[Math.min(y-1,f+d+1)*g+m]-S[Math.max(0,f-d)*g+m]}return v},E=(t,d)=>L(L(t,d),d),D=(t,d,S)=>{const v=new Float32Array(s);for(let f=0;f<s;f++)v[f]=t[f]*d[f];const m=E(v,S),x=E(d,S);return m.map((f,p)=>x[p]>1e-5?f/x[p]:0)},U=new Float32Array(s).fill(1);if(u){const t=new OffscreenCanvas(g,y),d=t.getContext("2d",{willReadFrequently:!0});d.drawImage(u,0,0,g,y);const S=d.getImageData(0,0,g,y).data,v=new Float32Array(s),m=new Float32Array(256).map((w,A)=>(A/255)**2.2);for(let w=0;w<y;w++)for(let A=0;A<g;A++){const z=((y-1-w)*g+A)*4;v[w*g+A]=.2126*m[S[z]]+.7152*m[S[z+1]]+.0722*m[S[z+2]]}const x=D(v,Z,3),f=D(v,M,8),p=D(b,Z,3);for(let w=0;w<s;w++)x[w]>0&&f[w]>0&&p[w]>0&&(U[w]=Math.min(1,Math.max(V,p[w]*f[w]/x[w])))}const k=E(Z,1),q=D(U,Z,2),B=new Uint8Array(s*2);for(let t=0;t<s;t++)B[t*2]=Math.round(Math.min(1,k[t]*1.15)*255),B[t*2+1]=Math.round((k[t]>0?q[t]:1)*255);const _=new r.DataTexture(B,e.w,e.h,r.RGFormat,r.UnsignedByteType);_.minFilter=_.magFilter=r.LinearFilter,_.generateMipmaps=!1,_.needsUpdate=!0;const N={gdSurf:{value:a},gdDet:{value:l},gdGrid:{value:new r.Vector4(e.x0v,e.z0v,e.cell,e.w)},gdGridH:{value:e.h},gdLayer:{value:h},gdScale:{value:F},gdRoadT:{value:_},gdRoadOn:{value:1},gdOn:{value:1},gdBump:{value:.9}},R=performance.now()-c;function H(t){const d=t.onBeforeCompile,S=t.customProgramCacheKey;return t.onBeforeCompile=(v,m)=>{d?.(v,m),Object.assign(v.uniforms,N),v.vertexShader=v.vertexShader.replace("#include <common>",`#include <common>
varying vec2 vGdW;`).replace("#include <project_vertex>",`#include <project_vertex>
vGdW = (modelMatrix * vec4(transformed, 1.0)).xz;`),v.fragmentShader=v.fragmentShader.replace("#include <common>",`#include <common>
`+$).replace("#include <map_fragment>",`#include <map_fragment>
`+T).replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
`+P)},t.customProgramCacheKey=()=>(S?S.call(t):"")+"|grounddetail",t.userData.groundDetail=N,t}return{shade:H,uniforms:N,makeMs:R,texMB:+((e.w*e.h*3+512*512*n*4/3)/1048576).toFixed(1)}}export{te as groundDetail};
