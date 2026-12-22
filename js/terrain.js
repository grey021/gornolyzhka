import { bin } from './net.js';
import * as THREE from 'three';
import { U, NEAR, FAR, N, TRK, mat, GLSL_COMMON, GLSL_SHADOW, GLSL_TERRA, GLSL_VOUT, GLSL_FOUT, GLSL_SNOW, vnoise, pisteX, pisteW, ss, lerp } from './common.js';
export const LIFTX = 128;
let H, F, L; // высоты и маски на CPU
const bs = t => { const a = t * t, b = a * t; return [(1 - 3 * t + 3 * a - b) / 6, (4 - 6 * a + 3 * b) / 6, (1 + 3 * t + 3 * a - 3 * b) / 6, b / 6]; };
export function hAt(x, z) { const u = (x / NEAR + .5) * N - .5, v = (z / NEAR + .5) * N - .5, i = Math.min(N - 3, Math.max(1, Math.floor(u))), j = Math.min(N - 3, Math.max(1, Math.floor(v))), a = bs(u - i), b = bs(v - j); let s = 0; for (let k = 0; k < 4; k++) { const o = (j + k - 1) * N + i - 1; s += b[k] * (a[0] * H[o] + a[1] * H[o + 1] + a[2] * H[o + 2] + a[3] * H[o + 3]); } return s; }
export function gAt(x, z, e = .7) { return [(hAt(x + e, z) - hAt(x - e, z)) / (2 * e), (hAt(x, z + e) - hAt(x, z - e)) / (2 * e)]; }
const idx = (x, z) => { const i = Math.min(N - 1, Math.max(0, ((x / NEAR + .5) * N) | 0)), j = Math.min(N - 1, Math.max(0, ((z / NEAR + .5) * N) | 0)); return j * N + i; };
export const pisteMask = (x, z) => L[idx(x, z) * 4 + 2] / 255;
export const sunMask = (x, z) => L[idx(x, z) * 4] / 255;
export function forestD(x, z, h, sl) { // густота леса 0..1
  let d = ss(.40, .60, vnoise(x / 95 + 3, z / 95) * .6 + vnoise(x / 34, z / 34 + 7) * .4); const line = 395 + 90 * (vnoise(x / 180, z / 180 + 40) - .5) * 2; d = Math.max(d, .85 * ss(line - 170, line - 330, h)); d *= 1 - ss(line - 70, line + 25, h); d *= 1 - ss(.8, 1.05, sl);
  const px = pisteX(Math.min(1100, Math.max(-1100, z))), w = pisteW(Math.min(1100, Math.max(-1100, z))), out = Math.max(0, z - 1100, -1100 - z), dp = Math.hypot(x - px, out); d *= ss(w + 5, w + 17, dp + 8 * (vnoise(x / 13, z / 13) - .5));
  if (z > -1130 && z < 1110) d *= ss(12, 17, Math.abs(x - LIFTX)); const bx = Math.hypot((x - 40) / 175, (z + 1090) / 82); d *= ss(1.12, 1.4, bx); return d; }

export async function loadTerrain(progress) {
  const get = async (n, T) => { const b = await bin(n); progress?.(n); return new T(b); };
  let FL; [H, F, L, FL] = await Promise.all([get('near.f32', Float32Array), get('far.f32', Float32Array), get('near.rgba', Uint8Array), get('far.rgba', Uint8Array)]);
  const grad = (h, dx) => { const g = new Uint16Array(N * N * 2), hf = THREE.DataUtils.toHalfFloat; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = j * N + i, a = j * N + Math.max(0, i - 1), b = j * N + Math.min(N - 1, i + 1), c = Math.max(0, j - 1) * N + i, d = Math.min(N - 1, j + 1) * N + i; g[p * 2] = hf((h[b] - h[a]) / (2 * dx)); g[p * 2 + 1] = hf((h[d] - h[c]) / (2 * dx)); } return g; };
  const G = grad(H, NEAR / N), FG = grad(F, FAR / N);
  for (let j = 0; j < N; j += 2) for (let i = 0; i < N; i += 2) { const p = j * N + i, x = ((i + 1) / N - .5) * NEAR, z = ((j + 1) / N - .5) * NEAR, q = Math.min(p + 2, N * N - 1), r = Math.min(p + 2 * N, N * N - 1), sl = Math.hypot(H[q] - H[p], H[r] - H[p]) / 4, v = forestD(x, z, H[p], sl) * 255; L[p * 4 + 3] = L[p * 4 + 7] = v; if (j + 1 < N) L[(p + N) * 4 + 3] = L[(p + N) * 4 + 7] = v; }
  const tex = (d, f, t, mip, an) => { const x = new THREE.DataTexture(d, N, N, f, t); x.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; x.magFilter = THREE.LinearFilter; x.generateMipmaps = !!mip; x.anisotropy = an || 1; x.needsUpdate = true; return x; };
  U.uH.value = tex(H, THREE.RedFormat, THREE.FloatType); U.uFH.value = tex(F, THREE.RedFormat, THREE.FloatType);
  U.uHG.value = tex(G, THREE.RGFormat, THREE.HalfFloatType, 1, 8); U.uFG.value = tex(FG, THREE.RGFormat, THREE.HalfFloatType, 1, 8);
  U.uHL.value = tex(L, THREE.RGBAFormat, THREE.UnsignedByteType, 1, 4); U.uFL.value = tex(FL, THREE.RGBAFormat, THREE.UnsignedByteType, 1, 4);
}

const SHADE = /* glsl */`
void rockAt(vec3 p,vec3 n,out vec3 rn,out vec3 al,out float hh,out float cav){vec3 w=pow(abs(n),vec3(5.));w/=w.x+w.y+w.z;rn=vec3(0);al=vec3(0);hh=0.;cav=0.;
 for(int k=0;k<2;k++){float s=k==0?1./5.:1./43.;float a=k==0?1.:1.15;float ww=k==0?.55:.45;vec4 x=texture(uRock,p.zy*s),y=texture(uRock,p.xz*s),z=texture(uRock,p.xy*s+.37);
  vec2 gx=(x.rg*2.-1.)*2.4*a,gy=(y.rg*2.-1.)*2.4*a,gz=(z.rg*2.-1.)*2.4*a;rn+=w.x*vec3(0,-gx.y,-gx.x)+w.y*vec3(-gy.x,0,-gy.y)+w.z*vec3(-gz.x,-gz.y,0);
  al+=ww*(texture(uRockA,p.zy*s).rgb*w.x+texture(uRockA,p.xz*s).rgb*w.y+texture(uRockA,p.xy*s+.37).rgb*w.z);hh+=ww*(x.b*w.x+y.b*w.y+z.b*w.z);cav+=ww*(x.a*w.x+y.a*w.y+z.a*w.z);}
 float st=texture(uNoise,vec2(p.y*.013+.02*sin(p.x*.02),p.x*.0004+p.z*.0004)).r;al=al*al;al=mix(vec3(dot(al,vec3(.33))),al,.62)*mix(vec3(.50,.50,.52),vec3(.86,.82,.77),st);rn=normalize(n+rn*.62);}
vec3 shadeTerrain(vec3 p,vec2 g,vec4 L,bool nearM){
 vec3 vd=uCam-p;float d=length(vd);vec3 V=vd/d;float s=length(g);vec2 P=p.xz;float piste=nearM?smoothstep(.35,.65,L.b):0.;
 vec4 nz=texture(uNoise,P/260.),nz2=texture(uNoise,P/37.+.3);
 vec3 G=normalize(vec3(-g.x,1,-g.y));float cav=1.,comp=0.;vec2 dg=vec2(0);float use=0.,lane=0.;
 // --- пухляк: три масштаба одного поля
 float off=1.-piste;vec4 a1=texture(uPow,P/8.),a2=texture(uPow,mat2(.8,.6,-.6,.8)*P/41.),a3=texture(uPow,mat2(.6,-.8,.8,.6)*P/233.);
 dg+=(a1.rg*2.-1.)*mix(.10,.52,off)*(1.-smoothstep(60.,260.,d)*.6);dg+=((a2.rg*2.-1.)*mat2(.8,.6,-.6,.8))*mix(.05,.34,off);dg+=((a3.rg*2.-1.)*mat2(.6,-.8,.8,.6))*.26*off;cav*=mix(1.,a1.a,.55*off);
 if(piste>0.){float cx=pisteX(p.z),dx=(pisteX(p.z+2.)-cx)*.5;vec2 q=vec2(p.x-cx,p.z);use=smoothstep(.30,.62,nz.b*.55+nz2.r*.45+.10);
  // вельвет: рубчик 5 см, проходы ратрака 5.4 м
  float wob=.018*sin(q.y*.7+q.x)+.03*(nz2.g-.5);float u=(q.x+wob)/.05,fp=fwidth(u);float cd=(1.-smoothstep(.22,.55,fp))*(1.-.86*use);float lx=fract(q.x/5.4);lane=h12(vec2(floor(q.x/5.4),3.));float seam=exp(-sq((lx-.5)*5.4/.10));
  vec2 pg=vec2(cos(u*2.*PI)*.62*cd*(1.-seam)*(.65+.7*nz2.b),0.);pg.x+=(lx-.5)*5.4/.10*seam*.30*(1.-.6*use);
  vec4 t1=texture(uTrk,q/16.+vec2(floor(q.y/64.)*0.,0)),t2=texture(uTrk,vec2(-q.x,q.y)/22.7+vec2(.31,.17)),t3=texture(uTrk,vec2(q.x,q.y)/61.+.5);
  pg+=(t1.rg*2.-1.)*(.25+.75*use)*.95;pg+=(t2.rg*2.-1.)*vec2(-1,1)*smoothstep(.35,.7,nz2.b+.3*use)*.8;pg+=(t3.rg*2.-1.)*.25;
  cav*=mix(1.,t1.a,.8);pg.y-=pg.x*dx;dg+=pg*piste;comp=piste*(1.-.5*use);}
 // --- свежие следы игрока
 float tr=0.;if(nearM&&d<TRK*.75){float e=TRK/2048.;vec4 c=defm(P);if(c.r+c.g+c.b>.0005){float hx=defH(defm(P+vec2(e,0)))-defH(defm(P-vec2(e,0))),hz=defH(defm(P+vec2(0,e)))-defH(defm(P-vec2(0,e)));vec2 tg=vec2(hx,hz)/(2.*e);dg=mix(dg,dg*.35,sat(c.b));dg+=clamp(tg,-2.2,2.2);tr=sat(c.b);cav*=1.-.45*sat(c.r*9.);comp=max(comp,tr);}}
 vec2 gg=g+dg*(1.-smoothstep(.9,1.4,s)*.6);vec3 N_=normalize(vec3(-gg.x,1,-gg.y));
 float sun=L.r,ao=L.g;float fo=0.;
 vec3 alb=vec3(.895,.915,.94)*(1.-.035*nz2.g*off)*(1.+.018*(lane-.5)*piste);
 // --- скалы: снег держится на полках
 float rk=0.;vec3 col;float s2=s+.20*(nz2.r-.5)+.30*(nz.g-.5);
 if(s2>.62){vec3 rn,ra;float hh,rc;rockAt(p,G,rn,ra,hh,rc);rk=smoothstep(-.10,.14,s2-(nearM?.98:1.16)+(hh-.5)*.75-(rn.y-.55)*(nearM?.42:.62)-.16*smoothstep(600.,1900.,p.y))*off;
  if(rk>0.){float sh=sun;if(d<uCR.z)sh*=shadowAt(p,G,1.);float nl=max(dot(rn,uSun),0.);col=ra*(uSunCol/PI*nl*sh+ambient(rn,ao*rc));vec3 H_=normalize(V+uSun);col+=uSunCol*sh*nl*ggx(max(dot(rn,H_),0.),.6)*.03;}}
 if(nearM){fo=L.a;}
 float shc=1.;if(d<uCR.z)shc=shadowAt(p,G,1.);
 if(nearM){float f=smoothstep(uCR.z*.8,uCR.z*.98,d);shc*=1.-f*fo*.62;ao*=1.-.42*fo;}
 vec3 sn=snowLit(p,N_,G,V,d,alb,sun*shc,ao*cav,comp);
 // --- дальний лес: тёмная щётка под границей деревьев
 float tl=395.+70.*(nz.r-.5)*2.;float ff=nearM?0.:smoothstep(tl+20.,tl-130.,p.y)*(1.-smoothstep(.95,1.25,s))*smoothstep(-640.,-560.,p.y+60.*nz.b);
 if(ff>0.){vec4 k=texture(uNoise,P/900.+.1),k1=texture(uNoise,P/290.);float den=smoothstep(.30,.52,k.b*.6+k.r*.5-.05);float tx=k1.g*.85+texture(uNoise,P/61.).g*.15;vec3 fc=mix(vec3(.022,.034,.026),vec3(.30,.34,.38),smoothstep(.50,.72,tx)*.75);vec3 fn=normalize(G+vec3(k1.r-.5,.1,k1.g-.5)*3.2);vec3 fl=fc*(uSunCol/PI*max(dot(fn,uSun),0.)*sun*.8+ambient(fn,ao*.6));sn=mix(sn,fl,ff*den*.94);}
 col=mix(sn,col,rk);if(rk<=0.)col=sn;return aerial(col,p);}
`;

export function makeTerrain(scene) {
  const G = 256, h = G / 2;
  const build = ring => { const pos = [], ix = []; for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) pos.push(i - h, 0, j - h); const w = G + 1, lo = h / 2 + 2, hi = G - h / 2 - 2; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { if (ring && i >= lo && i < hi && j >= lo && j < hi) continue; const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if ((i + j) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); } const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ix); return g; };
  const vs = `${GLSL_COMMON}${GLSL_TERRA}${GLSL_VOUT}
  in float lv; out vec3 vW;
  void main(){float s=.08*exp2(lv);vec2 o=floor(uCam.xz/(2.*s))*2.*s;vec2 g=position.xz;vec2 w=o+g*s;vec2 dd=abs(w-uCam.xz)/(s*${h}.);float m=smoothstep(.78,.93,max(dd.x,dd.y));g-=fract(g*.5)*2.*m;w=o+g*s;w=clamp(w,vec2(-NR*.5+3.),vec2(NR*.5-3.));
   float y=bsp(uH,nuv(w));float D=distance(vec3(w.x,y,w.y),uCam);float sp=mix(s,2.*s,m);
   if(D<70.){float pi=smoothstep(.35,.65,textureLod(uHL,nuv(w),0.).b);float lod=log2(max(sp/.0039,1.));float k=1.-smoothstep(25.,68.,D);y+=k*(textureLod(uPow,w/8.,lod).b-.5)*.122*mix(.10,.52,1.-pi);if(D<TRK*.75)y+=defH(defm(w));}
   vW=vec3(w.x,y,w.y);emit(vW,vW);}`;
  const fs = `${GLSL_COMMON}${GLSL_SHADOW}${GLSL_TERRA}${GLSL_SNOW}${GLSL_FOUT}${SHADE}
  in vec3 vW; void main(){vec2 uv=nuv(vW.xz);fin(shadeTerrain(vW,texture(uHG,uv).rg,texture(uHL,uv),true));}`;
  const m = mat({ vs, fs }); const add = (g, lv) => { g.setAttribute('lv', new THREE.InstancedBufferAttribute(new Float32Array(lv), 1)); g.instanceCount = lv.length; const x = new THREE.Mesh(g, m); x.frustumCulled = false; scene.add(x); return x; };
  add(build(false), [0]); add(build(true), [1, 2, 3, 4, 5, 6, 7, 8]);
  // far: чанки 128×128 ячеек
  const C = 16, CS = FAR / C, lods = [128, 64, 32], fvs = `${GLSL_COMMON}${GLSL_TERRA}${GLSL_VOUT}
  in vec2 off; out vec3 vW; void main(){vec2 w=off+position.xz*${CS}.;ivec2 t=ivec2(clamp((w/FR+.5)*TN,vec2(0),vec2(TN-1.)));float y=texelFetch(uFH,t,0).r-position.y*90.;vec2 ww=(vec2(t)+.5)/TN*FR-FR*.5;vec2 a=abs(ww);float e=NR*.5-max(a.x,a.y);y-=smoothstep(20.,160.,e)*70.;vW=vec3(ww.x,y,ww.y);emit(vW,vW);}`,
    ffs = `${GLSL_COMMON}${GLSL_SHADOW}${GLSL_TERRA}${GLSL_SNOW}${GLSL_FOUT}${SHADE}
  in vec3 vW; void main(){vec2 uv=fuv(vW.xz);fin(shadeTerrain(vW,texture(uFG,uv).rg,texture(uFL,uv),false));}`, fm = mat({ vs: fvs, fs: ffs });
  const fg = lods.map(n => { const p = [], ix = [], w = n + 3; for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) { const sk = i < 0 || j < 0 || i > n || j > n; p.push(Math.min(n, Math.max(0, i)) / n, sk ? 1 : 0, Math.min(n, Math.max(0, j)) / n); } for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; ix.push(a, c, b, b, c, d); } const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); g.setAttribute('off', new THREE.InstancedBufferAttribute(new Float32Array(C * C * 2), 2).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; const x = new THREE.Mesh(g, fm); x.frustumCulled = false; scene.add(x); return g; });
  const boxes = []; for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const x = i * CS - FAR / 2, z = j * CS - FAR / 2; if (x > -2000 && x + CS < 2000 && z > -2000 && z + CS < 2000) continue; let a = 1e9, b = -1e9; for (let v = 0; v < 128; v += 4) for (let u = 0; u < 128; u += 4) { const q = F[(j * 128 + v) * N + i * 128 + u]; a = Math.min(a, q); b = Math.max(b, q); } boxes.push({ x, z, b: new THREE.Box3(new THREE.Vector3(x, a - 150, z), new THREE.Vector3(x + CS, b + 150, z + CS)) }); }
  const fr = new THREE.Frustum();
  return { update(vp, cam) { fr.setFromProjectionMatrix(vp, THREE.WebGLCoordinateSystem, false); const n = [0, 0, 0]; for (const c of boxes) { if (!fr.intersectsBox(c.b)) continue; const d = c.b.distanceToPoint(cam), l = d < 7000 ? 0 : d < 15000 ? 1 : 2, a = fg[l].attributes.off; a.array[n[l] * 2] = c.x; a.array[n[l] * 2 + 1] = c.z; n[l]++; } fg.forEach((g, i) => { g.instanceCount = n[i]; g.attributes.off.needsUpdate = true; }); } };
}

// ---------- следы: тороидальный буфер, штампы капсул с MAX-смешиванием ----------
export function makeDeform(renderer) {
  const R = 2048, rt = new THREE.WebGLRenderTarget(R, R, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); U.uDef.value = rt.texture;
  const MAX = 64, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), D = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2); g.setAttribute('sa', A); g.setAttribute('sb', B); g.setAttribute('so', D);
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
    vertexShader: `in vec4 sa,sb;in vec2 so;out vec2 w;flat out vec4 a,b;void main(){a=sa;b=sb;vec2 lo=min(sa.xy,sa.zw)-sb.x-.22,hi=max(sa.xy,sa.zw)+sb.x+.22;w=mix(lo,hi,position.xy*.5+.5);vec2 u=(w+so)/${TRK}.;gl_Position=vec4(u*2.-1.,0,1);}`,
    fragmentShader: `precision highp float;in vec2 w;flat in vec4 a,b;out vec4 o;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec2 d=a.zw-a.xy,q=w-a.xy;float L=max(dot(d,d),1e-8),t=clamp(dot(q,d)/L,0.,1.);vec2 e=q-d*t;float r=length(e),sd=(d.x*q.y-d.y*q.x)>0.?1.:-1.;float ed=.75+.5*n(w*28.);float in_=1.-smoothstep(b.x*.72,b.x*1.04,r*mix(1.,ed,.25));
     float bw=.045+.10*b.z,bm=exp(-pow((r-b.x-bw*.55)/bw,2.))*step(b.x*.7,r);float side=mix(1.,sd*b.w>0.?1.8:.35,min(abs(b.w),1.));float cl=.45+.55*n(w*16.)+.5*step(.72,n(w*41.+3.));o=vec4(b.y*in_,b.y*bm*side*cl*(.5+b.z),max(in_,bm*.35),0);}` });
  const sc = new THREE.Scene(), q = new THREE.Mesh(g, m); q.frustumCulled = false; sc.add(q); const cam = Object.assign(new THREE.Camera(), { _reversedDepth: true }); const list = []; let cx = null, cz = null; const cell = 4;
  const clearRect = (x, z, w, h) => { if (w <= 0 || h <= 0) return; const t = v => ((Math.round(v / TRK * R) % R) + R) % R, X = t(x), Y = t(z), W = Math.round(w / TRK * R), HH = Math.round(h / TRK * R); for (const ox of [0, -R]) for (const oy of [0, -R]) { const x0 = Math.max(0, X + ox), y0 = Math.max(0, Y + oy), x1 = Math.min(R, X + ox + W), y1 = Math.min(R, Y + oy + HH); if (x1 > x0 && y1 > y0) { rt.scissor.set(x0, y0, x1 - x0, y1 - y0); renderer.setRenderTarget(rt); renderer.clearColor(); } } };
  return {
    stamp(x0, z0, x1, z1, r, depth, berm, side) { list.push([x0, z0, x1, z1, r, depth, berm, side]); },
    reset() { cx = null; list.length = 0; },
    update(px, pz) { const nx = Math.round(px / cell) * cell, nz = Math.round(pz / cell) * cell, h = TRK / 2; const pc = renderer.getClearColor(new THREE.Color()), pa = renderer.getClearAlpha(); renderer.setClearColor(0, 0); rt.scissorTest = true; const ac = renderer.autoClear; renderer.autoClear = false;
      if (cx === null || Math.abs(nx - cx) >= TRK || Math.abs(nz - cz) >= TRK) { rt.scissor.set(0, 0, R, R); renderer.setRenderTarget(rt); renderer.clearColor(); } else { const dx = nx - cx, dz = nz - cz; if (dx) clearRect(dx > 0 ? cx + h : nx - h, nz - h, Math.abs(dx), TRK); if (dz) clearRect(nx - h, dz > 0 ? cz + h : nz - h, TRK, Math.abs(dz)); }
      cx = nx; cz = nz; U.uDefC.value.set(nx, nz); rt.scissor.set(0, 0, R, R);
      while (list.length) { let n = 0; while (list.length && n < MAX - 4) { const s = list.shift(), mx = Math.min(s[0], s[2]) - s[4] - .25, mz = Math.min(s[1], s[3]) - s[4] - .25, Mx = Math.max(s[0], s[2]) + s[4] + .25, Mz = Math.max(s[1], s[3]) + s[4] + .25, bx = -Math.floor(mx / TRK) * TRK, bz = -Math.floor(mz / TRK) * TRK; for (const ox of Mx + bx > TRK ? [0, -TRK] : [0]) for (const oz of Mz + bz > TRK ? [0, -TRK] : [0]) { A.array.set(s.slice(0, 4), n * 4); B.array.set(s.slice(4), n * 4); D.array.set([bx + ox, bz + oz], n * 2); n++; } } g.instanceCount = n; A.needsUpdate = B.needsUpdate = D.needsUpdate = true; renderer.setRenderTarget(rt); renderer.render(sc, cam); }
      renderer.autoClear = ac; renderer.setClearColor(pc, pa); } };
}
