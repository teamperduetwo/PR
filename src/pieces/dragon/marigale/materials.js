// Shading that makes painted materials feel alive: light wraps softly into a warm
// terminator, thin petals and wings glow when the sun is behind them, and a sky
// colored rim keeps the silhouette clean. Works on any MeshStandardMaterial and
// uses whatever lights the scene already has.
import { Color, ShaderChunk } from 'three';

const RECIPES = {
  skin:   { wrap: 0.34, warm: '#ff5a3c', through: 0.0, rim: 0.30 },
  petal:  { wrap: 0.30, warm: '#ff7a1a', through: 0.55, rim: 0.22 },
  wing:   { wrap: 0.22, warm: '#ffb36b', through: 0.95, rim: 0.26 },
  horn:   { wrap: 0.25, warm: '#ff9a5c', through: 0.0, rim: 0.20 },
};

const DIRECT = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );';

export function enhance(material, kind = 'skin', { rimColor = '#cfe8ff' } = {}) {
  const r = RECIPES[kind];
  const u = { uWrap: { value: r.wrap }, uWarm: { value: new Color(r.warm) }, uThrough: { value: r.through }, uRim: { value: r.rim }, uRimColor: { value: new Color(rimColor) } };
  material.userData.marigale = u;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, u);
    const lights = ShaderChunk.lights_physical_pars_fragment
      .replace(DIRECT, `${DIRECT}
        float ndl = dot( geometryNormal, directLight.direction );
        float soft = saturate( ( ndl + uWrap ) / ( 1.0 + uWrap ) ); soft *= soft;
        vec3 scatter = mix( vec3( dotNL ), vec3( soft ), uWarm );
        float back = saturate( -ndl ) * ( 0.55 + 0.45 * pow( saturate( dot( geometryViewDir, -directLight.direction ) ), 3.0 ) );`)
      .replace('vec3 irradiance = dotNL * directLight.color;', `vec3 irradiance = dotNL * directLight.color;
        vec3 diffuseIrradiance = ( scatter + back * uThrough * ( 0.45 + uWarm * 0.75 ) ) * directLight.color;`)
      .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', 'reflectedLight.directDiffuse += diffuseIrradiance * BRDF_Lambert( material.diffuseColor );');
    if (!lights.includes('diffuseIrradiance * BRDF')) console.warn('Marigale shading: three changed its light chunk, using standard shading');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWrap; uniform vec3 uWarm; uniform float uThrough; uniform float uRim; uniform vec3 uRimColor;')
      .replace('#include <lights_physical_pars_fragment>', lights)
      .replace('#include <opaque_fragment>', `
        float rimF = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.2 );
        vec3 upV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
        outgoingLight += rimF * uRim * uRimColor * ( 0.35 + 0.65 * saturate( dot( normal, upV ) * 0.5 + 0.5 ) ) * ( 0.35 + diffuseColor.rgb );
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'marigale-' + (kind === 'skin' ? 's' : 't');
  return material;
}
