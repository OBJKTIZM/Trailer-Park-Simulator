import{HO as y,ROAD as w}from"./roads.js";const z=260,M=`
uniform sampler2D rRoads;
uniform sampler2D rTone;
uniform sampler2D rGravel;
uniform vec4 rUvM;      // world x, z \u2192 the roads pictures' uv: u = x\xB7rUvM.x + rUvM.y, v = z\xB7rUvM.z + rUvM.w
uniform vec4 rFt;       // world x, z \u2192 map ft
uniform vec2 rMapK;     // world metres \u2192 the ground photo's whole-picture uv
uniform float rGravelMean;
uniform vec3 rSand;     // the shoulders' typical colour (linear), for sand far inside the asphalt
uniform float rBareL;   // bare asphalt's typical brightness (linear luminance)
uniform vec4 rEdge;     // ragged, pothole cell, pothole p, unused
uniform vec4 rHole;     // pothole r0, r1, depth0, depth1
varying vec3 vRW;
varying vec2 vRMapScale;
float rHash(int i, int j, int s) {   // roads.js hash, word for word in unsigned arithmetic
  uint h = uint(i) * 374761393u + uint(j) * 668265263u + uint(s) * 2246822519u;
  h = (h ^ (h >> 13u)) * 1274126177u; h ^= h >> 16u;
  return float(h) / 4294967296.;
}
float rNoise(vec2 p, int s) {        // roads.js vnoise
  p += ${y.toFixed(1)};
  vec2 i = floor(p), f = p - i, u = f * f * (3. - 2. * f);
  int x = int(i.x), y = int(i.y);
  float a = rHash(x, y, s), b = rHash(x + 1, y, s), c = rHash(x, y + 1, s), d = rHash(x + 1, y + 1, s);
  return (a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y) * 2. - 1.;
}
float rPothole(vec2 q, float old) {  // roads.js potholeAt, 0\u20261 of its depth
  vec2 c = floor(q / rEdge.y); int hx = int(c.x) + ${y}, hy = int(c.y) + ${y};
  if (rHash(hx, hy, 7) >= rEdge.z * (.3 + old)) return 0.;
  float r = rHole.x + (rHole.y - rHole.x) * rHash(hx, hy, 8);
  float d = length(q - (c + vec2(rHash(hx, hy, 9), rHash(hx, hy, 10))) * rEdge.y);
  return d < r ? pow(1. - (d / r) * (d / r), 2.) : 0.;
}
float gHash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec4 gHash42(vec2 p) { vec4 p4 = fract(vec4(p.xyxy) * vec4(.1031, .1030, .0973, .1099)); p4 += dot(p4, p4.wzxy + 33.33); return fract((p4.xxyz + p4.yzzw) * p4.zywx); }
vec2 gHash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float gNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(gHash12(i), gHash12(i + vec2(1, 0)), u.x), mix(gHash12(i + vec2(0, 1)), gHash12(i + vec2(1, 1)), u.x), u.y);
}
float gFbmW(vec2 p, float w, int n) {
  float s = 0., a = .5;
  for (int i = 0; i < 5; i++) {
    if (i == n) return s + a - 1. / 64.;
    float k = smoothstep(.25, .5, w);
    s += a * (k < 1. ? mix(gNoise(p), .5, k) : .5);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p; w *= 2.; a *= .5;
  }
  return s;
}
vec3 gNoTile(sampler2D s, vec2 uv, vec2 dx, vec2 dy) {
  vec2 p = floor(uv), f = fract(uv);
  if (max(dot(dx, dx), dot(dy, dy)) > 1. / 9.) return textureGrad(s, uv, dx, dy).rgb;
  float ws[9]; vec2 os[9]; float wmax = 0.;
  for (int k = 0; k < 9; k++) {
    vec2 g = vec2(float(k % 3 - 1), float(k / 3 - 1));
    vec4 o = gHash42(p + g);
    vec2 r = g - f + o.xy;
    ws[k] = exp(-4. * dot(r, r)); os[k] = o.zw; wmax = max(wmax, ws[k]);
  }
  vec3 sum = vec3(0.); float wt = 0.;
  for (int k = 0; k < 9; k++) if (ws[k] > .05 * wmax) { sum += ws[k] * textureGrad(s, uv + os[k], dx, dy).rgb; wt += ws[k]; }
  return sum / wt;
}
float gCracks(vec2 p) {
  vec2 n = floor(p), f = fract(p);
  float d1 = 8., d2 = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)), r = g + gHash22(n + g) * .85 - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return sqrt(d2) - sqrt(d1);
}
// the plates of a crack net (cells about 1 apart): x the distance to the nearest crack, y the nearest plate's own
// random shade (\u22121\u20261)
vec3 rCells(vec2 p) {
  vec2 n = floor(p), f = fract(p), id = vec2(0.);
  float d1 = 8., d2 = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)), r = g + gHash22(n + g) * .85 - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = n + g; } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d2) - sqrt(d1), gHash12(id + 17.3) * 2. - 1., 0.);
}
// a crack line of width w at distance d (cell units), softened over a pixel pw and fainter when thinner than a pixel
float rLine(float d, float w, float pw) {
  return (1. - smoothstep(w * .5, w * .5 + pw + .004, d)) * min(1., sqrt(w / max(pw, 1e-5)));
}
// the soft darker band either side of a crack (~4 cm of ravelled asphalt, wider than a pixel so it reads further off);
// cs: the net's cell size in m, so the band is the same width in every net
float rHalo(float d, float pw, float cs) {
  return 1. - smoothstep(0., .04 / cs + 2. * pw, d);
}
`,S=`
#ifdef USE_MAP
{
  // everything with a derivative first, outside any branch
  vec2 xz = vRW.xz;
  float px = max(length(dFdx(xz)), length(dFdy(xz)));
  vec2 aUv = xz / 2., aDx = dFdx(aUv), aDy = dFdy(aUv), mDx = dFdx(vMapUv), mDy = dFdy(vMapUv);
  float dist = length(vRW - cameraPosition);
  vec2 ruv = vec2(xz.x * rUvM.x + rUvM.y, xz.y * rUvM.z + rUvM.w);
  float inside = (texture2D(rRoads, ruv).r * 255. - 128.) / 8.;   // ft inside the measured edge
  if (dist < ${z.toFixed(1)} && inside > -3.) {
    vec2 q = vec2(xz.x * rFt.x + rFt.y, xz.y * rFt.z + rFt.w);     // map ft
    float tone = texture2D(rTone, ruv).r * 255., old = smoothstep(120., 200., tone);
    float e = inside + rEdge.x * (.6 + .8 * old) * (.7 * rNoise(q / 3.1, 1) + .3 * rNoise(q / 1.3, 2));   // roads.js's edge
    float near = 1. - smoothstep(20., 120., dist);
    // the photo's colour each side of the edge, from where the photo is sure: ~2.5 ft in and out along the edge's normal
    vec3 cA = diffuseColor.rgb, cD = rSand;
    if (inside < 6.) {
      float s = .61;   // m: one roads pixel each way
      vec2 g = vec2(texture2D(rRoads, ruv + vec2(s * rUvM.x, 0.)).r - texture2D(rRoads, ruv - vec2(s * rUvM.x, 0.)).r,
                    texture2D(rRoads, ruv + vec2(0., s * rUvM.z)).r - texture2D(rRoads, ruv - vec2(0., s * rUvM.z)).r);
      if (dot(g, g) > 1e-8) {
        vec2 n = normalize(g);                          // world x, z, inward
        vec2 inA = n * max(0., 2.5 - inside) * .3048, outD = -n * (inside + 2.5) * .3048;
        cA = textureGrad(map, vMapUv + vRMapScale * inA * rMapK, mDx, mDy).rgb;
        cD = textureGrad(map, vMapUv + vRMapScale * outD * rMapK, mDx, mDy).rgb;
      }
    }
    // the asphalt; how much the photo shows it bare (sand-covered asphalt shows neither stones nor cracks): its
    // brightness between the bare asphalt's and the shoulders'
    vec3 c = cA;
    const vec3 LW = vec3(.2126, .7152, .0722);
    float sL = dot(rSand, LW), bare = smoothstep(.15, .7, (sL - dot(cA, LW)) / (sL - rBareL));
    float m1 = gFbmW(xz / 6., px / 6., 4);
    c *= mix(.96, 1.04, gNoise(xz * 2.7));
    vec3 agg = gNoTile(rGravel, aUv, aDx, aDy);
    c *= mix(1., (.8 + .45 * dot(agg, vec3(.333))) / (.8 + .45 * rGravelMean), .6 * near * bare);
    // fatigue ("alligator") cracking near the edges and in worn spots, the only cracks (the owner, 2026-12-13: the
    // site's long sealed cracks out). Its plates grow from the edge in, as the asphalt breaks up from its unsupported
    // edge (the owner's idea): ~0.25 m at the edge, ~0.4 m a couple of feet in, ~0.6 m past that and in the worn spots,
    // three nets whose bands wander with noise. The lines straight, their width (0.8\u20132.4 cm), darkness and gaps varying
    // along them, a soft darker band (ravelled asphalt) round each so they still read from the chase camera; each
    // plate its own shade
    float worn = clamp(1. - e / 6.5, 0., 1.) + smoothstep(.56, .72, m1) * .7;
    float fk = clamp(worn * 1.4, 0., 1.) * (1. - smoothstep(18., 45., dist)) * bare;
    if (fk > 0.) {
      float t = clamp(e / 6.5, 0., 1.) + (gNoise(xz * .9 + 2.) - .5) * .4;   // 0 at the edge \u2026 1 well inside, ragged
      float wS = 1. - smoothstep(.18, .34, t), wL = smoothstep(.5, .68, t), wM = clamp(1. - wS - wL, 0., 1.);
      float wm = mix(.008, .024, gNoise(xz * 4.1));                         // m: the line's width here
      float gap = smoothstep(.2, .4, gNoise(xz * 1.9 + 4.));               // some lines broken off
      float dark = mix(.5, .8, gNoise(xz * 2.3 + 1.));
      float line = 0., halo = 0., plate = 0.;
      if (wS > 0.) { vec3 k = rCells(xz / .25 + 4.7); line = max(line, rLine(k.x, wm / .25, px / .25) * wS); halo = max(halo, rHalo(k.x, px / .25, .25) * wS); plate += k.y * wS; }
      if (wM > 0.) { vec3 k = rCells(xz / .4); line = max(line, rLine(k.x, wm / .4, px / .4) * wM); halo = max(halo, rHalo(k.x, px / .4, .4) * wM); plate += k.y * wM; }
      if (wL > 0.) { vec3 k = rCells(xz / .6 + 9.1); line = max(line, rLine(k.x, wm / .6, px / .6) * wL); halo = max(halo, rHalo(k.x, px / .6, .6) * wL); plate += k.y * wL; }
      c *= (1. + .07 * plate * fk) * (1. - dark * fk * line * gap) * (1. - .16 * fk * halo * gap);
    }
    // sand blown on: along the edges and where the lidar saw it bright, the shoulder's own colour
    float sandy = smoothstep(143., 204., tone);
    float drift = clamp(1. - e / 2.2, 0., 1.) * .75 + sandy * .7;
    if (drift > 0.) drift *= smoothstep(.25, .6, gFbmW(xz / 2.5 + 11., px / 2.5, 4) + drift * .45);
    c = mix(c, cD * mix(.97, 1.05, m1), clamp(drift, 0., .9));
    // potholes: dust and shade in them
    c *= 1. - .3 * rPothole(q, old) * smoothstep(1.5, 3., e);
    // the edge, sharp where the lip is; the shoulder keeps its own colour
    diffuseColor.rgb = mix(cD, c, smoothstep(-.12, .12, e));
  }
}
#endif
`;function U(o,k,p){const{R:l,T:u,W:a,H:h,Q:v}=k.pics,t=p.meta.frame.viewer,g=e=>{const d=new o.DataTexture(e,a,h,o.RedFormat,o.UnsignedByteType);return d.minFilter=d.magFilter=o.LinearFilter,d.generateMipmaps=!1,d.wrapS=d.wrapT=o.ClampToEdgeWrapping,d.needsUpdate=!0,d},{gravel:x,mean:r}=W(o),s=e=>(e/255)**2.2,n={rRoads:{value:g(l)},rTone:{value:g(u)},rGravel:{value:x},rUvM:{value:new o.Vector4(1/(t.ax*a*v.px),(-t.bx/t.ax-v.x0)/(a*v.px),-1/(t.az*h*v.px),(v.y1+t.bz/t.az)/(h*v.px))},rFt:{value:new o.Vector4(1/t.ax,-t.bx/t.ax,1/t.az,-t.bz/t.az)},rMapK:{value:new o.Vector2(1/(p.w*p.cell),-1/(p.h*p.cell))},rGravelMean:{value:r},rSand:{value:new o.Vector3(s(159),s(144),s(127))},rBareL:{value:.2126*s(134)+.7152*s(128)+.0722*s(119)},rEdge:{value:new o.Vector4(w.ragged,w.pothole.cell,w.pothole.p,0)},rHole:{value:new o.Vector4(...w.pothole.r,0,0)}},i=new WeakSet;function f(e){if(!e||i.has(e)||!e.map||!e.isMeshStandardMaterial)return;i.add(e);const d=e.onBeforeCompile,m=e.customProgramCacheKey;e.onBeforeCompile=(c,b)=>{d?.call(e,c,b),Object.assign(c.uniforms,n),c.vertexShader=c.vertexShader.replace("#include <common>",`#include <common>
varying vec3 vRW;
varying vec2 vRMapScale;`).replace("#include <project_vertex>",`#include <project_vertex>
vRW = (modelMatrix * vec4(transformed, 1.0)).xyz;
#ifdef USE_MAP
vRMapScale = vec2(mapTransform[0][0], mapTransform[1][1]);
#endif`),c.fragmentShader=c.fragmentShader.replace("#include <common>",`#include <common>
`+M).replace("#include <map_fragment>",`#include <map_fragment>
`+S)},e.customProgramCacheKey=()=>(m?m.call(e):"")+"|roadlook",e.needsUpdate=!0}return{shade:f,uniforms:n,dispose(){n.rRoads.value.dispose(),n.rTone.value.dispose(),x.dispose()}}}function W(o){let p=7;const l=()=>(p=p*1664525+1013904223>>>0)/4294967296,u=document.createElement("canvas");u.width=u.height=1024;const a=u.getContext("2d",{willReadFrequently:!0});a.fillStyle="#bcae92",a.fillRect(0,0,1024,1024);const h=["#c9b99a","#ad9c7f","#d8ccb3","#9a8b74","#b5ab9c","#8f857a","#c4a983","#e0d5bf","#a39484","#b58e6a"];for(let r=0;r<26e3;r++)a.fillStyle=h[l()*h.length|0],a.globalAlpha=.5,a.fillRect(l()*1024,l()*1024,1.5,1.5);a.globalAlpha=1;const v=(r,s,n,i)=>{for(const f of[-1024,0,1024])for(const e of[-1024,0,1024])r+f>-n&&r+f<1024+n&&s+e>-n&&s+e<1024+n&&i(r+f,s+e)};for(let r=0;r<2600;r++){const s=l()*1024,n=l()*1024,i=2+l()*l()*9,f=l()*Math.PI,e=i*(.6+l()*.4),d=h[l()*h.length|0];v(s,n,i+2,(m,c)=>{a.fillStyle="rgba(40,30,20,0.35)",a.beginPath(),a.ellipse(m+1.2,c+1.5,i,e,f,0,Math.PI*2),a.fill(),a.fillStyle=d,a.beginPath(),a.ellipse(m,c,i,e,f,0,Math.PI*2),a.fill(),a.fillStyle="rgba(255,255,255,0.12)",a.beginPath(),a.ellipse(m-i*.25,c-e*.3,i*.45,e*.4,f,0,Math.PI*2),a.fill()})}const t=a.getImageData(0,0,1024,1024).data;let g=0;for(let r=0;r<t.length;r+=4)g+=((t[r]/255)**2.2+(t[r+1]/255)**2.2+(t[r+2]/255)**2.2)/3;const x=new o.CanvasTexture(u);return x.wrapS=x.wrapT=o.RepeatWrapping,x.colorSpace=o.SRGBColorSpace,x.anisotropy=4,{gravel:x,mean:g/(1024*1024)}}export{U as createRoadLook};
