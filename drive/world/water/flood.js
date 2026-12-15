const a={ft:-227.5,range:[-228.2,-227],box:[-1060,-68,1630,700],low:[1283,4],res:.5,hLo:-229.9,hSpan:1,rough:.08,env:3.2,colour:{shallow:3879718,mid:6052424,deep:5067335},alpha:[.5,.86],edge:.012,deepAt:.35},Q=.3048;function Z(r,{P:k,heightAt:Y}){const l=k.meta.frame.viewer,V=k.meta.height.ref_ft,z=e=>(e-V)*Q,[I,P,G,K]=a.box,c=l.ax*I+l.bx,M=l.ax*G+l.bx,O=l.az*P+l.bz,U=l.az*K+l.bz,s=Math.min(O,U),y=Math.max(O,U),i=a.res,t=Math.ceil((M-c)/i)+1,f=Math.ceil((y-s)/i)+1,F=z(a.hLo),W=a.hSpan,X=z(a.range[1])+.005,J=performance.now(),v=new Float32Array(t*f);for(let e=0;e<f;e++)for(let o=0;o<t;o++)v[e*t+o]=Y(c+o*i,s+e*i);const d=new Uint8Array(t*f);{const e=l.ax*a.low[0]+l.bx,o=l.az*a.low[1]+l.bz;let h=Math.round((o-s)/i)*t+Math.round((e-c)/i);for(let w=-6;w<=6;w++)for(let p=-6;p<=6;p++){const u=h+w*t+p;v[u]<v[h]&&(h=u)}const b=[h];for(d[h]=1;b.length;){const w=b.pop(),p=w%t,u=w/t|0;for(const[B,C]of[[p+1,u],[p-1,u],[p,u+1],[p,u-1]]){if(B<0||C<0||B>=t||C>=f)continue;const j=C*t+B;!d[j]&&v[j]<X&&(d[j]=1,b.push(j))}}}const x=new Uint8Array(t*f);let q=0;for(let e=0;e<t*f;e++){if(!d[e]){x[e]=255;continue}x[e]=Math.max(0,Math.min(254,Math.round((v[e]-F)/W*254))),q++}for(let e=0;e<t*f;e++){if(x[e]!==255)continue;const o=e%t,h=e/t|0;(o>0&&d[e-1]||o<t-1&&d[e+1]||h>0&&d[e-t]||h<f-1&&d[e+t])&&(x[e]=Math.max(0,Math.min(254,Math.round((v[e]-F)/W*254))))}const m=new r.DataTexture(x,t,f,r.RedFormat,r.UnsignedByteType);m.magFilter=m.minFilter=r.LinearFilter,m.generateMipmaps=!1,m.unpackAlignment=1,m.needsUpdate=!0;const L=performance.now()-J,N=new r.Vector4(c-i/2,s-i/2,c+(t-.5)*i,s+(f-.5)*i),D=a.colour,_={fH:{value:m},fBox:{value:N},fY:{value:new r.Vector3(0,F,W)},fShallow:{value:new r.Color(D.shallow)},fMid:{value:new r.Color(D.mid)},fDeep:{value:new r.Color(D.deep)},fAlpha:{value:new r.Vector3(a.alpha[0],a.alpha[1],a.deepAt)},fEdge:{value:a.edge},fT:{value:0},fEnv:{value:a.env}},A=new r.PlaneGeometry(M-c,y-s,1,1);A.rotateX(-Math.PI/2),A.translate((c+M)/2,0,(s+y)/2);const S=new r.MeshStandardMaterial({color:D.mid,roughness:a.rough,metalness:0,transparent:!0,depthWrite:!0});S.onBeforeCompile=e=>{Object.assign(e.uniforms,_),e.vertexShader=e.vertexShader.replace("#include <common>",`#include <common>
varying vec2 vFlW;`).replace("#include <project_vertex>",`#include <project_vertex>
vFlW = (modelMatrix * vec4(transformed, 1.0)).xz;`),e.fragmentShader=e.fragmentShader.replace("#include <common>",`#include <common>
varying vec2 vFlW;
uniform sampler2D fH; uniform vec4 fBox; uniform vec3 fY, fAlpha; uniform vec3 fShallow, fMid, fDeep; uniform float fEdge, fT, fEnv;
float fDepth = 0.0;
float flHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float flNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(flHash(i), flHash(i + vec2(1, 0)), f.x), mix(flHash(i + vec2(0, 1)), flHash(i + vec2(1, 1)), f.x), f.y); }
float flWave(vec2 p) { return flNoise(p * 0.55 + vec2(fT * 0.09, fT * 0.05)) + 0.5 * flNoise(p * 1.7 - vec2(fT * 0.13, -fT * 0.07)); }`).replace("#include <color_fragment>",`#include <color_fragment>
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
      }`).replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
      { // a faint slow ripple (calm water), flatter in the shallows
        float e = 0.35, h0 = flWave(vFlW), hx = flWave(vFlW + vec2(e, 0.0)), hz = flWave(vFlW + vec2(0.0, e));
        vec3 nW = normalize(vec3(-(hx - h0) / e * 0.03, 1.0, -(hz - h0) / e * 0.03));
        normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
      }`).replace("#include <lights_fragment_maps>",`#include <lights_fragment_maps>
  radiance *= fEnv;`)},S.customProgramCacheKey=()=>"flood5th";const g=new r.Mesh(A,S);g.name="flood (5th Street)",g.renderOrder=1,g.visible=!1;const n={mesh:g,tex:m,U:_,W:t,H:f,y0:F,span:W,edges:N,box:[c,s,M,y],on:!1,ft:a.ft,y:z(a.ft),makeMs:L,set(e,o=n.ft){n.on=!!e,n.ft=Math.max(a.range[0]-.5,Math.min(a.range[1],o)),n.y=z(n.ft),g.visible=n.on,g.position.y=n.y,_.fY.value.x=n.y},shore(e,o){if(!n.on||e<c||e>M||o<s||o>y)return-1/0;const h=Math.round((e-c)/i),b=Math.round((o-s)/i);return x[b*t+h]===255?-1/0:n.y-Y(e,o)},depth:(e,o)=>Math.max(0,n.shore(e,o)),update(e){_.fT.value+=e},stats:()=>({on:n.on,ft:n.ft,texels:t*f,flooded:q,texMB:+(t*f/1048576).toFixed(2),makeMs:Math.round(L)}),dispose(){A.dispose(),S.dispose(),m.dispose()}};return n}export{a as FLOOD,Z as makeFlood};
