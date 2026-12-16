const ae=512,q={lot:[0,2.6],verge:[0,2.6],open:[0,2.6],asphalt:[1,2.6],roadbed:[1,2.6],paved:[2,4],rail:[3,2.2],berm:[3,2.2],lakebed:[4,5],crust:[4,5],wet:[5,3],water:[5,3]},H={asphalt:.74,paved:.8,roadbed:.82},Y=.7;function J(t){let e=t>>>0;return()=>(e=e*1664525+1013904223>>>0)/4294967296}function V(t,e){const a=new Float32Array(e*e).map(()=>t());return(m,g)=>{const r=m*e,d=g*e,n=Math.floor(r),l=Math.floor(d),h=r-n,I=d-l,W=D=>D*D*(3-2*D),f=(n%e+e)%e,c=(l%e+e)%e,p=(f+1)%e,S=(c+1)%e,M=a[c*e+f],F=a[c*e+p],G=a[S*e+f],z=a[S*e+p];return M+(F-M)*W(h)+(G+(z-G)*W(h)-(M+(F-M)*W(h)))*W(I)-.5}}function C(t,e,a){const m=a.map(([g,r])=>[V(e,g),r]);for(let g=0;g<512;g++)for(let r=0;r<512;r++){let d=0;for(const[n,l]of m)d+=n(r/512,g/512)*l;t[g*512+r]+=d}}function j(t,e,a,m,g,r=.35){const d=Math.ceil(m+1);for(let n=-d;n<=d;n++)for(let l=-d;l<=d;l++){const h=Math.hypot(l,n)/m;if(h>=1)continue;const I=h<1-r?1:(1-h)/r,W=((Math.round(e)+l)%512+512)%512,f=((Math.round(a)+n)%512+512)%512;t[f*512+W]+=g*I}}function A(t,e,a,m,g,r,d){for(let n=0;n<a;n++)j(t,e()*512,e()*512,m+(g-m)*e()**2,r+(d-r)*e())}function Q(t,e,a,m){let g=e()*512,r=e()*512,d=e()*6.283;for(let n=0;n<a;n++)d+=(e()-.5)*.5,g+=Math.cos(d),r+=Math.sin(d),j(t,g,r,.9+e()*.7,m/3,.6)}function $(t,e,a,m,g){const r=Array.from({length:a},()=>[e()*512,e()*512,(e()-.5)*g]);for(let d=0;d<512;d++)for(let n=0;n<512;n++){let l=1e9,h=1e9,I=0;for(const[f,c,p]of r){const S=Math.abs(n-f),M=Math.abs(d-c),F=Math.hypot(Math.min(S,512-S),Math.min(M,512-M));F<l?(h=l,l=F,I=p):F<h&&(h=F)}const W=h-l;t[d*512+n]+=I+(W<2.5?m*(1-W/2.5):0)}}function T(t){const e=J(101+t*7919),a=new Float32Array(512*512);if(t===0)C(a,e,[[3,.07],[6,.06],[12,.05],[32,.04],[96,.05],[256,.06]]),A(a,e,1400,1.2,4.5,-.16,.12),A(a,e,90,4,9,-.12,.1);else if(t===1)C(a,e,[[4,.05],[10,.04],[40,.04],[128,.05],[256,.05]]),A(a,e,2600,1,3.5,-.18,.1);else if(t===2){C(a,e,[[3,.04],[16,.03],[128,.04],[256,.05]]);for(let r=0;r<7;r++)Q(a,e,150+e()*300,-.35);A(a,e,6,25,60,-.07,-.03)}else if(t===3){C(a,e,[[6,.04],[64,.03]]);for(let r=0;r<512*512;r++)a[r]-=.1;A(a,e,2600,3,11,.04,.24)}else if(t===4)$(a,e,70,-.3,.1),C(a,e,[[8,.03],[64,.03],[256,.04]]);else{C(a,e,[[4,.04],[24,.02],[200,.02]]);const r=V(e,5);for(let d=0;d<512;d++)for(let n=0;n<512;n++)a[d*512+n]+=Math.sin((n/512*24+r(n/512,d/512)*3)*6.283)*.03}let m=0;for(const r of a)m+=r;m/=a.length;const g=new Uint8Array(512*512);for(let r=0;r<a.length;r++)g[r]=Math.max(0,Math.min(255,Math.round((.5+a[r]-m)*255)));return g}const E=`
// the craters (world/marks/): the height change at w and its slope (h, dh/dx, dh/dz): a bowl with a low lip round it
uniform vec4 gdCrater[16];
uniform float gdCraterN;
vec3 gdCraterHG(vec2 w) {
  vec3 o = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    if (float(i) >= gdCraterN) break;
    vec4 c = gdCrater[i];
    vec2 d = w - c.xy; float l = length(d), r = l / c.z;
    if (r >= 1.5) continue;
    float q = max(0.0, 1.0 - r * r), t = (r - 1.08) / 0.17, e = exp(-t * t);
    o.x += c.w * (-q * q + 0.28 * e);
    o.yz += c.w * ((r < 1.0 ? 4.0 * r * q : 0.0) - 0.56 * e * t / 0.17) / c.z * d / max(l, 1e-4);
  }
  return o;
}
`,P=`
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
uniform sampler2D gdMarkT;
uniform vec4 gdMarkW;         // the crash marks' window: its lowest x, z corner; its span (m); 1 on
uniform vec4 gdBox;           // the pack's box (x0, z0, x1, z1): its detail fades out toward the edge (B1)
uniform vec2 gdEdgeW;         // m inside the edge where the fade starts; the colour's blur (mip level) at the edge
varying vec2 vGdW;
float gdH = 0.5;
vec3 gdCr = vec3(0.0);        // the craters here: height change, slope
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
`,ee=`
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
  // the pack's edge (B1, 2026-12-15): past it the far land is a plain colour from this one's picture made small, so the
  // detail fades out and the colour softens to that scale over the last gdEdgeW.x m: no line where the two meet
  float gdIn = min(min(vGdW.x - gdBox.x, gdBox.z - vGdW.x), min(vGdW.y - gdBox.y, gdBox.w - vGdW.y));
  float gdEdge = 1.0 - smoothstep(0.0, gdEdgeW.x, gdIn);
  if (gdEdge > 0.0) {
    gdH = mix(gdH, 0.5, gdEdge);
    #ifdef USE_MAP
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * textureLod(map, vMapUv, gdEdgeW.y).rgb, gdEdge * 0.85);
    #endif
  }
  float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, 1.0 - (1.0 - k) * 1.5) * k * 2.0 * gdH;
}
// crash marks (world/marks/): turned soil, scuffs, gouges, scorch; the craters' bowls a little darker
if (gdMarkW.w > 0.5) {
  vec2 mu = (vGdW - gdMarkW.xy) / gdMarkW.z;
  float inM = smoothstep(0.0, 0.05, min(min(mu.x, mu.y), min(1.0 - mu.x, 1.0 - mu.y)));
  if (inM > 0.0) {
    vec4 mk = texture2D(gdMarkT, mu) * inM;
    float lumM = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.58, 0.55), mk.a);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lumM * 1.45 + 0.025), mk.b * 0.7);
    diffuseColor.rgb *= 1.0 - 0.85 * mk.g;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.016, 0.014, 0.012), mk.r * 0.93);
    gdH -= 0.45 * mk.g;
  }
}
if (gdCraterN > 0.5) {
  gdCr = gdCraterHG(vGdW);
  diffuseColor.rgb *= clamp(1.0 + gdCr.x * 2.2, 0.55, 1.12);   // the bowl in its own shade, the lip a little lighter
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
`,te=`
if (gdOn > 0.5) {
  float near = smoothstep(45.0, 6.0, length(vViewPosition));
  normal = gdPerturb(-vViewPosition, normal, vec2(dFdx(gdH), dFdy(gdH)) * gdBump * near * (1.0 - gdWat) * (1.0 - 0.5 * gdDamp), faceDirection);
}
if (gdCraterN > 0.5) normal = normalize(normal + (viewMatrix * vec4(-gdCr.y, 0.0, -gdCr.z, 0.0)).xyz * 2.5);   // a crater's slopes catch the light (\xD7 2.5: it reads under a high sun)
normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), gdWat));   // standing water lies level
`,oe=`
radiance *= mix(1.0, 3.0, max(gdWat, gdDamp * 0.35));
`,re=`
roughnessFactor = mix(roughnessFactor, 0.42, gdDamp);
roughnessFactor = mix(roughnessFactor, 0.05, gdWat);
`;function de(t,e,a,m=null){const g=performance.now(),r=new t.DataTexture(e.surf,e.w,e.h,t.RedFormat,t.UnsignedByteType);r.minFilter=r.magFilter=t.NearestFilter,r.generateMipmaps=!1,r.needsUpdate=!0;const d=6,n=new Uint8Array(512*512*d);for(let o=0;o<d;o++)n.set(T(o),o*512*512);const l=new t.DataArrayTexture(n,512,512,d);l.format=t.RedFormat,l.type=t.UnsignedByteType,l.wrapS=l.wrapT=t.RepeatWrapping,l.minFilter=t.LinearMipmapLinearFilter,l.magFilter=t.LinearFilter,l.generateMipmaps=!0,l.anisotropy=a.capabilities.getMaxAnisotropy(),l.needsUpdate=!0;const h=new Array(16).fill(0),I=new Array(16).fill(2.6),W=new Array(16).fill(0);for(const[o,i]of Object.entries(e.meta.surface.ids))+o<16&&(q[i.id]&&([h[+o],I[+o]]=q[i.id]),W[+o]=H[i.id]||0);const f=e.w*e.h,c=e.w,p=e.h,S=new Float32Array(f),M=new Float32Array(f),F=new Float32Array(f);for(let o=0;o<f;o++){const i=W[e.surf[o]]||0;i?(S[o]=1,F[o]=i):e.surf[o]<=5&&(M[o]=1)}const G=(o,i)=>{const y=new Float32Array(f),v=new Float32Array(f);for(let u=0;u<p;u++){const b=u*c;let s=0;for(let x=-i;x<=i;x++)s+=o[b+Math.min(c-1,Math.max(0,x))];for(let x=0;x<c;x++)y[b+x]=s/(2*i+1),s+=o[b+Math.min(c-1,x+i+1)]-o[b+Math.max(0,x-i)]}for(let u=0;u<c;u++){let b=0;for(let s=-i;s<=i;s++)b+=y[Math.min(p-1,Math.max(0,s))*c+u];for(let s=0;s<p;s++)v[s*c+u]=b/(2*i+1),b+=y[Math.min(p-1,s+i+1)*c+u]-y[Math.max(0,s-i)*c+u]}return v},z=(o,i)=>G(G(o,i),i),D=(o,i,y)=>{const v=new Float32Array(f);for(let s=0;s<f;s++)v[s]=o[s]*i[s];const u=z(v,y),b=z(i,y);return u.map((s,x)=>b[x]>1e-5?s/b[x]:0)},O=new Float32Array(f).fill(1);if(m){const o=new OffscreenCanvas(c,p),i=o.getContext("2d",{willReadFrequently:!0});i.drawImage(m,0,0,c,p);const y=i.getImageData(0,0,c,p).data,v=new Float32Array(f),u=new Float32Array(256).map((w,Z)=>(Z/255)**2.2);for(let w=0;w<p;w++)for(let Z=0;Z<c;Z++){const L=((p-1-w)*c+Z)*4;v[w*c+Z]=.2126*u[y[L]]+.7152*u[y[L+1]]+.0722*u[y[L+2]]}const b=D(v,S,3),s=D(v,M,8),x=D(F,S,3);for(let w=0;w<f;w++)b[w]>0&&s[w]>0&&x[w]>0&&(O[w]=Math.min(1,Math.max(Y,x[w]*s[w]/b[w])))}const U=z(S,1),K=D(O,S,2),_=new Uint8Array(f*2);for(let o=0;o<f;o++)_[o*2]=Math.round(Math.min(1,U[o]*1.15)*255),_[o*2+1]=Math.round((U[o]>0?K[o]:1)*255);const k=new t.DataTexture(_,e.w,e.h,t.RGFormat,t.UnsignedByteType);k.minFilter=k.magFilter=t.LinearFilter,k.generateMipmaps=!1,k.needsUpdate=!0;const B=new t.DataTexture(new Uint8Array([0,0,255,255]),1,1,t.RGBAFormat,t.UnsignedByteType);B.needsUpdate=!0;const N={gdSurf:{value:r},gdDet:{value:l},gdGrid:{value:new t.Vector4(e.x0v,e.z0v,e.cell,e.w)},gdGridH:{value:e.h},gdLayer:{value:h},gdScale:{value:I},gdRoadT:{value:k},gdRoadOn:{value:1},gdOn:{value:1},gdBump:{value:.9},gdWetT:{value:B},gdWetW:{value:new t.Vector4(0,0,256,0)},gdFloodT:{value:B},gdFlood:{value:new t.Vector4(0,0,0,1)},gdFloodBox:{value:new t.Vector4(0,0,1,1)},gdMarkT:{value:B},gdMarkW:{value:new t.Vector4(0,0,1,0)},gdCrater:{value:Array.from({length:16},()=>new t.Vector4(0,0,1,0))},gdCraterN:{value:0},gdBox:{value:new t.Vector4(e.bounds.x0,e.bounds.z0,e.bounds.x1,e.bounds.z1)},gdEdgeW:{value:new t.Vector2(160,3.5)}},R=performance.now()-g;function X(o){const i=o.onBeforeCompile,y=o.customProgramCacheKey;return o.onBeforeCompile=(v,u)=>{i?.(v,u),Object.assign(v.uniforms,N),v.vertexShader=v.vertexShader.replace("#include <common>",`#include <common>
varying vec2 vGdW;
`+E).replace("#include <begin_vertex>",`#include <begin_vertex>
if (gdCraterN > 0.5) transformed.y += gdCraterHG((modelMatrix * vec4(transformed, 1.0)).xz).x;`).replace("#include <project_vertex>",`#include <project_vertex>
vGdW = (modelMatrix * vec4(transformed, 1.0)).xz;`),v.fragmentShader=v.fragmentShader.replace("#include <common>",`#include <common>
`+E+P).replace("#include <map_fragment>",`#include <map_fragment>
`+ee).replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
`+re).replace("#include <lights_fragment_maps>",`#include <lights_fragment_maps>
`+oe).replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
`+te)},o.customProgramCacheKey=()=>(y?y.call(o):"")+"|grounddetail",o.userData.groundDetail=N,o}return{shade:X,uniforms:N,makeMs:R,texMB:+((e.w*e.h*3+512*512*d*4/3)/1048576).toFixed(1)}}export{de as groundDetail};
