import{WAKE_GLSL as Q,wakeUniforms as Z}from"./wake.js";import{CHARGE_GLSL as H,chargeUniforms as T}from"./charge.js";const t={ft:-227.5,range:[-228.2,-227],box:[-1060,-68,1630,700],low:[1283,4],res:.5,hLo:-229.9,hSpan:1,rough:.08,env:3.2,colour:{shallow:3879718,mid:6052424,deep:5067335},alpha:[.5,.86],edge:.012,deepAt:.35},R=.3048;function oe(r,{P:j,heightAt:B,charge:q=null}){const l=j.meta.frame.viewer,N=j.meta.height.ref_ft,F=e=>(e-N)*R,[P,I,K,$]=t.box,s=l.ax*P+l.bx,y=l.ax*K+l.bx,U=l.az*I+l.bz,Y=l.az*$+l.bz,c=Math.min(U,Y),M=Math.max(U,Y),i=t.res,o=Math.ceil((y-s)/i)+1,n=Math.ceil((M-c)/i)+1,W=F(t.hLo),z=t.hSpan,X=F(t.range[1])+.005,J=performance.now(),v=new Float32Array(o*n);for(let e=0;e<n;e++)for(let a=0;a<o;a++)v[e*o+a]=B(s+a*i,c+e*i);const h=new Uint8Array(o*n);{const e=l.ax*t.low[0]+l.bx,a=l.az*t.low[1]+l.bz;let m=Math.round((a-c)/i)*o+Math.round((e-s)/i);for(let g=-6;g<=6;g++)for(let p=-6;p<=6;p++){const u=m+g*o+p;v[u]<v[m]&&(m=u)}const b=[m];for(h[m]=1;b.length;){const g=b.pop(),p=g%o,u=g/o|0;for(const[A,L]of[[p+1,u],[p-1,u],[p,u+1],[p,u-1]]){if(A<0||L<0||A>=o||L>=n)continue;const k=L*o+A;!h[k]&&v[k]<X&&(h[k]=1,b.push(k))}}}const x=new Uint8Array(o*n);let G=0;for(let e=0;e<o*n;e++){if(!h[e]){x[e]=255;continue}x[e]=Math.max(0,Math.min(254,Math.round((v[e]-W)/z*254))),G++}for(let e=0;e<o*n;e++){if(x[e]!==255)continue;const a=e%o,m=e/o|0;(a>0&&h[e-1]||a<o-1&&h[e+1]||m>0&&h[e-o]||m<n-1&&h[e+o])&&(x[e]=Math.max(0,Math.min(254,Math.round((v[e]-W)/z*254))))}const d=new r.DataTexture(x,o,n,r.RedFormat,r.UnsignedByteType);d.magFilter=d.minFilter=r.LinearFilter,d.generateMipmaps=!1,d.unpackAlignment=1,d.needsUpdate=!0;const O=performance.now()-J,V=new r.Vector4(s-i/2,c-i/2,s+(o-.5)*i,c+(n-.5)*i),S=t.colour,_={fH:{value:d},fBox:{value:V},fY:{value:new r.Vector3(0,W,z)},fShallow:{value:new r.Color(S.shallow)},fMid:{value:new r.Color(S.mid)},fDeep:{value:new r.Color(S.deep)},fAlpha:{value:new r.Vector3(t.alpha[0],t.alpha[1],t.deepAt)},fEdge:{value:t.edge},fT:{value:0},fEnv:{value:t.env}},C=new r.PlaneGeometry(y-s,M-c,1,1);C.rotateX(-Math.PI/2),C.translate((s+y)/2,0,(c+M)/2);const D=new r.MeshStandardMaterial({color:S.mid,roughness:t.rough,metalness:0,transparent:!0,depthWrite:!0});D.onBeforeCompile=e=>{Object.assign(e.uniforms,_,Z(r),q||T(r.Vector4)),e.vertexShader=e.vertexShader.replace("#include <common>",`#include <common>
varying vec2 vFlW;`).replace("#include <project_vertex>",`#include <project_vertex>
vFlW = (modelMatrix * vec4(transformed, 1.0)).xz;`),e.fragmentShader=e.fragmentShader.replace("#include <common>",`#include <common>
varying vec2 vFlW;
uniform sampler2D fH; uniform vec4 fBox; uniform vec3 fY, fAlpha; uniform vec3 fShallow, fMid, fDeep; uniform float fEdge, fT, fEnv;
float fDepth = 0.0;
float flHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float flNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(flHash(i), flHash(i + vec2(1, 0)), f.x), mix(flHash(i + vec2(0, 1)), flHash(i + vec2(1, 1)), f.x), f.y); }
float flWave(vec2 p) { return flNoise(p * 0.55 + vec2(fT * 0.09, fT * 0.05)) + 0.5 * flNoise(p * 1.7 - vec2(fT * 0.13, -fT * 0.07)); }
${Q}
${H}
float flFoam = 0.0; vec2 flSlope = vec2(0.0);`).replace("#include <color_fragment>",`#include <color_fragment>
      { // the flood by its depth (world/water/flood.js)
        float b = texture2D(fH, (vFlW - fBox.xy) / (fBox.zw - fBox.xy)).r;
        if (b > 0.985) discard;
        float wob = (flNoise(vFlW * 1.9) - 0.5) * 0.008;
        fDepth = fY.x - (fY.y + b * 255.0 / 254.0 * fY.z) + wob;
        if (fDepth <= 0.0) discard;
        vec3 c = mix(fShallow, fMid, smoothstep(0.0, 0.08, fDepth));
        c = mix(c, fDeep, smoothstep(0.12, fAlpha.z, fDepth));
        diffuseColor.rgb = c;
        float edge = smoothstep(0.0, fEdge, fDepth);
        diffuseColor.a = mix(fAlpha.x, fAlpha.y, smoothstep(0.0, fAlpha.z, fDepth)) * edge;
        // the van's hull foam, bow wave and wake, as on the sea (world/water/wake.js, B2): the same water look
        wkWake(vFlW, flFoam, flSlope);
        flFoam = clamp(flFoam * smoothstep(0.0, 0.06, fDepth), 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.71, 0.62), flFoam * 0.8);
        diffuseColor.a = max(diffuseColor.a, flFoam * 0.85 * edge);
        // charged (P5, charge.js): the filaments, their dark band dimming the water round them
        wcL = wcLines(vFlW, smoothstep(0.0, 0.02, fDepth));
        diffuseColor.rgb *= 1.0 - 0.5 * wcL.y; diffuseColor.a = max(diffuseColor.a, wcL.y * 0.9);
      }`).replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
      { // a faint slow ripple (calm water), flatter in the shallows
        float e = 0.35, h0 = flWave(vFlW), hx = flWave(vFlW + vec2(e, 0.0)), hz = flWave(vFlW + vec2(0.0, e));
        vec3 nW = normalize(vec3(-(hx - h0) / e * 0.03 - flSlope.x, 1.0, -(hz - h0) / e * 0.03 - flSlope.y));
        normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
      }`).replace("#include <lights_fragment_maps>",`#include <lights_fragment_maps>
  radiance *= fEnv * (1.0 - 0.75 * wcL.y);`).replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
  totalEmissiveRadiance += wcGlow();   // charged (P5, charge.js)`)},D.customProgramCacheKey=()=>"flood5th|wake|charge";const w=new r.Mesh(C,D);w.name="flood (5th Street)",w.renderOrder=1,w.visible=!1;const f={mesh:w,tex:d,U:_,W:o,H:n,y0:W,span:z,edges:V,box:[s,c,y,M],on:!1,ft:t.ft,y:F(t.ft),makeMs:O,set(e,a=f.ft){f.on=!!e,f.ft=Math.max(t.range[0]-.5,Math.min(t.range[1],a)),f.y=F(f.ft),w.visible=f.on,w.position.y=f.y,_.fY.value.x=f.y},shore(e,a){if(!f.on||e<s||e>y||a<c||a>M)return-1/0;const m=Math.round((e-s)/i),b=Math.round((a-c)/i);return x[b*o+m]===255?-1/0:f.y-B(e,a)},depth:(e,a)=>Math.max(0,f.shore(e,a)),update(e){_.fT.value+=e},stats:()=>({on:f.on,ft:f.ft,texels:o*n,flooded:G,texMB:+(o*n/1048576).toFixed(2),makeMs:Math.round(O)}),dispose(){C.dispose(),D.dispose(),d.dispose()}};return f}export{t as FLOOD,oe as makeFlood};
