const O=.3048,P={lod:150,baseFar:90,street:7.62,share:{strips:.45,stripsBack:.08,flyers:.28,layered:.4,tags:.85,staples:.45,tufts:[.3,.75]},dust:[.55,.48,.39],base:{r:.42,top:.06,sink:.05},collar:.9},k=i=>{const h=Math.sin(i*127.1+311.7)*43758.5453;return h-Math.floor(h)};function R(i,h,e){const g=e?.meta?.frame?.viewer,a=(l,n)=>[g.ax*l+g.bx,g.az*n+g.bz],p=g?(h?.meta?.streets?.rows||[]).filter(l=>l.kind==="residential"||l.kind==="primary").map(l=>l.pts.map(([n,s,,o])=>[...a(n,s),o*.3048/2])):[];return i.poles.map(l=>{let n=1/0,s=null;for(const u of p)for(let b=0;b+1<u.length;b++){const[x,t,r]=u[b],[m,c,f]=u[b+1],d=m-x,v=c-t,y=d*d+v*v||1,w=Math.min(1,Math.max(0,((l.x-x)*d+(l.z-t)*v)/y)),S=x+d*w,M=t+v*w,A=Math.hypot(l.x-S,l.z-M)-(r+(f-r)*w);A<n&&(n=A,s=[S,M])}let o=l.arm;if(s){const u=s[0]-l.x,b=s[1]-l.z,x=Math.hypot(u,b);x>.3&&(o=[u/x,b/x])}return{face:Math.atan2(o[0],o[1]),edge:n}})}function _(i,h){const e=P.share;return i.poles.map((g,a)=>{const p=h?.[a]??{face:Math.atan2(g.arm[0],g.arm[1]),edge:1/0},l=p.edge<=P.street,n=o=>k(a*7.31+o*1.73);let s=0;return n(1)<(l?e.strips:e.stripsBack)&&(s|=1),l&&n(2)<e.flyers&&(s|=18,n(3)<e.layered&&(s|=4)),n(4)<e.tags&&(s|=8),n(5)<e.staples*(l?1.4:.5)&&(s|=16),[k(a*3.17+.5),-.3,p.face,s]})}function W(i,h,e){const a=[],p=[],l=[];for(let o=0;o<=8;o++){const u=o/8*Math.PI*2,b=Math.sin(u),x=Math.cos(u);a.push(h*b,1,h*x,e*b,0,e*x),p.push(b,0,x,b,0,x)}for(let o=0;o<8;o++){const u=o*2,b=u+1,x=u+3,t=u+2;l.push(u,b,t,b,x,t)}const n=a.length/3;for(let o=0;o<8;o++){const u=o/8*Math.PI*2;a.push(h*Math.sin(u),1,h*Math.cos(u)),p.push(0,1,0)}for(let o=1;o<7;o++)l.push(n,n+o,n+o+1);const s=new i.BufferGeometry;return s.setAttribute("position",new i.Float32BufferAttribute(a,3)),s.setAttribute("normal",new i.Float32BufferAttribute(p,3)),s.setIndex(l),s}function I(i,h,e){const g=[],a=[],p=[],l=[],n=[],s=new i.Color;for(const{geo:u,color:b,v:x=0}of h){const t=u.attributes.position,r=u.attributes.normal,m=g.length/3;s.set(b);const c=u.attributes.color;for(let d=0;d<t.count;d++)g.push(t.getX(d),t.getY(d),t.getZ(d)),a.push(r.getX(d),r.getY(d),r.getZ(d)),c&&s.setRGB(c.getX(d),c.getY(d),c.getZ(d),i.SRGBColorSpace),p.push(s.r,s.g,s.b),l.push(x);const f=u.index?u.index.array:[...Array(t.count).keys()];for(const d of f)n.push(d+m)}const o=new i.BufferGeometry;return o.setAttribute("position",new i.Float32BufferAttribute(g,3)),o.setAttribute("normal",new i.Float32BufferAttribute(a,3)),o.setAttribute("color",new i.Float32BufferAttribute(p,3)),o.setAttribute(e,new i.Float32BufferAttribute(l,1)),o.setIndex(n),o}function $(i,{outer:h,pinUp:e,neutralDown:g,armLen:a}){const p=new i.BoxGeometry(.09,.11,a),l=s=>new i.CylinderGeometry(.035,.045,.16,5,1,!0).translate(0,e,s),n=new i.CylinderGeometry(.042,.042,.09,5,1,!0).translate(0,-g,.17);return I(i,[{geo:p,color:7299666},{geo:l(-h),color:6175270,v:1},{geo:l(h),color:6175270,v:1},{geo:n,color:13617856,v:1}],"aDet")}function Y(i){const h=P.base,e=[0,h.top,0],g=[.27,.23,.18],a=[];for(let n=0;n<6;n++){const s=n/6*Math.PI*2+.3;e.push(Math.sin(s)*h.r,-h.sink,Math.cos(s)*h.r),g.push(.5,.45,.38)}for(let n=0;n<6;n++)a.push(0,1+n,1+(n+1)%6);const p=new i.BufferGeometry;p.setAttribute("position",new i.Float32BufferAttribute(e,3)),p.setAttribute("color",new i.Float32BufferAttribute(g,3)),p.setIndex(a),p.computeVertexNormals();const l=(n,s,o)=>{const u=[],b=[],x=Math.sin(n)*s,t=Math.cos(n)*s;for(let c=0;c<4;c++){const f=n+(c-1.5)*1.1+k(o*9+c)*.6,d=.1+.18*k(o*5+c*3),v=.07+.11*k(o+c*11),y=Math.cos(f)*.02,w=-Math.sin(f)*.02,S=x+(k(c*7+o)-.5)*.06,M=t+(k(c*13+o)-.5)*.06;u.push(S-y,0,M-w,S+y,0,M+w,S+Math.sin(f)*v,d,M+Math.cos(f)*v);const A=[.7,.63,.43].map(z=>z*(.85+.25*k(o*3+c))),T=[.33,.31,.2];b.push(...T,...T,...A)}const r=new i.BufferGeometry;r.setAttribute("position",new i.Float32BufferAttribute(u,3)),r.setAttribute("color",new i.Float32BufferAttribute(b,3)),r.computeVertexNormals();const m=r.attributes.normal;for(let c=0;c<m.count;c++)m.setXYZ(c,m.getX(c)*.4,.9,m.getZ(c)*.4);return r};return I(i,[{geo:p,v:0},{geo:l(.9,.3,1),v:1},{geo:l(3.9,.27,2),v:2}],"aTuft")}const B={size:512,fly:[128,176],tagY:384,tag:[128,80]};function K(i=globalThis.document){if(!i?.createElement)return null;const h=i.createElement("canvas");h.width=h.height=B.size;const e=h.getContext("2d");if(!e?.save||!e.createLinearGradient||!e.ellipse)return null;let g=17;const a=()=>(g=g*16807%2147483647,g/2147483647),[p,l]=B.fly,n=(t,r,m,c,f,d=7)=>{e.fillStyle=f;for(let v=0;v<c;v++){let y=t;const w=t+m*(.6+.4*a());for(;y<w;){const S=3+a()*9;e.fillRect(y,r+v*d,S,2),y+=S+2+a()*3}}},s=(t,r,m,c,f,d,v)=>{for(let y=0;y<f;y++){const w=t+y*m/f;if(!v(y)){e.clearRect(w+1,r,m/f-1,c+2);continue}e.strokeStyle="rgba(0,0,0,0.25)",e.beginPath(),e.moveTo(w,r),e.lineTo(w,r+c),e.stroke(),e.save(),e.translate(w+m/f/2+1,r+c-2),e.rotate(-Math.PI/2),e.fillStyle=d;for(let S=0;S<c-6;S+=4)e.fillRect(S,-1,2.5,1.6);e.restore()}},o=(t,r,m,c,f="bold")=>{e.fillStyle=c,e.font=`${f} ${m}px Arial, Helvetica, sans-serif`,e.textAlign="center",e.textBaseline="middle";let d=m;for(;e.measureText(t).width>p-18&&d>8;)d--,e.font=`${f} ${d}px Arial, Helvetica, sans-serif`;e.fillText(t,p/2,r)};[{paper:"#f2e7a8",draw(){o("LOST DOG",22,24,"#222"),e.fillStyle="#333",e.beginPath(),e.ellipse(64,78,30,15,0,0,7),e.fill(),e.beginPath(),e.ellipse(96,62,12,10,.3,0,7),e.fill(),e.fillRect(40,86,6,22),e.fillRect(52,88,6,20),e.fillRect(74,88,6,20),e.fillRect(84,86,6,22),e.fillRect(28,66,14,4),e.beginPath(),e.ellipse(102,54,5,9,-.5,0,7),e.fill(),n(16,120,96,3,"#444"),s(8,146,112,26,7,"#444",t=>t%3!==1)}},{paper:"#f6b98c",draw(){o("YARD SALE",24,22,"#5a1c10"),o("SAT  SUN",52,16,"#5a1c10"),e.fillStyle="#5a1c10",e.beginPath(),e.moveTo(24,92),e.lineTo(82,92),e.lineTo(82,78),e.lineTo(106,100),e.lineTo(82,122),e.lineTo(82,108),e.lineTo(24,108),e.fill(),n(16,136,96,4,"#6a2a1a")}},{paper:"#1c1c22",draw(){e.fillStyle="#d23a2a",e.beginPath();for(let t=0;t<24;t++){const r=t/24*Math.PI*2,m=t%2?26:44;e.lineTo(64+Math.cos(r)*m,74+Math.sin(r)*m)}e.fill(),o("LIVE",74,22,"#f4efe0"),o("BAND NIGHT",22,20,"#f4efe0"),e.fillStyle="#e8c860",e.beginPath(),e.ellipse(64,136,13,11,0,0,7),e.fill(),e.fillRect(61,104,6,24),n(16,158,96,2,"#bbb")}},{paper:"#f4f1ea",draw(){o("FOR RENT",22,24,"#1d3d7a"),e.strokeStyle="#1d3d7a",e.lineWidth=3,e.beginPath(),e.moveTo(36,78),e.lineTo(64,52),e.lineTo(92,78),e.moveTo(42,74),e.lineTo(42,104),e.lineTo(86,104),e.lineTo(86,74),e.stroke(),e.strokeRect(58,86,12,18),o("2 BR  YARD",118,13,"#333"),n(16,128,96,2,"#555"),s(8,146,112,26,8,"#1d3d7a",t=>t>2)}},{paper:"#bfe0e8",draw(){o("ART WALK",22,24,"#13425a"),e.fillStyle="#f0b030",e.beginPath(),e.arc(64,82,20,0,7),e.fill(),e.strokeStyle="#f0b030",e.lineWidth=3;for(let t=0;t<12;t++){const r=t/12*Math.PI*2;e.beginPath(),e.moveTo(64+Math.cos(r)*26,82+Math.sin(r)*26),e.lineTo(64+Math.cos(r)*36,82+Math.sin(r)*36),e.stroke()}n(16,130,96,4,"#234")}},{paper:"#d8eccb",draw(){o("GUITAR",20,22,"#1f4a1a"),o("LESSONS",44,20,"#1f4a1a"),e.strokeStyle="#1f4a1a",e.lineWidth=2;for(let t=0;t<6;t++)e.beginPath(),e.moveTo(22,64+t*7),e.lineTo(106,64+t*7),e.stroke();e.fillStyle="#1f4a1a";for(let t=0;t<7;t++)e.fillRect(26+t*11,62+t*3%6*7,5,4);n(16,112,96,3,"#2e4a2a"),s(8,146,112,26,6,"#1f4a1a",t=>t!==0&&t!==4)}},{paper:"#f0d8f0",draw(){o("MISSING CAT",22,18,"#4a1450"),e.fillStyle="#333",e.beginPath(),e.ellipse(64,92,20,24,0,0,7),e.fill(),e.beginPath(),e.arc(64,60,13,0,7),e.fill(),e.beginPath(),e.moveTo(53,54),e.lineTo(55,40),e.lineTo(62,50),e.moveTo(66,50),e.lineTo(73,40),e.lineTo(75,54),e.fill(),e.fillRect(80,104,18,4),n(16,126,96,2,"#444"),s(8,146,112,26,7,"#4a1450",t=>t<5)}},{paper:"#f5f5e8",draw(){o("BIKE",20,24,"#222"),o("FOR SALE",44,18,"#222"),e.strokeStyle="#222",e.lineWidth=3,e.beginPath(),e.arc(38,96,17,0,7),e.stroke(),e.beginPath(),e.arc(92,96,17,0,7),e.stroke(),e.beginPath(),e.moveTo(38,96),e.lineTo(58,72),e.lineTo(84,72),e.lineTo(92,96),e.moveTo(58,72),e.lineTo(66,96),e.lineTo(84,72),e.moveTo(54,66),e.lineTo(64,66),e.stroke(),n(16,126,96,2,"#444"),s(8,146,112,26,8,"#222",t=>t%2===0||t===7)}}].forEach((t,r)=>{const m=r%4*p,c=Math.floor(r/4)*l,f=4;e.save(),e.translate(m+f,c+f),e.beginPath(),e.rect(0,0,p-f*2,l-f*2),e.clip(),e.fillStyle=t.paper,e.fillRect(0,0,p,l),e.save(),e.translate(-f/2,-f/2),e.scale((p-f*2)/p+.03,(l-f*2)/l+.03),t.draw(),e.restore(),e.globalCompositeOperation="source-atop",e.fillStyle=`rgba(246, 238, 210, ${.28+.25*a()})`,e.fillRect(0,0,p,l);const d=e.createLinearGradient(0,0,0,l);d.addColorStop(0,"rgba(250,244,220,0.35)"),d.addColorStop(1,"rgba(250,244,220,0)"),e.fillStyle=d,e.fillRect(0,0,p,l);for(let y=0;y<4;y++)e.fillStyle=`rgba(120, 90, 40, ${.06+.08*a()})`,e.beginPath(),e.ellipse(a()*p,a()*l,6+a()*16,4+a()*12,a()*3,0,7),e.fill();e.strokeStyle="rgba(0,0,0,0.12)",e.lineWidth=1,e.beginPath(),e.moveTo(0,l*(.45+.1*a())),e.lineTo(p,l*(.45+.1*a())),e.stroke(),e.globalCompositeOperation="destination-out",e.fillStyle="#000";const v=r%3===0?6:3;for(let y=0;y<v;y++){const w=a()*4|0,S=a(),M=p-f*2,A=l-f*2,[T,z]=w===0?[S*M,0]:w===1?[M,S*A]:w===2?[S*M,A]:[0,S*A];e.beginPath();const L=5+a()*(r%3===0?22:12);for(let F=0;F<9;F++){const C=F/9*Math.PI*2,N=L*(.55+.6*a());e.lineTo(T+Math.cos(C)*N,z+Math.sin(C)*N)}e.fill()}r%2===1&&(e.beginPath(),e.moveTo(p,l*.55),e.lineTo(p*.55,l),e.lineTo(p,l),e.fill()),e.globalCompositeOperation="source-over",e.fillStyle="rgba(70, 66, 60, 0.9)",e.fillRect(10,6,10,2),e.fillRect(p-f*2-22,7,10,2),e.restore()});const[b,x]=B.tag;for(let t=0;t<4;t++){const r=t*b+8,m=B.tagY+10,c=b-16,f=x-20,d=e.createLinearGradient(r,m,r,m+f);if(d.addColorStop(0,"#c9ccce"),d.addColorStop(1,"#8e9194"),e.fillStyle=d,e.fillRect(r,m,c,f),e.strokeStyle="#6e7174",e.lineWidth=2,e.strokeRect(r+1,m+1,c-2,f-2),e.fillStyle="#3a3c3e",e.beginPath(),e.arc(r+8,m+f/2,3,0,7),e.arc(r+c-8,m+f/2,3,0,7),e.fill(),t<3){e.font='bold 30px "Courier New", monospace',e.textAlign="center",e.textBaseline="middle";const v=String(100+(a()*900|0))+(t===1?"A":"");e.fillStyle="#f2f4f5",e.fillText(v,r+c/2+1,m+f/2+1),e.fillStyle="#4a4d50",e.fillText(v,r+c/2,m+f/2)}e.globalCompositeOperation="source-atop";for(let v=0;v<6;v++)e.fillStyle=`rgba(60, 50, 40, ${.1+.15*a()})`,e.fillRect(r+a()*c,m+a()*f,4+a()*20,2+a()*6);e.globalCompositeOperation="source-over"}return h}const G=`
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
}`,D=`
float poleShine = 0., poleMetal = 0.;
{
  float seed = vLook.x * 61.7, hm = vPl.z, fl = vLook.w;
  float th = atan(vPl.x, vPl.y), u = th * .145;   // round the pole (0 the south), and in m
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
  diffuseColor.rgb = c;
}`;function U(i,h){const e=new i.MeshStandardMaterial({color:7232585,roughness:.95}),g={poleAtlas:{value:h},poleDust:{value:new i.Color().setRGB(...P.dust,i.SRGBColorSpace)}};return e.onBeforeCompile=a=>{Object.assign(a.uniforms,g),a.vertexShader=a.vertexShader.replace("#include <common>",`#include <common>
attribute vec4 aLook;
varying vec4 vLook;
varying vec3 vPl;`).replace("#include <begin_vertex>",`#include <begin_vertex>
vLook = aLook;
#ifdef USE_INSTANCING
float pSy = length(instanceMatrix[1].xyz);
#else
float pSy = 1.;
#endif
vPl = vec3(position.x, position.z, position.y * pSy + aLook.y);`),a.fragmentShader=a.fragmentShader.replace("#include <common>",`#include <common>
uniform sampler2D poleAtlas;
uniform vec3 poleDust;
varying vec4 vLook;
varying vec3 vPl;
`+G).replace("#include <color_fragment>",`#include <color_fragment>
`+D).replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, .45, poleShine);`).replace("#include <metalnessmap_fragment>",`#include <metalnessmap_fragment>
metalnessFactor = max(metalnessFactor, poleMetal);`)},e.customProgramCacheKey=()=>"bombay-pole-wood",e.userData.look=g,e}function V(i,{attr:h,far:e,all:g=!1,extra:a="",roughness:p=.9,side:l=i.FrontSide,key:n}){const s=new i.MeshStandardMaterial({vertexColors:!0,roughness:p,side:l}),o={foldFar:{value:e}};return s.onBeforeCompile=u=>{Object.assign(u.uniforms,o),u.vertexShader=u.vertexShader.replace("#include <common>",`#include <common>
attribute float ${h};
uniform float foldFar;
${a?"attribute float aKeep;":""}`).replace("#include <begin_vertex>",`#include <begin_vertex>
#ifdef USE_INSTANCING
if (${g?"true":h+" > .5"} && distance((modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz, cameraPosition) > foldFar) transformed = vec3(0.);
${a}
#endif`)},s.customProgramCacheKey=()=>n,s.userData.fold=o,s}export{B as ATLAS,P as LOOK,Y as baseGeometry,K as drawAtlas,V as foldMaterial,$ as hardwareGeometry,R as poleFacing,_ as poleLooks,W as shaftGeometry,U as woodMaterial};
