const e={n:24,every:.22,life:6,spread:1.6,half:[1.05,3],round:.5,deep:[.9,1.7],minSpeed:.8};function c(t){return{wkT:{value:0},wkVan:{value:new t.Vector4(0,0,0,0)},wkIn:{value:new t.Vector2(0,0)},wkTrail:{value:Array.from({length:e.n},()=>new t.Vector4(0,0,-99,0))},wkBoil:{value:new t.Vector4(0,0,0,4)}}}let o=null;function u(t){return o||=c(t)}let s=0,l=0,k=0;function p(t,{centre:f,bow:w,yaw:d,speed:a,depth:i,boil:n=null}){if(!o)return;o.wkT.value+=t;const r=o.wkT.value;if(o.wkVan.value.set(f[0],f[1],d,a),o.wkIn.value.x=i,s+=t,i>.03&&a>e.minSpeed&&s>=e.every){s=0;const v=Math.min(1,a/6)*Math.min(1,i/.35);o.wkTrail.value[l].set(w[0],w[1],r,v),l=(l+1)%e.n,k=r+e.life}o.wkIn.value.y=r<k?1:0,n?o.wkBoil.value.set(n[0],n[1],n[2],n[3]??4):o.wkBoil.value.z=0}const x=`
uniform float wkT;
uniform vec4 wkVan;
uniform vec2 wkIn;
uniform vec4 wkTrail[${e.n}];
uniform vec4 wkBoil;
float wkHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wkNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wkHash(i), wkHash(i + vec2(1, 0)), f.x), mix(wkHash(i + vec2(0, 1)), wkHash(i + vec2(1, 1)), f.x), f.y); }
// the van's marks at p (world x, z): foam (0..) added to f, the surface's slope added to g
void wkWake(vec2 p, inout float f, inout vec2 g) {
  vec2 d = p - wkVan.xy;
  if (dot(d, d) > 40000.0) return;   // 200 m: nothing of the van's reaches past
  float spd = wkVan.w;
  if (wkIn.x > 0.02) {
    float sn = sin(wkVan.z), cs = cos(wkVan.z);
    vec2 l = vec2(dot(d, vec2(cs, -sn)), dot(d, vec2(-sn, -cs)));   // right, forward
    // a rounded outline (a square-cornered one read as a pale box once the van sat deep in the sea)
    vec2 q = abs(l) - vec2(${e.half[0].toFixed(2)} - ${e.round.toFixed(2)}, ${e.half[1].toFixed(2)} - ${e.round.toFixed(2)});
    float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - ${e.round.toFixed(2)};
    float br = wkNoise(p * 3.1 + vec2(wkT * 0.7, -wkT * 0.5)) * 0.6 + wkNoise(p * 7.3 - wkT * 1.1) * 0.4;
    // the waterline's foam: a thin broken band round the outline, gone as the van goes under (a flooded van is nearly all
    // under: foam over its whole footprint was the pale box)
    float k = min(1.0, wkIn.x / 0.2) * (1.0 - smoothstep(${e.deep[0].toFixed(2)}, ${e.deep[1].toFixed(2)}, wkIn.x));
    f += (1.0 - smoothstep(-0.05, 0.3 + 0.06 * spd, sd)) * smoothstep(-0.3, -0.1, sd) * smoothstep(0.25, 0.8, br + 0.1) * 0.7 * k;   // broken, never a solid band
    // the bow wave: a crest ahead of the nose and round its corners, standing off further the faster it goes
    float x = (sd - 0.2 - 0.07 * spd) / (0.25 + 0.02 * spd);
    float bow = exp(-x * x) * smoothstep(0.5, 3.0, l.y) * min(1.0, spd / 4.0) * k;
    f += bow * smoothstep(0.25, 0.55, br);
    g += normalize(d + 1e-4) * (-2.0 * x) * bow * 0.12;
  }
  if (wkIn.y > 0.5) for (int i = 0; i < ${e.n}; i++) {
    vec4 t = wkTrail[i];
    float age = wkT - t.z;
    if (t.w <= 0.0 || age < 0.0 || age > ${e.life.toFixed(1)}) continue;
    vec2 e = p - t.xy; float r = length(e);
    float R = 0.6 + age * ${e.spread.toFixed(2)}, wd = 0.3 + age * 0.12;
    float x = (r - R) / wd, ring = exp(-x * x) * t.w * (1.0 - age / ${e.life.toFixed(1)});
    f += ring * 0.4 * (1.0 - smoothstep(0.4, 3.0, age)) * smoothstep(0.35, 0.7, wkNoise(p * 2.2 + t.xy) + 0.15);
    g += (e / max(r, 0.01)) * (-2.0 * x) * ring * 0.07;
  }
  if (wkBoil.z > 0.0) {   // a sinking van: bubbles breaking over it, rings running out
    vec2 e = p - wkBoil.xy; float r = length(e), inR = 1.0 - smoothstep(wkBoil.w * 0.35, wkBoil.w, r);
    if (inR > 0.0) {
      float b = smoothstep(0.6, 0.85, wkNoise(p * 2.4 + vec2(wkT * 1.9, -wkT * 1.4)) * 0.7 + wkNoise(p * 6.0 - wkT * 3.0) * 0.3);
      f += b * inR * wkBoil.z * 1.4;
      g += (e / max(r, 0.01)) * cos(r * 6.0 - wkT * 8.0) * 0.08 * inR * wkBoil.z;
    }
  }
}`;export{e as WAKE,x as WAKE_GLSL,c as makeWakeUniforms,p as wakeTick,u as wakeUniforms};
