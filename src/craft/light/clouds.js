// Clouds are ray-marched once into a panorama of the upper sky, then only looked up.
// That buys real volume and self-shadowing for the price of one texture read.
// Channels (premultiplied): R sunlight caught, G sky light caught, B distance, A cover.
// Colours are added by the sky dome, so a change of mood only bakes again if the sun moved.
import {
  ClampToEdgeWrapping, GLSL3, LinearFilter, NoBlending, RawShaderMaterial, RepeatWrapping,
  RGFormat, UnsignedByteType, Vector2, Vector3, WebGL3DRenderTarget, WebGLRenderTarget,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const SIZE = { low: [2048, 512, 64], medium: [3072, 768, 80], high: [4096, 1024, 96] };
const NOISE = 64;
const TILE = 256;

const vertexShader = /* glsl */`
in vec3 position;
void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

// How the panorama maps to directions. More rows near the horizon, where clouds are seen.
export const panoramaGLSL = /* glsl */`
#define PANO_POWER 1.7
vec3 panoDirection( vec2 uv ) {
  float el = 1.5707963 * pow( uv.y, PANO_POWER ), az = 6.2831853 * ( uv.x - 0.5 );
  return vec3( sin( az ) * cos( el ), sin( el ), cos( az ) * cos( el ) );
}
vec2 panoUv( vec3 dir ) {
  float el = asin( clamp( dir.y, 0.0, 1.0 ) );
  return vec2( atan( dir.x, dir.z ) / 6.2831853 + 0.5, pow( el / 1.5707963, 1.0 / PANO_POWER ) );
}`;

const noiseShader = /* glsl */`
precision highp float;
uniform float layer;
out vec4 color;
vec3 hash3( vec3 p, float period ) {
  p = mod( p, period );
  uvec3 q = uvec3( p ) * uvec3( 1597334673u, 3812015801u, 2798796415u );
  uint n = q.x ^ q.y ^ q.z;
  uvec3 r = n * uvec3( 1597334673u, 3812015801u, 2798796415u );
  r ^= r >> 15; r *= 2246822519u; r ^= r >> 13;
  return vec3( r ) / 4294967295.0;
}
float worley( vec3 p, float period ) {
  p *= period;
  vec3 cell = floor( p ), f = fract( p );
  float best = 1.0;
  for ( int z = -1; z <= 1; z ++ ) for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
    vec3 o = vec3( x, y, z );
    vec3 d = o + hash3( cell + o, period ) - f;
    best = min( best, dot( d, d ) );
  }
  return 1.0 - sqrt( best );
}
float value( vec3 p, float period ) {
  p *= period;
  vec3 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  #define H( a, b, c ) hash3( i + vec3( a, b, c ), period ).x
  return mix( mix( mix( H(0,0,0), H(1,0,0), f.x ), mix( H(0,1,0), H(1,1,0), f.x ), f.y ),
              mix( mix( H(0,0,1), H(1,0,1), f.x ), mix( H(0,1,1), H(1,1,1), f.x ), f.y ), f.z );
}
void main() {
  vec3 p = vec3( gl_FragCoord.xy, layer + 0.5 ) / ${NOISE.toFixed(1)};
  float puffs = worley( p, 4.0 ) * 0.62 + worley( p, 8.0 ) * 0.26 + worley( p, 16.0 ) * 0.12;
  float soft = value( p, 4.0 ) * 0.55 + value( p, 8.0 ) * 0.3 + value( p, 16.0 ) * 0.15;
  color = vec4( mix( soft, puffs, 0.6 ), puffs, 0.0, 1.0 );
}`;

const bakeShader = /* glsl */`
precision highp float;
precision highp sampler3D;
uniform sampler3D noise;
uniform vec2 size;
uniform vec3 sun;
uniform float cover;
out vec4 color;
${panoramaGLSL}
const float PLANET = 420000.0;  // smaller than Earth, so far clouds sink behind the hills
const float BASE = 2100.0, THICK = 1900.0;

float shell( vec3 dir, float altitude ) {
  float b = PLANET * dir.y;
  return -b + sqrt( b * b + 2.0 * PLANET * altitude + altitude * altitude );
}
float height( vec3 p ) {
  return ( length( vec3( p.x, p.y + PLANET, p.z ) ) - PLANET - BASE ) / THICK;
}
float density( vec3 p, bool fine ) {
  float h = height( p );
  if ( h <= 0.0 || h >= 1.0 ) return 0.0;
  // Where clouds stand: broad groups first, then the heaps within them.
  float group = texture( noise, vec3( p.xz / 34000.0, 0.37 ) ).r;
  float heap = texture( noise, vec3( p.xz / 11500.0, 0.71 ) ).g;
  float here = clamp( ( group * 0.62 + heap * 0.38 - 1.0 + cover ) / 0.16, 0.0, 1.0 );
  if ( here <= 0.0 ) return 0.0;
  // Flat base, round top: the height follows a circle, so heaps bulge instead of peaking.
  float top = sqrt( here * ( 2.0 - here ) ) * mix( 0.45, 1.0, here );
  float dome = smoothstep( 0.0, 0.06, h ) * smoothstep( 0.0, 0.42, top - h );
  // Round lumps at three sizes, bigger ones first, carve the outline.
  float lumps = texture( noise, p / 4300.0 ).g * 0.62 + texture( noise, p / 1900.0 + 0.3 ).g * 0.38;
  float d = dome - ( 1.0 - lumps ) * 1.15 + 0.10;
  d *= step( 0.001, dome );
  if ( d <= 0.0 ) return 0.0;
  if ( fine ) {
    float detail = texture( noise, p / 820.0 ).g * 0.6 + texture( noise, p / 330.0 ).g * 0.4;
    d -= ( 1.0 - detail ) * 0.50 * ( 1.0 - clamp( d * 1.3, 0.0, 1.0 ) );
  }
  return clamp( d * 3.0, 0.0, 1.0 );
}
float shadowDepth( vec3 p ) {
  float sum = 0.0, step_ = 70.0;
  for ( int i = 0; i < 6; i ++ ) {
    p += sun * step_;
    sum += density( p, i < 2 ) * step_;
    step_ *= 1.75;
  }
  return sum;
}
void main() {
  vec3 dir = panoDirection( gl_FragCoord.xy / size );
  float t0 = shell( dir, BASE ), t1 = min( shell( dir, BASE + THICK ), t0 + 16000.0 );
  float dt = ( t1 - t0 ) / float( STEPS );
  float jitter = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
  float through = 1.0, lit = 0.0, sky = 0.0, far = 0.0;
  const float SIGMA = 0.0070;
  for ( int i = 0; i < STEPS && through > 0.01; i ++ ) {
    float t = t0 + ( float( i ) + jitter ) * dt;
    vec3 p = dir * t;
    float d = density( p, true );
    if ( d <= 0.0 ) continue;
    float a = 1.0 - exp( -d * SIGMA * dt );
    float tau = shadowDepth( p ) * SIGMA;
    // Direct light, plus the soft glow of light bouncing about inside.
    float energy = 0.80 * exp( -tau * 0.75 ) + 0.20 * exp( -tau * 0.15 );
    float h = clamp( height( p ), 0.0, 1.0 );
    lit += through * a * energy;
    sky += through * a * mix( 0.45, 1.0, sqrt( h ) );
    far += through * a * ( 1.0 - exp( -t / 26000.0 ) );
    through *= 1.0 - a;
  }
  float alpha = 1.0 - through;

  // High thin streaks behind the heaps.
  float tc = shell( dir, 7600.0 );
  vec2 c = ( dir * tc ).xz;
  c = mat2( 0.82, -0.57, 0.57, 0.82 ) * c;
  c += 2600.0 * ( texture( noise, vec3( c / 52000.0, 0.13 ) ).rg - 0.5 );
  float streak = texture( noise, vec3( c / vec2( 46000.0, 8200.0 ), 0.55 ) ).r * 0.6
               + texture( noise, vec3( c / vec2( 15000.0, 2100.0 ), 0.25 ) ).r * 0.4;
  float patch_ = texture( noise, vec3( c / 61000.0, 0.88 ) ).r;
  float thin = smoothstep( 0.44, 0.80, streak ) * smoothstep( 0.38, 0.62, patch_ ) * 0.55;
  float b = thin * ( 1.0 - alpha );
  color = vec4( lit + b * 0.85, sky + b, far + b * ( 1.0 - exp( -tc / 42000.0 ) ), alpha + b );
}`;

const fullscreen = (fragmentShader, uniforms, defines = {}) => new RawShaderMaterial({
  glslVersion: GLSL3, vertexShader, fragmentShader, uniforms, defines,
  depthTest: false, depthWrite: false, blending: NoBlending,
});

export class CloudPanorama {
  constructor(renderer, quality) {
    this.renderer = renderer;
    [this.width, this.height, this.steps] = SIZE[quality];
    this.target = null;
    this.job = 0;
  }

  #noise() {
    const target = new WebGL3DRenderTarget(NOISE, NOISE, NOISE, {
      format: RGFormat, type: UnsignedByteType, depthBuffer: false,
      minFilter: LinearFilter, magFilter: LinearFilter,
      wrapS: RepeatWrapping, wrapT: RepeatWrapping,
    });
    target.texture.wrapR = RepeatWrapping;
    const quad = new FullScreenQuad(fullscreen(noiseShader, { layer: { value: 0 } }));
    for (let i = 0; i < NOISE; i++) {
      quad.material.uniforms.layer.value = i;
      this.renderer.setRenderTarget(target, i);
      quad.render(this.renderer);
    }
    quad.material.dispose();
    quad.dispose();
    return target;
  }

  // Renders in small tiles and calls `breathe` between them, so the page never stalls.
  // Resolves with the finished texture, or null when a newer bake took over.
  async bake(sun, cover, breathe) {
    const job = ++this.job;
    const { renderer, width, height } = this;
    const previous = renderer.getRenderTarget();
    this.noise ||= this.#noise();
    renderer.setRenderTarget(previous);

    const target = new WebGLRenderTarget(width, height, {
      type: UnsignedByteType, depthBuffer: false,
      minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: ClampToEdgeWrapping,
    });
    const quad = new FullScreenQuad(fullscreen(bakeShader, {
      noise: { value: this.noise.texture }, size: { value: new Vector2(width, height) },
      sun: { value: new Vector3().copy(sun) }, cover: { value: cover },
    }, { STEPS: this.steps }));
    target.scissorTest = true;
    const finish = () => { quad.material.dispose(); quad.dispose(); };

    for (let y = 0; y < height; y += TILE) {
      for (let x = 0; x < width; x += TILE) {
        target.scissor.set(x, y, TILE, TILE);
        const bound = renderer.getRenderTarget();
        const auto = renderer.autoClear;
        renderer.autoClear = false;
        renderer.setRenderTarget(target);
        quad.render(renderer);
        renderer.setRenderTarget(bound);
        renderer.autoClear = auto;
        await breathe();
        if (job !== this.job) { finish(); target.dispose(); return null; }
      }
    }
    finish();
    return target;
  }

  dispose() {
    this.job++;
    this.noise?.dispose();
  }
}
