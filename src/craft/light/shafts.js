// Soft beams of sunlight at chosen places: between trees, through a barn roof.
// Meant to be rare. Each beam is a strip along the sun direction that turns to face the camera.
import {
  AdditiveBlending, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry,
  ShaderMaterial, Vector3,
} from 'three';

const vertexShader = /* glsl */`
attribute vec3 foot;
attribute vec4 shape; // width, length, seed, strength
uniform vec3 uSunDir;
varying vec2 vUv;
varying vec3 vWorld;
varying float vSeed, vStrength;
void main() {
  vUv = uv;
  vSeed = shape.z;
  vec3 middle = foot + uSunDir * shape.y * 0.5;
  vec3 toEye = normalize( cameraPosition - middle );
  vec3 across = normalize( cross( uSunDir, toEye ) );
  vec3 p = foot + uSunDir * shape.y * uv.y + across * ( uv.x - 0.5 ) * shape.x;
  // Seen end-on a strip gives itself away, so it fades there.
  float along = abs( dot( uSunDir, toEye ) );
  vStrength = shape.w * ( 1.0 - smoothstep( 0.94, 0.995, along ) );
  vWorld = p;
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`;

const fragmentShader = /* glsl */`
uniform vec3 uColor, uSunDir;
uniform float uTime;
varying vec2 vUv;
varying vec3 vWorld;
varying float vSeed, vStrength;
float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float noise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y );
}
void main() {
  float x = vUv.x * 2.0 - 1.0;
  float body = ( 1.0 - x * x ); body *= body;
  // Finer streaks inside the beam that drift slowly.
  float streak = noise( vec2( vUv.x * 5.0 + vSeed * 17.0 + uTime * 0.03, vSeed * 9.0 + uTime * 0.05 ) );
  float dust = noise( vec2( vUv.x * 3.0 + vSeed, vUv.y * 5.0 - uTime * 0.06 ) );
  float ends = smoothstep( 0.0, 0.30, vUv.y ) * ( 1.0 - smoothstep( 0.55, 1.0, vUv.y ) );
  vec3 ray = vWorld - cameraPosition;
  float dist = length( ray );
  float toSun = max( dot( ray / dist, uSunDir ), 0.0 );
  float facing = 0.30 + 0.90 * toSun * toSun;  // dust scatters forwards
  float near = smoothstep( 1.0, 5.0, dist ), far = exp( -dist * 0.006 );
  float a = body * mix( 0.45, 1.0, streak ) * mix( 0.7, 1.0, dust ) * ends * facing * near * far * vStrength;
  gl_FragColor = vec4( uColor * a, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class LightShafts extends Mesh {
  // places: [{ position, width, length, strength }], position is where the beam meets the ground
  constructor(places) {
    const geometry = new InstancedBufferGeometry().copy(new PlaneGeometry(1, 1));
    geometry.instanceCount = places.length; // copy() clears it
    const foot = new Float32Array(places.length * 3), shape = new Float32Array(places.length * 4);
    places.forEach(({ position, width = 1.6, length = 12, strength = 1 }, i) => {
      position.toArray(foot, i * 3);
      shape.set([width, length, (i * 0.618034) % 1, strength], i * 4);
    });
    geometry.setAttribute('foot', new InstancedBufferAttribute(foot, 3));
    geometry.setAttribute('shape', new InstancedBufferAttribute(shape, 4));
    super(geometry, new ShaderMaterial({
      name: 'light-shafts', vertexShader, fragmentShader, side: DoubleSide,
      transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
      uniforms: { uSunDir: { value: new Vector3() }, uColor: { value: new Color() }, uTime: { value: 0 } },
    }));
    this.name = 'light-shafts';
    this.frustumCulled = false;
    this.renderOrder = 1001;
    this.raycast = () => {};
  }

  set(sunDirection, sunColor, strength) {
    this.material.uniforms.uSunDir.value.copy(sunDirection);
    this.material.uniforms.uColor.value.copy(sunColor).multiplyScalar(0.21 * strength);
  }

  update(t) { this.material.uniforms.uTime.value = t; }

  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
