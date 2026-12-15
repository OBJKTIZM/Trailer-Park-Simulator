import{L_FENCE as bt,DT as kt}from"../van/world.js";import{LOOK as vt,BARK_COLOUR as gt,tint as St,tuneOf as At,tuneGroup as Lt,rng as Ct}from"./plants.js";const U=.3048,Pt={trees:["tree","tamarisk","mesquite","palm","dead"],minH:6,near:40,far:55,every:.25,snap:15e4,snapR:.2,snapMin:1e4,snapMax:6e5,soil:[.8,1.25],shudder:.1,leanMax:.4,fallAt:.65,cost:.35,force:.7,free:.3,kill:11,killLow:6,drag:.03,dragMax:.1,again:.3,leaves:4e3,treeShake:[.35,.11,1.5],crownShake:[.25,.05,1],treeCloud:[50,16,320],crownCloud:[20,8,160],treeDust:[.4,7],burstGap:.25},Z=u=>u**2.2,xt=[Z(.8),Z(.77),Z(.66)],yt=[Z(.88),Z(.81),Z(.7)];function Bt({THREE:u,scene:J,world:h,drive:p,plants:L,green:ot=null,shake:nt=null,fx:st=null,opts:rt={}}){const e={...Pt,...rt},M=L.hit,{bodies:D,V,R:$}=h,ut=new Set(e.trees),g=8,y=Dt(u,J,L.uniforms,e.leaves,L.state);let b=null,C=null,E=null,k=new Map,it=0,w=0,P=0;const G=new Map,B=(t,o)=>(t+32768)*65536+(o+32768),A=t=>(t.L+t.W)/4*U,T=t=>ut.has(t.kind)&&!t.grown;function R(){for(const t of k.values())j(t);b=L.all(),C=new Map,E=new Float32Array(b.length).fill(1),k=new Map,G.clear();for(const t of b){const o=M.foot(t.id),n=B(Math.floor(o[0]/g),Math.floor(o[2]/g));let f=C.get(n);f||C.set(n,f=[]),f.push(t.id)}}const q=[];function lt(t,o,n){q.length=0;for(let f=Math.floor((t-n)/g);f<=Math.floor((t+n)/g);f++)for(let a=Math.floor((o-n)/g);a<=Math.floor((o+n)/g);a++){const r=C.get(B(f,a));if(r)for(const m of r)q.push(m)}return q}let W=2004;const ft=()=>(W=Math.imul(W,1664525)+1013904223>>>0)/4294967296;function K(t){const o=b[t],n=M.foot(t),f=o.H*U,a=Math.min(.35,Math.max(.1,f*.022*1.4)),r=Math.min(1.6,f*.5),m=e.soil[0]+(e.soil[1]-e.soil[0])*ft(),d=Math.min(e.snapMax,Math.max(e.snapMin,e.snap*(a/e.snapR)**2))*m,i={id:t,p:o,r:a,snap:d,lean:0,held:!1,touch:0,it:null},c=h.addBody(h.cylinder(r,a),[n[0],n[1]+r-.1,n[2]],null,{friction:.6,sensor:!0,layer:bt},{kind:"tree",solidity:.9,behaviour:"breakaway",tree:t});c.onHit=v=>ct(i,v),c.onTouch=()=>{i.held&&(i.touch=h.time)},i.it=c,k.set(t,i)}function j(t){t.it&&!t.it.removed&&h.remove(t.it),t.it=null,k.delete(t.id)}const N=(t,o)=>{t.it&&!t.it.removed&&(D.SetIsSensor(t.it.id,o),t.held=!o)};function ct(t,o){if(!t.it||M.fallen(t.id))return;const n=h.info[o.L.index],f=n.body.GetMotionProperties().GetInverseMass(),a=f>0?1/f:2086,r=Math.max(0,o.approach),m=.5*a*r*r;if(!t.held&&o.depth>.15+2*r*kt)return;let d=-o.n[0],i=-o.n[2];const c=Math.hypot(d,i)||1;d/=c,i/=c;const v=e.treeShake,s=e.treeCloud;if(M.poke(t.id,d,i,Math.min(v[2],v[0]+r*v[1])),r>1&&h.time-(t.burst??-1e9)>e.burstGap){t.burst=h.time;const l=M.foot(t.id);y.burst(t.p,l,d,i,r,Math.min(s[2],s[0]+r*s[1]),.45,!1,!0),y.burst(t.p,l,d,i,r,Math.min(80,10+r*4),.45),X(t.p,l,d,i,r,Math.min(e.treeDust[1],r*e.treeDust[0])),F(l,d,i,Math.min(6,1+r*.3),1+r*.12)}if(m>=t.snap)return dt(t,d,i,r,o,a,t.snap*e.cost);if(m>t.snap*e.shudder){if(t.lean+=e.leanMax*(m-t.snap*e.shudder)/(t.snap*(1-e.shudder)),t.lean>e.fallAt)return dt(t,d,i,r,o,a,t.snap*e.cost*.6);M.lean(t.id,d,i,t.lean)}t.held||N(t,!1),t.touch=h.time}function dt(t,o,n,f,a,r,m){const d=h.info[a.L.index],i=f>0?f-Math.sqrt(Math.max(0,f*f-2*m/r)):0,c=D.GetLinearVelocity(d.id),v=c.GetX(),s=c.GetY(),l=c.GetZ(),x=Math.hypot(v,s,l)||1,I=Math.min(.5,.04*x)/x;D.AddImpulse(d.id,V(r*(i*a.n[0]-I*v),r*(i*a.n[1]-I*s)*.3,r*(i*a.n[2]-I*l)),$(a.p[0],a.p[1],a.p[2])),a.force=Math.min(a.force,e.force),a.broke=!0,t.held&&N(t,!0);const mt=t.it;t.it=null,k.delete(t.id),h.after.push(()=>h.remove(mt)),M.lean(t.id,o,n,1.48),w++,ot?.erase(t.p.x,t.p.y,A(t.p)/U);const _=M.foot(t.id),O=Math.max(f,4);y.burst(t.p,_,o,n,O,180,.2),y.burst(t.p,_,o,n,O,240,.4,!1,!0),y.burst(t.p,_,o,n,O,40,.1,!0),X(t.p,_,o,n,O,e.treeDust[1]),F(_,o,n,7,2.2),nt?.(Math.min(.6,.15+f/25))}const Q=st?.pools?.puff;function X(t,o,n,f,a,r){if(!Q)return;const m=A(t),d=t.H*U;for(let i=Math.round(r);i>0;i--){const c=Math.random()*6.2832,v=m*(.5+.5*Math.random()),s=.5+1.5*Math.random(),l=.92+.12*Math.random();Q.emit(o[0]+Math.cos(c)*v,o[1]+d*(.45+.5*Math.random()),o[2]+Math.sin(c)*v,Math.cos(c)*s+n*a*.12,.1+.6*Math.random(),Math.sin(c)*s+f*a*.12,2+1.5*Math.random(),.5+.4*Math.random(),1.6+1.4*Math.random(),.1+.08*Math.random(),xt[0]*l,xt[1]*l,xt[2]*l,1.8,.05,1+Math.random()*.99,0,Math.random()*6.28,(Math.random()-.5)*.8)}}function F(t,o,n,f,a,r=1){if(Q)for(let m=Math.round(f);m>0;m--){const d=Math.random()*6.2832,i=(.4+.6*Math.random())*a,c=.93+.11*Math.random();Q.emit(t[0]+Math.cos(d)*.3,t[1]+.1,t[2]+Math.sin(d)*.3,Math.cos(d)*i+o*a*.4,.2+.7*Math.random(),Math.sin(d)*i+n*a*.4,1.2+1.2*Math.random(),(.25+.15*Math.random())*r,(1+.8*Math.random())*r,.16+.1*Math.random(),yt[0]*c,yt[1]*c,yt[2]*c,2.2,.15,1+Math.random()*.99,0,Math.random()*6.28,(Math.random()-.5)*.8)}}const tt=new u.Quaternion,S=new u.Vector3;function ht(t){if(z)return;b!==L.all()&&R();const o=p.state,n=o.pos,f=o.vel,a=Math.hypot(f[0],f[2]);if((it-=t)<=0){it=e.every;for(const s of lt(n[0],n[2],e.near)){const l=b[s];if(!k.has(s)&&T(l)&&l.H>=e.minH&&!M.fallen(s)){const x=M.foot(s);Math.hypot(x[0]-n[0],x[2]-n[2])<e.near&&K(s)}}for(const s of[...k.values()]){const l=M.foot(s.id);Math.hypot(l[0]-n[0],l[2]-n[2])>e.far&&j(s)}}for(const s of k.values())s.held&&h.time-s.touch>e.free&&N(s,!0);const r=p.hullBox.lo,m=p.hullBox.hi,d=M.now;tt.fromArray(o.quat).invert();const i=a>.01?f[0]/a:0,c=a>.01?f[2]/a:0,v=new Set;for(const s of lt(n[0],n[2],8)){const l=b[s],x=M.foot(s),I=T(l),mt=l.H*U,_=A(l)*(I?.6:.7);if(S.set(x[0]-n[0],x[1]-n[1],x[2]-n[2]).applyQuaternion(tt),S.x<r[0]-_||S.x>m[0]+_||S.z<r[2]-_||S.z>m[2]+_||x[1]+mt<n[1]+r[1]-.2||x[1]+(I?mt*.35:0)>n[1]+m[1])continue;v.add(s);const O=G.get(s),et=O===void 0;if(a<.8||!et&&d-O<e.again)continue;if(G.set(s,d),I){const Y=e.crownShake,H=e.crownCloud;M.poke(s,i,c,Math.min(Y[2],Y[0]+a*Y[1])),y.burst(l,x,i,c,a,Math.min(H[2],H[0]+a*H[1])*(et?1:.35),.55,!1,!0),y.burst(l,x,i,c,a,Math.min(30,4+a*1.5),.6),et&&X(l,x,i,c,a,Math.min(e.treeDust[1]*.6,a*e.treeDust[0]*.6));continue}if(M.flat(s))continue;const Mt=Math.min(2,A(l)+.3),pt=l.kind==="low";if(M.poke(s,i,c,Math.min(.5,Math.max(.08,.05*a))*Math.min(1,Mt)),y.burst(l,x,i,c,a,Math.round(Math.min(150,Math.max(6,a*4+a*a*.15))*Mt*(l.tuft?.3:1)),0),!!et){if(!pt){const Y=Math.min(e.dragMax,e.drag*Math.sqrt(Math.PI*A(l)**2)),H=D.GetLinearVelocity(p.id);D.SetLinearVelocity(p.id,V(H.GetX()*(1-Y),H.GetY(),H.GetZ()*(1-Y)))}(E[s]-=a/(pt?e.killLow:e.kill))<=0&&(M.flatten(s),P++,y.burst(l,x,i,c,a,Math.round(70*Mt*(l.tuft?.3:1)),0),!pt&&et&&F(x,i,c,3+a*.3,.8+a*.08,.6))}}for(const s of G.keys())v.has(s)||G.delete(s);y.tick()}R();let z=!1;function at(t){if(z=!t,y.points.visible=!z,z)for(const o of[...k.values()])j(o)}return{update:ht,setShown:at,leaves:y,stats:()=>({trunks:k.size,held:[...k.values()].filter(t=>t.held).length,felled:w,flattened:P,leaves:y.live()})}}const Gt={c:gt,size:.2},wt=new WeakMap;function _t(u,J,h){let p=wt.get(u);if(!p){const L=Ct(Math.round(u.x*31+u.y*7)|0);p={c:St(J.c,h,1+(L()-.5)*h.tone,(L()-.5)*h.tone),shape:h.shape==="spray"?1:h.shape==="frond"?2:u.kind==="palm"?3:0},wt.set(u,p)}return p}function Dt(u,J,h,p,L){const ot=new Float32Array(p*4).fill(-1e6),nt=new Float32Array(p*4),st=new Uint8Array(p*4),rt=new Uint8Array(p*4),e=new u.BufferGeometry,M=new u.BufferAttribute(ot,4),D=new u.BufferAttribute(nt,4),V=new u.BufferAttribute(st,4,!0),$=new u.BufferAttribute(rt,4);for(const w of[M,D,V,$])w.setUsage(u.DynamicDrawUsage);e.setAttribute("position",new u.BufferAttribute(new Float32Array(p*3),3)),e.setAttribute("a0",M),e.setAttribute("a1",D),e.setAttribute("a2",V),e.setAttribute("a3",$);const ut=new u.ShaderMaterial({uniforms:{time:h.time,scale:h.scale,light:h.light},vertexShader:`
      attribute vec4 a0, a1, a2, a3;
      uniform float time, scale, light;
      varying vec3 vCol; varying float vRot, vShape, vPx;
      void main() {
        float t = time - a0.w;
        if (t < 0.0 || t > 7.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
        float seed = fract(sin(dot(a0.xz + a1.xz, vec2(12.9898, 78.233))) * 43758.5453);
        // drag k (1/s), each leaf its own: a flat leaf floats (falls at g/k ~2 m/s), a twig or a clump drops (~6 m/s)
        float s2 = fract(seed * 7.31), s3 = fract(seed * 13.7), k = 1.6 + 3.2 * s2;
        // the throw (A8, 2026-12-15): for its first T1 s a leaf flies with the clump it was torn off in, under little
        // drag (k0), so it really shoots out; then it opens, catches the air (k) and flutters down
        float T1 = 0.22 + 0.3 * s3, k0 = 0.3 + 0.5 * s2, t1 = min(t, T1), t2 = max(t - T1, 0.0);
        float x0 = exp(-k0 * t1), e1 = (1.0 - x0) / k0, e = (1.0 - exp(-k * t2)) / k;
        vec3 v1 = a1.xyz * x0; v1.y -= (9.8 / k0) * (1.0 - x0);
        vec3 p = a0.xyz + a1.xyz * e1; p.y -= (9.8 / k0) * (t1 - e1);
        p += v1 * e; p.y -= (9.8 / k) * (t2 - e);
        float air = clamp((p.y - a1.w) / 0.6, 0.0, 1.0), slow = exp(-k * t2);
        // tumbling: a wobble of two beats and a slow drift each its own way, more as the throw dies away
        float fl = (0.15 + 0.45 * s2) * min(t2 * 1.5, 1.0) * air;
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
      }`}),g=new u.Points(e,ut);g.frustumCulled=!1,g.raycast=()=>{},g.name="plantLeaves",J.add(g);let y=0,b=p,C=-1,E=-1e6;function k(w,P,G,B,A,T,R=0,q=!1,lt=!1){const W=q?Gt:vt[w.kind]||vt.shrub,ft=h.time.value,K=(w.L+w.W)/4*U,j=w.H*U;if(W===vt.dead&&!q)return;const N=At(L.tune,Lt(w.kind),w.H),ct=_t(w,W,N),dt=q?4:ct.shape,Q=q?0:N.clumpTone||0;T=Math.min(p>>2,Math.round(T));const X=Math.min(1,A/4),F=Math.min(1.1,A/12);for(let tt=0;tt<T;tt++){const S=y;y=(y+1)%p;const ht=Math.random()*6.2832,z=Math.cos(ht),at=Math.sin(ht),t=Math.random(),o=Math.random();let n,f,a,r,m,d;if(lt){const v=K*(.7+.4*Math.random()),s=(1.5+3.5*t)*(.6+F),l=A*.35*o;n=P[0]+z*v,a=P[2]+at*v,f=P[1]+j*(R+(1-R)*Math.sqrt(Math.random())),r=z*s+G*l,d=at*s+B*l,m=(.5+3*Math.random())*(.5+F)}else{const v=Math.sqrt(Math.random())*K*.8,s=A*(.4+.7*t)+(1+2*Math.random())*X,l=A*(Math.random()-.5)*(.5+.8*o)+(Math.random()-.5)*3*X,x=(1.2+3.2*Math.random())*(.45+F)*(Math.random()<.15?1.6:1);n=P[0]+z*v-G*K*.35,a=P[2]+at*v-B*K*.35,f=P[1]+j*(R+(1-R)*Math.random()),r=G*s-B*l,d=B*s+G*l,m=x}ot.set([n,f,a,ft-Math.random()*.06],S*4),nt.set([r,m,d,P[1]],S*4);const i=(.92+Math.random()*.16)*(1+(Math.random()-.5)*Q),c=ct.c;rt[S*4]=dt,st.set([Math.min(255,c[0]*i*255),Math.min(255,c[1]*i*255),Math.min(255,c[2]*i*255),Math.min(255,W.size*(.7+Math.random()*.5)/.8*255)],S*4),b=Math.min(b,S),C=Math.max(C,S)}E=ft}function it(){if(!(C<b)){for(const w of[M,D,V,$])w.clearUpdateRanges(),w.addUpdateRange(b*4,(C-b+1)*4),w.needsUpdate=!0;b=p,C=-1}}return{burst:k,tick:it,points:g,live:()=>h.time.value-E<7?"some":0}}export{Pt as PLANT_HIT,Bt as createPlantHits};
