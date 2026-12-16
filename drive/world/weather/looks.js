const c=3600,v=36,f=2600,u=`
float wHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), u.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), u.x), u.y);
}
float wFbm(vec2 p) { return .5 * wNoise(p) + .3 * wNoise(p * 2.03 + 7.1) + .2 * wNoise(p * 4.1 + 3.7); }
`;function h(e){const n={uCol:{value:new e.Color},uVeil:{value:0},uPow:{value:3},uStorm:{value:0},uWall:{value:0},uWallDir:{value:new e.Vector2(0,-1)},uWallCol:{value:new e.Color},uWallTop:{value:new e.Color},uTime:{value:0}},a=new e.ShaderMaterial({uniforms:n,side:e.BackSide,transparent:!0,depthWrite:!1,depthTest:!0,fog:!1,toneMapped:!1,vertexShader:`
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,fragmentShader:`
      uniform vec3 uCol, uWallCol, uWallTop; uniform float uVeil, uPow, uWall, uTime, uStorm; uniform vec2 uWallDir;
      varying vec3 vDir;
      ${u}
      void main() {
        vec3 d = normalize(vDir);
        float el = asin(clamp(d.y, -1., 1.));
        // the dust in the sky: thickest at the horizon (and below it, over the far flats), thinner overhead
        // (only over the horizon: under it the ground and the far land have their own haze, which the veil would double;
        // inside a storm all of it, the dome then drawn as near as the haze's reach)
        float over = mix(smoothstep(-.02, .01, d.y), 1., uStorm);
        float a = uVeil * pow(1. - max(d.y, 0.), uPow) * over;
        float w = 0.;
        vec3 wc = uWallCol;
        if (uWall > .001) {
          vec2 h = normalize(d.xz + vec2(1e-5));
          float c = dot(h, uWallDir);                        // 1 toward the storm
          float edge = mix(.86, -1.2, uWall * uWall);        // its half-width: ~30\xB0 far off, all round once here
          float lobe = smoothstep(edge, edge + .3, c);
          float az = atan(h.x, -h.y);
          // the top: low and flat far off, climbing as it nears; billows along it that roll slowly
          float n = wFbm(vec2(az * 7. + uTime * .015, uTime * .02));
          float top = mix(.012, .5, uWall * uWall) * (.55 + .9 * n) * (.25 + .75 * lobe);
          w = lobe * (1. - smoothstep(top * .8, top, el)) * smoothstep(0., .08, uWall) * mix(smoothstep(-.035, -.005, d.y), 1., uStorm);
          // inside: darker at the foot, lit tan toward the billowed top, a little texture
          float k = clamp(el / max(top, 1e-3), 0., 1.);
          float t = wFbm(vec2(az * 30., el * 30. + uTime * .05));
          wc = mix(uWallCol, uWallTop, k * k) * (.88 + .24 * t);
        }
        float A = 1. - (1. - a) * (1. - w);
        vec3 col = A > 1e-4 ? (uCol * a * (1. - w) + wc * w) / A : uCol;
        gl_FragColor = vec4(col, A);
      }`}),t=new e.Mesh(new e.SphereGeometry(2600,48,20),a);return t.name="weather veil",t.frustumCulled=!1,t.renderOrder=-10,t.matrixAutoUpdate=!1,t.onBeforeRender=(s,l,r)=>{t.position.copy(r.position),t.updateMatrix(),t.updateMatrixWorld()},t.visible=!1,{mesh:t,uniforms:n,dispose:()=>{t.geometry.dispose(),a.dispose()}}}function p(e,{seed:n=1}={}){const a=new e.InstancedBufferGeometry;a.setAttribute("position",new e.Float32BufferAttribute([0,-1,0,1,-1,0,1,1,0,0,1,0],3)),a.setIndex([0,1,2,0,2,3]);let t=n>>>0;const s=()=>{t=t+1831565813>>>0;let o=t;return o=Math.imul(o^o>>>15,o|1),o^=o+Math.imul(o^o>>>7,o|61),((o^o>>>14)>>>0)/4294967296},l=new Float32Array(3600*4);for(let o=0;o<l.length;o++)l[o]=s();a.setAttribute("seed",new e.InstancedBufferAttribute(l,4)),a.instanceCount=0;const r={uCam:{value:new e.Vector3},uGround:{value:0},uWind:{value:new e.Vector3},uOff:{value:new e.Vector3},uTime:{value:0},uBox:{value:36},uCol:{value:new e.Color},uAlpha:{value:1},uPuff:{value:0},uAspect:{value:1},uPx:{value:1/800}},d=new e.ShaderMaterial({uniforms:r,transparent:!0,depthWrite:!1,fog:!1,toneMapped:!1,vertexShader:`
      attribute vec4 seed;
      uniform vec3 uCam, uWind, uOff; uniform float uGround, uTime, uBox, uAspect, uPx, uPuff;
      varying vec2 vQ; varying float vA, vKind, vL;
      void main() {
        float kind = seed.w < .06 ? 3. : seed.w < .26 ? 2. : seed.w < .5 ? 1. : 0.;
        float sp = .7 + .6 * fract(seed.w * 17.31);
        vec4 K = kind > 2.5 ? vec4(3., 14., 5., .7) : kind > 1.5 ? vec4(1., 1.6, .6, 1.) : kind > .5 ? vec4(1., 10., 4., .8) : vec4(.6, 2.4, 1., 1.2);
        float B = uBox * K.x, H = K.y;
        float vk = sp * K.w;
        vec3 v = uWind * vk, drift = uOff * vk;   // uOff: the wind integrated (index.js), so a change of wind never jumps
        float ph = seed.x * 40. + seed.z * 23.;
        drift += vec3(sin(uTime * .9 + ph), sin(uTime * 1.3 + ph * 1.7) * .6, cos(uTime * .7 + ph)) * (kind > .5 && kind < 1.5 ? .5 + .04 * length(uWind) : .15);
        // the box round the camera, its middle K.z over the ground under it (the grains and wisps low by the ground)
        vec3 box = vec3(B, H, B), o = vec3(uCam.x, uGround + K.z, uCam.z);
        vec3 p = mod(seed.xyz * box + drift - o + box * .5, box) - box * .5 + o;
        vec3 rel = p - uCam;
        float dh = length(rel.xz), dc = length(rel);
        float fade = smoothstep(B * .5, B * .3, dh) * smoothstep(H * .5, H * .25, abs(p.y - o.y))
          * smoothstep(kind > 2.5 ? 2. : .4, kind > 2.5 ? 7. : 1.6, dc);
        vec4 c0 = projectionMatrix * viewMatrix * vec4(p, 1.);
        vKind = kind; vQ = position.xy;
        // lighter than the haze behind (the sand catches the light), the puffs some lighter, some darker
        vL = kind > 2.5 ? .85 + .35 * seed.x : kind > 1.5 ? 1.08 + .12 * seed.y : 1.15 + .2 * seed.y;
        if (c0.w < .2 || fade < .002) { gl_Position = vec4(2., 2., 2., 1.); vA = 0.; return; }
        // its size (half-width, m) and on screen (never under ~1 px: thinner ones fade instead)
        float size = kind > 2.5 ? 2.5 + 5. * seed.y : kind > 1.5 ? .1 + .2 * seed.z : kind > .5 ? .012 + .025 * seed.z : .006 + .008 * seed.z;
        float wn = size * projectionMatrix[1][1] / c0.w, wMin = 1.2 * uPx;
        float thin = min(1., wn / wMin); wn = max(wn, wMin);
        vec2 s0 = c0.xy / c0.w, q = position.xy;
        vec4 cl;
        if (kind < .5 || (kind > 1.5 && kind < 2.5)) {
          // a smear: its two ends some travel apart (a grain a fifteenth of a second, as the eye smears it; a wisp more)
          vec4 c1 = projectionMatrix * viewMatrix * vec4(p - v * (kind > 1.5 ? .1 + .12 * seed.y : .06), 1.);
          c1.w = max(c1.w, .2);
          vec2 s1 = c1.xy / c1.w, dir = (s1 - s0) * vec2(uAspect, 1.);
          float L = length(dir);
          dir = L > 1e-6 ? dir / L : vec2(1., 0.);
          vec2 perp = vec2(-dir.y, dir.x) / vec2(uAspect, 1.);
          vec2 s = mix(s0, s1, q.x) + perp * wn * q.y;
          float w = mix(c0.w, c1.w, q.x), z = mix(c0.z / c0.w, c1.z / c1.w, q.x);
          cl = vec4(s * w, z * w, w);
          if (kind < .5) thin *= min(1., wn / max(L, wn) * 8.);   // long thin grains: less of each pixel
        } else {
          vec2 s = s0 + vec2((q.x * 2. - 1.) / uAspect, q.y) * wn;
          cl = vec4(s * c0.w, c0.z, c0.w);
        }
        gl_Position = cl;
        vA = fade * thin * (kind > 2.5 ? .22 * uPuff * (.5 + seed.z) : kind > 1.5 ? .2 + .14 * seed.x : kind > .5 ? .55 : .8);
      }`,fragmentShader:`
      uniform vec3 uCol; uniform float uAlpha;
      varying vec2 vQ; varying float vA, vKind, vL;
      void main() {
        float a;
        if (vKind < .5) a = sin(3.14159 * vQ.x) * exp(-vQ.y * vQ.y * 3.);
        else if (vKind > 1.5 && vKind < 2.5) a = pow(sin(3.14159 * vQ.x), 1.5) * exp(-vQ.y * vQ.y * 2.2);
        else { vec2 r = vec2(vQ.x * 2. - 1., vQ.y); float d = dot(r, r); a = vKind > 2.5 ? pow(max(0., 1. - d), 2.) : max(0., 1. - d); }
        a *= vA * uAlpha;
        if (a < .003) discard;
        gl_FragColor = vec4(min(uCol * vL, vec3(1.)), a);
      }`}),i=new e.Mesh(a,d);return i.name="weather dust",i.frustumCulled=!1,i.renderOrder=5,i.visible=!1,{mesh:i,uniforms:r,geometry:a,dispose:()=>{a.dispose(),d.dispose()}}}export{v as DUST_BOX,c as DUST_MAX,f as VEIL_R,p as createDust,h as createVeil};
