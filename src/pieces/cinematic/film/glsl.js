// Shared shader code: light, sky, noise and terrain lookups. Every material in the film uses these,
// so light, shadow and colour stay consistent from the clouds down to a blade of grass.
export const COMMON = /* glsl */`
precision highp float; precision highp sampler2D; precision highp sampler3D;
uniform vec3 uSun; uniform vec3 uSunCol; uniform float uCold, uWinter; uniform float uDawn, uTime, uClip, uShadowOn;
uniform sampler2D tNoise, tRel, tS, tShadow; uniform mat4 uShadowM; uniform float uSOff;
#define HALF 1536.
#ifndef NOFF
#define NOFF .12
#endif
float sat(float x){return clamp(x,0.,1.);}
vec3 sat3(vec3 x){return clamp(x,0.,1.);}
vec4 nz(vec2 p){return texture(tNoise,p);}
float coldAt(vec2 p){return uWinter>.5?1.:smoothstep(330.,690.,p.y+(nz(p*.0022+.31).r-.5)*330.);}
float fbm2(vec2 p){vec4 a=nz(p),b=nz(p*4.1+.37);return a.r*.5+a.g*.25+b.r*.16+b.g*.09;}
// Height above which a point clears the mountains and sees the sun (baked), softened with distance.
float ridgeSun(vec3 P){
  vec2 u=(P.xz+HALF)/(2.*HALF); vec2 e=smoothstep(vec2(0.),vec2(.02),u)*smoothstep(vec2(0.),vec2(.02),1.-u);
  float s=mix(-40.,textureLod(tS,u,0.).r,e.x*e.y)+uSOff;
  return smoothstep(-3.,5.+max(s-P.y,0.)*.0,P.y-s);
}
#ifdef VERT
float nearShadow(vec3 P,vec3 N){return 1.;}
#else
float nearShadow(vec3 P,vec3 N){
  if(uShadowOn<.5) return 1.;
  vec4 q=uShadowM*vec4(P+N*NOFF,1.); vec3 c=q.xyz*.5+.5;
  if(any(lessThan(c,vec3(0.)))||any(greaterThan(c,vec3(1.)))) return 1.;
  float s=0.; vec2 t=1./vec2(textureSize(tShadow,0));
  float a=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)*6.283; mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
  vec2 o[6]; o[0]=vec2(.9,.1);o[1]=vec2(-.5,.8);o[2]=vec2(-.6,-.7);o[3]=vec2(.3,-.95);o[4]=vec2(.35,.4);o[5]=vec2(-.2,.05);
  for(int i=0;i<6;i++) s+=step(c.z-.00034,texture(tShadow,c.xy+R*o[i]*t*1.7).r);
  float f=smoothstep(.5,.40,max(abs(c.x-.5),abs(c.y-.5)));
  return mix(1.,s/6.,f);
}
#endif
vec3 skyBase(vec3 d){
  float h=max(d.y,0.); vec2 a=normalize(d.xz+1e-5),b=normalize(uSun.xz); float to=.5+.5*dot(a,b);
  vec3 zen=mix(vec3(.018,.040,.105),vec3(.085,.235,.43),uDawn);
  vec3 mid=mix(vec3(.05,.085,.17),mix(vec3(.30,.47,.60),vec3(.52,.60,.58),to),uDawn);
  vec3 hor=mix(mix(vec3(.10,.13,.23),vec3(.42,.24,.22),to*to),mix(vec3(.66,.62,.64),vec3(1.25,.80,.42),to*to),uDawn);
  vec3 c=mix(hor,mid,smoothstep(0.,.30,h)); c=mix(c,zen,smoothstep(.16,.85,h));
  float l=dot(c,vec3(.3,.5,.2)); c=mix(c,l*mix(vec3(.62,.92,1.26),vec3(.94,1.0,1.06),to*to)*.98,uCold*.86);
  float s=max(dot(d,uSun),0.); c+=uSunCol*(.035*pow(s,6.)+.10*pow(s,48.));
  return c;
}
vec3 skyFull(vec3 d){
  vec3 c=skyBase(d); if(d.y<=0.) return c;
  // high painted cirrus, brushed along the wind
  vec2 p=d.xz/(d.y+.16); p=mat2(.86,.5,-.5,.86)*p; vec2 q=vec2(p.x*.055,p.y*.15)+uTime*.0004;
  q+=(nz(q*1.7).rg-.5)*.10; float n=fbm2(q); float m=smoothstep(.50,.78,n+.10*nz(p*.02).b)*smoothstep(.03,.22,d.y);
  float s=max(dot(d,uSun),0.); vec3 lit=mix(vec3(.13,.13,.22)*(1.+pow(s,3.)*1.5),mix(mix(vec3(.88,.78,.80),vec3(1.7,1.20,.72),pow(s,2.5)),vec3(.86,.93,1.02),uCold*.85),uDawn);
  c=mix(c,lit,m*.62);
  // stars before sunrise
  float st=pow(sat(nz(d.xz/(d.y+.4)*2.7).a*1.0),46.)*(1.-uDawn)*smoothstep(.1,.5,d.y)*(1.-m); c+=st*vec3(.8,.9,1.)*.9;
  return c;
}
vec3 ambient(vec3 N){
  vec3 up=mix(vec3(.052,.080,.150),vec3(.235,.315,.43),uDawn), side=mix(vec3(.050,.058,.105),vec3(.30,.255,.225),uDawn), dn=mix(vec3(.014,.018,.026),vec3(.115,.085,.045),uDawn);
  if(uCold>0.){ up=mix(up,vec3(.30,.38,.50),uCold*uDawn); side=mix(side,vec3(.25,.30,.38),uCold*uDawn); dn=mix(dn,vec3(.10,.125,.16),uCold*uDawn); }
  float t=max(dot(normalize(N.xz+1e-4),normalize(uSun.xz)),0.)*.5+.5;
  return N.y>0.?mix(side*t,up,N.y):mix(side*t,dn,-N.y);
}
// alb, normal, position, occlusion, how much light passes through (leaves, wings), sheen
vec3 shade(vec3 alb,vec3 N,vec3 P,float ao,vec3 thru,float rim){
  vec3 V=normalize(cameraPosition-P); float sh=ridgeSun(P); if(sh>0.) sh*=nearShadow(P,N);
  float nl=dot(N,uSun); float d=sat(nl*.86+.14); d*=d*.35+.65;
  vec3 c=alb*uSunCol*d*sh*mix(.55,1.,ao);
  c+=alb*ambient(N)*ao*1.35;
  float back=pow(sat(dot(-V,uSun)*.5+.5),3.); c+=thru*uSunCol*sh*(sat(-nl)*.55+back*.75);
  float f=pow(1.-sat(dot(N,V)),3.); c+=rim*f*(ambient(vec3(0.,1.,0.))*1.1+uSunCol*sh*back*.55)*mix(.35,1.,ao);
  return c;
}
float gloss(vec3 N,vec3 P,float pw){vec3 V=normalize(cameraPosition-P);return pow(sat(dot(N,normalize(V+uSun))),pw)*ridgeSun(P);}
`;
export const CLIP = `if(uClip>.5&&vW.y<-.02) discard;`;
