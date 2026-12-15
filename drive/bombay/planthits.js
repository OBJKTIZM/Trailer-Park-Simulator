import{L_FENCE as ut,DT as pt}from"../van/world.js";import{LOOK as lt,BARK_COLOUR as Mt,tint as xt,tuneOf as vt,tuneGroup as yt,rng as wt}from"./plants.js";const j=.3048,bt={trees:["tree","tamarisk","mesquite","palm","dead"],minH:6,near:40,far:55,every:.25,snap:15e4,snapR:.2,snapMin:1e4,snapMax:6e5,soil:[.8,1.25],shudder:.1,leanMax:.4,fallAt:.65,cost:.35,force:.7,free:.3,kill:11,killLow:6,drag:.03,dragMax:.1,again:.3,leaves:3e3};function Pt({THREE:m,scene:D,world:f,drive:d,plants:k,green:Y=null,shake:Z=null,opts:J={}}){const n={...bt,...J},l=k.hit,{bodies:S,V:I,R:K}=f,N=new Set(n.trees),L=8,p=At(m,D,k.uniforms,n.leaves,k.state);let b=null,g=null,P=null,y=new Map,$=0,T=0,M=0;const A=new Map,F=(t,o)=>(t+32768)*65536+(o+32768),z=t=>(t.L+t.W)/4*j,V=t=>N.has(t.kind)&&!t.grown;function O(){for(const t of y.values())X(t);b=k.all(),g=new Map,P=new Float32Array(b.length).fill(1),y=new Map,A.clear();for(const t of b){const o=l.foot(t.id),a=F(Math.floor(o[0]/L),Math.floor(o[2]/L));let s=g.get(a);s||g.set(a,s=[]),s.push(t.id)}}const H=[];function _(t,o,a){H.length=0;for(let s=Math.floor((t-a)/L);s<=Math.floor((t+a)/L);s++)for(let e=Math.floor((o-a)/L);e<=Math.floor((o+a)/L);e++){const r=g.get(F(s,e));if(r)for(const u of r)H.push(u)}return H}let U=2004;const E=()=>(U=Math.imul(U,1664525)+1013904223>>>0)/4294967296;function Q(t){const o=b[t],a=l.foot(t),s=o.H*j,e=Math.min(.35,Math.max(.1,s*.022*1.4)),r=Math.min(1.6,s*.5),u=n.soil[0]+(n.soil[1]-n.soil[0])*E(),v=Math.min(n.snapMax,Math.max(n.snapMin,n.snap*(e/n.snapR)**2))*u,c={id:t,p:o,r:e,snap:v,lean:0,held:!1,touch:0,it:null},x=f.addBody(f.cylinder(r,e),[a[0],a[1]+r-.1,a[2]],null,{friction:.6,sensor:!0,layer:ut},{kind:"tree",solidity:.9,behaviour:"breakaway",tree:t});x.onHit=B=>tt(c,B),x.onTouch=()=>{c.held&&(c.touch=f.time)},c.it=x,y.set(t,c)}function X(t){t.it&&!t.it.removed&&f.remove(t.it),t.it=null,y.delete(t.id)}const W=(t,o)=>{t.it&&!t.it.removed&&(S.SetIsSensor(t.it.id,o),t.held=!o)};function tt(t,o){if(!t.it||l.fallen(t.id))return;const a=f.info[o.L.index],s=a.body.GetMotionProperties().GetInverseMass(),e=s>0?1/s:2086,r=Math.max(0,o.approach),u=.5*e*r*r;if(!t.held&&o.depth>.15+2*r*pt)return;let v=-o.n[0],c=-o.n[2];const x=Math.hypot(v,c)||1;if(v/=x,c/=x,l.poke(t.id,v,c,Math.min(.7,.15+r*.05)),r>1&&p.burst(t.p,l.foot(t.id),v,c,r,Math.min(80,10+r*4),.45),u>=t.snap)return et(t,v,c,r,o,e,t.snap*n.cost);if(u>t.snap*n.shudder){if(t.lean+=n.leanMax*(u-t.snap*n.shudder)/(t.snap*(1-n.shudder)),t.lean>n.fallAt)return et(t,v,c,r,o,e,t.snap*n.cost*.6);l.lean(t.id,v,c,t.lean)}t.held||W(t,!1),t.touch=f.time}function et(t,o,a,s,e,r,u){const v=f.info[e.L.index],c=s>0?s-Math.sqrt(Math.max(0,s*s-2*u/r)):0,x=S.GetLinearVelocity(v.id),B=x.GetX(),i=x.GetY(),h=x.GetZ(),w=Math.hypot(B,i,h)||1,R=Math.min(.5,.04*w)/w;S.AddImpulse(v.id,I(r*(c*e.n[0]-R*B),r*(c*e.n[1]-R*i)*.3,r*(c*e.n[2]-R*h)),K(e.p[0],e.p[1],e.p[2])),e.force=Math.min(e.force,n.force),e.broke=!0,t.held&&W(t,!0);const nt=t.it;t.it=null,y.delete(t.id),f.after.push(()=>f.remove(nt)),l.lean(t.id,o,a,1.48),T++,Y?.erase(t.p.x,t.p.y,z(t.p)/j),p.burst(t.p,l.foot(t.id),o,a,Math.max(s,4),160,.2),p.burst(t.p,l.foot(t.id),o,a,Math.max(s,4),24,.1,!0),Z?.(Math.min(.6,.15+s/25))}const at=new m.Quaternion,G=new m.Vector3;function C(t){if(q)return;b!==k.all()&&O();const o=d.state,a=o.pos,s=o.vel,e=Math.hypot(s[0],s[2]);if(($-=t)<=0){$=n.every;for(const i of _(a[0],a[2],n.near)){const h=b[i];if(!y.has(i)&&V(h)&&h.H>=n.minH&&!l.fallen(i)){const w=l.foot(i);Math.hypot(w[0]-a[0],w[2]-a[2])<n.near&&Q(i)}}for(const i of[...y.values()]){const h=l.foot(i.id);Math.hypot(h[0]-a[0],h[2]-a[2])>n.far&&X(i)}}for(const i of y.values())i.held&&f.time-i.touch>n.free&&W(i,!0);const r=d.hullBox.lo,u=d.hullBox.hi,v=l.now;at.fromArray(o.quat).invert();const c=e>.01?s[0]/e:0,x=e>.01?s[2]/e:0,B=new Set;for(const i of _(a[0],a[2],8)){const h=b[i],w=l.foot(i),R=V(h),nt=h.H*j,st=z(h)*(R?.6:.7);if(G.set(w[0]-a[0],w[1]-a[1],w[2]-a[2]).applyQuaternion(at),G.x<r[0]-st||G.x>u[0]+st||G.z<r[2]-st||G.z>u[2]+st||w[1]+nt<a[1]+r[1]-.2||w[1]+(R?nt*.35:0)>a[1]+u[1])continue;B.add(i);const ft=A.get(i),ct=ft===void 0;if(e<.8||!ct&&v-ft<n.again)continue;if(A.set(i,v),R){l.poke(i,c,x,Math.min(.4,.1+e*.025)),p.burst(h,w,c,x,e,Math.min(24,4+e),.6);continue}if(l.flat(i))continue;const it=Math.min(2,z(h)+.3),dt=h.kind==="low";if(l.poke(i,c,x,Math.min(.5,Math.max(.08,.05*e))*Math.min(1,it)),p.burst(h,w,c,x,e,Math.round(Math.min(60,Math.max(4,e*2.5))*it*(h.tuft?.3:1)),0),!!ct){if(!dt){const ht=Math.min(n.dragMax,n.drag*Math.sqrt(Math.PI*z(h)**2)),rt=S.GetLinearVelocity(d.id);S.SetLinearVelocity(d.id,I(rt.GetX()*(1-ht),rt.GetY(),rt.GetZ()*(1-ht)))}(P[i]-=e/(dt?n.killLow:n.kill))<=0&&(l.flatten(i),M++,p.burst(h,w,c,x,e,Math.round(40*it*(h.tuft?.3:1)),0))}}for(const i of A.keys())B.has(i)||A.delete(i);p.tick()}O();let q=!1;function ot(t){if(q=!t,p.points.visible=!q,q)for(const o of[...y.values()])X(o)}return{update:C,setShown:ot,leaves:p,stats:()=>({trunks:y.size,held:[...y.values()].filter(t=>t.held).length,felled:T,flattened:M,leaves:p.live()})}}const gt={c:Mt,size:.2},mt=new WeakMap;function kt(m,D,f){let d=mt.get(m);if(!d){const k=wt(Math.round(m.x*31+m.y*7)|0);d={c:xt(D.c,f,1+(k()-.5)*f.tone,(k()-.5)*f.tone),shape:f.shape==="spray"?1:f.shape==="frond"?2:m.kind==="palm"?3:0},mt.set(m,d)}return d}function At(m,D,f,d,k){const Y=new Float32Array(d*4).fill(-1e6),Z=new Float32Array(d*4),J=new Uint8Array(d*4),n=new Uint8Array(d*4),l=new m.BufferGeometry,S=new m.BufferAttribute(Y,4),I=new m.BufferAttribute(Z,4),K=new m.BufferAttribute(J,4,!0),N=new m.BufferAttribute(n,4);for(const M of[S,I,K,N])M.setUsage(m.DynamicDrawUsage);l.setAttribute("position",new m.BufferAttribute(new Float32Array(d*3),3)),l.setAttribute("a0",S),l.setAttribute("a1",I),l.setAttribute("a2",K),l.setAttribute("a3",N);const L=new m.ShaderMaterial({uniforms:{time:f.time,scale:f.scale,light:f.light},vertexShader:`
      attribute vec4 a0, a1, a2, a3;
      uniform float time, scale, light;
      varying vec3 vCol; varying float vRot, vShape, vPx;
      void main() {
        float t = time - a0.w;
        if (t < 0.0 || t > 7.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
        float seed = fract(sin(dot(a0.xz + a1.xz, vec2(12.9898, 78.233))) * 43758.5453);
        // drag k (1/s), each leaf its own: a flat leaf floats (falls at g/k ~2 m/s), a twig or a clump drops (~6 m/s)
        float s2 = fract(seed * 7.31), s3 = fract(seed * 13.7), k = 1.6 + 3.2 * s2, e = (1.0 - exp(-k * t)) / k;
        vec3 p = a0.xyz + a1.xyz * e; p.y -= (9.8 / k) * (t - e);
        float air = clamp((p.y - a1.w) / 0.6, 0.0, 1.0), slow = exp(-k * t);
        // tumbling: a wobble of two beats and a slow drift each its own way, more as the throw dies away
        float fl = (0.15 + 0.45 * s2) * min(t * 1.5, 1.0) * air;
        p.xz += fl * vec2(sin(t * (3.0 + 4.0 * s3) + seed * 6.28) + 0.5 * sin(t * 9.0 + s2 * 6.28),
                          cos(t * (2.5 + 3.0 * s2) + seed * 5.1) + 0.5 * cos(t * 7.7 + s3 * 6.28));
        p.xz += vec2(cos(seed * 40.0), sin(seed * 40.0)) * (0.4 * s3) * t * air * (1.0 - slow);
        p.y += 0.08 * sin(t * (6.0 + 5.0 * s3) + seed * 3.0) * air;   // a leaf rocking as it sinks
        p.y = max(p.y, a1.w + 0.03);
        vRot = seed * 6.2832 + t * (1.0 + 9.0 * s3) * (0.15 + 0.85 * air) * (s2 > 0.5 ? 1.0 : -1.0);
        vShape = a3.x;
        vCol = a2.rgb * light * (0.8 + 0.4 * seed);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(a2.w * 0.8 * scale / -mv.z * (a3.x > 0.5 ? 2.0 : 1.35), 1.0, 40.0) * (1.0 - smoothstep(6.0, 7.0, t));
        vPx = gl_PointSize;
      }`,fragmentShader:`
      varying vec3 vCol; varying float vRot, vShape, vPx;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        vec2 r = mat2(cos(vRot), sin(vRot), -sin(vRot), cos(vRot)) * q;
        float d = dot(q, q), shade = 1.0, edge = 0.0;
        if (vShape > 3.5) {
          // 4 twig: a thin stick with a fork, dark bark
          float t = r.y * 0.5 + 0.5;
          bool stick = abs(r.x) < 0.07 && d < 1.0, fork = abs(r.x - 0.35 * (t - 0.5)) < 0.05 && t > 0.5 && d < 1.0;
          if (!(stick || fork)) discard;
          shade = 0.8 + 0.3 * -r.x; edge = 0.2;
        } else if (vShape > 2.5) {
          // 3 palm blade: long and narrow, a midrib, notched leaflets along it
          float t = r.y * 0.5 + 0.5, w = 0.2 * (1.0 - 0.6 * t) * (0.65 + 0.35 * abs(fract(t * 9.0) * 2.0 - 1.0));
          if ((abs(r.x) > w && abs(r.x) > 0.03) || t > 1.0 || t < 0.0 || d > 1.0) discard;
          shade = abs(r.x) < 0.03 ? 0.7 : (r.x > 0.0 ? 1.05 : 0.88);
        } else if (vShape > 1.5 && vPx >= 7.0) {
          // 2 frond (mesquite): a midrib, paired oval leaflets swept back from it, smaller to its tip
          float t = (r.y * 0.5 + 0.5), taper = 1.0 - 0.45 * t, ax = abs(r.x);
          float f = fract(t * 7.0 - ax * 1.6) - 0.5;
          float lx = (ax - 0.05 - 0.17 * taper) / (0.17 * taper), ly = f / 0.36;
          bool leaflet = lx * lx + ly * ly < 1.0 && t > 0.04 && t < 0.97;
          bool rib = ax < 0.035 && t > 0.0 && t < 1.0;
          if (!(leaflet || rib) || d > 1.0) discard;
          shade = rib ? 0.7 : (0.88 + 0.16 * -ly) * (r.x > 0.0 ? 1.05 : 0.9);
          edge = rib ? 0.2 : 0.45 * smoothstep(0.55, 1.0, lx * lx + ly * ly);
        } else if (vShape > 0.5 && vPx >= 7.0) {
          // 1 spray (tamarisk): a stem along the dot, fine strands angled up off it on both sides, the tip narrow
          float t = (r.y * 0.5 + 0.5), ax = abs(r.x);
          float w = 0.4 * pow(max(0.0, 1.0 - r.y * r.y), 0.5) * (0.8 + 0.2 * sin(t * 23.0 + vRot * 7.0 + sign(r.x)));
          float strand = abs(fract(t * 15.0 + ax * 3.0 + (r.x > 0.0 ? 0.5 : 0.0)) - 0.5);
          bool stem = ax < 0.022 && d < 1.0;
          if (!(stem || (ax < w && strand < 0.11 + 0.05 * (1.0 - ax / max(w, 1e-3))))) discard;
          shade = stem ? 0.7 : 0.82 + 0.32 * (1.0 - ax / max(w, 1e-3)) * (0.6 + 0.4 * t);
          edge = stem ? 0.15 : 0.25 * smoothstep(0.05, 0.14, strand);
        } else if (vShape > 0.5) {
          // a spray or frond too small to show its parts: a slim tapered leaf
          float w = 0.3 * pow(max(0.0, 1.0 - r.y * r.y), 0.6);
          if (abs(r.x) > w) discard;
          shade = 0.95 - 0.1 * r.y;
          edge = 0.4 * smoothstep(0.6, 1.0, abs(r.x) / max(w, 1e-3));
        } else {
          // 0 leaf: a pointed oval
          float w = 0.46 * pow(max(0.0, 1.0 - r.y * r.y), 0.75);
          if (abs(r.x) > w) discard;
          shade = (r.x > 0.0 ? 1.06 : 0.84) * (0.9 + 0.12 * -r.y);
          edge = 0.55 * smoothstep(0.55, 1.0, abs(r.x) / max(w, 1e-3));
        }
        gl_FragColor = vec4(mix(vCol * shade, vCol * 0.3, edge), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}),p=new m.Points(l,L);p.frustumCulled=!1,p.raycast=()=>{},p.name="plantLeaves",D.add(p);let b=0,g=d,P=-1,y=-1e6;function $(M,A,F,z,V,O,H=0,_=!1){const U=_?gt:lt[M.kind]||lt.shrub,E=f.time.value,Q=(M.L+M.W)/4*j,X=M.H*j;if(U===lt.dead&&!_)return;const W=vt(k.tune,yt(M.kind),M.H),tt=kt(M,U,W),et=_?4:tt.shape,at=_?0:W.clumpTone||0;O=Math.min(d>>2,Math.round(O));for(let G=0;G<O;G++){const C=b;b=(b+1)%d;const q=Math.random()*6.2832,ot=Math.sqrt(Math.random())*Q*.8,t=Math.random(),o=Math.random(),a=V*(.15+.75*t*t),s=V*(Math.random()-.5)*(.3+.6*o)+(Math.random()-.5)*1.5,e=(.2+1.3*Math.random())*(.4+Math.min(1,V/15))*(Math.random()<.12?2.2:1);Y.set([A[0]+Math.cos(q)*ot-F*Q*.35,A[1]+X*(H+(1-H)*Math.random()),A[2]+Math.sin(q)*ot-z*Q*.35,E-Math.random()*.06],C*4),Z.set([F*a-z*s,e,z*a+F*s,A[1]],C*4);const r=(.92+Math.random()*.16)*(1+(Math.random()-.5)*at),u=tt.c;n[C*4]=et,J.set([Math.min(255,u[0]*r*255),Math.min(255,u[1]*r*255),Math.min(255,u[2]*r*255),Math.min(255,U.size*(.7+Math.random()*.5)/.8*255)],C*4),g=Math.min(g,C),P=Math.max(P,C)}y=E}function T(){if(!(P<g)){for(const M of[S,I,K,N])M.clearUpdateRanges(),M.addUpdateRange(g*4,(P-g+1)*4),M.needsUpdate=!0;g=d,P=-1}}return{burst:$,tick:T,points:p,live:()=>f.time.value-y<7?"some":0}}export{bt as PLANT_HIT,Pt as createPlantHits};
