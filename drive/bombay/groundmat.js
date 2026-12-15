const R=512,w={lot:[0,2.6],verge:[0,2.6],open:[0,2.6],asphalt:[1,2.6],roadbed:[1,2.6],paved:[2,4],rail:[3,2.2],berm:[3,2.2],lakebed:[4,5],crust:[4,5],wet:[5,3],water:[5,3]},D={asphalt:.78,paved:.84,roadbed:.85},E=.7;function G(r){let e=r>>>0;return()=>(e=e*1664525+1013904223>>>0)/4294967296}function Z(r,e){const o=new Float32Array(e*e).map(()=>r());return(f,n)=>{const t=f*e,i=n*e,a=Math.floor(t),c=Math.floor(i),l=t-a,v=i-c,g=I=>I*I*(3-2*I),S=(a%e+e)%e,p=(c%e+e)%e,d=(S+1)%e,u=(p+1)%e,m=o[p*e+S],s=o[p*e+d],h=o[u*e+S],b=o[u*e+d];return m+(s-m)*g(l)+(h+(b-h)*g(l)-(m+(s-m)*g(l)))*g(v)-.5}}function y(r,e,o){const f=o.map(([n,t])=>[Z(e,n),t]);for(let n=0;n<512;n++)for(let t=0;t<512;t++){let i=0;for(const[a,c]of f)i+=a(t/512,n/512)*c;r[n*512+t]+=i}}function M(r,e,o,f,n,t=.35){const i=Math.ceil(f+1);for(let a=-i;a<=i;a++)for(let c=-i;c<=i;c++){const l=Math.hypot(c,a)/f;if(l>=1)continue;const v=l<1-t?1:(1-l)/t,g=((Math.round(e)+c)%512+512)%512,S=((Math.round(o)+a)%512+512)%512;r[S*512+g]+=n*v}}function x(r,e,o,f,n,t,i){for(let a=0;a<o;a++)M(r,e()*512,e()*512,f+(n-f)*e()**2,t+(i-t)*e())}function F(r,e,o,f){let n=e()*512,t=e()*512,i=e()*6.283;for(let a=0;a<o;a++)i+=(e()-.5)*.5,n+=Math.cos(i),t+=Math.sin(i),M(r,n,t,.9+e()*.7,f/3,.6)}function A(r,e,o,f,n){const t=Array.from({length:o},()=>[e()*512,e()*512,(e()-.5)*n]);for(let i=0;i<512;i++)for(let a=0;a<512;a++){let c=1e9,l=1e9,v=0;for(const[S,p,d]of t){const u=Math.abs(a-S),m=Math.abs(i-p),s=Math.hypot(Math.min(u,512-u),Math.min(m,512-m));s<c?(l=c,c=s,v=d):s<l&&(l=s)}const g=l-c;r[i*512+a]+=v+(g<2.5?f*(1-g/2.5):0)}}function L(r){const e=G(101+r*7919),o=new Float32Array(512*512);if(r===0)y(o,e,[[3,.07],[6,.06],[12,.05],[32,.04],[96,.05],[256,.06]]),x(o,e,1400,1.2,4.5,-.16,.12),x(o,e,90,4,9,-.12,.1);else if(r===1)y(o,e,[[4,.05],[10,.04],[40,.04],[128,.05],[256,.05]]),x(o,e,2600,1,3.5,-.18,.1);else if(r===2){y(o,e,[[3,.04],[16,.03],[128,.04],[256,.05]]);for(let t=0;t<7;t++)F(o,e,150+e()*300,-.35);x(o,e,6,25,60,-.07,-.03)}else if(r===3){y(o,e,[[6,.04],[64,.03]]);for(let t=0;t<512*512;t++)o[t]-=.1;x(o,e,2600,3,11,.04,.24)}else if(r===4)A(o,e,70,-.3,.1),y(o,e,[[8,.03],[64,.03],[256,.04]]);else{y(o,e,[[4,.04],[24,.02],[200,.02]]);const t=Z(e,5);for(let i=0;i<512;i++)for(let a=0;a<512;a++)o[i*512+a]+=Math.sin((a/512*24+t(a/512,i/512)*3)*6.283)*.03}let f=0;for(const t of o)f+=t;f/=o.length;const n=new Uint8Array(512*512);for(let t=0;t<o.length;t++)n[t]=Math.max(0,Math.min(255,Math.round((.5+o[t]-f)*255)));return n}const _=`
uniform sampler2D gdSurf;
uniform mediump sampler2DArray gdDet;
uniform vec4 gdGrid;          // world x, z of cell (0, 0); the cell's size (m); the grid's width in cells
uniform float gdGridH;
uniform float gdLayer[16];
uniform float gdScale[16];
uniform float gdRoad[16];
uniform float gdRoadMin;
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
float gdK(int id, float ratio) { float t = gdRoad[id]; return t > 0.0 ? clamp(t / ratio, gdRoadMin, 1.0) : 1.0; }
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
`,B=`
if (gdOn > 0.5) {
  vec2 tp = (vGdW - gdGrid.xy) / gdGrid.z;
  vec2 wq = vGdW * 0.7;
  tp += (vec2(gdNoise(wq), gdNoise(wq + 17.3)) - 0.5) * 0.9 + (vec2(gdNoise(wq * 4.1 + 3.1), gdNoise(wq * 4.1 + 9.7)) - 0.5) * 0.3;
  vec2 b = floor(tp), f = tp - b;
  ivec2 B = ivec2(b);
  int i00 = gdId(B), i10 = gdId(B + ivec2(1, 0)), i01 = gdId(B + ivec2(0, 1)), i11 = gdId(B + ivec2(1, 1));
  // the road's own brightness (16 ft) against its area's (128 ft)
  float ratio = 1.0;
  #ifdef USE_MAP
  if (gdRoad[i00] + gdRoad[i10] + gdRoad[i01] + gdRoad[i11] > 0.0) {
    const vec3 Y = vec3(0.2126, 0.7152, 0.0722);
    ratio = dot(textureLod(map, vMapUv, 2.0).rgb, Y) / max(dot(textureLod(map, vMapUv, 5.0).rgb, Y), 1e-4);
  }
  #endif
  float k;
  if (i00 == i10 && i00 == i01 && i00 == i11) { gdH = gdDetail(i00); k = gdK(i00, ratio); }
  else {
    vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
    w = w * w * w; w /= dot(w, vec4(1.0));
    gdH = w.x * gdDetail(i00) + w.y * gdDetail(i10) + w.z * gdDetail(i01) + w.w * gdDetail(i11);
    k = w.x * gdK(i00, ratio) + w.y * gdK(i10, ratio) + w.z * gdK(i01, ratio) + w.w * gdK(i11, ratio);
  }
  float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, 1.0 - (1.0 - k) * 1.5) * k * 2.0 * gdH;
}
`,N=`
if (gdOn > 0.5) {
  float near = smoothstep(45.0, 6.0, length(vViewPosition));
  normal = gdPerturb(-vViewPosition, normal, vec2(dFdx(gdH), dFdy(gdH)) * gdBump * near, faceDirection);
}
`;function z(r,e,o){const f=performance.now(),n=new r.DataTexture(e.surf,e.w,e.h,r.RedFormat,r.UnsignedByteType);n.minFilter=n.magFilter=r.NearestFilter,n.generateMipmaps=!1,n.needsUpdate=!0;const t=6,i=new Uint8Array(512*512*t);for(let d=0;d<t;d++)i.set(L(d),d*512*512);const a=new r.DataArrayTexture(i,512,512,t);a.format=r.RedFormat,a.type=r.UnsignedByteType,a.wrapS=a.wrapT=r.RepeatWrapping,a.minFilter=r.LinearMipmapLinearFilter,a.magFilter=r.LinearFilter,a.generateMipmaps=!0,a.anisotropy=o.capabilities.getMaxAnisotropy(),a.needsUpdate=!0;const c=new Array(16).fill(0),l=new Array(16).fill(2.6),v=new Array(16).fill(0);for(const[d,u]of Object.entries(e.meta.surface.ids))+d<16&&(w[u.id]&&([c[+d],l[+d]]=w[u.id]),v[+d]=D[u.id]||0);const g={gdSurf:{value:n},gdDet:{value:a},gdGrid:{value:new r.Vector4(e.x0v,e.z0v,e.cell,e.w)},gdGridH:{value:e.h},gdLayer:{value:c},gdScale:{value:l},gdRoad:{value:v},gdRoadMin:{value:E},gdOn:{value:1},gdBump:{value:.9}},S=performance.now()-f;function p(d){const u=d.onBeforeCompile,m=d.customProgramCacheKey;return d.onBeforeCompile=(s,h)=>{u?.(s,h),Object.assign(s.uniforms,g),s.vertexShader=s.vertexShader.replace("#include <common>",`#include <common>
varying vec2 vGdW;`).replace("#include <project_vertex>",`#include <project_vertex>
vGdW = (modelMatrix * vec4(transformed, 1.0)).xz;`),s.fragmentShader=s.fragmentShader.replace("#include <common>",`#include <common>
`+_).replace("#include <map_fragment>",`#include <map_fragment>
`+B).replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
`+N)},d.customProgramCacheKey=()=>(m?m.call(d):"")+"|grounddetail",d.userData.groundDetail=g,d}return{shade:p,uniforms:g,makeMs:S,texMB:+((e.w*e.h+512*512*t*4/3)/1048576).toFixed(1)}}export{z as groundDetail};
