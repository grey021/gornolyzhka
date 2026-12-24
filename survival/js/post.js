import * as THREE from 'three';
import { U, GLSL_COMMON, GLSL_VOUT, GLSL_FOUT, mat } from './common.js?v=621d3891';
const VS = `out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0,1);}`;
const HF = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
const tri = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; };
export function makeSky(scene) {
  const m = mat({ depthWrite: false, vs: `${GLSL_COMMON} uniform mat4 uIVP; out vec3 vD; void main(){vec4 p=uIVP*vec4(position.xy,1.,1.);vD=p.xyz/p.w-uCam;gl_Position=vec4(position.xy,0.,1);gl_Position.xy+=uJit;}`,
    fs: `${GLSL_COMMON} uniform sampler2D uNoise; in vec3 vD; layout(location=0) out vec4 oCol; layout(location=1) out vec4 oVel;
    float ci(vec2 p){vec2 w=vec2(texture(uNoise,p*.021).b,texture(uNoise,p*.021+.4).b)-.5;p+=w*2.6;mat2 R=mat2(.82,.57,-.57,.82);vec2 q=R*p;float a=texture(uNoise,q*vec2(.011,.035)).r,b=texture(uNoise,q*vec2(.034,.12)+w*.4).r,c=texture(uNoise,q*vec2(.10,.42)+w*.9).g;float cov=texture(uNoise,p*.0062+vec2(.63,.17)).b;return smoothstep(.54,1.0,a*.52+b*.30+c*.18+(cov-.5)*1.05);}
    void main(){vec3 d=normalize(vD);vec3 c=skyL(d);float mu=dot(d,uSun);
     if(d.y>.015){vec2 p=d.xz/(d.y+.045)*3.1+vec2(1.3,8.);float k=ci(p)*smoothstep(.02,.16,d.y);vec3 cl=uSunCol*(.105+.16*pow(max(mu,0.),12.)+.05*pow(max(mu,0.),2.))+uSH[0]*.28;c=mix(c,max(cl,c*1.12),k*.62);}
     if(uNight>0.&&d.y>0.){vec3 q=d*420.;vec3 i=floor(q);float h=fract(sin(dot(i,vec3(12.9898,78.233,37.719)))*43758.5453);float tw=.6+.4*sin(uTime*3.+h*40.);c+=vec3(.9,.95,1.)*step(.9975,h)*smoothstep(.5,.15,length(fract(q)-.5))*uNight*.06*tw*smoothstep(0.,.15,d.y);}
     float disc=smoothstep(.999955,.999975,mu);float sg=max(1.-mu,0.);c+=uSunCol*disc*60.+uSunCol*(.00016/(sg+.00025)+.0011/(sg+.012)+.028*exp(-sg*22.));
     vec3 far=uCam+d*4e4;c=mix(c,c,0.);vec4 a=uVP*vec4(uCam+d*1e5,1),b=uPVP*vec4(uCam+d*1e5,1);oCol=vec4(min(c,vec3(60)),1);oVel=vec4((a.xy/a.w-b.xy/b.w)*.5,0,1);}`, uniforms: { uIVP: { value: new THREE.Matrix4() } } });
  const q = new THREE.Mesh(tri(), m); q.frustumCulled = false; q.renderOrder = 1000; scene.add(q); return m;
}
export function makePost(renderer) {
  const sc = new THREE.Scene(), cam = Object.assign(new THREE.Camera(), { _reversedDepth: true }), q = new THREE.Mesh(tri()); q.frustumCulled = false; sc.add(q);
  const M = (fs, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: 'precision highp float;precision highp sampler2D;in vec2 vUv;out vec4 o;\n' + fs, uniforms: u, depthTest: false, depthWrite: false });
  const S = () => ({ value: null }), px = { value: new THREE.Vector2() };
  const taa = M(`uniform sampler2D tC,tV,tD,tH;uniform vec2 px;uniform float rst;
   vec3 Y(vec3 c){c=c/(1.+dot(c,vec3(.25,.5,.25)));return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0,-.5)),dot(c,vec3(-.25,.5,-.25)));} vec3 I(vec3 y){float a=y.x-y.z;vec3 c=max(vec3(a+y.y,y.x+y.z,a-y.y),0.);return c/max(1.-dot(c,vec3(.25,.5,.25)),1e-3);}
   vec3 cr(vec2 uv){vec2 R=1./px,p=uv*R,t=floor(p-.5)+.5,f=p-t,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,u=w2/w;vec2 a=(t-1.)*px,b=(t+2.)*px,c=(t+u)*px;vec4 s=vec4(texture(tH,vec2(c.x,a.y)).rgb,1)*w.x*w0.y+vec4(texture(tH,vec2(a.x,c.y)).rgb,1)*w0.x*w.y+vec4(texture(tH,c).rgb,1)*w.x*w.y+vec4(texture(tH,vec2(b.x,c.y)).rgb,1)*w3.x*w.y+vec4(texture(tH,vec2(c.x,b.y)).rgb,1)*w.x*w3.y;return max(s.rgb/s.a,0.);}
   void main(){vec3 m=vec3(0),m2=vec3(0),c0=vec3(0);float bd=-1.;vec2 bo=vec2(0);for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 of=vec2(i,j)*px;vec3 c=Y(texture(tC,vUv+of).rgb);if(i==0&&j==0)c0=c;m+=c;m2+=c*c;float d=texture(tD,vUv+of).r;if(d>bd){bd=d;bo=of;}}
    m/=9.;m2=sqrt(max(m2/9.-m*m,0.));vec2 v=texture(tV,vUv+bo).xy;vec2 h=vUv-v;if(rst>.5||any(lessThan(h,vec2(0)))||any(greaterThan(h,vec2(1)))){o=vec4(I(c0),1);return;}
    vec3 H=Y(cr(h));vec3 e=m2*1.35+1e-4,dl=H-m;vec3 t=abs(dl/e);float k=max(t.x,max(t.y,t.z));if(k>1.)H=m+dl/k;float sp=length(v/px);float a=mix(.065,.16,clamp(sp/40.,0.,1.));o=vec4(I(mix(H,c0,a)),1);}`, { tC: S(), tV: S(), tD: S(), tH: S(), px, rst: { value: 1 } });
  const mb = M(`uniform sampler2D tC,tV;uniform vec2 px;uniform float k,fr;float ig(vec2 p){p+=5.588*mod(fr,64.);return fract(52.9829*fract(dot(p,vec2(.06711,.005837))));}
   void main(){vec2 v=texture(tV,vUv).xy*k;float l=length(v/px);vec3 c=texture(tC,vUv).rgb;if(l<1.){o=vec4(c,1);return;}v*=min(1.,46./l);float j=ig(gl_FragCoord.xy)-.5,w=1.;for(int i=-4;i<=4;i++){if(i==0)continue;vec2 u=vUv+v*(float(i)+j)/9.;float vl=length(texture(tV,u).xy*k/px);float ww=clamp(vl/l*1.6,0.,1.);c+=texture(tC,u).rgb*ww;w+=ww;}o=vec4(c/w,1);}`, { tC: S(), tV: S(), px, k: { value: .5 }, fr: { value: 0 } });
  const dn = M(`uniform sampler2D tC;uniform vec2 sp;uniform float f;void main(){vec3 a=vec3(0);float W=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 u=vUv+vec2(i,j)*sp;vec3 c=min(texture(tC,u).rgb,vec3(40));float w=(i==0?2.:1.)*(j==0?2.:1.);if(f>.5)w/=1.+max(c.r,max(c.g,c.b))*.25;a+=c*w;W+=w;}o=vec4(a/W,1);}`, { tC: S(), sp: { value: new THREE.Vector2() }, f: { value: 0 } });
  const up = M(`uniform sampler2D tC,tB;uniform vec2 sp;uniform float r;void main(){vec3 a=vec3(0);for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)a+=texture(tB,vUv+vec2(i,j)*sp).rgb*(i==0?2.:1.)*(j==0?2.:1.)/16.;o=vec4(mix(texture(tC,vUv).rgb,a,r),1);}`, { tC: S(), tB: S(), sp: { value: new THREE.Vector2() }, r: { value: .6 } });
  const fin = M(`uniform sampler2D tC,tB,tE,tD;uniform vec2 px,sunS;uniform float ex,fr,asp,sunV,fade,frost;
   vec3 agx(vec3 v){v=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*max(v,1e-6);v=clamp((log2(v)+12.47393)/(4.026069+12.47393),0.,1.);vec3 x=v,x2=x*x,x4=x2*x2;v=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;
    float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(1.28));v=l*0.+mix(vec3(dot(v,vec3(.2126,.7152,.0722))),v,1.24);v=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*v;return clamp(v,0.,1.);}
   float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
   void main(){vec2 c=vUv-.5;float r2=dot(c*vec2(asp,1),c*vec2(asp,1));vec2 u=.5+c*(1.-.055*(1.-r2*1.0)+.0)*1.0;vec2 ca=c*r2*.0011;
    vec3 a=vec3(texture(tC,u+ca).r,texture(tC,u).g,texture(tC,u-ca).b);vec3 n=(texture(tC,u+vec2(px.x,0)).rgb+texture(tC,u-vec2(px.x,0)).rgb+texture(tC,u+vec2(0,px.y)).rgb+texture(tC,u-vec2(0,px.y)).rgb)*.25;a=max(a+clamp((a-n)*.55,-a*.35,a*.35),0.);
    vec3 b=texture(tB,u).rgb;a=mix(a,b,.055);
    if(sunV>0.){float oc=0.;for(int i=0;i<8;i++){float a=float(i)*.785;vec2 q=sunS+vec2(cos(a)/asp,sin(a))*.006*(1.+mod(float(i),2.));oc+=(all(greaterThan(q,vec2(0)))&&all(lessThan(q,vec2(1))))?step(texture(tD,q).r,1e-9):.6;}oc/=8.;vec2 s=sunS-.5,p=c;vec2 q=(p-s)*vec2(asp,1);float d=length(q);vec3 f=vec3(1.,.86,.66)*(.05/(d*d*26.+.32));for(int i=0;i<5;i++){float t=.35+.42*float(i);vec2 g=(p+s*(t-.45))*vec2(asp,1);float R=.022+.028*fract(float(i)*1.7);f+=vec3(.5+.5*sin(float(i)*2.),.75,.9-.12*float(i))*.018*smoothstep(R,R*.86,length(g));}a+=f*sunV*oc*1.15;}
    float e=ex;a*=e*(1.-.30*smoothstep(.25,1.05,r2));
    if(frost>0.){float g=h(floor(u*90.));a=mix(a,vec3(.75,.8,.86),frost*smoothstep(.35,.9,r2+g*.12));}
    a=agx(a);a+=(h(gl_FragCoord.xy+fr*7.13)-.5)*mix(.030,.010,dot(a,vec3(.33)));o=vec4(a*fade,1);}`, { tC: S(), tB: S(), tE: S(), px, sunS: { value: new THREE.Vector2() }, tD: S(), sunV: { value: 0 }, ex: { value: .82 }, fr: { value: 0 }, asp: { value: 1 }, fade: { value: 1 }, frost: { value: 0 } });
  let W = 0, H = 0, main, hist, tmp, bl = [], ub = [], flip = 0;
  const run = (m, t) => { q.material = m; renderer.setRenderTarget(t); renderer.render(sc, cam); };
  return {
    fin, mb, get main() { return main; },
    resize(w, h) { if (w === W && h === H) return; W = w; H = h; [main, tmp, ...(hist || []), ...bl, ...ub].forEach(t => t?.dispose()); main = new THREE.WebGLRenderTarget(w, h, { ...HF, count: 2, depthBuffer: true }); main.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType); main.textures[1].minFilter = main.textures[1].magFilter = THREE.NearestFilter;
      hist = [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, HF)); tmp = new THREE.WebGLRenderTarget(w, h, HF); bl = []; ub = []; for (let i = 1; i < 7; i++) { const a = Math.max(2, w >> i), b = Math.max(2, h >> i); bl.push(new THREE.WebGLRenderTarget(a, b, HF)); if (i < 6) ub.push(new THREE.WebGLRenderTarget(a, b, HF)); } px.value.set(1 / w, 1 / h); fin.uniforms.asp.value = w / h; taa.uniforms.rst.value = 1; },
    reset() { taa.uniforms.rst.value = 1; },
    render(out, frame) { const h0 = hist[flip], h1 = hist[1 - flip]; flip = 1 - flip; Object.assign(taa.uniforms.tC, { value: main.textures[0] }); taa.uniforms.tV.value = main.textures[1]; taa.uniforms.tD.value = main.depthTexture; taa.uniforms.tH.value = h0.texture; run(taa, h1); taa.uniforms.rst.value = 0;
      mb.uniforms.tC.value = h1.texture; mb.uniforms.tV.value = main.textures[1]; mb.uniforms.fr.value = frame; run(mb, tmp);
      let s = tmp; bl.forEach((t, i) => { dn.uniforms.tC.value = s.texture; dn.uniforms.sp.value.set(1 / s.width, 1 / s.height); dn.uniforms.f.value = i ? 0 : 1; run(dn, t); s = t; });
      for (let i = 4; i >= 0; i--) { up.uniforms.tC.value = bl[i].texture; up.uniforms.tB.value = s.texture; up.uniforms.sp.value.set(1 / s.width, 1 / s.height); up.uniforms.r.value = .62; run(up, ub[i]); s = ub[i]; }
      fin.uniforms.tC.value = tmp.texture; fin.uniforms.tB.value = s.texture; fin.uniforms.tD.value = main.depthTexture; fin.uniforms.fr.value = frame % 1000; run(fin, out); }
  };
}
