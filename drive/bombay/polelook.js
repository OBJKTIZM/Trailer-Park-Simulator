const $=.3048,F={lod:150,baseFar:90,street:7.62,share:{strips:.45,stripsBack:.08,flyers:.28,layered:.4,tags:.85,staples:.45,tufts:[.3,.75]},grass:{corner:7,side:2.5,near:6,nearShare:.45,cornerTufts:[2,.55],sideTufts:[1,.6]},dust:[.55,.48,.39],base:{r:.42,top:.06,sink:.05},collar:.9},N=s=>{const h=Math.sin(s*127.1+311.7)*43758.5453;return h-Math.floor(h)};function j(s,h,e){const u=e?.meta?.frame?.viewer,n=(r,m)=>[u.ax*r+u.bx,u.az*m+u.bz],i=u?(h?.meta?.streets?.rows||[]).filter(r=>r.kind==="residential"||r.kind==="primary").map(r=>r.pts.map(([m,f,,a])=>[...n(m,f),a*.3048/2])):[];return s.poles.map(r=>{let m=1/0,f=null;for(const g of i)for(let y=0;y+1<g.length;y++){const[S,t,o]=g[y],[p,b,c]=g[y+1],l=p-S,v=b-t,x=l*l+v*v||1,d=Math.min(1,Math.max(0,((r.x-S)*l+(r.z-t)*v)/x)),M=S+l*d,w=t+v*d,k=Math.hypot(r.x-M,r.z-w)-(o+(c-o)*d);k<m&&(m=k,f=[M,w])}let a=r.arm;if(f){const g=f[0]-r.x,y=f[1]-r.z,S=Math.hypot(g,y);S>.3&&(a=[g/S,y/S])}return{face:Math.atan2(a[0],a[1]),edge:m}})}const D=/^(residential|primary|secondary|tertiary|service:alley|service:parking)/;function K(s,h){const e=h?.meta?.frame?.viewer,u=s?.streets?.rows;if(!e||!u)return null;const n=[];for(const t of u){const o=D.test(t.kind||"");for(let p=0;p+1<t.pts.length;p++){const[b,c,l,v,x]=t.pts[p],[d,M,w,k,A]=t.pts[p+1];(b!==d||c!==M)&&n.push([b,c,d,M,Math.min(x-v/2,-l/2),Math.max(x+v/2,l/2),Math.min(A-k/2,-w/2),Math.max(A+k/2,w/2),o,l/2,w/2])}}const i=64,r=45,m=new Map,f=(t,o)=>t*100003+o;for(const t of n){const o=Math.max(Math.abs(t[4]),Math.abs(t[5]),Math.abs(t[6]),Math.abs(t[7]))+r,p=Math.floor((Math.min(t[0],t[2])-o)/i),b=Math.floor((Math.max(t[0],t[2])+o)/i),c=Math.floor((Math.min(t[1],t[3])-o)/i),l=Math.floor((Math.max(t[1],t[3])+o)/i);for(let v=p;v<=b;v++)for(let x=c;x<=l;x++){const d=f(v,x);(m.get(d)||m.set(d,[]).get(d)).push(t)}}const a=(t,o)=>[(t-e.bx)/e.ax,(o-e.bz)/e.az],g=(t,o,p=!0,b=!1)=>{const[c,l]=a(t,o),v=m.get(f(Math.floor(c/i),Math.floor(l/i)));let x=1e9;if(v)for(const d of v){if(!p&&!d[8]||b&&!(d[9]>0))continue;const M=d[2]-d[0],w=d[3]-d[1],k=M*M+w*w,A=Math.sqrt(k),P=((c-d[0])*M+(l-d[1])*w)/k,T=P<0?0:P>1?1:P,z=((c-d[0])*-w+(l-d[1])*M)/A,C=b?-(d[9]+(d[10]-d[9])*T):d[4]+(d[6]-d[4])*T,B=b?-C:d[5]+(d[7]-d[5])*T,L=Math.hypot(Math.max(0,C-z,z-B),Math.abs(P-T)*A);L<x&&(x=L)}return x*.3048},y=(s.junctions||[]).filter(t=>t.streets?.every(o=>D.test(u[o]?.kind||"")));return{clear:g,corner:(t,o)=>{const[p,b]=a(t,o);let c=1e9;for(const l of y)c=Math.min(c,Math.hypot(p-l.at[0],b-l.at[1])-(l.w||0)/2);return Math.max(0,c)*.3048},segments:n.length,junctions:y.length}}function W(s,h){const e=F.grass,u=F.share.tufts;return s.poles.map((n,i)=>{const r=a=>N(i*5.11+a*2.37);if(!h){const a=r(1);return a<u[0]?0:a<u[1]?1:2}const m=h.corner(n.x,n.z),f=h.clear(n.x,n.z,!1);return m<e.corner?e.cornerTufts[0]+(r(2)<e.cornerTufts[1]?1:0)+(r(6)<.15?1:0):f<e.side?e.sideTufts[0]+(r(3)<e.sideTufts[1]?1:0):f<e.near&&r(4)<e.nearShare?1:0})}function U(s,h){const e=F.share;return s.poles.map((u,n)=>{const i=h?.[n]??{face:Math.atan2(u.arm[0],u.arm[1]),edge:1/0},r=i.edge<=F.street,m=a=>N(n*7.31+a*1.73);let f=0;return m(1)<(r?e.strips:e.stripsBack)&&(f|=1),r&&m(2)<e.flyers&&(f|=18,m(3)<e.layered&&(f|=4)),m(4)<e.tags&&(f|=8),m(5)<e.staples*(r?1.4:.5)&&(f|=16),[N(n*3.17+.5),-.3,i.face,f]})}function Y(s,h,e){const n=[],i=[],r=[];for(let a=0;a<=8;a++){const g=a/8*Math.PI*2,y=Math.sin(g),S=Math.cos(g);n.push(h*y,1,h*S,e*y,0,e*S),i.push(y,0,S,y,0,S)}for(let a=0;a<8;a++){const g=a*2,y=g+1,S=g+3,t=g+2;r.push(g,y,t,y,S,t)}const m=n.length/3;for(let a=0;a<8;a++){const g=a/8*Math.PI*2;n.push(h*Math.sin(g),1,h*Math.cos(g)),i.push(0,1,0)}for(let a=1;a<7;a++)r.push(m,m+a,m+a+1);const f=new s.BufferGeometry;return f.setAttribute("position",new s.Float32BufferAttribute(n,3)),f.setAttribute("normal",new s.Float32BufferAttribute(i,3)),f.setIndex(r),f}function O(s,h,e){const u=[],n=[],i=[],r=[],m=[],f=new s.Color;for(const{geo:g,color:y,v:S=0}of h){const t=g.attributes.position,o=g.attributes.normal,p=u.length/3;f.set(y);const b=g.attributes.color;for(let l=0;l<t.count;l++)u.push(t.getX(l),t.getY(l),t.getZ(l)),n.push(o.getX(l),o.getY(l),o.getZ(l)),b&&f.setRGB(b.getX(l),b.getY(l),b.getZ(l),s.SRGBColorSpace),i.push(f.r,f.g,f.b),r.push(S);const c=g.index?g.index.array:[...Array(t.count).keys()];for(const l of c)m.push(l+p)}const a=new s.BufferGeometry;return a.setAttribute("position",new s.Float32BufferAttribute(u,3)),a.setAttribute("normal",new s.Float32BufferAttribute(n,3)),a.setAttribute("color",new s.Float32BufferAttribute(i,3)),a.setAttribute(e,new s.Float32BufferAttribute(r,1)),a.setIndex(m),a}function V(s,{outer:h,pinUp:e,neutralDown:u,armLen:n}){const i=new s.BoxGeometry(.09,.11,n),r=f=>new s.CylinderGeometry(.035,.045,.16,5,1,!0).translate(0,e,f),m=new s.CylinderGeometry(.042,.042,.09,5,1,!0).translate(0,-u,.17);return O(s,[{geo:i,color:7299666},{geo:r(-h),color:6175270,v:1},{geo:r(h),color:6175270,v:1},{geo:m,color:13617856,v:1}],"aDet")}const I={blades:6};function X(s){const h=F.base,e=[],u=[],n=[],i=[],r=[],m=t=>{const o=t/6*Math.PI*2+.3;return[Math.sin(o)*h.r,-h.sink,Math.cos(o)*h.r]},f=new s.Color,a=t=>(f.setRGB(t[0],t[1],t[2],s.SRGBColorSpace),[f.r,f.g,f.b]),g=a([.27,.23,.18]),y=a([.5,.45,.38]);for(let t=0;t<6;t++)e.push(0,h.top,0,...m(t),...m((t+1)%6)),u.push(...g,...y,...y);for(let t=0;t<I.blades;t++){const o=T=>N(t*7.7+T*3.3+1),p=(t-(I.blades-1)/2)*(5.6/I.blades)+(o(1)-.5)*.7,b=.12+.24*o(2)*(t%3===1?1.25:1),c=.06+.16*o(3),l=.02+.014*o(4),v=Math.cos(p)*l,x=-Math.sin(p)*l,d=(o(5)-.5)*.08,M=(o(6)-.5)*.08;n.push(d-v,0,M-x,d+v,0,M+x,d+Math.sin(p)*c,b,M+Math.cos(p)*c);const w=t===4,k=(w?[.52,.56,.38]:[.72,.64,.42]).map(T=>T*(.82+.3*o(8))),A=w?[.27,.3,.18]:[.33,.31,.2];i.push(...a(A),...a(A),...a(k));const P=[Math.sin(p+Math.PI/2)*.4,.9,Math.cos(p+Math.PI/2)*.4];r.push(...P,...P,...P)}const S=new s.BufferGeometry;return S.setAttribute("position",new s.Float32BufferAttribute(n,3)),S.setAttribute("normal",new s.Float32BufferAttribute(r,3)),S.setAttribute("color",new s.Float32BufferAttribute(i,3)),S.setAttribute("aMound",new s.Float32BufferAttribute(e,3)),S.setAttribute("aMoundC",new s.Float32BufferAttribute(u,3)),S}function Z(s){const h=new s.MeshStandardMaterial({vertexColors:!0,roughness:1,side:s.DoubleSide}),e={foldFar:{value:F.baseFar}};return h.onBeforeCompile=u=>{Object.assign(u.uniforms,e),u.vertexShader=u.vertexShader.replace("#include <common>",`#include <common>
attribute vec3 aMound, aMoundC;
attribute float aKind;
uniform float foldFar;`).replace("#include <color_vertex>",`#include <color_vertex>
#ifdef USE_COLOR
if (aKind < .5) vColor.rgb = aMoundC;
#endif`).replace("#include <beginnormal_vertex>",`#include <beginnormal_vertex>
if (aKind < .5) objectNormal = vec3(0., 1., 0.);`).replace("#include <begin_vertex>",`#include <begin_vertex>
if (aKind < .5) transformed = aMound;
#ifdef USE_INSTANCING
if (distance((modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz, cameraPosition) > foldFar) transformed = vec3(0.);
#endif`)},h.customProgramCacheKey=()=>"bombay-pole-base",h.userData.fold=e,h.userData.clay="tint",h}const G={size:512,fly:[128,176],tagY:384,tag:[128,80]};function H(s=globalThis.document){if(!s?.createElement)return null;const h=s.createElement("canvas");h.width=h.height=G.size;const e=h.getContext("2d");if(!e?.save||!e.createLinearGradient||!e.ellipse)return null;let u=17;const n=()=>(u=u*16807%2147483647,u/2147483647),[i,r]=G.fly,m=(t,o,p,b,c,l=7)=>{e.fillStyle=c;for(let v=0;v<b;v++){let x=t;const d=t+p*(.6+.4*n());for(;x<d;){const M=3+n()*9;e.fillRect(x,o+v*l,M,2),x+=M+2+n()*3}}},f=(t,o,p,b,c,l,v)=>{for(let x=0;x<c;x++){const d=t+x*p/c;if(!v(x)){e.clearRect(d+1,o,p/c-1,b+2);continue}e.strokeStyle="rgba(0,0,0,0.25)",e.beginPath(),e.moveTo(d,o),e.lineTo(d,o+b),e.stroke(),e.save(),e.translate(d+p/c/2+1,o+b-2),e.rotate(-Math.PI/2),e.fillStyle=l;for(let M=0;M<b-6;M+=4)e.fillRect(M,-1,2.5,1.6);e.restore()}},a=(t,o,p,b,c="bold")=>{e.fillStyle=b,e.font=`${c} ${p}px Arial, Helvetica, sans-serif`,e.textAlign="center",e.textBaseline="middle";let l=p;for(;e.measureText(t).width>i-18&&l>8;)l--,e.font=`${c} ${l}px Arial, Helvetica, sans-serif`;e.fillText(t,i/2,o)};[{paper:"#f2e7a8",draw(){a("LOST DOG",22,24,"#222"),e.fillStyle="#333",e.beginPath(),e.ellipse(64,78,30,15,0,0,7),e.fill(),e.beginPath(),e.ellipse(96,62,12,10,.3,0,7),e.fill(),e.fillRect(40,86,6,22),e.fillRect(52,88,6,20),e.fillRect(74,88,6,20),e.fillRect(84,86,6,22),e.fillRect(28,66,14,4),e.beginPath(),e.ellipse(102,54,5,9,-.5,0,7),e.fill(),m(16,120,96,3,"#444"),f(8,146,112,26,7,"#444",t=>t%3!==1)}},{paper:"#f6b98c",draw(){a("YARD SALE",24,22,"#5a1c10"),a("SAT  SUN",52,16,"#5a1c10"),e.fillStyle="#5a1c10",e.beginPath(),e.moveTo(24,92),e.lineTo(82,92),e.lineTo(82,78),e.lineTo(106,100),e.lineTo(82,122),e.lineTo(82,108),e.lineTo(24,108),e.fill(),m(16,136,96,4,"#6a2a1a")}},{paper:"#1c1c22",draw(){e.fillStyle="#d23a2a",e.beginPath();for(let t=0;t<24;t++){const o=t/24*Math.PI*2,p=t%2?26:44;e.lineTo(64+Math.cos(o)*p,74+Math.sin(o)*p)}e.fill(),a("LIVE",74,22,"#f4efe0"),a("BAND NIGHT",22,20,"#f4efe0"),e.fillStyle="#e8c860",e.beginPath(),e.ellipse(64,136,13,11,0,0,7),e.fill(),e.fillRect(61,104,6,24),m(16,158,96,2,"#bbb")}},{paper:"#f4f1ea",draw(){a("FOR RENT",22,24,"#1d3d7a"),e.strokeStyle="#1d3d7a",e.lineWidth=3,e.beginPath(),e.moveTo(36,78),e.lineTo(64,52),e.lineTo(92,78),e.moveTo(42,74),e.lineTo(42,104),e.lineTo(86,104),e.lineTo(86,74),e.stroke(),e.strokeRect(58,86,12,18),a("2 BR  YARD",118,13,"#333"),m(16,128,96,2,"#555"),f(8,146,112,26,8,"#1d3d7a",t=>t>2)}},{paper:"#bfe0e8",draw(){a("ART WALK",22,24,"#13425a"),e.fillStyle="#f0b030",e.beginPath(),e.arc(64,82,20,0,7),e.fill(),e.strokeStyle="#f0b030",e.lineWidth=3;for(let t=0;t<12;t++){const o=t/12*Math.PI*2;e.beginPath(),e.moveTo(64+Math.cos(o)*26,82+Math.sin(o)*26),e.lineTo(64+Math.cos(o)*36,82+Math.sin(o)*36),e.stroke()}m(16,130,96,4,"#234")}},{paper:"#d8eccb",draw(){a("GUITAR",20,22,"#1f4a1a"),a("LESSONS",44,20,"#1f4a1a"),e.strokeStyle="#1f4a1a",e.lineWidth=2;for(let t=0;t<6;t++)e.beginPath(),e.moveTo(22,64+t*7),e.lineTo(106,64+t*7),e.stroke();e.fillStyle="#1f4a1a";for(let t=0;t<7;t++)e.fillRect(26+t*11,62+t*3%6*7,5,4);m(16,112,96,3,"#2e4a2a"),f(8,146,112,26,6,"#1f4a1a",t=>t!==0&&t!==4)}},{paper:"#f0d8f0",draw(){a("MISSING CAT",22,18,"#4a1450"),e.fillStyle="#333",e.beginPath(),e.ellipse(64,92,20,24,0,0,7),e.fill(),e.beginPath(),e.arc(64,60,13,0,7),e.fill(),e.beginPath(),e.moveTo(53,54),e.lineTo(55,40),e.lineTo(62,50),e.moveTo(66,50),e.lineTo(73,40),e.lineTo(75,54),e.fill(),e.fillRect(80,104,18,4),m(16,126,96,2,"#444"),f(8,146,112,26,7,"#4a1450",t=>t<5)}},{paper:"#f5f5e8",draw(){a("BIKE",20,24,"#222"),a("FOR SALE",44,18,"#222"),e.strokeStyle="#222",e.lineWidth=3,e.beginPath(),e.arc(38,96,17,0,7),e.stroke(),e.beginPath(),e.arc(92,96,17,0,7),e.stroke(),e.beginPath(),e.moveTo(38,96),e.lineTo(58,72),e.lineTo(84,72),e.lineTo(92,96),e.moveTo(58,72),e.lineTo(66,96),e.lineTo(84,72),e.moveTo(54,66),e.lineTo(64,66),e.stroke(),m(16,126,96,2,"#444"),f(8,146,112,26,8,"#222",t=>t%2===0||t===7)}}].forEach((t,o)=>{const p=o%4*i,b=Math.floor(o/4)*r,c=4;e.save(),e.translate(p+c,b+c),e.beginPath(),e.rect(0,0,i-c*2,r-c*2),e.clip(),e.fillStyle=t.paper,e.fillRect(0,0,i,r),e.save(),e.translate(-c/2,-c/2),e.scale((i-c*2)/i+.03,(r-c*2)/r+.03),t.draw(),e.restore(),e.globalCompositeOperation="source-atop",e.fillStyle=`rgba(246, 238, 210, ${.28+.25*n()})`,e.fillRect(0,0,i,r);const l=e.createLinearGradient(0,0,0,r);l.addColorStop(0,"rgba(250,244,220,0.35)"),l.addColorStop(1,"rgba(250,244,220,0)"),e.fillStyle=l,e.fillRect(0,0,i,r);for(let x=0;x<4;x++)e.fillStyle=`rgba(120, 90, 40, ${.06+.08*n()})`,e.beginPath(),e.ellipse(n()*i,n()*r,6+n()*16,4+n()*12,n()*3,0,7),e.fill();e.strokeStyle="rgba(0,0,0,0.12)",e.lineWidth=1,e.beginPath(),e.moveTo(0,r*(.45+.1*n())),e.lineTo(i,r*(.45+.1*n())),e.stroke(),e.globalCompositeOperation="destination-out",e.fillStyle="#000";const v=o%3===0?6:3;for(let x=0;x<v;x++){const d=n()*4|0,M=n(),w=i-c*2,k=r-c*2,[A,P]=d===0?[M*w,0]:d===1?[w,M*k]:d===2?[M*w,k]:[0,M*k];e.beginPath();const T=5+n()*(o%3===0?22:12);for(let z=0;z<9;z++){const C=z/9*Math.PI*2,B=T*(.55+.6*n());e.lineTo(A+Math.cos(C)*B,P+Math.sin(C)*B)}e.fill()}o%2===1&&(e.beginPath(),e.moveTo(i,r*.55),e.lineTo(i*.55,r),e.lineTo(i,r),e.fill()),e.globalCompositeOperation="source-over",e.fillStyle="rgba(70, 66, 60, 0.9)",e.fillRect(10,6,10,2),e.fillRect(i-c*2-22,7,10,2),e.restore()});const[y,S]=G.tag;for(let t=0;t<4;t++){const o=t*y+8,p=G.tagY+10,b=y-16,c=S-20,l=e.createLinearGradient(o,p,o,p+c);if(l.addColorStop(0,"#c9ccce"),l.addColorStop(1,"#8e9194"),e.fillStyle=l,e.fillRect(o,p,b,c),e.strokeStyle="#6e7174",e.lineWidth=2,e.strokeRect(o+1,p+1,b-2,c-2),e.fillStyle="#3a3c3e",e.beginPath(),e.arc(o+8,p+c/2,3,0,7),e.arc(o+b-8,p+c/2,3,0,7),e.fill(),t<3){e.font='bold 30px "Courier New", monospace',e.textAlign="center",e.textBaseline="middle";const v=String(100+(n()*900|0))+(t===1?"A":"");e.fillStyle="#f2f4f5",e.fillText(v,o+b/2+1,p+c/2+1),e.fillStyle="#4a4d50",e.fillText(v,o+b/2,p+c/2)}e.globalCompositeOperation="source-atop";for(let v=0;v<6;v++)e.fillStyle=`rgba(60, 50, 40, ${.1+.15*n()})`,e.fillRect(o+n()*b,p+n()*c,4+n()*20,2+n()*6);e.globalCompositeOperation="source-over"}return h}const _=`
float pH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pH1(float n) { return fract(sin(n * 91.345 + 7.13) * 43758.5453); }
float pN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(pH(i), pH(i + vec2(1., 0.)), f.x), mix(pH(i + vec2(0., 1.)), pH(i + vec2(1., 1.)), f.x), f.y); }
bool pBit(float fl, float b) { return mod(floor(fl / b), 2.) > .5; }
// a decal from the atlas: d its offset on the pole (m: around, up) from its middle, sz its size (m), tile its corner and size in the
// atlas (0..1); returns its colour and alpha (0 outside)
vec4 pDecal(sampler2D at, vec2 d, vec2 sz, vec4 tile) {
  vec2 f = d / sz + .5;
  float inside = step(0., f.x) * step(f.x, 1.) * step(0., f.y) * step(f.y, 1.);
  vec4 c = texture2D(at, tile.xy + clamp(vec2(f.x, 1. - f.y), .01, .99) * tile.zw);
  return vec4(c.rgb, c.a * inside);
}`,R=`
float poleShine = 0., poleMetal = 0.;
{
  float seed = vLook.x * 61.7, hm = vPl.z, fl = vLook.w;
  float th = atan(vPl.x, vPl.y);   // round the pole (0 the south)
#ifdef POLE_CAP
  th += floor(fl / 32.) * .01;   // a splintered end's yaw (its flags' high part), so it lines up with its shaft
#endif
  float u = th * .145;   // \u2026in m
  float age = .3 + .65 * pH1(seed * 1.31);
  vec3 c = diffuseColor.rgb * (.85 + .3 * pH1(seed * .37));
  // grain: long streaks along the pole, finer fibres, a few deep checks
  float grain = pN(vec2(u * 60. + seed * 4., hm * .5)) * .6 + pN(vec2(u * 170. + seed * .9, hm * 2.2)) * .4;
  c *= .74 + .46 * grain;
  float ck = pN(vec2(u * 18. + seed * 1.7, hm * .1 + seed * .5));
  c *= 1. - .5 * (1. - smoothstep(0., .035, abs(ck - .5))) * step(.45, pN(vec2(u * 4. + seed, hm * .25)));
  // the sun: the south side silvered and bleached, more on old poles
  float sunSide = smoothstep(-.4, .9, cos(th));
  c = mix(c, vec3(.26, .24, .21) * (.8 + .35 * grain), clamp(age * (.2 + .45 * sunSide), 0., .6));
  // creosote: dark low down, fading up the first two metres (darker on younger poles)
  float cre = (1. - smoothstep(.1, 1.5 + .9 * pH1(seed * .53), hm)) * (1.25 - .6 * age);
  c = mix(c, vec3(.022, .014, .008), clamp(cre, 0., 1.) * .7);
  // what's on it, on the side facing the street
  float rel = mod(th - vLook.z + PI, 2. * PI) - PI, um = rel * .145;
  if (pBit(fl, 16.)) {   // old staples where paper was, and a few nails with rust run down from them
    vec2 sc = vec2(um * 28., hm * 22.), ci = floor(sc), cf = fract(sc) - .5;
    float zone = smoothstep(1.15, 1.35, hm) * (1. - smoothstep(2.2, 2.5, hm)) * (1. - smoothstep(.5, 1.4, abs(rel)));
    float hs = pH(ci + seed * .31), an = pH(ci + 3.) * 3.1416, ca = cos(an), sa = sin(an);
    vec2 q = vec2(ca * cf.x - sa * cf.y, sa * cf.x + ca * cf.y);
    if (hs < .14 * zone && abs(q.x) < .3 && abs(q.y) < .06) { c = mix(c, hs < .05 * zone ? vec3(.11, .035, .01) : vec3(.07, .065, .06), .85); poleShine = .5; }
    vec2 nc = vec2(um * 9., hm * 5.), nf = (fract(nc) - .5) / vec2(9., 5.);
    float zn = step(.9, hm) * (1. - smoothstep(2.6, 3., hm)) * (1. - smoothstep(.8, 1.6, abs(rel)));
    if (pH(floor(nc) + seed * .7) < .06 * zn) {
      float head = 1. - smoothstep(.005, .008, length(nf));
      float run = (1. - smoothstep(.002, .005, abs(nf.x + .001 * sin(nf.y * 300.)))) * step(nf.y, 0.) * (1. - smoothstep(.0, .09, -nf.y));
      c = mix(c, vec3(.15, .04, .01), max(run * .55, 0.));
      c = mix(c, vec3(.04, .033, .03), head);
    }
  }
  if (pBit(fl, 1.)) {   // yellow reflective guard bands: three, worn, grimy low
    float s0 = .55 + .25 * pH1(seed * .23), sy = hm - s0 + .006 * (pN(vec2(um * 60., seed)) - .5);
    float band = step(0., sy) * step(sy, .4) * step(fract(sy / .135), .56);
    float worn = min(1., smoothstep(.84 - .1 * age, .9 - .1 * age, pN(vec2(um * 70. + seed, hm * 60.))) + .7 * smoothstep(.7, .8, pN(vec2(um * 9., hm * 7. + seed))));
    vec3 y = mix(vec3(.75, .42, .008), vec3(.7, .6, .3), .45 * age) * (.82 + .18 * grain) * mix(.75, 1., smoothstep(0., .3, sy));
    c = mix(c, y, band * (1. - worn)); poleShine = max(poleShine, band * (1. - worn) * .7);
  }
  float pa = pH1(seed * .71), pb = pH1(seed * .97);
  if (pBit(fl, 8.)) {   // the pole's tag: an aluminium plate at head height
    vec4 t = pDecal(poleAtlas, vec2(um - .05 * (pa - .5), hm - 2.3 - .25 * pb), vec2(.11, .068), vec4(floor(pa * 4.) * .25, .75, .25, .15625));
    c = mix(c, t.rgb, t.a); poleMetal = max(poleMetal, t.a * .5); poleShine = max(poleShine, t.a * .6);
  }
  if (pBit(fl, 2.)) {   // flyers: an older one, and on a few a newer one stapled over it
    float ta = floor(pa * 8.), tb = mod(ta + 1. + floor(pb * 7.), 8.), tilt = (pb - .5) * .12;
    vec2 d = vec2(um - .12 * (pa - .5), hm - 1.38 - .3 * pb); d = vec2(d.x - tilt * d.y, d.y + tilt * d.x);
    vec4 a = pDecal(poleAtlas, d, vec2(.2, .275), vec4(mod(ta, 4.) * .25, floor(ta / 4.) * .34375, .25, .34375));
    c = mix(c, a.rgb * mix(1., .86, age), a.a);
    if (pBit(fl, 4.)) {
      vec2 e = d - vec2(.07 * sign(pa - .5), -.08); e = vec2(e.x + .05 * e.y, e.y);
      vec4 b = pDecal(poleAtlas, e, vec2(.2, .275), vec4(mod(tb, 4.) * .25, floor(tb / 4.) * .34375, .25, .34375));
      c = mix(c, b.rgb, b.a);
    }
  }
  // dust rising from the base, its top ragged, speckled a little higher
  float dTop = .3 + .3 * pH1(seed * .77) + .15 * (pN(vec2(u * 8., seed)) - .5);
  float dust = max(1. - smoothstep(dTop * .3, dTop, hm), (1. - smoothstep(0., dTop * 2., hm)) * .45 * pN(vec2(u * 35., hm * 8.)));
  c = mix(c, poleDust * (.8 + .3 * pN(vec2(u * 20., hm * 14.))), clamp(dust, 0., 1.) * .75);
#ifdef POLE_CAP
  // a splintered end's insides: fresh wood, pale toward the tips, dark at the root and on the cut face (vFresh, power.js splitGeometry)
  vec3 fresh = mix(vec3(.13, .075, .035), vec3(.62, .45, .22), smoothstep(.3, .9, vFresh)) * (.8 + .35 * grain);
  c = mix(c, fresh, smoothstep(.0, .05, vFresh));
#else
  // polish: a break (its height over the ground in the flags' high part, cm + 1): split lines and torn fibres in fresh wood running
  // a little way along the shaft from it, both ways (the stump's top and the falling top's foot), so the splinters don't start at a ring
  float brk = floor(fl / 32.);
  if (brk > .5) {
    float dz = abs(hm - (brk - 1.) * .01), reach = .2 + .3 * pH1(seed * 2.3);
    if (dz < reach) {
      float near = 1. - dz / reach;
      float rag = .04 + .1 * pN(vec2(u * 40. + seed, 1.7));
      float band = 1. - smoothstep(rag * .5, rag, dz);   // torn fibres right at the break, ragged
      float sp = abs(pN(vec2(u * 22. + seed * 5.3, hm * .35)) - .5), len = pN(vec2(u * 7. + seed * 2.1, 4.2));
      float on = step(dz, reach * (.25 + .75 * len)), wid = .015 + .05 * near;
      float edge = (1. - smoothstep(wid * .5, wid, sp)) * on, gap = (1. - smoothstep(0., wid * .3, sp)) * on * near;
      c = mix(c, vec3(.5, .34, .16) * (.8 + .3 * grain), max(edge * (.3 + .55 * near), band * .8));
      c = mix(c, vec3(.03, .02, .012), gap * .8);
    }
  }
#endif
  diffuseColor.rgb = c;
}`;function J(s,h,{cap:e=!1}={}){const u=new s.MeshStandardMaterial({color:7232585,roughness:.95,side:e?s.DoubleSide:s.FrontSide});e&&(u.defines={POLE_CAP:""});const n={poleAtlas:{value:h},poleDust:{value:new s.Color().setRGB(...F.dust,s.SRGBColorSpace)}};return u.onBeforeCompile=i=>{Object.assign(i.uniforms,n),i.vertexShader=i.vertexShader.replace("#include <common>",`#include <common>
attribute vec4 aLook;
varying vec4 vLook;
varying vec3 vPl;`+(e?`
attribute float aFresh;
varying float vFresh;`:"")).replace("#include <begin_vertex>",`#include <begin_vertex>
vLook = aLook;${e?`
vFresh = aFresh;`:""}
#ifdef USE_INSTANCING
float pSy = length(instanceMatrix[1].xyz)${e?" * sign(dot(cross(instanceMatrix[0].xyz, instanceMatrix[1].xyz), instanceMatrix[2].xyz))":""};
#else
float pSy = 1.;
#endif
vPl = vec3(position.x, position.z, position.y * pSy + aLook.y);`),i.fragmentShader=i.fragmentShader.replace("#include <common>",`#include <common>
uniform sampler2D poleAtlas;
uniform vec3 poleDust;
varying vec4 vLook;
varying vec3 vPl;
`+(e?`varying float vFresh;
`:"")+_).replace("#include <color_fragment>",`#include <color_fragment>
`+R).replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, .45, poleShine);`).replace("#include <metalnessmap_fragment>",`#include <metalnessmap_fragment>
metalnessFactor = max(metalnessFactor, poleMetal);`)},u.customProgramCacheKey=()=>e?"bombay-pole-wood-cap":"bombay-pole-wood",u.userData.look=n,u}function Q(s,{attr:h,far:e,all:u=!1,extra:n="",roughness:i=.9,side:r=s.FrontSide,key:m}){const f=new s.MeshStandardMaterial({vertexColors:!0,roughness:i,side:r}),a={foldFar:{value:e}};return f.onBeforeCompile=g=>{Object.assign(g.uniforms,a),g.vertexShader=g.vertexShader.replace("#include <common>",`#include <common>
attribute float ${h};
uniform float foldFar;
${n?"attribute float aKeep;":""}`).replace("#include <begin_vertex>",`#include <begin_vertex>
#ifdef USE_INSTANCING
if (${u?"true":h+" > .5"} && distance((modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz, cameraPosition) > foldFar) transformed = vec3(0.);
${n}
#endif`)},f.customProgramCacheKey=()=>m,f.userData.fold=a,f}export{G as ATLAS,I as GRASS,F as LOOK,X as baseGeometry,Z as baseMaterial,H as drawAtlas,Q as foldMaterial,V as hardwareGeometry,j as poleFacing,W as poleGrass,U as poleLooks,K as roadNet,Y as shaftGeometry,J as woodMaterial};
