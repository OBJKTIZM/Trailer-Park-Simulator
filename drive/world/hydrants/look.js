const w={detFar:120,markFar:90,bollards:{share:.25,corner:11,edge:3.5,r:.075,h:.95,sink:.15,ring:1.1},marker:{r:.07,h:.022,off:.15,reach:22},colour:14267450,cap:13214260,iron:3812902,fresh:9209728,chain:5920336,deep:1446415},F=.09,G=.76,S=10,M={paint:0,cap:1,bolt:2,iron:3,chain:4,post:5},U=e=>{const t=Math.sin(e*127.1+311.7)*43758.5453;return t-Math.floor(t)};function I(){return{p:[],n:[],c:[],w:[],d:[],i:[],l:[],cur:0}}function L(e,t){const o=new e.Color(t);return[o.r,o.g,o.b]}function N(e,t,o,n,d,r){return e.p.push(...t),e.n.push(...o),e.c.push(...n),e.w.push(d),e.d.push(r),e.l.push(e.cur),e.p.length/3-1}function A(e,t,o,n,d,r,{top:m=null,bottom:i=null,phase:x=0,topDet:u=r}={}){const a=[];for(let l=0;l+1<t.length;l++){const f=t[l+1][0]-t[l][0],h=t[l+1][1]-t[l][1],y=Math.hypot(f,h)||1;a.push([h/y,-f/y])}const c=(l,f)=>{if(t[l][2]||l===0||l===t.length-1)return a[f];const y=a[l-1],v=a[l],b=y[0]+v[0],g=y[1]+v[1],p=Math.hypot(b,g)||1;return[b/p,g/p]};for(let l=0;l+1<t.length;l++){const f=e.p.length/3;for(const h of[l,l+1]){const[y,v]=t[h],[b,g]=c(h,l);for(let p=0;p<=o;p++){const k=p/o*Math.PI*2+x,z=Math.sin(k),D=Math.cos(k);N(e,[y*z,v,y*D],[b*z,g,b*D],n,d,r)}}for(let h=0;h<o;h++){const y=f+h,v=y+1,b=f+o+1+h,g=b+1;e.i.push(y,v,g,y,g,b)}}const s=(l,f,[h,y])=>{const[v,b]=t[l],g=e.p.length/3;for(let p=0;p<o;p++){const k=p/o*Math.PI*2+x;N(e,[v*Math.sin(k),b,v*Math.cos(k)],[0,f,0],h,y,f>0?u:r)}for(let p=1;p+1<o;p++)f>0?e.i.push(g,g+p,g+p+1):e.i.push(g,g+p+1,g+p)};return m&&s(t.length-1,1,m),i&&s(0,-1,i),e}function B(e,t,o,n){const d=new e.Vector3,r=new e.Matrix3().getNormalMatrix(n),m=t.p.length/3;for(let i=0;i<o.p.length;i+=3)d.set(o.p[i],o.p[i+1],o.p[i+2]).applyMatrix4(n),t.p.push(d.x,d.y,d.z),d.set(o.n[i],o.n[i+1],o.n[i+2]).applyMatrix3(r).normalize(),t.n.push(d.x,d.y,d.z);t.c.push(...o.c),t.w.push(...o.w),t.d.push(...o.d);for(const i of o.l)t.l.push(i||t.cur);for(const i of o.i)t.i.push(i+m);return t}function P(e,t,o,n,d,r,m){const i=[0];for(let u=1;u<t.length;u++)i.push(i[u-1]+Math.hypot(...t[u].map((a,c)=>a-t[u-1][c])));const x=e.p.length/3;for(let u=0;u<t.length;u++){const a=t[Math.max(0,u-1)],c=t[Math.min(t.length-1,u+1)];let s=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];const l=Math.hypot(...s);s=s.map(b=>b/l);let f=Math.abs(s[1])<.9?[0,1,0]:[1,0,0],h=[s[1]*f[2]-s[2]*f[1],s[2]*f[0]-s[0]*f[2],s[0]*f[1]-s[1]*f[0]];const y=Math.hypot(...h);h=h.map(b=>b/y);const v=[s[1]*h[2]-s[2]*h[1],s[2]*h[0]-s[0]*h[2],s[0]*h[1]-s[1]*h[0]];for(let b=0;b<n;b++){const g=b/n*Math.PI*2,p=h.map((k,z)=>k*Math.cos(g)+v[z]*Math.sin(g));N(e,t[u].map((k,z)=>k+p[z]*o),p,d,r+Math.min(.99,i[u]/i[i.length-1])*.99,m)}}for(let u=0;u+1<t.length;u++)for(let a=0;a<n;a++){const c=x+u*n+a,s=x+u*n+(a+1)%n,l=c+n,f=s+n;e.i.push(c,s,f,c,f,l)}return e}function $(e,t,o,n,d,r){const m=[];for(let i=0;i<t;i++){const x=U(i*3.7+1.3);m.push(d+(i%2?.006+.018*x:.03+.06*x)+(i===3?.03:0))}for(let i=0;i<t;i++){const x=i/t*Math.PI*2,u=(i+1)/t*Math.PI*2,a=m[i],c=m[(i+1)%t],s=Math.sin(x),l=Math.cos(x),f=Math.sin(u),h=Math.cos(u),y=(p,k,z,D,O,X,Y)=>{const j=e.p.length/3;for(const[V,W]of[[p,O[0]],[k,O[1]],[z,O[1]],[D,O[0]]])N(e,V,W,X,Y,0);e.i.push(j,j+1,j+2,j,j+2,j+3)},v=d-.004;y([o*s,v,o*l],[o*f,v,o*h],[o*f,c,o*h],[o*s,a,o*l],[[s,0,l],[f,0,h]],r.paint,M.paint),y([n*f,v,n*h],[n*s,v,n*l],[n*s,a-.004,n*l],[n*f,c-.004,n*h],[[-f,0,-h],[-s,0,-l]],r.iron,M.iron);const b=.55,g=(p,k)=>{const z=Math.hypot(1,b);return[p*b/z,1/z,k*b/z]};y([o*s,a,o*l],[o*f,c,o*h],[n*f,c-.004,n*h],[n*s,a-.004,n*l],[g(s,l),g(f,h)],r.fresh,M.iron)}return e}function _(e,t,{y:o=0,scale:n=1,shift:d=null}={}){const r=new e.BufferGeometry,m=new Float32Array(t.p.length);for(let x=0;x<t.p.length;x+=3){const u=d?d(x/3):[0,o,0];m[x]=(t.p[x]+u[0])*n,m[x+1]=(t.p[x+1]+u[1])*n,m[x+2]=(t.p[x+2]+u[2])*n}const i=new Float32Array(t.p.length/3*4);for(let x=0,u=0;x<t.p.length;x+=3,u++)i.set([t.p[x],t.p[x+1],t.p[x+2],t.w[u]],u*4);return r.setAttribute("position",new e.BufferAttribute(m,3)),r.setAttribute("normal",new e.Float32BufferAttribute(t.n,3)),r.setAttribute("color",new e.Float32BufferAttribute(t.c,3)),r.setAttribute("aLocal",new e.BufferAttribute(i,4)),r.setAttribute("aDet",new e.BufferAttribute(new Uint8Array(t.d),1,!1)),r.setAttribute("aLoose",new e.BufferAttribute(new Uint8Array(t.l.length?t.l:t.d.length),1,!1)),r.setIndex(t.p.length/3>65535?t.i:new e.Uint16BufferAttribute(t.i,1)),r.computeBoundingSphere(),r}function T(e,t){const o={paint:L(e,w.colour),cap:L(e,w.cap),iron:L(e,w.iron),fresh:L(e,w.fresh),chain:L(e,w.chain),deep:L(e,w.deep)},n=(a,c,s,l=0,f=0,h=0)=>new e.Matrix4().makeRotationFromEuler(new e.Euler(l,f,h,"YXZ")).setPosition(a,c,s);n.THREE=e;const d=(a,c,s,l,f=0)=>B(e,a,A(I(),[[.014,-.004],[.011,.014,!0]],4,o.paint,M.bolt,1,{top:[o.paint,M.bolt],phase:Math.PI/4}),n(c,s,l,0,f)),r=I();A(r,[[.17,-.03],[.17,.045,!0],[.132,.05,!0],[.13,F,!0],[.124,F]],S,o.paint,M.paint,0);for(let a=0;a<6;a++){const c=a/6*Math.PI*2+Math.PI/6;d(r,Math.sin(c)*.152,.047,Math.cos(c)*.152,c)}$(r,S,.124,.098,F,o);{const a=r.p.length/3;for(let c=0;c<S;c++){const s=c/S*Math.PI*2;N(r,[.1*Math.sin(s),F-.012,.1*Math.cos(s)],[0,1,0],o.deep,M.iron,0)}for(let c=1;c+1<S;c++)r.i.push(a,a+c,a+c+1)}const m=I();A(m,[[.13,F],[.124,.31],[.137,.33,!0],[.137,.5,!0],[.124,.528,!0]],S,o.paint,M.paint,0,{top:[o.deep,M.iron],bottom:[o.fresh,M.iron],topDet:1}),m.cur=1,C(m,o,d,n),m.cur=0;const i=(a,c,s,l,f)=>{const h=I();return A(h,[[s,.09],[s,l-.004]],8,o.paint,M.paint,0),h.cur=2,K(e,h,o,s,l,f,n),B(e,m,h,q(e,a,c))};for(const[a,c,s,l,f]of Z)i(a,c,s,l,f);const x=(F+G)/2,u=a=>a.i.filter((c,s)=>s%3===0&&a.d[c]).length;return{stump:_(e,r,{scale:t}),top:_(e,m,{y:-x,scale:t}),topMid:x*t,topH:(G-F)*t,height:G*t,stub:F*t,det:u(r)+u(m)}}const Z=[[Math.PI/2,.44,.046,.2,.056],[-Math.PI/2,.44,.046,.2,.056],[0,.4,.068,.21,.083]],q=(e,t,o)=>new e.Matrix4().makeRotationY(t).multiply(new e.Matrix4().makeTranslation(0,o,0)).multiply(new e.Matrix4().makeRotationX(Math.PI/2));function C(e,t,o,n,d=!1){A(e,[[.124,.528],[.158,.548,!0],[.158,.585,!0],[.128,.628],[.078,.703],[.042,.718,!0]],S,t.paint,M.paint,0,{top:[t.paint,M.paint],bottom:d?[t.deep,M.iron]:null}),B(n.THREE,e,A(I(),[[.034,.712],[.03,.76,!0]],5,t.cap,M.cap,0,{top:[t.cap,M.cap]}),n(0,0,0));for(let r=0;r<6;r++){const m=r/6*Math.PI*2;o(e,Math.sin(m)*.146,.583,Math.cos(m)*.146,m)}}function K(e,t,o,n,d,r,m,i=!1){A(t,[[r,d-.004],[r*.92,d+.032]],8,o.cap,M.cap,0,{top:[o.cap,M.cap],bottom:i?[o.deep,M.iron]:null,phase:Math.PI/8}),B(e,t,A(I(),[[r*.4,0],[r*.34,.022,!0]],5,o.cap,M.bolt,1,{top:[o.cap,M.bolt]}),m(0,d+.03,0)),P(t,[[0,d+.012,r*.95],[.012,d-.02,r+.05],[.022,d-.07,r+.055],[.03,.125,n+.03]],.005,3,o.chain,M.chain,1)}function H(e,t){const o={paint:L(e,w.colour),cap:L(e,w.cap),iron:L(e,w.iron),fresh:L(e,w.fresh),chain:L(e,w.chain),deep:L(e,w.deep)},n=(l,f,h,y=0,v=0,b=0)=>new e.Matrix4().makeRotationFromEuler(new e.Euler(y,v,b,"YXZ")).setPosition(l,f,h);n.THREE=e;const d=(l,f,h,y,v=0)=>B(e,l,A(I(),[[.014,-.004],[.011,.014,!0]],4,o.paint,M.bolt,1,{top:[o.paint,M.bolt],phase:Math.PI/4}),n(f,h,y,0,v)),r=I();r.cur=1,C(r,o,d,n,!0);const[m,i,x,u,a]=Z[0],c=I();c.cur=2,K(e,c,o,x,u,a,n,!0),r.cur=0,B(e,r,c,q(e,m,i));const s={};for(const l of[1,2]){const f=[1/0,1/0,1/0],h=[-1/0,-1/0,-1/0];for(let g=0;g<r.l.length;g++)if(r.l[g]===l)for(let p=0;p<3;p++)f[p]=Math.min(f[p],r.p[g*3+p]),h[p]=Math.max(h[p],r.p[g*3+p]);const y=l===2?[u+.014,i,0]:f.map((g,p)=>(g+h[p])/2),v=[];let b=0;for(let g=0;g<r.l.length;g++)if(r.l[g]===l){const p=[0,1,2].map(k=>(r.p[g*3+k]-y[k])*t);v.push(...p),b=Math.max(b,Math.hypot(...p))}s[l]={at:y,pts:new Float32Array(v),r:b}}return{geo:_(e,r,{scale:t,shift:l=>s[r.l[l]].at.map(f=>-f)}),groups:s}}function E(e){const t=w.bollards,o=I();return A(o,[[t.r,-t.sink],[t.r,t.h-.05],[t.r*.72,t.h-.012],[t.r*.28,t.h,!0]],8,L(e,w.colour),M.post,0,{top:[L(e,w.colour),M.post]}),_(e,o)}const J=/^(residential|primary)$/;function tt(e,t){const o=t?.meta?.frame?.viewer,n=e?.streets?.rows;if(!o||!n)return null;const d=.3048,r=[];for(const m of n)if(!(!J.test(m.kind||"")||m.surface!=="asphalt"))for(let i=0;i+1<m.pts.length;i++){const[x,u,a]=m.pts[i],[c,s,l]=m.pts[i+1];a>0&&l>0&&(x!==c||u!==s)&&r.push([o.ax*x+o.bx,o.az*u+o.bz,o.ax*c+o.bx,o.az*s+o.bz,a*d/2,l*d/2])}return(m,i)=>{let x=null;for(const[u,a,c,s,l,f]of r){const h=c-u,y=s-a,v=h*h+y*y,b=Math.min(1,Math.max(0,((m-u)*h+(i-a)*y)/v)),g=u+h*b,p=a+y*b,k=Math.hypot(m-g,i-p);if(!x||k<x.d){const z=Math.sqrt(v);x={at:[g,p],d:k,dir:[h/z,y/z],half:l+(f-l)*b}}}return x}}function et(e,t,o){const n=w.bollards,d=w.marker,r=[],m=[],i=[];for(const a of e){const c=o?.(a.x,a.z);let s=null;if(c&&c.d<d.reach){s=Math.atan2(c.at[0]-a.x,c.at[1]-a.z);const h=a.x-c.at[0],y=a.z-c.at[1],v=Math.hypot(h,y)||1;m.push({i:a.i,x:c.at[0]+h/v*d.off,z:c.at[1]+y/v*d.off,yaw:Math.atan2(c.dir[0],c.dir[1])})}r.push(s);const l=t?t.corner(a.x,a.z):1/0,f=t?t.clear(a.x,a.z,!1,!0):1/0;(!t||l<n.corner||f<n.edge)&&i.push({it:a,corner:l<n.corner,rank:U(a.seed*91.7+3.1)})}const x=Math.round(e.length*n.share);i.sort((a,c)=>a.rank-c.rank);const u=[];for(const{it:a,corner:c}of i.slice(0,x)){const s=r[a.i]??a.yaw,f=c||U(a.seed*13.3)<.4?[[-80,n.ring],[0,n.ring+.15],[80,n.ring]]:[[-50,n.ring],[50,n.ring]];for(const[h,y]of f)for(let v=y;v>=.75;v-=.1){const b=s+h*Math.PI/180,g=a.x+Math.sin(b)*v,p=a.z+Math.cos(b)*v;if(!t||t.clear(g,p,!1,!0)>.25){u.push({i:a.i,x:g,z:p});break}}}return{faces:r,markers:m,bollards:u}}const Q=`
{
  vec3 P = vLocal.xyz; float part = floor(vLocal.w + .001), along = fract(vLocal.w);
  float sd = vLook.x, age = vLook.y, kind = vLook.z, up = normalize(vObjN).y;
  vec3 rust = mix(hlin(vec3(.22, .12, .07)), hlin(vec3(.46, .25, .12)), hn(P * 90. + sd * 31.));
  vec3 dust = hlin(vec3(.62, .55, .45));
  vec3 col = diffuseColor.rgb;
  if (kind > 1.5) {   // the road marker: blue, its bevel the reflectors, tyre grime on its top
    col = up > .93 ? hlin(vec3(.13, .26, .6)) : hlin(vec3(.3, .55, 1.));
    col = mix(col, dust * .7, .35 * smoothstep(.45, .85, hn(P * 260. + sd * 7.)) * step(.93, up));
    hRough = .25;
  } else if (part > 3.5 && part < 4.5) {   // a chain: its links, grey steel going rusty
    float l = abs(fract(along * 11.) - .5);
    col = mix(col, rust, .5 * hn(P * 210. + sd));
    col *= .5 + .9 * smoothstep(.1, .3, l);
    hRough = .55;
  } else if (part > 2.5 && part < 3.5) {   // bare iron: the inside, the fracture
    col *= .78 + .44 * hn(P * 170. + sd * 3.);
    col = mix(col, rust, .25 * hn(P * 60.));
    hRough = .85;
  } else {   // paint: the body, the caps, the bolts, a bollard
    float n1 = hn(P * 42. + sd * 17.), n2 = hn(P * 115. + sd * 5.);
    float low = 1. - smoothstep(0., .4, P.y);
    float amt = .04 + .14 * age + .12 * low + (part > .5 && part < 1.5 ? .1 : 0.) + (part > 1.5 && part < 2.5 ? .4 : 0.);
    float chip = smoothstep(1. - amt, 1. - amt + .03, n1 * .62 + n2 * .38);
    // the sun: the tops faded toward a chalky pale yellow
    float fade = smoothstep(.25, .95, up) * (.35 + .55 * age);
    col = mix(col, vec3(dot(col, vec3(.3, .55, .15))) * vec3(1.25, 1.12, .78) + .05, fade * .55);
    col *= .9 + .16 * n2;
    // rust bleeding in drip lines down from the caps and the bolts (a bollard: up from its foot)
    float bl = 0.;
    if (kind < .5) {
      bl += hstreak(P, 1.5708, .405, .3, .05, .13, sd) + hstreak(P, -1.5708, .405, .3, .05, .13, sd + 1.) + hstreak(P, 0., .34, .26, .065, .13, sd + 3.);
      for (int k = 0; k < 6; k++) {
        float a = float(k) * 1.0472;
        bl += .8 * hstreak(P, a, .58, .2, .022, .14, sd + float(k));
        bl += hstreak(P, a + .5236, .05, .08, .03, .17, sd + float(k) * 2.);
      }
      if (part > .5 && part < 1.5) bl += .5 * smoothstep(.55, .8, hn(P * 120. + sd));   // the caps' rims
    } else {
      bl = (1. - smoothstep(.0, .14 + .1 * hn(vec3(atan(P.x, P.z) * 3., 0., sd)), P.y)) * .8;
      if (fract(sd * 7.3) > .5 && P.y > .72 && P.y < .8) col = mix(hlin(vec3(.86, .86, .82)), col, .25 * n2);   // a reflective band on some
    }
    bl = clamp(bl * (.45 + .9 * age), 0., 1.);
    col = mix(col, rust * 1.1, bl * .75);
    col = mix(col, rust * mix(.55, 1., n2), chip);
    hRough = max(chip, bl * .6);
    // dust splashed up from the ground: a ragged edge, flecks above it
    float edge = .11 + .09 * hn(vec3(atan(P.x, P.z) * 2.5, 0., sd * 9.)) + .05 * age;
    float dd = 1. - smoothstep(edge - .06, edge + .02, P.y);
    float fleck = step(.78, hn(P * 150. + sd)) * (1. - smoothstep(edge, edge + .22, P.y));
    col = mix(col, dust * (.75 + .3 * n1), clamp(dd * .8 + fleck * .5, 0., .9));
  }
  diffuseColor.rgb = col;
}`,R=`
uniform float uClay;
varying vec4 vLocal; varying vec4 vLook; varying vec3 vObjN;
float hRough = 0.;
vec3 hlin(vec3 c) { return pow(c, vec3(2.2)); }
float hh(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hn(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hh(i), hh(i + vec3(1, 0, 0)), f.x), mix(hh(i + vec3(0, 1, 0)), hh(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hh(i + vec3(0, 0, 1)), hh(i + vec3(1, 0, 1)), f.x), mix(hh(i + vec3(0, 1, 1)), hh(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// rust running down from a source at angle a0 (rad about the barrel, +z 0, +x pi/2) and height y0, for len m, w m wide at radius r
float hstreak(vec3 P, float a0, float y0, float len, float w, float r, float sd) {
  float dy = y0 - P.y;
  if (dy < 0. || dy > len) return 0.;
  float a = atan(P.x, P.z), da = abs(mod(a - a0 + 3.14159265, 6.2831853) - 3.14159265) * r;
  float fall = 1. - dy / len, lines = hn(vec3(a * 38. + sd * 13., P.y * 2.5, sd));
  return smoothstep(w, w * .3, da) * fall * smoothstep(.35, .75, lines + .25 * fall);
}`;function ot(e){const t=new e.MeshStandardMaterial({vertexColors:!0,roughness:.55,metalness:.1,envMapIntensity:.5}),o={uDetFar:{value:w.detFar},uMarkFar:{value:w.markFar},uClay:{value:0}};return t.onBeforeCompile=n=>{Object.assign(n.uniforms,o),n.vertexShader=n.vertexShader.replace("#include <common>",`#include <common>
attribute vec4 aLocal, aLook;
attribute float aDet, aLoose;
uniform float uDetFar, uMarkFar;
varying vec4 vLocal; varying vec4 vLook; varying vec3 vObjN;`).replace("#include <begin_vertex>",`#include <begin_vertex>
vLocal = aLocal; vLook = aLook; vObjN = objectNormal;
#ifdef USE_INSTANCING
{ float dc = distance((modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz, cameraPosition);
  if ((aDet > .5 && dc > uDetFar) || (aLook.z > 1.5 && dc > uMarkFar)) transformed = vec3(0.);
  // H3: a top that shed its bonnet and caps (aLook.w 1) folds them; a loose piece (2 the bonnet, 3 a cap) shows only its own
  if ((aLook.w > .5 && aLook.w < 1.5 && aLoose > .5) || (aLook.w > 1.5 && abs(aLoose - (aLook.w - 1.)) > .5)) transformed = vec3(0.); }
#endif`),n.fragmentShader=n.fragmentShader.replace("#include <common>",`#include <common>
`+R).replace("#include <color_fragment>",`#include <color_fragment>
if (uClay < .5) `+Q).replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, .95, hRough);`)},t.customProgramCacheKey=()=>"bombay-hydrant-look",t.userData.clay="tint",t.userData.uClay=o.uClay,t.userData.look=o,t}function at(e,t){const o=new Float32Array(t.length*4);return t.forEach((n,d)=>o.set(n,d*4)),new e.InstancedBufferAttribute(o,4)}export{w as LOOKH,Z as NOZZLES,M as PART,F as STUB,G as TALL,T as hydrantGeo,at as lookAttr,ot as lookMaterial,H as looseGeo,E as postGeo,et as siteHydrants,tt as streetLines};
