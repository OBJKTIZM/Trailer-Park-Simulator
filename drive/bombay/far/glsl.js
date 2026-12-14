const u=3e5,l=(2/Math.log2(300001)).toFixed(9);function f(e,n,t="shader"){let r=e;for(const[o,a]of n){if(!r.includes(o))throw new Error(`patch (${t}): anchor not found: ${JSON.stringify(o.slice(0,80))}`);r=r.replace(o,()=>a)}return r}const g=`gl_Position.z = (log2(max(1e-6, 1. + gl_Position.w)) * ${l} - 1.) * gl_Position.w;`,i={farHaze:{value:null},farHazeRing:{value:new Float32Array(48)},farHazeRingOn:{value:0}};function s(e,n,{depth:t=!0}={}){const r=e.onBeforeCompile,o=Object.prototype.hasOwnProperty.call(e,"customProgramCacheKey")?e.customProgramCacheKey:null;return e.fog=!0,e.onBeforeCompile=function(a,c){r.call(this,a,c),a.uniforms.farHaze=i.farHaze,a.uniforms.farHazeRing=i.farHazeRing,a.uniforms.farHazeRingOn=i.farHazeRingOn,a.vertexShader=f(a.vertexShader,[["#include <common>",`#include <common>
varying vec3 vFarW;`],["#include <fog_vertex>",`#include <fog_vertex>
{
  vec4 fw = vec4(transformed, 1.);
#ifdef USE_INSTANCING
  fw = instanceMatrix * fw;
#endif
  vFarW = (modelMatrix * fw).xyz;
}
${t?g:""}`]],`${n} vertex`),a.fragmentShader=f(a.fragmentShader,[["#include <common>",`#include <common>
varying vec3 vFarW;
uniform vec3 farHaze;
uniform vec3 farHazeRing[16];
uniform float farHazeRingOn;`],["#include <fog_fragment>",`
#ifdef USE_FOG
{
  float d = length(vFarW - cameraPosition), H = farHaze.y;
  float y0 = cameraPosition.y - farHaze.z, y1 = vFarW.y - farHaze.z, dy = y1 - y0;
  float m = abs(dy) < 1. ? exp(-y0 / H) : H * (exp(-y0 / H) - exp(-y1 / H)) / dy;
  vec3 hc = fogColor;
  if (farHazeRingOn > .5) {   // the ring: from north (\u2212z) clockwise, 16 steps, between the two nearest
    vec2 v = vFarW.xz - cameraPosition.xz;
    float u = fract(atan(v.x, -v.y) / 6.2831853) * 16.;
    int i0 = int(floor(u)) & 15, i1 = (i0 + 1) & 15;
    hc = mix(farHazeRing[i0], farHazeRing[i1], fract(u));
  }
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hc, 1. - exp(-farHaze.x * d * m));
}
#endif`]],`${n} fragment`)},e.customProgramCacheKey=()=>`far:${n}|${o?o.call(e):""}|${t}`,e}const m=`
float gHash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float gNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(gHash12(i), gHash12(i + vec2(1, 0)), u.x), mix(gHash12(i + vec2(0, 1)), gHash12(i + vec2(1, 1)), u.x), u.y);
}
// fbm with only the octaves bigger than a few pixels (w: p's change per pixel); n: how many at most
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
vec3 gLin(vec3 c) { return pow(c, vec3(2.2)); }
`;export{m as GLSL_NOISE,i as HAZE,g as LOG_DEPTH_GLSL,u as LOG_FAR,s as farMaterial,f as patch};
