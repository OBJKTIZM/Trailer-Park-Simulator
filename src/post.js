import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { TexturePass } from 'three/addons/postprocessing/TexturePass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// What happens to a frame after the scene is drawn:
//   1. contact shadows - ambient occlusion, worked out from the depth of the frame
//      itself, so things sit in the sand and against each other instead of on top
//   2. bloom           - the lamp, the sun and hard glints spill a little light
//   3. focus           - what is far in front of or behind the subject softens, and
//                        the far distance shimmers in the heat
//   4. output          - tone mapping and conversion for the screen
//   5. grade           - contrast, warm lights over cool shadows, vignette, grain

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FocusShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    cameraNear: { value: 0.1 },
    cameraFar: { value: 200 },
    focus: { value: 6 }, // distance to the subject (m)
    sharp: { value: 0.4 }, // fraction of that distance, either side, that stays crisp
    maxBlur: { value: 0.005 }, // radius of the softest blur, as a fraction of the frame width
    aspect: { value: 1 },
    time: { value: 0 },
    shimmer: { value: 0 },
  },
  vertexShader: VERTEX,
  fragmentShader: /* glsl */ `
    #include <packing>
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform float cameraNear;
    uniform float cameraFar;
    uniform float focus;
    uniform float sharp;
    uniform float maxBlur;
    uniform float aspect;
    uniform float time;
    uniform float shimmer;
    varying vec2 vUv;

    // Distance in front of the camera, in metres.
    float distanceAt(vec2 uv) {
      return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, cameraNear, cameraFar);
    }
    // How out of focus something at that distance is, 0..1.
    float softness(float dist) {
      if (dist > cameraFar * 0.8) return 0.0; // the sky itself stays crisp, so stars stay points
      return clamp((abs(min(dist, 60.0) - focus) / focus - sharp) * 0.9, 0.0, 1.0);
    }

    void main() {
      vec2 uv = vUv;
      float dist = distanceAt(uv);

      // Heat haze: the far distance wobbles, by day.
      float far = smoothstep(16.0, 55.0, dist) * shimmer;
      uv.x += sin(uv.y * 520.0 + time * 7.0) * 0.0011 * far;
      uv.y += sin(uv.x * 380.0 + time * 5.3) * 0.0007 * far;

      float blur = softness(dist) * maxBlur;
      vec3 sum = texture2D(tDiffuse, uv).rgb;
      float weight = 1.0;
      if (blur > 0.0004) {
        // A spiral of taps over a disc.
        for (int i = 1; i <= 10; i++) {
          float a = float(i) * 2.39996;
          float r = sqrt(float(i) / 10.0) * blur;
          vec2 at = uv + vec2(cos(a), sin(a) * aspect) * r;
          // Sharp things in front must not smear into the blur behind them.
          float w = max(softness(distanceAt(at)), 0.15);
          sum += texture2D(tDiffuse, at).rgb * w;
          weight += w;
        }
      }
      gl_FragColor = vec4(sum / weight, 1.0);
    }
  `,
};

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    resolution: { value: new THREE.Vector2(1, 1) },
    time: { value: 0 },
  },
  vertexShader: VERTEX,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 resolution;
    uniform float time;
    varying vec2 vUv;

    float grain(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.2); // a little more contrast
      float luma = dot(c, vec3(0.299, 0.587, 0.114));
      // Shadows lean cool, highlights lean warm.
      c *= mix(vec3(0.95, 0.99, 1.06), vec3(1.03, 1.0, 0.97), smoothstep(0.15, 0.85, luma));
      c = mix(vec3(luma), c, 1.07);
      // Vignette.
      vec2 q = (vUv - 0.5) * vec2(1.0, 0.85);
      c *= mix(0.8, 1.0, smoothstep(0.85, 0.3, length(q)));
      // Film grain, a new pattern every frame.
      c += (grain(vUv * resolution + fract(time) * 517.0) - 0.5) * 0.032;
      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

export function createPost(renderer, scene, camera) {
  // The scene is drawn here first: full colour range, smoothed edges, and its depth
  // kept as a texture for the passes that need to know how far away things are.
  const depthTexture = new THREE.DepthTexture(1, 1);
  const sceneTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture });

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
  composer.addPass(new TexturePass(sceneTarget.texture));

  // Sprites, the fence mesh and other see-through things do not write depth, so they
  // neither cast nor receive these shadows - which is what we want.
  const occlusion = new GTAOPass(scene, camera, 1, 1, { depthTexture });
  occlusion.updateGtaoMaterial({ radius: 0.3, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 8 });
  occlusion.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 8 });
  occlusion.blendIntensity = 0.95;
  // It is soft by nature, so half resolution is plenty.
  const occlusionSize = occlusion.setSize.bind(occlusion);
  occlusion.setSize = (w, h) => occlusionSize(Math.ceil(w / 2), Math.ceil(h / 2));
  // The shading is worked out from depth at half resolution, and on grass blades thinner
  // than that it speckles as they sway. Grass marks its pixels (alpha 0, see keepThin in
  // props/plants/kit.js), and they are left unshaded: the pass's own blend, which
  // multiplies the shading onto the picture, is swapped for one that also reads the
  // picture and skips what is marked, and the sand within a couple of pixels of it,
  // which the grass's depth would speckle too.
  const blend = occlusion.blendMaterial;
  // This leans on how three's GTAOPass is put together (checked against three 0.187). If an
  // update changes it, stop here and say so, rather than let the grass quietly speckle again.
  if (!blend?.uniforms?.tDiffuse || !blend.uniforms.intensity || typeof occlusion.render !== 'function' || !/texel\.rgb, intensity/.test(blend.fragmentShader)) {
    throw new Error('post.js: three.js GTAOPass has changed, so the grass would speckle again. Look at how it blends its shading (blendMaterial) and redo the swap below.');
  }
  blend.uniforms.tScene = { value: null };
  blend.uniforms.texel = { value: new THREE.Vector2() };
  blend.blending = THREE.NoBlending;
  blend.fragmentShader = `
    uniform float intensity;
    uniform sampler2D tDiffuse;
    uniform sampler2D tScene;
    uniform vec2 texel;
    varying vec2 vUv;
    void main() {
      vec4 scene = texture2D(tScene, vUv);
      float open = scene.a;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.785398;
        open = min(open, texture2D(tScene, vUv + vec2(cos(a), sin(a)) * texel * 2.0).a);
      }
      vec3 shade = mix(vec3(1.0), texture2D(tDiffuse, vUv).rgb, intensity);
      gl_FragColor = vec4(scene.rgb * mix(vec3(1.0), shade, open), 1.0);
    }`;
  blend.needsUpdate = true;
  const renderOcclusion = occlusion.render.bind(occlusion);
  occlusion.render = (renderer, writeBuffer, readBuffer, ...rest) => {
    blend.uniforms.tScene.value = readBuffer.texture;
    blend.uniforms.texel.value.set(1 / readBuffer.width, 1 / readBuffer.height);
    renderOcclusion(renderer, writeBuffer, readBuffer, ...rest);
  };
  composer.addPass(occlusion);

  // Only what is far brighter than sunlit sand spills: the bulb, the sun, hard glints.
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.55, 3.4);
  composer.addPass(bloom);

  const focus = new ShaderPass(FocusShader);
  focus.uniforms.tDepth.value = depthTexture;
  composer.addPass(focus);

  composer.addPass(new OutputPass());

  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);

  const size = new THREE.Vector2();
  let clock = 0;

  return {
    enabled: true,
    passes: { occlusion, bloom, focus, grade },

    // Build the scene's shader programs ahead, in the background, for the target they are
    // drawn into, so the first frame does not stop to make them all (performance report,
    // item 7). Resolves when they are ready.
    async warm() {
      renderer.setRenderTarget(sceneTarget);
      try {
        await renderer.compileAsync(scene, camera);
      } finally {
        renderer.setRenderTarget(null);
      }
    },

    setSize(width, height) {
      const ratio = renderer.getPixelRatio();
      size.set(Math.round(width * ratio), Math.round(height * ratio));
      sceneTarget.setSize(size.x, size.y);
      composer.setPixelRatio(ratio);
      composer.setSize(width, height);
      focus.uniforms.aspect.value = width / height;
      grade.uniforms.resolution.value.copy(size);
    },

    // `subject` is the point the camera is looking at; `heat` 0..1 is how strong the
    // shimmer in the distance should be.
    render(dt, subject, heat) {
      if (!this.enabled) {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        return;
      }
      clock += dt;
      focus.uniforms.cameraNear.value = camera.near;
      focus.uniforms.cameraFar.value = camera.far;
      focus.uniforms.focus.value = camera.position.distanceTo(subject);
      focus.uniforms.time.value = clock;
      focus.uniforms.shimmer.value = heat;
      grade.uniforms.time.value = clock;

      renderer.setRenderTarget(sceneTarget);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      composer.render(dt);
    },
  };
}
