import{WAKE_GLSL as J,wakeUniforms as Q}from"./wake.js";const t={ft:-227.5,range:[-228.2,-227],box:[-1060,-68,1630,700],low:[1283,4],res:.5,hLo:-229.9,hSpan:1,rough:.08,env:3.2,colour:{shallow:3879718,mid:6052424,deep:5067335},alpha:[.5,.86],edge:.012,deepAt:.35},Z=.3048;function H(f,{P:B,heightAt:L}){const r=B.meta.frame.viewer,V=B.meta.height.ref_ft,F=e=>(e-V)*Z,[I,G,K,P]=t.box,s=r.ax*I+r.bx,y=r.ax*K+r.bx,U=r.az*G+r.bz,Y=r.az*P+r.bz,c=Math.min(U,Y),M=Math.max(U,Y),i=t.res,o=Math.ceil((y-s)/i)+1,n=Math.ceil((M-c)/i)+1,W=F(t.hLo),z=t.hSpan,X=F(t.range[1])+.005,$=performance.now(),v=new Float32Array(o*n);for(let e=0;e<n;e++)for(let a=0;a<o;a++)v[e*o+a]=L(s+a*i,c+e*i);const m=new Uint8Array(o*n);{const e=r.ax*t.low[0]+r.bx,a=r.az*t.low[1]+r.bz;let h=Math.round((a-c)/i)*o+Math.round((e-s)/i);for(let g=-6;g<=6;g++)for(let p=-6;p<=6;p++){const u=h+g*o+p;v[u]<v[h]&&(h=u)}const b=[h];for(m[h]=1;b.length;){const g=b.pop(),p=g%o,u=g/o|0;for(const[C,j]of[[p+1,u],[p-1,u],[p,u+1],[p,u-1]]){if(C<0||j<0||C>=o||j>=n)continue;const A=j*o+C;!m[A]&&v[A]<X&&(m[A]=1,b.push(A))}}}const x=new Uint8Array(o*n);let O=0;for(let e=0;e<o*n;e++){if(!m[e]){x[e]=255;continue}x[e]=Math.max(0,Math.min(254,Math.round((v[e]-W)/z*254))),O++}for(let e=0;e<o*n;e++){if(x[e]!==255)continue;const a=e%o,h=e/o|0;(a>0&&m[e-1]||a<o-1&&m[e+1]||h>0&&m[e-o]||h<n-1&&m[e+o])&&(x[e]=Math.max(0,Math.min(254,Math.round((v[e]-W)/z*254))))}const d=new f.DataTexture(x,o,n,f.RedFormat,f.UnsignedByteType);d.magFilter=d.minFilter=f.LinearFilter,d.generateMipmaps=!1,d.unpackAlignment=1,d.needsUpdate=!0;const q=performance.now()-$,N=new f.Vector4(s-i/2,c-i/2,s+(o-.5)*i,c+(n-.5)*i),S=t.colour,D={fH:{value:d},fBox:{value:N},fY:{value:new f.Vector3(0,W,z)},fShallow:{value:new f.Color(S.shallow)},fMid:{value:new f.Color(S.mid)},fDeep:{value:new f.Color(S.deep)},fAlpha:{value:new f.Vector3(t.alpha[0],t.alpha[1],t.deepAt)},fEdge:{value:t.edge},fT:{value:0},fEnv:{value:t.env}},_=new f.PlaneGeometry(y-s,M-c,1,1);_.rotateX(-Math.PI/2),_.translate((s+y)/2,0,(c+M)/2);const k=new f.MeshStandardMaterial({color:S.mid,roughness:t.rough,metalness:0,transparent:!0,depthWrite:!0});k.onBeforeCompile=e=>{Object.assign(e.uniforms,D,Q(f)),e.vertexShader=e.vertexShader.replace("#include <common>",`#include <common>
varying vec2 vFlW;`).replace("#include <project_vertex>",`#include <project_vertex>
vFlW = (modelMatrix * vec4(transformed, 1.0)).xz;`),e.fragmentShader=e.fragmentShader.replace("#include <common>",`#include <common>
varying vec2 vFlW;
uniform sampler2D fH; uniform vec4 fBox; uniform vec3 fY, fAlpha; uniform vec3 fShallow, fMid, fDeep; uniform float fEdge, fT, fEnv;
float fDepth = 0.0;
float flHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float flNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(flHash(i), flHash(i + vec2(1, 0)), f.x), mix(flHash(i + vec2(0, 1)), flHash(i + vec2(1, 1)), f.x), f.y); }
float flWave(vec2 p) { return flNoise(p * 0.55 + vec2(fT * 0.09, fT * 0.05)) + 0.5 * flNoise(p * 1.7 - vec2(fT * 0.13, -fT * 0.07)); }
${J}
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
      }`).replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
      { // a faint slow ripple (calm water), flatter in the shallows
        float e = 0.35, h0 = flWave(vFlW), hx = flWave(vFlW + vec2(e, 0.0)), hz = flWave(vFlW + vec2(0.0, e));
        vec3 nW = normalize(vec3(-(hx - h0) / e * 0.03 - flSlope.x, 1.0, -(hz - h0) / e * 0.03 - flSlope.y));
        normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
      }`).replace("#include <lights_fragment_maps>",`#include <lights_fragment_maps>
  radiance *= fEnv;`)},k.customProgramCacheKey=()=>"flood5th|wake";const w=new f.Mesh(_,k);w.name="flood (5th Street)",w.renderOrder=1,w.visible=!1;const l={mesh:w,tex:d,U:D,W:o,H:n,y0:W,span:z,edges:N,box:[s,c,y,M],on:!1,ft:t.ft,y:F(t.ft),makeMs:q,set(e,a=l.ft){l.on=!!e,l.ft=Math.max(t.range[0]-.5,Math.min(t.range[1],a)),l.y=F(l.ft),w.visible=l.on,w.position.y=l.y,D.fY.value.x=l.y},shore(e,a){if(!l.on||e<s||e>y||a<c||a>M)return-1/0;const h=Math.round((e-s)/i),b=Math.round((a-c)/i);return x[b*o+h]===255?-1/0:l.y-L(e,a)},depth:(e,a)=>Math.max(0,l.shore(e,a)),update(e){D.fT.value+=e},stats:()=>({on:l.on,ft:l.ft,texels:o*n,flooded:O,texMB:+(o*n/1048576).toFixed(2),makeMs:Math.round(q)}),dispose(){_.dispose(),k.dispose(),d.dispose()}};return l}export{t as FLOOD,H as makeFlood};
