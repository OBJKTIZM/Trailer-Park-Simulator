const m={amount:1,green:{from:[55,85],to:[150,175],sat:.45,hue:-12},sky:{from:[175,195],to:[235,255],toward:184,pull:.65,sat:.9,bright:[.6,.85]},purple:{from:[240,260],to:[315,335],sat:.55},warm:{to:[40,65],sat:.12},shadows:[-.012,.01,.022],lights:[.03,.014,-.026],lift:[.045,.042,.04],keep:.955},o=s=>Number.isInteger(s)?s.toFixed(1):String(s),a=s=>`vec3(${s.map(o).join(", ")})`;function h(s,e=m){const c=s.ShaderChunk;if(!(e.amount>0)||c.colorspace_fragment.includes("bbGrade"))return;const r=o(e.amount),t=p=>o(p/360);c.tonemapping_pars_fragment+=`
vec3 bbHsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float dd = q.x - min(q.w, q.y), e = 1.0e-10;
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * dd + e)), dd / (q.x + e), q.x);
}
vec3 bbRgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}
// the Bombay look (game/grade.js)
vec3 bbGrade(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  vec3 h = bbHsv(c);
  float g = smoothstep(${t(e.green.from[0])}, ${t(e.green.from[1])}, h.x) * (1.0 - smoothstep(${t(e.green.to[0])}, ${t(e.green.to[1])}, h.x));
  float b = smoothstep(${t(e.sky.from[0])}, ${t(e.sky.from[1])}, h.x) * (1.0 - smoothstep(${t(e.sky.to[0])}, ${t(e.sky.to[1])}, h.x)) * smoothstep(${o(e.sky.bright[0])}, ${o(e.sky.bright[1])}, h.z);
  float pu = smoothstep(${t(e.purple.from[0])}, ${t(e.purple.from[1])}, h.x) * (1.0 - smoothstep(${t(e.purple.to[0])}, ${t(e.purple.to[1])}, h.x));
  float w = max(1.0 - smoothstep(${t(e.warm.to[0])}, ${t(e.warm.to[1])}, h.x), smoothstep(${t(330)}, ${t(350)}, h.x));
  h.y *= (1.0 - ${o(e.green.sat)} * g * ${r}) * (1.0 - ${o(e.purple.sat)} * pu * ${r}) * (1.0 + ${o(e.sky.sat)} * b * ${r}) * (1.0 + ${o(e.warm.sat)} * w * ${r});
  h.x += ${t(e.green.hue)} * g * ${r};
  h.x = mix(h.x, ${t(e.sky.toward)}, ${o(e.sky.pull)} * b * ${r});
  c = bbRgb(vec3(fract(h.x), clamp(h.y, 0.0, 1.0), h.z));
  float L = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c += ${r} * ((1.0 - smoothstep(0.0, 0.5, L)) * ${a(e.shadows)} + smoothstep(0.5, 1.0, L) * ${a(e.lights)});
  return mix(c, ${a(e.lift)} + ${o(e.keep)} * c, ${r});
}
`,c.colorspace_fragment+=`
#ifdef TONE_MAPPING
  gl_FragColor.rgb = bbGrade(gl_FragColor.rgb);
#endif`}export{m as GRADE,h as applyGrade};
