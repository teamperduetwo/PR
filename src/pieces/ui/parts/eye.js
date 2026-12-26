/**
 * Paints the close-up of a dragon's eye that stands for it on screen. Drawn once, on a small
 * canvas of its own, and kept as a picture.
 */
const EYES = {
  harrowhorn: { seed: 11, iris: [1.35, 0.8, 0.12], rim: [0.55, 0.2, 0.03], skinDark: [0.05, 0.042, 0.036], skinLight: [0.2, 0.17, 0.14] },
};

const FRAGMENT = `#version 300 es
precision highp float; out vec4 O; uniform float N, S; uniform vec3 A, B, C, D;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21)+S*.13);p+=dot(p,p+45.32);return fract(p.x*p.y);}
float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*no(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float lens(vec2 p){p=abs(p.yx);float r=1.3525,d=.8525,b=1.05;return (p.y-b)*d>p.x*b?length(p-vec2(0,b)):length(p-vec2(-d,0))-r;}
float scales(vec2 p){float s=lens(p);if(s<0.)return 0.;float rim=.06*sin(3.1416*clamp(s/.12,0.,1.));if(s<.13)return rim;
  float k=pow(s-.1,.8)*5.2+.3*fb(p*2.),best=0.,a=atan(p.y*1.5,p.x)/6.2832+.5;
  for(int j=0;j<2;j++){float row=floor(k)-float(j),n=20.+4.*floor(row*.5),q=a*n+.5*mod(row,2.),x=fract(q)-.5,y=k-row,w=.52*sqrt(max(0.,1.-pow(y/1.55,2.))),e=1.-smoothstep(w*.5,w,abs(x));best=max(best,e*(.03+.022*(1.55-y))*(1.-.3*abs(x))*(.8+.4*h1(vec2(row,floor(q)))));}
  return best;}
void main(){vec2 p=(2.*gl_FragCoord.xy-N)/N/.92;float c=cos(.16),s=sin(.16);p=mat2(c,-s,s,c)*p;float sd=lens(p);vec3 col;
  if(sd<0.){float r=length(p*vec2(1.,.96));vec2 q=p/max(r,.001);float n=fb(q*7.+r*2.);
    col=mix(A,B,smoothstep(.12,.52,r+.14*(n-.5)))*(.45+.9*n);col*=1.-.95*smoothstep(.46,.6,r);
    float y=p.y/.5,x=abs(p.x)/(.105*sqrt(max(0.,1.-y*y))+.004);col=mix(col,vec3(.006),(1.-smoothstep(.85,1.1,x))*step(abs(y),1.));
    col*=smoothstep(0.,.3,-sd)*.8+.2;col*=1.-.5*smoothstep(.05,.45,p.y);
    col+=vec3(1.,.93,.8)*1.5*smoothstep(.085,.04,length((p-vec2(-.2,.19))*vec2(1.,1.5)));
  }else{vec2 e=vec2(.006,0);float h=scales(p);vec3 n=normalize(vec3(h-scales(p+e.xy),h-scales(p+e.yx),.0075)),L=normalize(vec3(-.55,.75,.6));
    col=mix(C,D,smoothstep(.0,.09,h))*(.16+1.5*max(0.,dot(n,L))*vec3(1.,.9,.74)+.3*max(0.,dot(n,normalize(vec3(.9,-.1,.3))))*vec3(.55,.72,.85));
    col*=.4+.6*smoothstep(.0,.16,sd);}
  col*=1.5;col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);O=vec4(pow(clamp(col,0.,1.),vec3(1./2.2)),1);}`;

export function paintEye(species, size = 288) {
  const eye = EYES[species];
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const gl = eye && canvas.getContext('webgl2', { preserveDrawingBuffer: true });
  if (!gl) return '';
  const program = gl.createProgram();
  const vertex = '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3:-1,gl_VertexID==2?3:-1);gl_Position=vec4(p,0,1);}';
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('The dragon eye could not be painted.', gl.getProgramInfoLog(program));
    return '';
  }
  gl.useProgram(program);
  const at = (name) => gl.getUniformLocation(program, name);
  gl.uniform1f(at('N'), size);
  gl.uniform1f(at('S'), eye.seed);
  [['A', eye.iris], ['B', eye.rim], ['C', eye.skinDark], ['D', eye.skinLight]].forEach(([name, color]) => gl.uniform3fv(at(name), color));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const picture = canvas.toDataURL('image/webp', 0.9);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return picture;
}
