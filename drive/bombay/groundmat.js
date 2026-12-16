import{CHARGE_GLSL as J,chargeUniforms as Q}from"../world/water/charge.js";const o=512,j={lot:[0,2.6],verge:[0,2.6],open:[0,2.6],asphalt:[1,2.6],roadbed:[1,2.6],paved:[2,4],rail:[3,2.2],berm:[3,2.2],lakebed:[4,5],crust:[4,5],wet:[5,3],water:[5,3]},$={asphalt:.74,paved:.8,roadbed:.82},T=.7;function P(t){let e=t>>>0;return()=>(e=e*1664525+1013904223>>>0)/4294967296}function K(t,e){const d=new Float32Array(e*e).map(()=>t());return(u,c)=>{const a=u*e,n=c*e,i=Math.floor(a),s=Math.floor(n),w=a-i,G=n-s,M=z=>z*z*(3-2*z),f=(i%e+e)%e,m=(s%e+e)%e,y=(f+1)%e,F=(m+1)%e,C=d[m*e+f],D=d[m*e+y],B=d[F*e+f],_=d[F*e+y];return C+(D-C)*M(w)+(B+(_-B)*M(w)-(C+(D-C)*M(w)))*M(G)-.5}}function A(t,e,d){const u=d.map(([c,a])=>[K(e,c),a]);for(let c=0;c<o;c++)for(let a=0;a<o;a++){let n=0;for(const[i,s]of u)n+=i(a/o,c/o)*s;t[c*o+a]+=n}}function R(t,e,d,u,c,a=.35){const n=Math.ceil(u+1);for(let i=-n;i<=n;i++)for(let s=-n;s<=n;s++){const w=Math.hypot(s,i)/u;if(w>=1)continue;const G=w<1-a?1:(1-w)/a,M=((Math.round(e)+s)%o+o)%o,f=((Math.round(d)+i)%o+o)%o;t[f*o+M]+=c*G}}function N(t,e,d,u,c,a,n){for(let i=0;i<d;i++)R(t,e()*o,e()*o,u+(c-u)*e()**2,a+(n-a)*e())}function E(t,e,d,u){let c=e()*o,a=e()*o,n=e()*6.283;for(let i=0;i<d;i++)n+=(e()-.5)*.5,c+=Math.cos(n),a+=Math.sin(n),R(t,c,a,.9+e()*.7,u/3,.6)}function ee(t,e,d,u,c){const a=Array.from({length:d},()=>[e()*o,e()*o,(e()-.5)*c]);for(let n=0;n<o;n++)for(let i=0;i<o;i++){let s=1e9,w=1e9,G=0;for(const[f,m,y]of a){const F=Math.abs(i-f),C=Math.abs(n-m),D=Math.hypot(Math.min(F,o-F),Math.min(C,o-C));D<s?(w=s,s=D,G=y):D<w&&(w=D)}const M=w-s;t[n*o+i]+=G+(M<2.5?u*(1-M/2.5):0)}}function te(t){const e=P(101+t*7919),d=new Float32Array(o*o);if(t===0)A(d,e,[[3,.07],[6,.06],[12,.05],[32,.04],[96,.05],[256,.06]]),N(d,e,1400,1.2,4.5,-.16,.12),N(d,e,90,4,9,-.12,.1);else if(t===1)A(d,e,[[4,.05],[10,.04],[40,.04],[128,.05],[256,.05]]),N(d,e,2600,1,3.5,-.18,.1);else if(t===2){A(d,e,[[3,.04],[16,.03],[128,.04],[256,.05]]);for(let a=0;a<7;a++)E(d,e,150+e()*300,-.35);N(d,e,6,25,60,-.07,-.03)}else if(t===3){A(d,e,[[6,.04],[64,.03]]);for(let a=0;a<o*o;a++)d[a]-=.1;N(d,e,2600,3,11,.04,.24)}else if(t===4)ee(d,e,70,-.3,.1),A(d,e,[[8,.03],[64,.03],[256,.04]]);else{A(d,e,[[4,.04],[24,.02],[200,.02]]);const a=K(e,5);for(let n=0;n<o;n++)for(let i=0;i<o;i++)d[n*o+i]+=Math.sin((i/o*24+a(i/o,n/o)*3)*6.283)*.03}let u=0;for(const a of d)u+=a;u/=d.length;const c=new Uint8Array(o*o);for(let a=0;a<d.length;a++)c[a]=Math.max(0,Math.min(255,Math.round((.5+d[a]-u)*255)));return c}const X=`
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
`,re=J+`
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
float gdDamp = 0.0, gdWat = 0.0, gdPud = 0.0;   // gdPud: the wet window's standing water (a puddle), for the charge's shimmer   // how wet (darker, glossier) and how much standing water (a mirror, level)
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
`,oe=`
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
      gdWat = smoothstep(129.0, 132.5, w) * inWin; gdPud = gdWat;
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
  // a charged puddle (P5, world/water/charge.js): the filaments, their dark band dimming the water round them
  wcL = wcLines(vGdW, gdPud);
  diffuseColor.rgb *= 1.0 - 0.5 * wcL.y;
}
`,ae=`
if (gdOn > 0.5) {
  float near = smoothstep(45.0, 6.0, length(vViewPosition));
  normal = gdPerturb(-vViewPosition, normal, vec2(dFdx(gdH), dFdy(gdH)) * gdBump * near * (1.0 - gdWat) * (1.0 - 0.5 * gdDamp), faceDirection);
}
if (gdCraterN > 0.5) normal = normalize(normal + (viewMatrix * vec4(-gdCr.y, 0.0, -gdCr.z, 0.0)).xyz * 2.5);   // a crater's slopes catch the light (\xD7 2.5: it reads under a high sun)
normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), gdWat));   // standing water lies level
`,de=`
radiance *= mix(1.0, 3.0, max(gdWat, gdDamp * 0.35)) * (1.0 - 0.75 * wcL.y);
`,ne=`
roughnessFactor = mix(roughnessFactor, 0.42, gdDamp);
roughnessFactor = mix(roughnessFactor, 0.05, gdWat);
`;function le(t,e,d,u=null){const c=performance.now(),a=new t.DataTexture(e.surf,e.w,e.h,t.RedFormat,t.UnsignedByteType);a.minFilter=a.magFilter=t.NearestFilter,a.generateMipmaps=!1,a.needsUpdate=!0;const n=6,i=new Uint8Array(o*o*n);for(let r=0;r<n;r++)i.set(te(r),r*o*o);const s=new t.DataArrayTexture(i,o,o,n);s.format=t.RedFormat,s.type=t.UnsignedByteType,s.wrapS=s.wrapT=t.RepeatWrapping,s.minFilter=t.LinearMipmapLinearFilter,s.magFilter=t.LinearFilter,s.generateMipmaps=!0,s.anisotropy=d.capabilities.getMaxAnisotropy(),s.needsUpdate=!0;const w=new Array(16).fill(0),G=new Array(16).fill(2.6),M=new Array(16).fill(0);for(const[r,l]of Object.entries(e.meta.surface.ids))+r<16&&(j[l.id]&&([w[+r],G[+r]]=j[l.id]),M[+r]=$[l.id]||0);const f=e.w*e.h,m=e.w,y=e.h,F=new Float32Array(f),C=new Float32Array(f),D=new Float32Array(f);for(let r=0;r<f;r++){const l=M[e.surf[r]]||0;l?(F[r]=1,D[r]=l):e.surf[r]<=5&&(C[r]=1)}const B=(r,l)=>{const b=new Float32Array(f),h=new Float32Array(f);for(let v=0;v<y;v++){const W=v*m;let g=0;for(let x=-l;x<=l;x++)g+=r[W+Math.min(m-1,Math.max(0,x))];for(let x=0;x<m;x++)b[W+x]=g/(2*l+1),g+=r[W+Math.min(m-1,x+l+1)]-r[W+Math.max(0,x-l)]}for(let v=0;v<m;v++){let W=0;for(let g=-l;g<=l;g++)W+=b[Math.min(y-1,Math.max(0,g))*m+v];for(let g=0;g<y;g++)h[g*m+v]=W/(2*l+1),W+=b[Math.min(y-1,g+l+1)*m+v]-b[Math.max(0,g-l)*m+v]}return h},_=(r,l)=>B(B(r,l),l),z=(r,l,b)=>{const h=new Float32Array(f);for(let g=0;g<f;g++)h[g]=r[g]*l[g];const v=_(h,b),W=_(l,b);return v.map((g,x)=>W[x]>1e-5?g/W[x]:0)},I=new Float32Array(f).fill(1);if(u){const r=new OffscreenCanvas(m,y),l=r.getContext("2d",{willReadFrequently:!0});l.drawImage(u,0,0,m,y);const b=l.getImageData(0,0,m,y).data,h=new Float32Array(f),v=new Float32Array(256).map((p,k)=>(k/255)**2.2);for(let p=0;p<y;p++)for(let k=0;k<m;k++){const q=((y-1-p)*m+k)*4;h[p*m+k]=.2126*v[b[q]]+.7152*v[b[q+1]]+.0722*v[b[q+2]]}const W=z(h,F,3),g=z(h,C,8),x=z(D,F,3);for(let p=0;p<f;p++)W[p]>0&&g[p]>0&&x[p]>0&&(I[p]=Math.min(1,Math.max(T,x[p]*g[p]/W[p])))}const V=_(F,1),H=z(I,F,2),U=new Uint8Array(f*2);for(let r=0;r<f;r++)U[r*2]=Math.round(Math.min(1,V[r]*1.15)*255),U[r*2+1]=Math.round((V[r]>0?H[r]:1)*255);const L=new t.DataTexture(U,e.w,e.h,t.RGFormat,t.UnsignedByteType);L.minFilter=L.magFilter=t.LinearFilter,L.generateMipmaps=!1,L.needsUpdate=!0;const S=new t.DataTexture(new Uint8Array([0,0,255,255]),1,1,t.RGBAFormat,t.UnsignedByteType);S.needsUpdate=!0;const O={gdSurf:{value:a},gdDet:{value:s},gdGrid:{value:new t.Vector4(e.x0v,e.z0v,e.cell,e.w)},gdGridH:{value:e.h},gdLayer:{value:w},gdScale:{value:G},gdRoadT:{value:L},gdRoadOn:{value:1},gdOn:{value:1},gdBump:{value:.9},gdWetT:{value:S},gdWetW:{value:new t.Vector4(0,0,256,0)},gdFloodT:{value:S},gdFlood:{value:new t.Vector4(0,0,0,1)},gdFloodBox:{value:new t.Vector4(0,0,1,1)},gdMarkT:{value:S},gdMarkW:{value:new t.Vector4(0,0,1,0)},...Q(t.Vector4),gdCrater:{value:Array.from({length:16},()=>new t.Vector4(0,0,1,0))},gdCraterN:{value:0},gdBox:{value:new t.Vector4(e.bounds.x0,e.bounds.z0,e.bounds.x1,e.bounds.z1)},gdEdgeW:{value:new t.Vector2(160,3.5)}},Y=performance.now()-c;function Z(r){const l=r.onBeforeCompile,b=r.customProgramCacheKey;return r.onBeforeCompile=(h,v)=>{l?.(h,v),Object.assign(h.uniforms,O),h.vertexShader=h.vertexShader.replace("#include <common>",`#include <common>
varying vec2 vGdW;
`+X).replace("#include <begin_vertex>",`#include <begin_vertex>
if (gdCraterN > 0.5) transformed.y += gdCraterHG((modelMatrix * vec4(transformed, 1.0)).xz).x;`).replace("#include <project_vertex>",`#include <project_vertex>
vGdW = (modelMatrix * vec4(transformed, 1.0)).xz;`),h.fragmentShader=h.fragmentShader.replace("#include <common>",`#include <common>
`+X+re).replace("#include <map_fragment>",`#include <map_fragment>
`+oe).replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
`+ne).replace("#include <lights_fragment_maps>",`#include <lights_fragment_maps>
`+de).replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
`+ae).replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
totalEmissiveRadiance += wcGlow();   // a charged puddle (P5)`)},r.customProgramCacheKey=()=>(b?b.call(r):"")+"|grounddetail",r.userData.groundDetail=O,r}return{shade:Z,uniforms:O,makeMs:Y,texMB:+((e.w*e.h*3+o*o*n*4/3)/1048576).toFixed(1)}}export{le as groundDetail};
