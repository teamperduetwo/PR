// Moving shadows for worlds with their own painted shaders and baked light (the valley).
//
// Such a world keeps its own sun, sky and haze. It puts `movingShadowGLSL` in its shaders and
// `movingShadowUniforms` in its materials, so that characters shade its ground. It hands over
// `fixedSunMap`, the sun map of its scenery, so that its trees and houses shade the characters.
import { Matrix4, Vector4 } from 'three';

const maps = [0, 1].map(() => ({ map: { value: null }, matrix: { value: new Matrix4() } }));

export const movingShadowUniforms = {
  uMoving0: maps[0].map, uMovingM0: maps[0].matrix, uMoving1: maps[1].map, uMovingM1: maps[1].matrix,
  uMoving: { value: new Vector4() },
};

export const movingShadowGLSL = /* glsl */`
uniform sampler2D uMoving0, uMoving1;
uniform mat4 uMovingM0, uMovingM1;
uniform vec4 uMoving; // x on, y map size, z and w depth bias

bool inMovingMap( vec3 c ) { return min( min( c.x, c.y ), c.z ) > 0.002 && max( max( c.x, c.y ), c.z ) < 0.998; }
// Smooth weights over exact texels, so that edges stay soft and never show the map's squares.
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
  if ( inMovingMap( c ) ) return movingTap( uMoving0, c, uMoving.z );
  c = ( uMovingM1 * vec4( p, 1.0 ) ).xyz;
  return inMovingMap( c ) ? movingTap( uMoving1, c, uMoving.w ) : 1.0;
}
`;

/** Points the painted world's shaders at the live shadow maps. Call it before each frame. */
export function updateMovingShadow({ lights: [a, b] }) {
  if (!a.shadow.map || !b.shadow.map) return; // made by three on the first frame
  [a, b].forEach(({ shadow }, i) => {
    maps[i].map.value = shadow.map.texture;
    maps[i].matrix.value = shadow.matrix;
  });
  movingShadowUniforms.uMoving.value.set(1, a.shadow.mapSize.x, 1e-4 - a.shadow.bias, 1e-4 - b.shadow.bias);
}

export function stopMovingShadow() {
  movingShadowUniforms.uMoving.value.x = 0;
  for (const { map } of maps) map.value = null;
}
