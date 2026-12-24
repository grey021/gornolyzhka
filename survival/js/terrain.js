// Рельеф мира 11.6 × 11.6 км: высоты, вода, маски (CPU + GPU), кольца геометрии вокруг камеры, дальние горы
import { bin, bin16, CFG, P } from './net.js?v=621d3891';
import { GLSL_WATER } from './water.js?v=621d3891';
import * as THREE from 'three';
import { U, CAPS, SUN0, WS, WN, MN, WCX, WCZ, WX0, WX1, WZ0, WZ1, FAR, N, mat, GLSL_COMMON, GLSL_SHADOW, GLSL_TERRA, GLSL_VOUT, GLSL_FOUT, GLSL_SNOW, ss } from './common.js?v=621d3891';
export let H, W, M, X, F; // высоты, уровень воды, маски (солнце, AO, снег, лес), берег/течение, дальние высоты
const CELL = WS / WN;
const bs = t => { const a = t * t, b = a * t; return [(1 - 3 * t + 3 * a - b) / 6, (4 - 6 * a + 3 * b) / 6, (1 + 3 * t + 3 * a - 3 * b) / 6, b / 6]; };
export function hAt(x, z) { const u = ((x - WCX) / WS + .5) * WN - .5, v = ((z - WCZ) / WS + .5) * WN - .5, i = Math.min(WN - 3, Math.max(1, Math.floor(u))), j = Math.min(WN - 3, Math.max(1, Math.floor(v))), a = bs(Math.min(1, Math.max(0, u - i))), b = bs(Math.min(1, Math.max(0, v - j))); let s = 0; for (let k = 0; k < 4; k++) { const o = (j + k - 1) * WN + i - 1; s += b[k] * (a[0] * H[o] + a[1] * H[o + 1] + a[2] * H[o + 2] + a[3] * H[o + 3]); } return s; }
export function gAt(x, z, e = .7) { return [(hAt(x + e, z) - hAt(x - e, z)) / (2 * e), (hAt(x, z + e) - hAt(x, z - e)) / (2 * e)]; }
// уровень воды: билинейно по клеткам с водой, иначе -9999
export function wAt(x, z) { const u = ((x - WCX) / WS + .5) * WN - .5, v = ((z - WCZ) / WS + .5) * WN - .5, i = Math.min(WN - 2, Math.max(0, Math.floor(u))), j = Math.min(WN - 2, Math.max(0, Math.floor(v))), fx = Math.min(1, Math.max(0, u - i)), fz = Math.min(1, Math.max(0, v - j)); let s = 0, ws = 0; const q = [[0, 0, (1 - fx) * (1 - fz)], [1, 0, fx * (1 - fz)], [0, 1, (1 - fx) * fz], [1, 1, fx * fz]]; for (const [di, dj, w] of q) { const h = W[(j + dj) * WN + i + di]; if (h > -9000) { s += h * w; ws += w; } } return ws > .2 ? s / ws : -9999; }
const bil8 = (A, n, x, z, c) => { const u = ((x - WCX) / WS + .5) * n - .5, v = ((z - WCZ) / WS + .5) * n - .5, i = Math.min(n - 2, Math.max(0, Math.floor(u))), j = Math.min(n - 2, Math.max(0, Math.floor(v))), fx = Math.min(1, Math.max(0, u - i)), fz = Math.min(1, Math.max(0, v - j)), o = (j * n + i) * 4 + c; return ((A[o] * (1 - fx) + A[o + 4] * fx) * (1 - fz) + (A[o + n * 4] * (1 - fx) + A[o + n * 4 + 4] * fx) * fz) / 255; };
export const sunAt = (x, z) => bil8(M, MN, x, z, 0), snowAt = (x, z) => bil8(M, MN, x, z, 2), forestAt = (x, z) => bil8(M, MN, x, z, 3), shoreAt = (x, z) => bil8(X, WN, x, z, 0);
export const inWorld = (x, z, m = 0) => x > WX0 + m && x < WX1 - m && z > WZ0 + m && z < WZ1 - m;

export async function loadTerrain() {
  const [h16, w16, m, x, f, fl] = await Promise.all([bin16(P('data/world.h.gz')), bin16(P('data/world.w.gz')), bin(P('data/world.m.gz')), bin(P('data/world.x.gz')), bin(P(CFG.far + 'far.f32.gz')), bin(P(CFG.far + 'far.rgba.gz'))]);
  H = new Float32Array(WN * WN); W = new Float32Array(WN * WN); for (let i = 0; i < WN * WN; i++) { H[i] = h16[i] / 20 - 1000; const w = w16[i]; W[i] = w ? w / 20 - 1000 : -9999; }
  M = new Uint8Array(m); X = new Uint8Array(x); F = new Float32Array(f); const FL = new Uint8Array(fl);
  const hf = THREE.DataUtils.toHalfFloat, grad = (h, n, dx) => { const g = new Uint16Array(n * n * 2); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = j * n + i, a = j * n + Math.max(0, i - 1), b = j * n + Math.min(n - 1, i + 1), c = Math.max(0, j - 1) * n + i, d = Math.min(n - 1, j + 1) * n + i; g[p * 2] = hf((h[b] - h[a]) / (2 * dx)); g[p * 2 + 1] = hf((h[d] - h[c]) / (2 * dx)); } return g; };
  const drop = x => { x.onUpdate = () => { x.image.data = null; }; return x; }; // копия в памяти после загрузки на видеокарту не нужна (iPhone падает от нехватки памяти)
  const tex = (d, n, f, t, mip, an) => { const x = new THREE.DataTexture(d, n, n, f, t); x.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; x.magFilter = THREE.LinearFilter; x.generateMipmaps = !!mip; x.anisotropy = an || 1; x.needsUpdate = true; return x; };
  if (CAPS.fl) U.uH.value = tex(H, WN, THREE.RedFormat, THREE.FloatType);
  else { const s = new Uint16Array(WN * WN * 2); for (let i = 0; i < WN * WN; i++) { const hi = Math.round(H[i] / 4) * 4; s[i * 2] = hf(hi); s[i * 2 + 1] = hf(H[i] - hi); } U.uH.value = drop(tex(s, WN, THREE.RGFormat, THREE.HalfFloatType)); } // без OES_texture_float_linear: высота = грубая часть + остаток, обе фильтруются
  U.uFH.value = tex(F, N, THREE.RedFormat, THREE.FloatType); U.uFH.value.minFilter = U.uFH.value.magFilter = THREE.NearestFilter;
  U.uHW.value = tex(W, WN, THREE.RedFormat, THREE.FloatType); U.uHW.value.minFilter = U.uHW.value.magFilter = THREE.NearestFilter;
  U.uHG.value = drop(tex(grad(H, WN, CELL), WN, THREE.RGFormat, THREE.HalfFloatType, 1, 8)); U.uFG.value = drop(tex(grad(F, N, FAR / N), N, THREE.RGFormat, THREE.HalfFloatType, 1, 8));
  U.uHL.value = tex(M, MN, THREE.RGBAFormat, THREE.UnsignedByteType, 1, 4); U.uFL.value = drop(tex(FL, N, THREE.RGBAFormat, THREE.UnsignedByteType, 1, 4));
  U.uHX.value = tex(X, WN, THREE.RGBAFormat, THREE.UnsignedByteType, 0, 1);
}

// ---------- освещение поверхности: снег наверху, лето внизу ----------
export const SHADE = /* glsl */`
void rockAt(vec3 p,vec3 n,out vec3 rn,out vec3 al,out float hh,out float cav){vec3 w=pow(abs(n),vec3(5.));w/=w.x+w.y+w.z;rn=vec3(0);al=vec3(0);hh=0.;cav=0.;
 for(int k=0;k<2;k++){float s=k==0?1./5.:1./43.;float a=k==0?1.:1.15;float ww=k==0?.55:.45;vec4 x=texture(uRock,p.zy*s),y=texture(uRock,p.xz*s),z=texture(uRock,p.xy*s+.37);
  vec2 gx=(x.rg*2.-1.)*2.4*a,gy=(y.rg*2.-1.)*2.4*a,gz=(z.rg*2.-1.)*2.4*a;rn+=w.x*vec3(0,-gx.y,-gx.x)+w.y*vec3(-gy.x,0,-gy.y)+w.z*vec3(-gz.x,-gz.y,0);
  al+=ww*(texture(uRockA,p.zy*s).rgb*w.x+texture(uRockA,p.xz*s).rgb*w.y+texture(uRockA,p.xy*s+.37).rgb*w.z);hh+=ww*(x.b*w.x+y.b*w.y+z.b*w.z);cav+=ww*(x.a*w.x+y.a*w.y+z.a*w.z);}
 float st=texture(uNoise,vec2(p.y*.013+.02*sin(p.x*.02),p.x*.0004+p.z*.0004)).r;al=al*al;al=mix(vec3(dot(al,vec3(.33))),al,.62)*mix(vec3(.50,.50,.52),vec3(.86,.82,.77),st);rn=normalize(n+rn*.62);}
// снег на дальних горах: та же линия, что в генераторе
float farSnow(vec3 p,vec3 G){vec2 sh=normalize(vec2(${SUN0.x.toFixed(5)},${SUN0.z.toFixed(5)}));float hz=length(G.xz);float asp=hz>1e-3?-dot(G.xz/hz,sh)*smoothstep(.05,.3,hz):0.;float line=130.+220.*(texture(uNoise,p.xz/7000.).b-.5);return smoothstep(line-70.,line+70.,p.y+170.*asp);}
vec3 groundLit(vec3 p,vec3 N,vec3 V,vec3 alb,float sh,float ao,float rough,float trans){float nl=dot(N,uSun);vec3 H=normalize(V+uSun);float nv=max(dot(N,V),.03);
 vec3 c=alb/PI*uSunCol*sh*(max(nl,0.)+trans*sat(.4-nl*.6));c+=alb*ambient(N,ao);c+=uSunCol*sh*ggx(max(dot(N,H),0.),rough)*(.03+.3*pow(1.-max(dot(V,H),0.),5.))*max(nl,0.)*.25/max(nv+.2,.1);c+=alb*fireL(p,N);return c;}
vec3 shadeTerrain(vec3 p,vec2 g,vec4 L,vec4 X,float wl,bool nearM){
 vec3 vd=uCam-p;float d=length(vd);vec3 V=vd/d;float s=length(g);vec2 P=p.xz;
 vec4 nz=texture(uNoise,P/260.),nz2=texture(uNoise,P/37.+.3),nz3=texture(uNoise,P/6.1+.7);
 vec3 G=normalize(vec3(-g.x,1,-g.y));float sun=mix(1.,L.r,uBake),ao=L.g;
 float sn0=nearM?L.b:farSnow(p,G);float sn=smoothstep(.38,.62,sn0+(nz.r-.5)*.45+(nz2.g-.5)*.22);
 float shc=1.;if(d<uCR.z)shc=shadowAt(p,G,1.);
 // --- снег: пухляк трёх масштабов, как на склоне горнолыжки
 vec3 col=vec3(0);
 float piste=0.,lane=0.;if(nearM&&abs(p.z)<1160.){float zc=clamp(p.z,-1100.,1100.);float dp=length(vec2(p.x-pisteX(zc),max(0.,abs(p.z)-1100.)));piste=1.-smoothstep(pisteW(zc)-6.,pisteW(zc)+1.,dp+6.*(nz2.r-.5));piste*=sn;}
 if(sn>0.){float off=1.-piste,cav=1.,comp=0.,use=0.;vec2 dg=vec2(0);vec4 a1=texture(uPow,P/8.),a2=texture(uPow,mat2(.8,.6,-.6,.8)*P/41.),a3=texture(uPow,mat2(.6,-.8,.8,.6)*P/233.);
  dg+=(a1.rg*2.-1.)*mix(.10,.52,off)*(1.-smoothstep(60.,260.,d)*.6);dg+=((a2.rg*2.-1.)*mat2(.8,.6,-.6,.8))*mix(.05,.34,off);dg+=((a3.rg*2.-1.)*mat2(.6,-.8,.8,.6))*.26*off;cav*=mix(1.,a1.a,.55*off);
  // --- трасса горнолыжки: вельвет ратрака, как в оригинале
  if(piste>0.){float cx=pisteX(p.z),dx=(pisteX(p.z+2.)-cx)*.5;vec2 q=vec2(p.x-cx,p.z);use=smoothstep(.30,.62,nz.b*.55+nz2.r*.45+.10);
   float wob=.018*sin(q.y*.7+q.x)+.03*(nz2.g-.5);float u=(q.x+wob)/.05,fp=fwidth(u);float cd=(1.-smoothstep(.22,.55,fp))*(1.-.86*use);float lx=fract(q.x/5.4);lane=h12(vec2(floor(q.x/5.4),3.));float seam=exp(-sq((lx-.5)*5.4/.10));
   vec2 pg=vec2(cos(u*2.*PI)*.62*cd*(1.-seam)*(.65+.7*nz2.b),0.);pg.x+=(lx-.5)*5.4/.10*seam*.30*(1.-.6*use);
   vec4 t1=texture(uTrk,q/16.),t2=texture(uTrk,vec2(-q.x,q.y)/22.7+vec2(.31,.17)),t3=texture(uTrk,vec2(q.x,q.y)/61.+.5);
   pg+=(t1.rg*2.-1.)*(.25+.75*use)*.95;pg+=(t2.rg*2.-1.)*vec2(-1,1)*smoothstep(.35,.7,nz2.b+.3*use)*.8;pg+=(t3.rg*2.-1.)*.25;
   cav*=mix(1.,t1.a,.8);pg.y-=pg.x*dx;dg+=pg*piste;comp=piste*(1.-.5*use);}
  vec2 gg=g+dg*(1.-smoothstep(.9,1.4,s)*.6);vec3 N_=normalize(vec3(-gg.x,1,-gg.y));vec3 alb=vec3(.895,.915,.94)*(1.-.035*nz2.g*off)*(1.+.018*(lane-.5)*piste);
  float fo=nearM?L.a*sn:0.,shs=shc,aos=ao;if(nearM){float f=smoothstep(uCR.z*.8,uCR.z*.98,d);shs*=1.-f*fo*.62;aos*=1.-.42*fo;}
  col=snowLit(p,N_,G,V,d,alb,sun*shs,aos*cav,comp);}
 // --- лето: луг, лесная подстилка, земля, галька у воды, дно
 vec3 gc=vec3(0);
 if(sn<1.){float fo=nearM?L.a:0.;float shore=nearM?X.r:0.;float under=smoothstep(-.02,.3,wl-p.y); // плавно, без ступенек по клеткам карты воды
  vec3 grass=mix(vec3(.060,.105,.030),vec3(.125,.165,.045),nz2.g);grass=mix(grass,vec3(.20,.19,.085),smoothstep(.55,.85,nz.b)*.7);grass=mix(grass,grass*vec3(1.25,1.1,.8),smoothstep(.4,.9,nz3.r)*.35);
  vec3 floorc=mix(vec3(.060,.048,.030),vec3(.050,.085,.030),smoothstep(.3,.7,nz2.r));
  vec3 alb=mix(grass,floorc,smoothstep(.35,.75,fo));
  float dirt=smoothstep(.42,.62,s+(nz2.b-.5)*.3);alb=mix(alb,vec3(.13,.10,.072)*(.8+.4*nz3.g),dirt);
  float alp=smoothstep(200.,420.,p.y+60.*(nz.g-.5));alb=mix(alb,mix(vec3(.11,.12,.07),vec3(.16,.15,.11),nz2.r),alp*.75); // альпийский луг
  vec3 grav=mix(vec3(.25,.23,.19),vec3(.36,.33,.27),nz3.b)*(.8+.4*nz3.r);alb=mix(alb,grav,smoothstep(.62,.92,shore+(nz3.g-.5)*.25)); // галька только у самой воды
  float wet=smoothstep(.5,1.,shore);alb*=1.-.35*wet;
  vec3 bed=mix(vec3(.16,.14,.10),vec3(.09,.085,.06),smoothstep(.3,.7,nz2.r));alb=mix(alb,bed,under);
  vec3 bump=vec3(nz3.r-.5,0,nz3.g-.5)*.9+vec3(nz2.r-.5,0,nz2.b-.5)*.5;vec3 N_=normalize(G+bump*(1.-under*.6));
  float rough=mix(.85,.35,wet*.6+under*.3);float trans=mix(.35,.1,fo)*(1.-dirt)*(1.-under);
  gc=groundLit(p,N_,V,alb,sun*shc,ao*(.75+.25*nz3.a),rough,trans);
  // --- дальний лес: тёмная щётка там, где деревья уже не рисуются
  float ff=nearM?fo*smoothstep(uTreeR*.82,uTreeR,d):(1.-smoothstep(.95,1.25,s))*smoothstep(475.,330.,p.y+60.*(nz.b-.5))*smoothstep(-860.,-700.,p.y)*.9;
  if(ff>0.){vec4 k=texture(uNoise,P/900.+.1),k1=texture(uNoise,P/290.);float den=smoothstep(.22,.48,k.b*.6+k.r*.5-.05+(nearM?.25:0.));float tx=k1.g*.85+texture(uNoise,P/61.).g*.15;vec3 fc=mix(vec3(.018,.030,.016),vec3(.06,.075,.04),smoothstep(.45,.72,tx));vec3 fn=normalize(G+vec3(k1.r-.5,.1,k1.g-.5)*3.2);vec3 fl=fc*(uSunCol/PI*max(dot(fn,uSun),0.)*sun*.8+ambient(fn,ao*.6));gc=mix(gc,fl,ff*den*.94);}
 }
 col=mix(gc,col,sn);
 // --- скалы
 float s2=s+.20*(nz2.r-.5)+.30*(nz.g-.5);
 if(s2>.62){vec3 rn,ra;float hh,rc;rockAt(p,G,rn,ra,hh,rc);float rk=smoothstep(-.10,.14,s2-(nearM?.98:1.16)+(hh-.5)*.75-(rn.y-.55)*(nearM?.42:.62)*sn-.16*smoothstep(600.,1900.,p.y))*(1.-piste);
  if(rk>0.){float nl=max(dot(rn,uSun),0.);vec3 rc_=ra*(1.-.25*(1.-sn))*(uSunCol/PI*nl*sun*shc+ambient(rn,ao*rc));vec3 H_=normalize(V+uSun);rc_+=uSunCol*sun*shc*nl*ggx(max(dot(rn,H_),0.),.6)*.03+ra*fireL(p,rn);col=mix(col,rc_,rk);}}
 return aerial(col,p);}
`;

export function makeTerrain(scene) {
  const G = 256, h = G / 2;
  const build = ring => { const pos = [], ix = []; for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) pos.push(i - h, 0, j - h); const w = G + 1, lo = h / 2 + 2, hi = G - h / 2 - 2; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { if (ring && i >= lo && i < hi && j >= lo && j < hi) continue; const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if ((i + j) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); } const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ix); return g; };
  const vs = `${GLSL_COMMON}${GLSL_TERRA}${GLSL_VOUT}
  in float lv; out vec3 vW;
  void main(){float s=.08*exp2(lv);vec2 o=floor(uCam.xz/(2.*s))*2.*s;vec2 g=position.xz;vec2 w=o+g*s;vec2 dd=abs(w-uCam.xz)/(s*${h}.);float m=smoothstep(.78,.93,max(dd.x,dd.y));g-=fract(g*.5)*2.*m;w=o+g*s;w=clamp(w,WC-vec2(NR*.5-3.),WC+vec2(NR*.5-3.));
   float y=bsp(uH,nuv(w));float D=distance(vec3(w.x,y,w.y),uCam);
   if(D<70.){float pi=1.-textureLod(uHL,nuv(w),0.).b;float lod=log2(max(mix(s,2.*s,m)/.0039,1.));float k=1.-smoothstep(25.,68.,D);y+=k*(textureLod(uPow,w/8.,lod).b-.5)*.122*.52*(1.-pi);}
   vW=vec3(w.x,y,w.y);emit(vW,vW);}`;
  const fs = `${GLSL_COMMON}${GLSL_SHADOW}${GLSL_TERRA}${GLSL_SNOW}${GLSL_FOUT}${GLSL_WATER}${SHADE}
  in vec3 vW; void main(){vec2 uv=nuv(vW.xz);float wok;float wl=wlev(vW.xz,wok);fin(shadeTerrain(vW,texture(uHG,uv).rg,texture(uHL,uv),texture(uHX,uv),wl,true));}`;
  const m = mat({ vs, fs }); const add = (g, lv) => { g.setAttribute('lv', new THREE.InstancedBufferAttribute(new Float32Array(lv), 1)); g.instanceCount = lv.length; const x = new THREE.Mesh(g, m); x.frustumCulled = false; scene.add(x); return x; };
  add(build(false), [0]); add(build(true), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  // дальние горы: чанки 128×128 ячеек вне мира
  const C = 16, CS = FAR / C, lods = [128, 64, 32], fvs = `${GLSL_COMMON}${GLSL_TERRA}${GLSL_VOUT}
  in vec2 off; out vec3 vW; void main(){vec2 w=off+position.xz*${CS}.;ivec2 t=ivec2(clamp((w/FR+.5)*FN,vec2(0),vec2(FN-1.)));float y=texelFetch(uFH,t,0).r-position.y*90.;vec2 ww=(vec2(t)+.5)/FN*FR-FR*.5;float e=inWorld(ww);y-=smoothstep(20.,160.,e)*70.;vW=vec3(ww.x,y,ww.y);emit(vW,vW);}`,
    ffs = `${GLSL_COMMON}${GLSL_SHADOW}${GLSL_TERRA}${GLSL_SNOW}${GLSL_FOUT}${SHADE}
  in vec3 vW; void main(){vec2 uv=fuv(vW.xz);fin(shadeTerrain(vW,texture(uFG,uv).rg,texture(uFL,uv),vec4(0),-1e4,false));}`, fm = mat({ vs: fvs, fs: ffs });
  const fg = lods.map(n => { const p = [], ix = [], w = n + 3; for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) { const sk = i < 0 || j < 0 || i > n || j > n; p.push(Math.min(n, Math.max(0, i)) / n, sk ? 1 : 0, Math.min(n, Math.max(0, j)) / n); } for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; ix.push(a, c, b, b, c, d); } const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); g.setAttribute('off', new THREE.InstancedBufferAttribute(new Float32Array(C * C * 2), 2).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; const x = new THREE.Mesh(g, fm); x.frustumCulled = false; scene.add(x); return g; });
  const boxes = []; for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const x = i * CS - FAR / 2, z = j * CS - FAR / 2; if (x > WX0 + 40 && x + CS < WX1 - 40 && z > WZ0 + 40 && z + CS < WZ1 - 40) continue; let a = 1e9, b = -1e9; for (let v = 0; v < 128; v += 4) for (let u = 0; u < 128; u += 4) { const q = F[(j * 128 + v) * N + i * 128 + u]; a = Math.min(a, q); b = Math.max(b, q); } boxes.push({ x, z, b: new THREE.Box3(new THREE.Vector3(x, a - 150, z), new THREE.Vector3(x + CS, b + 150, z + CS)) }); }
  const fr = new THREE.Frustum();
  return { update(vp, cam) { fr.setFromProjectionMatrix(vp, THREE.WebGLCoordinateSystem, false); const n = [0, 0, 0]; for (const c of boxes) { if (!fr.intersectsBox(c.b)) continue; const d = c.b.distanceToPoint(cam), l = d < 7000 ? 0 : d < 15000 ? 1 : 2, a = fg[l].attributes.off; a.array[n[l] * 2] = c.x; a.array[n[l] * 2 + 1] = c.z; n[l]++; } fg.forEach((g, i) => { g.instanceCount = n[i]; g.attributes.off.needsUpdate = true; }); } };
}
