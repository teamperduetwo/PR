// Light for worlds with their own painted shaders and baked bounce light (the valley).
//
// Such a world puts `paintedLightGLSL` in its shaders and `paintedLightUniforms` in its materials.
// It keeps its own look (wrapped light, warm edges, baked soft light) and shares the sun, sky, haze,
// cloud shade and moving shadows with everything else. It also hands over the sun map of its
// scenery as `world.fixedSunMap`, so that trees and houses shade the characters.
// Because that map is drawn once, moods in such a world change colours but not the sun's position.
import { Color, Matrix4, Vector3, Vector4 } from 'three';
import { atmUniform, atmosphereGLSL } from './atmosphere.js';
import { moods } from './moods.js';
import { skyGradientGLSL } from './sky.js';

const sunVector = () => {
  const { azimuth, elevation } = moods.golden;
  return new Vector3().setFromSphericalCoords(1, (90 - elevation) * Math.PI / 180, azimuth * Math.PI / 180);
};
const shadowMap = () => ({ map: { value: null }, matrix: { value: new Matrix4() } });
const near = shadowMap(), far = shadowMap(), moving = [shadowMap(), shadowMap()];

export const paintedLightUniforms = {
  uAtm: atmUniform,
  uSun: { value: sunVector() },
  uShadow: near.map, uShadowM: near.matrix, uShadowFar: far.map, uShadowFarM: far.matrix,
  uMoving0: moving[0].map, uMovingM0: moving[0].matrix, uMoving1: moving[1].map, uMovingM1: moving[1].matrix,
  uMoving: { value: new Vector4() },
  uLightSun: { value: new Color() }, uLightFill: { value: new Color(1, 1, 1) },
  uZenith: { value: new Color() }, uUpper: { value: new Color() },
  uHorizon: { value: new Color() }, uAureole: { value: new Color() },
};

export const paintedLightGLSL = /* glsl */`
uniform vec3 uSun, uLightSun, uLightFill;
uniform sampler2D uShadow, uShadowFar, uMoving0, uMoving1;
uniform mat4 uShadowM, uShadowFarM, uMovingM0, uMovingM1;
uniform vec4 uMoving; // x on, y map size, z and w depth bias
#define SUN uLightSun
${atmosphereGLSL}
${skyGradientGLSL}

float cloudShade( vec3 p ) { return atmCloudShade( p ); }
vec3 hazeColor( vec3 V ) { return atmHazeColor( V, 1.0 ); }
vec3 haze( vec3 c, vec3 P ) { return atmApply( c, cameraPosition, P - cameraPosition ); }
// The clear sky, for reflections.
vec3 skyCol( vec3 V ) {
  return mix( skyGradient( V ), atmHazeColor( V, 1.0 ), 0.9 * exp( -max( V.y, 0.0 ) * 17.0 ) );
}

bool inMap( vec3 c ) { return min( min( c.x, c.y ), c.z ) > 0.002 && max( max( c.x, c.y ), c.z ) < 0.998; }

// Shadows of characters, from the same maps that three's materials use.
float movingTap( sampler2D map, vec3 c, float bias ) {
  const vec4 UNPACK = vec4( vec3( 1.0, 1.0 / 256.0, 1.0 / 65536.0 ) * ( 255.0 / 256.0 ), 1.0 / 16777216.0 );
  vec2 st = c.xy * uMoving.y - 0.5;
  ivec2 base = ivec2( floor( st ) );
  vec2 f = fract( st );
  float sum = 0.0;
  for ( int y = -1; y <= 2; y ++ ) for ( int x = -1; x <= 2; x ++ ) {
    vec2 d = max( 1.0 - abs( vec2( x, y ) - f ) * 0.5, 0.0 );
    sum += d.x * d.y * step( c.z - bias, dot( texelFetch( map, base + ivec2( x, y ), 0 ), UNPACK ) );
  }
  return min( sum * 0.25, 1.0 );
}
float movingShadow( vec3 p ) {
  if ( uMoving.x < 0.5 ) return 1.0;
  vec3 c = ( uMovingM0 * vec4( p, 1.0 ) ).xyz;
  if ( inMap( c ) ) return movingTap( uMoving0, c, uMoving.z );
  c = ( uMovingM1 * vec4( p, 1.0 ) ).xyz;
  return inMap( c ) ? movingTap( uMoving1, c, uMoving.w ) : 1.0;
}

// Shadows of the scenery: a fine map around the village, a coarse one for the land beyond.
float fixedFar( vec3 p ) {
  vec3 c = ( uShadowFarM * vec4( p, 1.0 ) ).xyz;
  if ( ! inMap( c ) ) return 1.0;
  float s = 0.0;
  for ( int i = 0; i < 4; i ++ ) {
    float a = float( i ) * 1.5708 + 0.6;
    s += step( c.z - 0.0022, texture2D( uShadowFar, c.xy + vec2( cos( a ), sin( a ) ) * 1.1 / 2048.0 ).r );
  }
  return s * 0.25;
}
float shadowAt( vec3 p, float soft ) {
  vec3 c = ( uShadowM * vec4( p, 1.0 ) ).xyz;
  if ( ! inMap( c ) ) return fixedFar( p );
  float s = 0.0;
  for ( int i = 0; i < 9; i ++ ) {
    float r = sqrt( ( float( i ) + 0.5 ) / 9.0 ), a = float( i ) * 2.39996;
    s += step( c.z - 0.0011, texture2D( uShadow, c.xy + vec2( cos( a ), sin( a ) ) * r * soft / 4096.0 ).r );
  }
  return s / 9.0 * movingShadow( p );
}
// Fewer taps, for looking up once per leaf or blade.
float shadowFast( vec3 p ) {
  vec3 c = ( uShadowM * vec4( p, 1.0 ) ).xyz;
  if ( ! inMap( c ) ) return fixedFar( p );
  float s = 0.0;
  for ( int i = 0; i < 4; i ++ ) {
    float a = float( i ) * 1.5708 + 0.6;
    s += step( c.z - 0.0013, texture2D( uShadow, c.xy + vec2( cos( a ), sin( a ) ) * 2.2 / 4096.0 ).r );
  }
  return s * 0.25 * movingShadow( p );
}

// Soft sky light on open ground. The mood's tint is added in lightIt.
vec3 skyFill( vec3 N ) {
  float t = smoothstep( 0.0, 1.0, N.y * 0.5 + 0.5 );
  return mix( vec3( 0.30, 0.33, 0.20 ), vec3( 0.453, 0.533, 0.634 ), t ) * 0.92;
}
// Sun with a wrapped, warm edge, baked or sky fill in \`gi\`, and a rim that keeps shapes readable.
vec3 lightIt( vec3 alb, vec3 N, vec3 V, vec3 gi, float sh, float wrap, float rim ) {
  float nl = dot( N, uSun ), d = smoothstep( -wrap, 1.0, nl );
  d = mix( max( nl, 0.0 ), d, 0.8 );
  vec3 edge = mix( vec3( 1.0, 0.62, 0.48 ), vec3( 1.0 ), smoothstep( 0.0, 0.55, d ) );
  vec3 c = alb * ( SUN * edge * d * sh + gi * uLightFill );
  float fresnel = pow( 1.0 - clamp( dot( N, -V ), 0.0, 1.0 ), 3.0 );
  float sunny = clamp( dot( V, uSun ) * 0.8 + 0.2, 0.0, 1.0 ) * sh;
  return c + fresnel * rim * ( alb * 0.7 + 0.06 ) * mix( vec3( 0.45, 0.62, 0.85 ) * uLightFill, SUN * 0.55, sunny );
}
`;

// How a mood's sky fill compares with the golden one that the bounce light was baked for.
function fillTint(mood, target) {
  const { zenith, upper, fill } = moods.golden;
  let grey = 0;
  const ratio = [0, 1, 2].map((i) => {
    const r = (mood.zenith[i] + mood.upper[i]) * mood.fill / ((zenith[i] + upper[i]) * fill);
    grey += r / 3;
    return r;
  });
  target.fromArray(ratio.map((r) => r + (grey - r) * 0.35));
}

/** Keeps the painted world's uniforms in step with the shared light. */
export class PaintedWorldLight {
  constructor(sun, fixedSunMap) {
    this.sun = sun;
    sun.setFixedMap(fixedSunMap);
  }

  setMood(mood) {
    const u = paintedLightUniforms;
    u.uSun.value.copy(this.sun.direction);
    u.uLightSun.value.fromArray(mood.sun).multiplyScalar(mood.sunIntensity / Math.PI);
    fillTint(mood, u.uLightFill.value);
    u.uZenith.value.fromArray(mood.zenith);
    u.uUpper.value.fromArray(mood.upper);
    u.uHorizon.value.fromArray(mood.horizon);
    u.uAureole.value.fromArray(mood.aureole);
  }

  update() {
    const [a, b] = this.sun.lights;
    if (!a.shadow.map || !b.shadow.map) return; // made by three on the first frame
    [a, b].forEach((light, i) => {
      moving[i].map.value = light.shadow.map.texture;
      moving[i].matrix.value = light.shadow.matrix;
    });
    paintedLightUniforms.uMoving.value.set(
      1, a.shadow.mapSize.x, 1e-4 - a.shadow.bias, 1e-4 - b.shadow.bias);
  }

  dispose() {
    paintedLightUniforms.uMoving.value.x = 0;
    for (const { map } of moving) map.value = null;
  }
}
