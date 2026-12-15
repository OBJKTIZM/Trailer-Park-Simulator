const ae=512,q={lot:[0,2.6],verge:[0,2.6],open:[0,2.6],asphalt:[1,2.6],roadbed:[1,2.6],paved:[2,4],rail:[3,2.2],berm:[3,2.2],lakebed:[4,5],crust:[4,5],wet:[5,3],water:[5,3]},X={asphalt:.74,paved:.8,roadbed:.82},Y=.7;function H(o){let e=o>>>0;return()=>(e=e*1664525+1013904223>>>0)/4294967296}function j(o,e){const r=new Float32Array(e*e).map(()=>o());return(m,f)=>{const a=m*e,n=f*e,d=Math.floor(a),l=Math.floor(n),w=a-d,Z=n-l,F=D=>D*D*(3-2*D),g=(d%e+e)%e,c=(l%e+e)%e,p=(g+1)%e,I=(c+1)%e,W=r[c*e+g],b=r[c*e+p],G=r[I*e+g],B=r[I*e+p];return W+(b-W)*F(w)+(G+(B-G)*F(w)-(W+(b-W)*F(w)))*F(Z)-.5}}function A(o,e,r){const m=r.map(([f,a])=>[j(e,f),a]);for(let f=0;f<512;f++)for(let a=0;a<512;a++){let n=0;for(const[d,l]of m)n+=d(a/512,f/512)*l;o[f*512+a]+=n}}function E(o,e,r,m,f,a=.35){const n=Math.ceil(m+1);for(let d=-n;d<=n;d++)for(let l=-n;l<=n;l++){const w=Math.hypot(l,d)/m;if(w>=1)continue;const Z=w<1-a?1:(1-w)/a,F=((Math.round(e)+l)%512+512)%512,g=((Math.round(r)+d)%512+512)%512;o[g*512+F]+=f*Z}}function _(o,e,r,m,f,a,n){for(let d=0;d<r;d++)E(o,e()*512,e()*512,m+(f-m)*e()**2,a+(n-a)*e())}function J(o,e,r,m){let f=e()*512,a=e()*512,n=e()*6.283;for(let d=0;d<r;d++)n+=(e()-.5)*.5,f+=Math.cos(n),a+=Math.sin(n),E(o,f,a,.9+e()*.7,m/3,.6)}function Q(o,e,r,m,f){const a=Array.from({length:r},()=>[e()*512,e()*512,(e()-.5)*f]);for(let n=0;n<512;n++)for(let d=0;d<512;d++){let l=1e9,w=1e9,Z=0;for(const[g,c,p]of a){const I=Math.abs(d-g),W=Math.abs(n-c),b=Math.hypot(Math.min(I,512-I),Math.min(W,512-W));b<l?(w=l,l=b,Z=p):b<w&&(w=b)}const F=w-l;o[n*512+d]+=Z+(F<2.5?m*(1-F/2.5):0)}}function $(o){const e=H(101+o*7919),r=new Float32Array(512*512);if(o===0)A(r,e,[[3,.07],[6,.06],[12,.05],[32,.04],[96,.05],[256,.06]]),_(r,e,1400,1.2,4.5,-.16,.12),_(r,e,90,4,9,-.12,.1);else if(o===1)A(r,e,[[4,.05],[10,.04],[40,.04],[128,.05],[256,.05]]),_(r,e,2600,1,3.5,-.18,.1);else if(o===2){A(r,e,[[3,.04],[16,.03],[128,.04],[256,.05]]);for(let a=0;a<7;a++)J(r,e,150+e()*300,-.35);_(r,e,6,25,60,-.07,-.03)}else if(o===3){A(r,e,[[6,.04],[64,.03]]);for(let a=0;a<512*512;a++)r[a]-=.1;_(r,e,2600,3,11,.04,.24)}else if(o===4)Q(r,e,70,-.3,.1),A(r,e,[[8,.03],[64,.03],[256,.04]]);else{A(r,e,[[4,.04],[24,.02],[200,.02]]);const a=j(e,5);for(let n=0;n<512;n++)for(let d=0;d<512;d++)r[n*512+d]+=Math.sin((d/512*24+a(d/512,n/512)*3)*6.283)*.03}let m=0;for(const a of r)m+=a;m/=r.length;const f=new Uint8Array(512*512);for(let a=0;a<r.length;a++)f[a]=Math.max(0,Math.min(255,Math.round((.5+r[a]-m)*255)));return f}const T=`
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
uniform sampler2D gdWetT;
uniform vec4 gdWetW;          // the wet window: centre x, z; its span (m); 1 on
uniform sampler2D gdFloodT;
uniform vec4 gdFlood;         // the flood: its level (y), 1 on, the heights' byte 0 (y) and their span (m)
uniform vec4 gdFloodBox;      // its heights' box: x0, z0, x1, z1
varying vec2 vGdW;
float gdH = 0.5;
float gdDamp = 0.0, gdWat = 0.0;   // how wet (darker, glossier) and how much standing water (a mirror, level)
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
`,P=`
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
// wet ground (world/water/): the wet window and the flood
{
  vec2 wq = vGdW * 1.7;
  float wob = (gdNoise(wq) - 0.5) * 0.5 + (gdNoise(wq * 3.3 + 5.1) - 0.5) * 0.25;
  if (gdWetW.w > 0.5) {
    vec2 dv = abs(vGdW - gdWetW.xy);
    float inWin = 1.0 - smoothstep(gdWetW.z * 0.4, gdWetW.z * 0.47, max(dv.x, dv.y));
    if (inWin > 0.0) {
      vec2 wt = texture2D(gdWetT, vGdW / gdWetW.z).rg;
      float w = wt.r * 255.0 + wob * 14.0;
      gdDamp = max(smoothstep(8.0, 100.0, w), wt.g * (0.75 + wob * 0.4)) * inWin;
      gdWat = smoothstep(129.0, 132.5, w) * inWin;
    }
  }
  if (gdFlood.y > 0.5 && vGdW.x > gdFloodBox.x && vGdW.y > gdFloodBox.y && vGdW.x < gdFloodBox.z && vGdW.y < gdFloodBox.w) {
    float b = texture2D(gdFloodT, (vGdW - gdFloodBox.xy) / (gdFloodBox.zw - gdFloodBox.xy)).r;
    if (b < 0.985) {
      float d = gdFlood.x - (gdFlood.z + b * gdFlood.w) + wob * 0.012;
      gdDamp = max(gdDamp, smoothstep(-0.045, -0.005, d));
      gdWat = max(gdWat, smoothstep(-0.004, 0.012, d));
    }
  }
  // wet soil and asphalt darken and deepen a little; under standing water darker again (what shows through it)
  float lumW = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(lumW), diffuseColor.rgb, 1.25) * 0.56, gdDamp);
  diffuseColor.rgb *= mix(1.0, 0.62, gdWat);
}
`,ee=`
if (gdOn > 0.5) {
  float near = smoothstep(45.0, 6.0, length(vViewPosition));
  normal = gdPerturb(-vViewPosition, normal, vec2(dFdx(gdH), dFdy(gdH)) * gdBump * near * (1.0 - gdWat) * (1.0 - 0.5 * gdDamp), faceDirection);
}
normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), gdWat));   // standing water lies level
`,te=`
radiance *= mix(1.0, 3.0, max(gdWat, gdDamp * 0.35));
`,oe=`
roughnessFactor = mix(roughnessFactor, 0.42, gdDamp);
roughnessFactor = mix(roughnessFactor, 0.05, gdWat);
`;function re(o,e,r,m=null){const f=performance.now(),a=new o.DataTexture(e.surf,e.w,e.h,o.RedFormat,o.UnsignedByteType);a.minFilter=a.magFilter=o.NearestFilter,a.generateMipmaps=!1,a.needsUpdate=!0;const n=6,d=new Uint8Array(512*512*n);for(let t=0;t<n;t++)d.set($(t),t*512*512);const l=new o.DataArrayTexture(d,512,512,n);l.format=o.RedFormat,l.type=o.UnsignedByteType,l.wrapS=l.wrapT=o.RepeatWrapping,l.minFilter=o.LinearMipmapLinearFilter,l.magFilter=o.LinearFilter,l.generateMipmaps=!0,l.anisotropy=r.capabilities.getMaxAnisotropy(),l.needsUpdate=!0;const w=new Array(16).fill(0),Z=new Array(16).fill(2.6),F=new Array(16).fill(0);for(const[t,i]of Object.entries(e.meta.surface.ids))+t<16&&(q[i.id]&&([w[+t],Z[+t]]=q[i.id]),F[+t]=X[i.id]||0);const g=e.w*e.h,c=e.w,p=e.h,I=new Float32Array(g),W=new Float32Array(g),b=new Float32Array(g);for(let t=0;t<g;t++){const i=F[e.surf[t]]||0;i?(I[t]=1,b[t]=i):e.surf[t]<=5&&(W[t]=1)}const G=(t,i)=>{const y=new Float32Array(g),v=new Float32Array(g);for(let u=0;u<p;u++){const S=u*c;let s=0;for(let h=-i;h<=i;h++)s+=t[S+Math.min(c-1,Math.max(0,h))];for(let h=0;h<c;h++)y[S+h]=s/(2*i+1),s+=t[S+Math.min(c-1,h+i+1)]-t[S+Math.max(0,h-i)]}for(let u=0;u<c;u++){let S=0;for(let s=-i;s<=i;s++)S+=y[Math.min(p-1,Math.max(0,s))*c+u];for(let s=0;s<p;s++)v[s*c+u]=S/(2*i+1),S+=y[Math.min(p-1,s+i+1)*c+u]-y[Math.max(0,s-i)*c+u]}return v},B=(t,i)=>G(G(t,i),i),D=(t,i,y)=>{const v=new Float32Array(g);for(let s=0;s<g;s++)v[s]=t[s]*i[s];const u=B(v,y),S=B(i,y);return u.map((s,h)=>S[h]>1e-5?s/S[h]:0)},U=new Float32Array(g).fill(1);if(m){const t=new OffscreenCanvas(c,p),i=t.getContext("2d",{willReadFrequently:!0});i.drawImage(m,0,0,c,p);const y=i.getImageData(0,0,c,p).data,v=new Float32Array(g),u=new Float32Array(256).map((x,M)=>(M/255)**2.2);for(let x=0;x<p;x++)for(let M=0;M<c;M++){const C=((p-1-x)*c+M)*4;v[x*c+M]=.2126*u[y[C]]+.7152*u[y[C+1]]+.0722*u[y[C+2]]}const S=D(v,I,3),s=D(v,W,8),h=D(b,I,3);for(let x=0;x<g;x++)S[x]>0&&s[x]>0&&h[x]>0&&(U[x]=Math.min(1,Math.max(Y,h[x]*s[x]/S[x])))}const k=B(I,1),V=D(U,I,2),L=new Uint8Array(g*2);for(let t=0;t<g;t++)L[t*2]=Math.round(Math.min(1,k[t]*1.15)*255),L[t*2+1]=Math.round((k[t]>0?V[t]:1)*255);const z=new o.DataTexture(L,e.w,e.h,o.RGFormat,o.UnsignedByteType);z.minFilter=z.magFilter=o.LinearFilter,z.generateMipmaps=!1,z.needsUpdate=!0;const O=new o.DataTexture(new Uint8Array([0,0,255,255]),1,1,o.RGBAFormat,o.UnsignedByteType);O.needsUpdate=!0;const N={gdSurf:{value:a},gdDet:{value:l},gdGrid:{value:new o.Vector4(e.x0v,e.z0v,e.cell,e.w)},gdGridH:{value:e.h},gdLayer:{value:w},gdScale:{value:Z},gdRoadT:{value:z},gdRoadOn:{value:1},gdOn:{value:1},gdBump:{value:.9},gdWetT:{value:O},gdWetW:{value:new o.Vector4(0,0,256,0)},gdFloodT:{value:O},gdFlood:{value:new o.Vector4(0,0,0,1)},gdFloodBox:{value:new o.Vector4(0,0,1,1)}},R=performance.now()-f;function K(t){const i=t.onBeforeCompile,y=t.customProgramCacheKey;return t.onBeforeCompile=(v,u)=>{i?.(v,u),Object.assign(v.uniforms,N),v.vertexShader=v.vertexShader.replace("#include <common>",`#include <common>
varying vec2 vGdW;`).replace("#include <project_vertex>",`#include <project_vertex>
vGdW = (modelMatrix * vec4(transformed, 1.0)).xz;`),v.fragmentShader=v.fragmentShader.replace("#include <common>",`#include <common>
`+T).replace("#include <map_fragment>",`#include <map_fragment>
`+P).replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
`+oe).replace("#include <lights_fragment_maps>",`#include <lights_fragment_maps>
`+te).replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
`+ee)},t.customProgramCacheKey=()=>(y?y.call(t):"")+"|grounddetail",t.userData.groundDetail=N,t}return{shade:K,uniforms:N,makeMs:R,texMB:+((e.w*e.h*3+512*512*n*4/3)/1048576).toFixed(1)}}export{re as groundDetail};
