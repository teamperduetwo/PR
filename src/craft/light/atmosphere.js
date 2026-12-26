// Shared haze, cloud shade and sun-shadow shading.
//
// Importing this file upgrades three's own shader chunks, so every built-in
// material (Standard, Physical, Lambert, Toon, Basic, Points...) gets the same
// atmosphere with no per-material setup. Import it before creating materials.
//
// A scene that was not given to this module (the opening flight, for example) keeps
// three's normal fog, shadows and fill, because the switch in slot 7 is off for it.
//
// All parameters live in one Float32Array. three clones uniforms per material,
// but passes typed arrays by reference, so one write here reaches all of them.
import { ShaderChunk, ShaderLib, UniformsLib } from 'three';

const VEC4S = 9;
export const atm = new Float32Array(VEC4S * 4);
export const atmUniform = { value: atm };

// Slots (vec4 index): what they hold
export const SLOT = {
  SUN: 0,     // xyz direction towards the sun, w glow tightness
  GLOW: 1,    // rgb haze colour towards the sun, w highest haze opacity
  FAR: 2,     // rgb haze colour at the horizon, w distance density (1/m)
  NEAR: 3,    // rgb haze colour at middle distance, w haze-free distance (m)
  HEIGHT: 4,  // x valley haze density, y falloff (1/m), z base height, w wispiness
  CLOUD: 5,   // xy drift (m), z 1/size, w darkness of cloud shade
  MISC: 6,    // x cloud cover, y cloud edge softness, z warm shadow edge, w time
  WARM: 8,    // rgb haze colour on the sun's side of the horizon
  SWITCH: 7,  // x 1 only while a scene lit by this module is drawn, y the use of a fixed sun map: 0 none, 1 with the cascades, 2 beyond them
};

export function setSlot(slot, x, y, z, w) {
  const o = slot * 4;
  atm[o] = x; atm[o + 1] = y; atm[o + 2] = z; atm[o + 3] = w;
}

const declare = /* glsl */`
#ifndef ATM_DECLARED
#define ATM_DECLARED
uniform vec4 uAtm[ ${VEC4S} ];
#define ATM_ACTIVE ( uAtm[ 7 ].x > 0.5 )
#endif
`;

// Shared by surfaces and by the sky dome, which is
// what lets far hills melt into the sky behind them without a seam.
export const atmosphereGLSL = /* glsl */`
#ifndef ATM_COMMON
#define ATM_COMMON
${declare}

float atmHash( vec2 p ) {
  vec3 q = fract( vec3( p.xyx ) * 0.1031 );
  q += dot( q, q.yzx + 33.33 );
  return fract( ( q.x + q.y ) * q.z );
}
float atmNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
  return mix( mix( atmHash( i ), atmHash( i + vec2( 1, 0 ) ), f.x ),
              mix( atmHash( i + vec2( 0, 1 ) ), atmHash( i + vec2( 1, 1 ) ), f.x ), f.y );
}

// Haze colour looking along dir. thickness 0..1 goes from mid-distance to horizon.
vec3 atmHazeColor( vec3 dir, float thickness ) {
  float toSun = max( dot( dir, uAtm[ 0 ].xyz ), 0.0 );
  float glow = 0.12 * toSun * toSun + 0.45 * pow( toSun, uAtm[ 0 ].w );
  float side = 0.5 + 0.5 * dot( normalize( dir.xz + 1e-4 ), normalize( uAtm[ 0 ].xz + 1e-4 ) );
  // Middle hills stay cool and only the far ones take the sun's warmth, so each distance has its own tone.
  // Mixed, not added: orange added to blue would turn grey.
  return mix( mix( mix( uAtm[ 3 ].rgb, uAtm[ 2 ].rgb, thickness ), uAtm[ 8 ].rgb, side * thickness ), uAtm[ 1 ].rgb, glow );
}

// ray: from the camera to the surface, in world space.
float atmHazeAmount( vec3 origin, vec3 ray ) {
  float dist = length( ray );
  float far = max( dist - uAtm[ 3 ].w, 0.0 );
  float optical = far * uAtm[ 2 ].w;
  // Exponential height haze, integrated along the ray: pools in valleys.
  float k = uAtm[ 4 ].y;
  float a = clamp( k * ( origin.y - uAtm[ 4 ].z ), -4.0, 40.0 );
  float b = clamp( k * ray.y, -40.0, 40.0 );
  float integral = abs( b ) > 1e-3 ? ( 1.0 - exp( -b ) ) / b : 1.0 - 0.5 * b;
  float low = uAtm[ 4 ].x * exp( -a ) * integral * far;
  if ( uAtm[ 4 ].w > 0.0 ) {
    vec2 p = ( origin.xz + ray.xz ) * 0.018 + uAtm[ 5 ].xy * 0.01;
    low *= 1.0 + uAtm[ 4 ].w * ( atmNoise( p ) + 0.5 * atmNoise( p * 2.3 + 7.0 ) - 0.75 ) * 1.6;
  }
  float peak = 1.0 - 0.45 * smoothstep( 70.0, 230.0, origin.y + ray.y ); // summits stand clear of the haze
  return uAtm[ 1 ].w * peak * ( 1.0 - exp( -optical - max( low, 0.0 ) ) );
}

vec3 atmApply( vec3 color, vec3 origin, vec3 ray ) {
  float amount = atmHazeAmount( origin, ray );
  return mix( color, atmHazeColor( normalize( ray ), amount ), amount );
}

// Sunlight that gets through the drifting clouds, at a world position.
float atmCloudShade( vec3 world ) {
  if ( uAtm[ 5 ].w <= 0.0 ) return 1.0;
  vec2 p = world.xz - uAtm[ 0 ].xz * ( world.y / max( uAtm[ 0 ].y, 0.15 ) );
  p = ( p - uAtm[ 5 ].xy ) * uAtm[ 5 ].z;
  float n = 0.62 * atmNoise( p ) + 0.27 * atmNoise( p * 2.17 + 19.7 ) + 0.11 * atmNoise( p * 4.6 + 3.1 );
  float edge = 1.0 - uAtm[ 6 ].x;
  return 1.0 - uAtm[ 5 ].w * smoothstep( edge - uAtm[ 6 ].y, edge + uAtm[ 6 ].y, n );
}
#endif
`;

const PATCHED = Symbol.for('project-r.light.patched');

function patch() {
  if (ShaderChunk[PATCHED]) return;
  ShaderChunk[PATCHED] = true;

  UniformsLib.fog.uAtm = atmUniform;
  for (const shader of Object.values(ShaderLib)) {
    if (shader.uniforms && shader.uniforms.fogColor) shader.uniforms.uAtm = atmUniform;
  }

  ShaderChunk.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vAtmRay;
#endif
`;
  ShaderChunk.fog_vertex = /* glsl */`
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vAtmRay = mvPosition.xyz * mat3( viewMatrix );
#endif
`;
  ShaderChunk.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vAtmRay;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
  ${atmosphereGLSL}
#endif
`;
  const apply = /* glsl */`
#if defined( USE_FOG ) && ! defined( ATM_APPLIED )
  #define ATM_APPLIED
  if ( ATM_ACTIVE ) {
    gl_FragColor.rgb = atmApply( gl_FragColor.rgb, cameraPosition, vAtmRay );
  } else {
    #ifdef FOG_EXP2
      float plainFog = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    #else
      float plainFog = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, plainFog );
  }
#endif
`;
  // three adds fog after tone mapping. Haze is light, so it belongs before it.
  ShaderChunk.opaque_fragment += apply;
  ShaderChunk.fog_fragment = apply;

  // --- Sun shadow: cascades from fine to coarse, picked by coverage -------------
  ShaderChunk.shadowmap_pars_fragment += /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0

  #define SUN_TAPS 6

  // Texel-exact fetches with smooth weights. No random rotation, so there is no
  // grain or crawling, and the edge moves smoothly at any distance.
  float sunPcf( sampler2D map, vec2 size, vec3 c ) {
    vec2 st = c.xy * size - 0.5;
    ivec2 base = ivec2( floor( st ) );
    vec2 f = fract( st );
    ivec2 last = ivec2( size ) - 1;
    const int H = SUN_TAPS / 2;
    float inv = 1.0 / float( H );
    float sum = 0.0, total = 0.0;
    for ( int y = 1 - H; y <= H; y ++ ) {
      float dy = ( float( y ) - f.y ) * inv;
      float wy = 1.0 - dy * dy; wy *= wy;
      for ( int x = 1 - H; x <= H; x ++ ) {
        float dx = ( float( x ) - f.x ) * inv;
        float wx = 1.0 - dx * dx; wx *= wx;
        float w = wx * wy;
        float depth = unpackRGBAToDepth( texelFetch( map, clamp( base + ivec2( x, y ), ivec2( 0 ), last ), 0 ) );
        sum += w * step( c.z, depth );
        total += w;
      }
    }
    return sum / total;
  }

  // Shade from scenery that never moves, out of a depth map drawn once by the world.
  float sunFixed( sampler2D map, vec2 size, vec4 coord ) {
    vec3 c = coord.xyz / coord.w;
    if ( min( c.x, c.y ) < 0.002 || max( c.x, c.y ) > 0.998 || c.z > 1.0 ) return 1.0;
    vec2 st = c.xy * size - 0.5;
    ivec2 base = ivec2( floor( st ) );
    vec2 f = fract( st );
    float sum = 0.0;
    for ( int y = -1; y <= 2; y ++ ) for ( int x = -1; x <= 2; x ++ ) {
      vec2 d = max( 1.0 - abs( vec2( x, y ) - f ) * 0.5, 0.0 );
      sum += d.x * d.y * step( c.z - 0.0012, texelFetch( map, base + ivec2( x, y ), 0 ).r );
    }
    return min( sum * 0.25, 1.0 );
  }

  float getSunShadow() {
    float lit = 0.0, remain = 1.0, fixedLit = 1.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
      if ( UNROLLED_LOOP_INDEX == NUM_DIR_LIGHT_SHADOWS - 1 && uAtm[ 7 ].y > 0.5 ) {
        fixedLit = sunFixed( directionalShadowMap[ i ], directionalLightShadows[ i ].shadowMapSize, vDirectionalShadowCoord[ i ] );
      } else if ( remain > 0.002 ) {
        vec3 c = vDirectionalShadowCoord[ i ].xyz;
        vec2 e = min( c.xy, 1.0 - c.xy );
        float cover = smoothstep( 0.01, 0.09, min( e.x, e.y ) ) * step( c.z, 1.0 );
        if ( cover > 0.0 ) {
          c.z += directionalLightShadows[ i ].shadowBias;
          float s = sunPcf( directionalShadowMap[ i ], directionalLightShadows[ i ].shadowMapSize, c );
          lit += remain * cover * mix( 1.0, s, directionalLightShadows[ i ].shadowIntensity );
          remain *= 1.0 - cover;
        }
      }
    }
    #pragma unroll_loop_end
    // 1: the fixed map holds scenery the cascades lack. 2: it takes over where they end.
    return uAtm[ 7 ].y > 1.5 ? lit + remain * fixedLit : ( lit + remain ) * fixedLit;
  }
#endif

// Shadow edges pick up a little warmth, the way painters handle a low sun.
vec3 sunShadowTint( float lit ) {
  #ifdef USE_FOG
    float edge = 4.0 * lit * ( 1.0 - lit ) * uAtm[ 6 ].z;
    return vec3( lit ) * ( 1.0 + edge * vec3( 0.55, 0.06, -0.30 ) );
  #else
    return vec3( lit );
  #endif
}
`;

  const dirStart = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )';
  const dirEnd = '#if ( NUM_RECT_AREA_LIGHTS > 0 )';
  const src = ShaderChunk.lights_fragment_begin;
  const a = src.indexOf(dirStart), b = src.indexOf(dirEnd);
  if (a < 0 || b < a) throw new Error('light: three version not supported, check lights_fragment_begin');
  // The shadow-casting directional lights are cascades of ONE sun: shade it once.
  ShaderChunk.lights_fragment_begin = src.slice(0, a) + /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  DirectionalLight directionalLight;
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
    #if ( UNROLLED_LOOP_INDEX > 0 ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
    if ( ! ATM_ACTIVE )
    #endif
    {
      directionalLight = directionalLights[ i ];
      getDirectionalLightInfo( directionalLight, directLight );
      #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
        if ( receiveShadow ) {
          if ( ATM_ACTIVE ) directLight.color *= sunShadowTint( getSunShadow() );
          else directLight.color *= getShadow( directionalShadowMap[ i ], directionalLightShadows[ i ].shadowMapSize, directionalLightShadows[ i ].shadowIntensity, directionalLightShadows[ i ].shadowBias, directionalLightShadows[ i ].shadowRadius, vDirectionalShadowCoord[ i ] );
        }
      #endif
      #if defined( USE_FOG ) && ( UNROLLED_LOOP_INDEX == 0 )
        if ( ATM_ACTIVE ) directLight.color *= atmCloudShade( cameraPosition + vAtmRay );
      #endif
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
  }
  #pragma unroll_loop_end
#endif

` + src.slice(b);

  // Fill light comes from the light probe for every material type, so the sky
  // environment map adds reflections only. Otherwise Standard would get it twice.
  ShaderChunk.lights_fragment_maps = ShaderChunk.lights_fragment_maps
    .replace('iblIrradiance += getIBLIrradiance( geometryNormal );',
      'if ( ! ATM_ACTIVE ) iblIrradiance += getIBLIrradiance( geometryNormal );');
  ShaderChunk.lights_pars_begin = declare + ShaderChunk.lights_pars_begin;

  ShaderChunk.shadowmask_pars_fragment = ShaderChunk.shadowmask_pars_fragment.replace(
    /(#if NUM_DIR_LIGHT_SHADOWS > 0)([\s\S]*?#pragma unroll_loop_end)(\s*#endif)/,
    `$1
      if ( ATM_ACTIVE ) { shadow *= receiveShadow ? getSunShadow() : 1.0; } else {
      $2
      }
    $3`);
}

patch();

// Must run before the first render. 4 taps a side is cheap, 6 is softer.
export function setShadowTaps(taps) {
  ShaderChunk.shadowmap_pars_fragment = ShaderChunk.shadowmap_pars_fragment
    .replace(/#define SUN_TAPS .*/, `#define SUN_TAPS ${taps}`);
}
