// The sky dome, and the fill light and reflections that come from it.
import {
  BackSide, Color, DataTexture, LightProbe, Mesh, PMREMGenerator, RGBAFormat, Scene, ShaderMaterial, SphereGeometry,
  Vector3,
} from 'three';
import { atmUniform, atmosphereGLSL } from './atmosphere.js';
import { panoramaGLSL } from './clouds.js';

// The clear sky by itself. Needs the atmosphere code in front of it.
export const skyGradientGLSL = /* glsl */`
uniform vec3 uZenith, uUpper, uHorizon, uAureole;
vec3 skyGradient( vec3 dir ) {
  float y = max( dir.y, 0.0 );
  float toSun = max( dot( dir, uAtm[ 0 ].xyz ), 0.0 );
  // Away from the sun the horizon turns cooler.
  float side = 0.5 + 0.5 * dot( normalize( dir.xz + 1e-5 ), normalize( uAtm[ 0 ].xz + 1e-5 ) );
  vec3 low = mix( mix( uUpper, uHorizon, 0.4 ) * 1.08, uHorizon, side * side );
  vec3 c = mix( low, uUpper, 1.0 - exp( -y * 5.5 ) );
  c = mix( c, uZenith, smoothstep( 0.12, 0.95, y ) );
  // Mixed, not added: adding orange to blue would give grey.
  c = mix( c, uAureole, 0.55 * pow( toSun, 11.0 ) * exp( -y * 0.7 ) + 0.30 * pow( toSun, 28.0 ) );
  c += uAureole * ( 0.45 * pow( toSun, 180.0 ) + 1.4 * pow( toSun, 2600.0 ) );
  return c;
}`;

const vertexShader = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 );
  gl_Position = p.xyww; // always behind everything
}`;

const fragmentShader = /* glsl */`
varying vec3 vDir;
uniform vec3 uSun, uCloudLit, uCloudShade, uGround;
uniform sampler2D uClouds, uCloudsNext;
uniform float uCloudMix, uCloudTurn, uForLight;
${atmosphereGLSL}
${panoramaGLSL}

${skyGradientGLSL}
void main() {
  vec3 dir = normalize( vDir );
  float toSun = max( dot( dir, uAtm[ 0 ].xyz ), 0.0 );
  vec3 c = skyGradient( dir );

  float disc = smoothstep( 0.99986, 0.99993, dot( dir, uAtm[ 0 ].xyz ) );

  if ( dir.y > 0.0 ) {
    vec2 uv = panoUv( dir );
    uv.x += uCloudTurn;
    // Explicit lod: atan jumps at the seam and would pick a wrong one.
    vec4 k = mix( textureLod( uClouds, uv, 0.0 ), textureLod( uCloudsNext, uv, 0.0 ), uCloudMix );
    if ( k.a > 0.002 ) {
      vec3 light = k.rgb / k.a;
      // Thin edges in front of the sun light up.
      float t2 = toSun * toSun;
      float rim = ( 1.0 - k.a * 0.8 ) * pow( toSun, 18.0 );
      float sunlit = smoothstep( 0.0, 0.85, light.r * mix( 0.62, 1.0, k.a ) );
      vec3 cloud = uCloudShade * mix( 0.62, 1.12, light.g ) + uCloudLit * sunlit * 0.86;
      cloud = mix( cloud, uAureole, 0.22 * t2 ) + uAureole * rim * 0.30;
      // Distant clouds sink into the colour of the air.
      cloud = mix( cloud, c, light.b * 0.72 );
      c = mix( c, cloud, k.a );
      disc *= pow( 1.0 - min( k.a, 1.0 ), 4.0 );
    }
  }

  c += uSun * disc * 7.0 * ( 1.0 - uForLight );

  // The same haze that covers the hills closes the horizon.
  float air = uAtm[ 1 ].w * exp( -max( dir.y, 0.0 ) * 17.0 );
  c = mix( c, atmHazeColor( dir, 1.0 ), air );
  if ( uForLight > 0.5 ) c = mix( c, uGround, smoothstep( 0.02, -0.06, dir.y ) );
  gl_FragColor = vec4( c, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const clear = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat);
clear.needsUpdate = true;

const SAMPLES = 256;
const sampleDirections = Array.from({ length: SAMPLES }, (_, i) => {
  const y = 1 - (2 * i + 1) / SAMPLES, r = Math.sqrt(1 - y * y), a = i * 2.39996323;
  return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
});

export class Sky {
  constructor(renderer, quality) {
    this.renderer = renderer;
    const color = () => ({ value: new Color() });
    this.uniforms = {
      uAtm: atmUniform, uZenith: color(), uUpper: color(), uHorizon: color(), uAureole: color(), uSun: color(),
      uCloudLit: color(), uCloudShade: color(), uGround: color(),
      uClouds: { value: clear }, uCloudsNext: { value: clear }, uCloudMix: { value: 0 }, uCloudTurn: { value: 0 },
    };
    const material = (forLight) => new ShaderMaterial({
      name: 'sky', vertexShader, fragmentShader, side: BackSide, depthWrite: false, fog: false,
      uniforms: { ...this.uniforms, uForLight: { value: forLight } },
    });
    const geometry = new SphereGeometry(1, 48, 32);
    this.dome = new Mesh(geometry, material(0));
    this.dome.name = 'sky';
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 1000; // after solid things, so only visible sky is shaded
    this.dome.raycast = () => {};

    this.lightScene = new Scene();
    const lightDome = new Mesh(geometry, material(1));
    lightDome.frustumCulled = false;
    this.lightScene.add(lightDome);
    this.pmremSize = quality === 'high' ? 256 : 128;
    this.pmrem = new PMREMGenerator(renderer);
    this.probe = new LightProbe();
    this.probe.name = 'sky-fill';
    this.environment = null;
    this._c = new Color(); this._low = new Color(); this._sum = new Color();
  }

  setMood(m, sunDirection) {
    const u = this.uniforms;
    u.uZenith.value.fromArray(m.zenith);
    u.uUpper.value.fromArray(m.upper);
    u.uHorizon.value.fromArray(m.horizon);
    u.uAureole.value.fromArray(m.aureole);
    u.uSun.value.fromArray(m.sun).multiplyScalar(m.sunIntensity);
    u.uCloudLit.value.fromArray(m.cloudLit);
    u.uCloudShade.value.fromArray(m.cloudShade);
    this.#fill(m, sunDirection);
  }

  // Projects the sky and the sunlit ground onto nine numbers per colour, which light
  // every material type the same way. Follows skyGradient() in the shader above.
  #fill(m, sun) {
    const u = this.uniforms, c = this._c, low = this._low, sh = this.probe.sh.coefficients;
    const weight = 4 * Math.PI / SAMPLES;
    const flat = Math.hypot(sun.x, sun.z) || 1;
    const clouds = 0.35 * m.cover;

    // Average sky first, because the ground reflects it.
    const total = this._sum.setRGB(0, 0, 0);
    for (let pass = 0; pass < 2; pass++) {
      if (pass) {
        // Light bounced from the meadow: warm, and strongest when the sun is high.
        const direct = m.sunIntensity * Math.max(sun.y, 0) * 0.75 / Math.PI;
        const n = SAMPLES / 2;
        u.uGround.value.setRGB(
          m.ground[0] * (m.sun[0] * direct + total.r / n),
          m.ground[1] * (m.sun[1] * direct + total.g / n),
          m.ground[2] * (m.sun[2] * direct + total.b / n));
        for (const v of sh) v.set(0, 0, 0);
      }
      for (const d of sampleDirections) {
        if (d.y > 0) {
          const h = Math.hypot(d.x, d.z) || 1;
          const side = 0.5 + 0.5 * (d.x * sun.x + d.z * sun.z) / (h * flat);
          low.copy(u.uUpper.value).lerp(u.uHorizon.value, 0.4 + 0.6 * side * side);
          c.copy(low).lerp(u.uUpper.value, 1 - Math.exp(-d.y * 5.5));
          const s = Math.min(1, Math.max(0, (d.y - 0.12) / 0.83));
          c.lerp(u.uZenith.value, s * s * (3 - 2 * s));
          const toSun = Math.max(d.dot(sun), 0);
          c.lerp(u.uAureole.value, 0.55 * toSun ** 11 * Math.exp(-d.y * 0.7) + 0.3 * toSun ** 28);
          c.lerp(u.uCloudShade.value, clouds);
        } else if (pass) c.copy(u.uGround.value);
        else continue;
        if (!pass) { total.add(c); continue; }
        // A pure blue fill turns leaves minty, so painters cool shadows only part of the way.
        const grey = (c.r + c.g + c.b) / 3;
        c.r += (grey * 1.04 - c.r) * 0.6; c.g += (grey - c.g) * 0.6; c.b += (grey * 0.92 - c.b) * 0.6;
        const w = weight * m.fill, { x, y, z } = d;
        const basis = this._basis ||= new Float32Array(9);
        basis[0] = 0.282095;
        basis[1] = 0.488603 * y; basis[2] = 0.488603 * z; basis[3] = 0.488603 * x;
        basis[4] = 1.092548 * x * y; basis[5] = 1.092548 * y * z;
        basis[6] = 0.315392 * (3 * z * z - 1); basis[7] = 1.092548 * x * z;
        basis[8] = 0.546274 * (x * x - y * y);
        for (let i = 0; i < 9; i++) {
          const k = basis[i] * w;
          sh[i].x += c.r * k; sh[i].y += c.g * k; sh[i].z += c.b * k;
        }
      }
    }
  }

  // Colour of the fill arriving at a surface that faces `normal`, as light intensity.
  fillAt(normal, target) {
    this._v ||= new Vector3();
    this.probe.sh.getIrradianceAt(normal, this._v);
    return target.setRGB(this._v.x, this._v.y, this._v.z);
  }

  // Sky for reflections. Costs a few milliseconds, so it runs when a mood settles.
  refreshEnvironment() {
    const old = this.environment;
    const auto = this.renderer.autoClear;
    this.environment = this.pmrem.fromScene(this.lightScene, 0, 0.1, 10, { size: this.pmremSize });
    this.renderer.autoClear = auto;
    old?.dispose();
    return this.environment.texture;
  }

  dispose() {
    this.environment?.dispose();
    this.pmrem.dispose();
    this.dome.geometry.dispose();
    this.dome.material.dispose();
    this.lightScene.children[0].material.dispose();
  }
}
