const m={A:"steampulse",B:"forks",C:"rimplain"};function v({n:t,inner:c}){const e=`
uniform vec4 wcSpot[${t}];
uniform float wcT, wcF;
float wcHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float wcNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wcHash(i), wcHash(i + vec2(1, 0)), f.x), mix(wcHash(i + vec2(0, 1)), wcHash(i + vec2(1, 1)), f.x), f.y); }
// noise repeating every per in x (round a spot: x is the angle)
float wcNoiseP(vec2 p, float per) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = mod(i.x, per), b = mod(i.x + 1.0, per);
  return mix(mix(wcHash(vec2(a, i.y)), wcHash(vec2(b, i.y)), f.x), mix(wcHash(vec2(a, i.y + 1.0)), wcHash(vec2(b, i.y + 1.0)), f.x), f.y); }
float wcCharge(vec2 w) {
  float c = 0.0;
  for (int i = 0; i < ${t}; i++) {
    vec4 s = wcSpot[i];
    if (s.w <= 0.0) continue;
    c = max(c, s.w * (1.0 - smoothstep(${c.toFixed(2)} * s.z, s.z, length(w - s.xy))));
  }
  return c;
}
// the spot that charges w most (x, z, r, k)
vec4 wcSpotAt(vec2 w) {
  vec4 b = vec4(0.0, 0.0, 1.0, 0.0); float bc = -1.0;
  for (int i = 0; i < ${t}; i++) {
    vec4 s = wcSpot[i];
    if (s.w <= 0.0) continue;
    float c = s.w * (1.0 - smoothstep(${c.toFixed(2)} * s.z, s.z, length(w - s.xy)));
    if (c > bc) { bc = c; b = s; }
  }
  return b;
}
vec3 wcL = vec3(0.0);
float wcP = 0.0;   // a look's own extra for its glow
vec4 wcQ = vec4(0.0);   // more of it (the combined looks)
`,o=`
uniform vec4 wcSpot[${t}];
uniform float wcT;
float wcHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float wcNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wcHash(i), wcHash(i + vec2(1, 0)), f.x), mix(wcHash(i + vec2(0, 1)), wcHash(i + vec2(1, 1)), f.x), f.y); }
float wcCharge(vec2 w) {
  float c = 0.0;
  for (int i = 0; i < ${t}; i++) {
    vec4 s = wcSpot[i];
    if (s.w <= 0.0) continue;
    c = max(c, s.w * (1.0 - smoothstep(${c.toFixed(2)} * s.z, s.z, length(w - s.xy))));
  }
  return c;
}
// the filaments where water is (0..1): x the bright core, y a darker band round it (less reflection: on water blown out to
// white by the sky the core reads by contrast), z the charge here. Each shader works it out once (wcL) and uses it three
// times: the colour and the reflection dimmed by y, the emissive light (wcGlow) from x.
vec3 wcL = vec3(0.0);
vec3 wcLines(vec2 w, float water) {
  if (wcT <= 0.0) return vec3(0.0);   // (uniform: nothing charged, nothing more; no other early out, for fwidth)
  float c = wcCharge(w) * water;
  float T = wcT, fr = floor(T * 20.0);
  // filaments: where a drifting noise crosses its middle, thin lines a few metres long; a new jump at 20 Hz; lit only in
  // patches that wander (so it crackles here and there, not an even net), more and brighter nearer the wire
  vec2 j = vec2(wcHash(vec2(fr, 1.3)), wcHash(vec2(fr, 7.9))) * 9.0;
  float a = abs(wcNoise(w * 0.42 + j) - 0.5), b = abs(wcNoise(w * 0.9 - j.yx * 1.3) - 0.5);
  // the lines' width in the noise's own units: a pixel or two at any distance (fwidth), never under 4 mm of noise
  float fa = max(0.004, fwidth(a) * 1.3), fb = max(0.004, fwidth(b) * 1.3);
  float core = max(1.0 - smoothstep(0.0, fa, a), 0.5 * (1.0 - smoothstep(0.0, fb, b)));
  float band = max(1.0 - smoothstep(fa, fa * 5.0 + 0.02, a), 0.5 * (1.0 - smoothstep(fb, fb * 5.0 + 0.02, b)));
  float wcPat = smoothstep(0.72 - 0.17 * c, 0.9 - 0.1 * c, wcNoise(w * 0.22 - j * 0.4));
  float flick = 0.4 + 0.6 * step(0.3, wcHash(vec2(fr, 3.7)));   // in fits
  float k = wcPat * smoothstep(0.0, 0.5, c);
  return vec3(core * k * flick, band * k, c);
}
vec3 wcGlow() {
  float flick = 0.7 + 0.3 * step(0.3, wcHash(vec2(floor(wcT * 20.0), 3.7)));
  return vec3(0.45, 0.7, 1.7) * (wcL.x * 4.0 + 0.1 * wcL.z * wcL.z * flick);
}
`,s=h=>`
// steam & rings: rings rippling out from points round the contact, bubbles boiling there, a hot glow (g); out past 3.2 m nothing
vec2 wcSteam(vec2 w, vec4 s, float c, float r, float px, out float g) {
  float k = smoothstep(0.0, 0.5, c) * s.w;
  g = exp(-r * 2.2) * s.w * (0.75 + 0.25 * step(0.3, wcHash(vec2(floor(wcT * 20.0), 3.7))));
  if (r > 3.2) return vec2(0.0);
  float rings = 0.0;
  for (int i = 0; i < 6; i++) {
    float fi = float(i), tt = wcT / 0.7 + fi / 6.0, cyc = floor(tt), age = fract(tt);
    vec2 o = (vec2(wcHash(vec2(cyc, fi)), wcHash(vec2(fi, cyc + 3.1))) - 0.5) * 2.4;
    float dd = length(w - s.xy - o) - age * 1.3;
    rings += (1.0 - smoothstep(0.0, 0.025 + px, abs(dd))) * (1.0 - age) * (1.0 - age);
  }
  vec2 bc = floor(w / 0.14); float bt = floor(wcT * 9.0 + wcHash(bc) * 9.0);
  vec2 bp = (bc + 0.5 + (vec2(wcHash(bc + 1.7 + bt), wcHash(bc + 4.1 + bt)) - 0.5) * 0.6) * 0.14;
  float bub = (1.0 - smoothstep(0.012, 0.03 + px * 0.5, length(w - bp))) * step(0.8, wcHash(bc + bt * 0.37)) * (1.0 - smoothstep(0.3, 1.5, r));
  rings = min(rings, 1.0);
  return ${h?"vec2((rings * 0.7 + bub) * k, rings * 0.5 * k)":"vec2(bub * k, rings * 0.22 * k)"};
}`,w=s(!0),i=s(!1),r=`
// the whole pool's pulse: a ring racing out on each shot (x), the band dimming the water as it flashes; g a slow mottle
vec2 wcPulse(vec2 w, vec4 s, float c, float r, float px, out float g) {
  float ring = (1.0 - smoothstep(0.0, 0.4 + px, abs(r - s.z * 0.95 * (1.0 - wcF)))) * wcF * smoothstep(0.0, 0.1, c);
  g = (0.55 + 0.45 * wcNoise(w * 0.35 + vec2(wcT * 0.3, -wcT * 0.2))) * (0.75 + 0.25 * step(0.4, wcHash(vec2(floor(wcT * 14.0), 1.9))));
  return vec2(ring, (0.35 * wcF + 0.15) * smoothstep(0.0, 0.3, c));
}`,f="vec3(0.8, 0.9, 1.12)",n="vec3(0.5, 0.75, 1.7) * (wcQ.x * 2.5 + wcQ.z * 2.2)",l="vec3(0.5, 0.75, 1.7) * (wcL.z * wcL.z * (0.09 * wcQ.w + 2.6 * wcF * wcF) + wcQ.y * 3.0)",a=`
  if (wcT <= 0.0) return vec3(0.0);
  float px = length(fwidth(w));
  float c = wcCharge(w) * water;
  wcQ = vec4(0.0);
  if (c <= 0.0) return vec3(0.0);
  vec4 s = wcSpotAt(w);
  float r = length(w - s.xy), g1 = 0.0, g2 = 0.0;`;return[{id:"now",name:"Today",note:"P5's: thin filaments jumping at 20 Hz in wandering patches, a dark band round them",glsl:o},{id:"sheet",name:"Filament sheet",note:"the references' look (research/next/zap-style-refs.md): a dense wavy web over all the charged water, shivering 12\xD7/s, brighter toward the wire",glsl:e+`
vec3 wcLines(vec2 w, float water) {
  if (wcT <= 0.0) return vec3(0.0);
  vec4 s = wcSpotAt(w);
  float c = wcCharge(w) * water;
  float T = wcT, fr = floor(T * 12.0);
  vec2 q = w * 0.55 + vec2(T * 0.15, -T * 0.11) + vec2(wcHash(vec2(fr, 1.3)), wcHash(vec2(fr, 7.9))) * 0.35;
  q += vec2(wcNoise(q * 0.8 + 3.1), wcNoise(q * 0.8 - 5.7)) * 1.2;   // warped: wavy, rounded lines like caustics
  q += (vec2(wcNoise(q * 4.0 + fr * 0.71), wcNoise(q * 4.0 - fr * 0.53)) - 0.5) * 0.14;   // crinkled finer, re-crinkled each jump
  float a = abs(wcNoise(q) - 0.5), b = abs(wcNoise(q * 2.3 + 9.0) - 0.5);
  float fa = max(0.006, fwidth(a) * 2.0), fb = max(0.005, fwidth(b) * 1.5);
  float core = max(1.0 - smoothstep(0.0, fa, a), 0.6 * (1.0 - smoothstep(0.0, fb, b)));
  float band = max(1.0 - smoothstep(fa, fa * 4.0 + 0.03, a), 0.5 * (1.0 - smoothstep(fb, fb * 4.0 + 0.03, b)));
  float k = smoothstep(0.0, 0.3, c), hot = exp(-length(w - s.xy) * 0.35);
  wcP = k;
  return vec3(core * k * (0.45 + 0.55 * hot), band * k * 0.7, c);
}
vec3 wcGlow() { return vec3(0.45, 0.7, 1.7) * (wcL.x * 3.5 + 0.12 * wcP * wcL.z); }
`},{id:"web",name:"Caustic web",note:"a bright net of cells radiating from the wire, pulses racing out along it",glsl:e+`
vec3 wcLines(vec2 w, float water) {
  if (wcT <= 0.0) return vec3(0.0);
  vec4 s = wcSpotAt(w);
  float c = wcCharge(w) * water;
  vec2 d = w - s.xy; float r = length(d) + 1e-4;
  float N = 14.0;
  vec2 q = vec2((atan(d.y, d.x) / 6.2832 + 0.5) * N, log(1.0 + r * 1.2) * 4.5 - wcT * 0.5);
  vec2 i = floor(q), f = fract(q); float F1 = 8.0, F2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), id = i + g; id.x = mod(id.x, N);
    vec2 o = 0.5 + 0.4 * sin(wcT * 3.0 + 6.2832 * vec2(wcHash(id), wcHash(id + 17.3)));
    float dd = length(g + o - f);
    if (dd < F1) { F2 = F1; F1 = dd; } else if (dd < F2) F2 = dd;
  }
  float e = F2 - F1, fw = max(0.002, fwidth(e));
  float core = 1.0 - smoothstep(0.0, fw * 1.8, e), band = 1.0 - smoothstep(fw, fw * 6.0 + 0.07, e);
  float puls = pow(0.5 + 0.5 * sin(r * 1.3 - wcT * 16.0), 4.0);
  float k = smoothstep(0.0, 0.45, c);
  wcP = puls * k;
  return vec3(core * k * (0.25 + 0.75 * puls), band * k * 0.8, c);
}
vec3 wcGlow() { return vec3(0.45, 0.7, 1.7) * (wcL.x * 4.0 + 0.3 * wcP * wcL.z + 0.05 * wcL.z); }
`},{id:"branch",name:"Branching arcs",note:"Lichtenberg-like: forking arcs race out from the wire 5\xD7/s and fade",glsl:e+`
vec3 wcLines(vec2 w, float water) {
  if (wcT <= 0.0) return vec3(0.0);
  vec4 s = wcSpotAt(w);
  float c = wcCharge(w) * water;
  vec2 d = w - s.xy; float r = length(d) + 1e-4, a = atan(d.y, d.x) / 6.2832 + 0.5, lr = log(1.0 + r);
  float st = floor(wcT * 5.0), ph = fract(wcT * 5.0), sd = wcHash(vec2(st, 2.7)) * 50.0;
  float R = s.z * mix(0.35, 0.7, wcHash(vec2(st, 9.1)));
  float reach = R * smoothstep(0.0, 0.3, ph), fade = 1.0 - smoothstep(0.3, 1.0, ph);
  float v1 = abs(wcNoiseP(vec2(a * 9.0, lr * 2.2 + sd), 9.0) - 0.5);
  float v2 = abs(wcNoiseP(vec2(a * 23.0 + 3.0, lr * 5.0 + sd * 1.3), 23.0) - 0.5);
  float v3 = abs(wcNoiseP(vec2(a * 51.0 + 7.0, lr * 9.0 + sd * 0.7), 51.0) - 0.5);
  float th = mix(2.6, 1.2, clamp(r / max(R, 1.0), 0.0, 1.0));   // thicker near the wire
  float f1 = max(0.003, fwidth(v1) * th), f2 = max(0.003, fwidth(v2) * th * 0.8), f3 = max(0.003, fwidth(v3) * th * 0.6);
  float n1 = 1.0 - smoothstep(0.0, 0.11, v1), n2 = 1.0 - smoothstep(0.0, 0.07, v2);   // offshoots only near a trunk
  float core = max(1.0 - smoothstep(0.0, f1, v1), max(0.75 * (1.0 - smoothstep(0.0, f2, v2)) * n1, 0.5 * (1.0 - smoothstep(0.0, f3, v3)) * n2 * n1));
  float band = max(1.0 - smoothstep(f1, f1 * 5.0 + 0.02, v1), 0.6 * (1.0 - smoothstep(f2, f2 * 5.0 + 0.02, v2)) * n1);
  float m = (1.0 - smoothstep(reach * 0.8, reach, r)) * (1.0 - 0.6 * clamp(r / max(R, 1.0), 0.0, 1.0));
  float k = smoothstep(0.0, 0.35, c) * m * fade;
  return vec3(core * k, band * k, c);
}
vec3 wcGlow() { return vec3(0.45, 0.7, 1.7) * (wcL.x * 4.5 + 0.06 * wcL.z); }
`},{id:"pulse",name:"Whole-pool pulse",note:"the charged water flashes blue-white on each recloser shot, a ring racing out; dim glow between",glsl:e+r+`
vec3 wcLines(vec2 w, float water) {${a}
  vec2 b = wcPulse(w, s, c, r, px, g2);
  wcQ = vec4(0.0, b.x, 0.0, g2);
  return vec3(b.x, b.y, c);
}
vec3 wcGlow() { return ${l}; }
`},{id:"steam",name:"Steam & rings",note:"the water boils at the wire: bubbles, small rings rippling out, steam rising (+1 draw)",glsl:e+w+`
vec3 wcLines(vec2 w, float water) {${a}
  vec2 a = wcSteam(w, s, c, r, px, g1);
  wcQ = vec4(a.x, 0.0, g1, 0.0);
  return vec3(a.x, a.y, c);
}
vec3 wcGlow() { return ${n}; }
`,extra:"steam"},{id:"steampulse",name:"Steam + pulse",note:"the owner's pick: steam, bubbles and plain ripples at the wire (no glowing rings), the whole pool pulsing on each shot, a paler blue (+1 draw: the steam)",glsl:e+i+r+`
vec3 wcLines(vec2 w, float water) {${a}
  vec2 a = wcSteam(w, s, c, r, px, g1), b = wcPulse(w, s, c, r, px, g2);
  wcQ = vec4(a.x, 0.0, g1, g2);   // (the pulse's ring racing out left out: the owner's "blue rings")
  return vec3(a.x, b.y + a.y, c);
}
vec3 wcGlow() { return ${f} * (wcQ.x * 1.1 + wcQ.z * 1.0 + wcL.z * wcL.z * (0.06 * wcQ.w + 1.6 * wcF * wcF)); }
`,extra:"steam"},{id:"toon",name:"Cartoon",note:"bold zigzag bolts on the surface with a dark outline, a hot disc at the wire, snapping at 10 Hz",glsl:e+`
vec3 wcLines(vec2 w, float water) {
  if (wcT <= 0.0) return vec3(0.0);
  vec4 s = wcSpotAt(w);
  float c = wcCharge(w) * water;
  vec2 d = w - s.xy; float r = length(d), fr = floor(wcT * 10.0), core = 0.0, band = 0.0;
  for (int i = 0; i < 7; i++) {
    float fi = float(i), ang = 6.2832 * (fi + 0.6 * wcHash(vec2(fr, fi))) / 7.0;
    vec2 dir = vec2(cos(ang), sin(ang)), pp = vec2(-dir.y, dir.x);
    float L = s.z * mix(0.22, 0.5, wcHash(vec2(fi, fr + 5.0)));
    float al = dot(d, dir), ac = dot(d, pp);
    float tri = abs(fract(al / 1.1 + wcHash(vec2(fi, fr))) - 0.5) * 4.0 - 1.0;
    float off = ac - 0.35 * tri * smoothstep(0.0, 0.6, al);
    float wd = 0.16 * (1.0 - clamp(al / L, 0.0, 1.0)) + 0.015, fw = max(0.004, fwidth(off));
    float inside = step(0.0, al) * step(al, L);
    core = max(core, inside * (1.0 - smoothstep(wd, wd + fw, abs(off))));
    band = max(band, inside * (1.0 - smoothstep(wd + 0.07, wd + 0.07 + fw, abs(off))));
  }
  float fwr = max(0.004, fwidth(r));
  core = max(core, 1.0 - smoothstep(0.45, 0.45 + fwr, r)); band = max(band, 1.0 - smoothstep(0.55, 0.55 + fwr, r));
  float k = step(0.25, c) * step(0.15, wcHash(vec2(fr, 8.8)));
  return vec3(core * k, band * k * 1.8, c);
}
vec3 wcGlow() { return vec3(0.55, 0.95, 1.8) * (wcL.x * 3.0 + 0.04 * wcL.z); }
`}]}function d(t,c){const e=v(c);return(e.find(o=>o.id===t)||e[0]).glsl}export{m as ZAP_GAME,d as waterGlsl,v as waterLooks};
