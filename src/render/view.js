import {
  ACESFilmicToneMapping, AgXToneMapping, Color, HalfFloatType, NeutralToneMapping, NoToneMapping, PCFSoftShadowMap,
  ShaderMaterial, SRGBColorSpace, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { QUALITY } from './quality.js';
import { Bloom } from './bloom.js';

const TONE_MAP_FUNCTION = {
  film: 'FilmToneMapping',
  [NoToneMapping]: 'LinearToneMapping',
  [ACESFilmicToneMapping]: 'ACESFilmicToneMapping',
  [AgXToneMapping]: 'AgXToneMapping',
  [NeutralToneMapping]: 'NeutralToneMapping',
};

/**
 * Turns a stage (a scene and its camera) into the picture on screen:
 * scene in linear HDR, then bloom, then tone mapping, grade and dither in one last step.
 */
export class View {
  constructor(canvas) {
    // The scene is drawn into its own target, so the canvas itself needs no depth or smoothing.
    this.renderer = new WebGLRenderer({
      canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer.info.autoReset = false;

    this.scale = 1;
    this.bloom = new Bloom();
    this.quad = new FullScreenQuad(createFinalMaterial());
    this.setQuality('medium');
  }

  setQuality(name) {
    this.quality = QUALITY[name];
    this.target?.dispose();
    this.target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: this.quality.samples });
    this.resize();
  }

  setScale(scale) {
    this.scale = scale;
    this.resize();
  }

  resize() {
    const ratio = Math.min(devicePixelRatio, this.quality.pixelRatio);
    const width = Math.max(1, Math.round(innerWidth * ratio));
    const height = Math.max(1, Math.round(innerHeight * ratio));
    this.renderer.setSize(width, height, false);
    this.target.setSize(Math.ceil(width * this.scale), Math.ceil(height * this.scale));
    this.bloom.setSize(this.target.width, this.target.height);
    this.aspect = width / height;
  }

  /** `fade` is 0 for a clear picture and 1 for fully covered by the fade color. */
  render({ scene, camera }, look, time, fade) {
    const { renderer, target } = this;
    if (camera.aspect !== this.aspect) {
      camera.aspect = this.aspect;
      camera.updateProjectionMatrix();
    }
    renderer.info.reset();
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);

    const bloomOn = this.quality.bloom && look.bloomStrength > 0;
    if (bloomOn) this.bloom.render(renderer, target, look.bloomThreshold);

    const material = this.quad.material;
    const toneMap = TONE_MAP_FUNCTION[look.toneMapping];
    if (material.defines.TONE_MAP !== toneMap) {
      material.defines.TONE_MAP = toneMap;
      material.needsUpdate = true;
    }
    const u = material.uniforms;
    u.image.value = target.texture;
    u.glow.value = this.bloom.texture;
    u.glowStrength.value = bloomOn ? look.bloomStrength : 0;
    u.toneMappingExposure.value = look.exposure;
    u.saturation.value = look.saturation;
    u.contrast.value = look.contrast;
    u.shadowTint.value.setRGB(...look.shadowTint);
    u.highlightTint.value.setRGB(...look.highlightTint);
    u.vignette.value = look.vignette;
    u.fade.value = fade;
    u.seed.value = time % 10;
    renderer.setRenderTarget(null);
    this.quad.render(renderer);
  }
}

function createFinalMaterial() {
  return new ShaderMaterial({
    defines: { TONE_MAP: 'ACESFilmicToneMapping' },
    uniforms: {
      image: { value: null }, glow: { value: null }, glowStrength: { value: 0 },
      toneMappingExposure: { value: 1 }, saturation: { value: 1 }, contrast: { value: 1 },
      shadowTint: { value: new Color() }, highlightTint: { value: new Color() },
      vignette: { value: 0 }, fade: { value: 0 }, fadeColor: { value: new Color(0x0e1518) }, seed: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    // The scene is drawn without tone mapping, so three's curves are included and applied here.
    fragmentShader: /* glsl */ `
      uniform sampler2D image, glow;
      uniform float glowStrength, saturation, contrast, vignette, fade, seed;
      uniform vec3 shadowTint, highlightTint, fadeColor;
      varying vec2 vUv;
      #include <tonemapping_pars_fragment>
      // Soft shoulder and rich darks, made for the valley's painted light.
      vec3 FilmToneMapping(vec3 x) {
        x *= toneMappingExposure;
        return (x * (2.2 * x + 0.10)) / (x * (2.05 * x + 0.86) + 0.17);
      }
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec3 color = texture2D(image, vUv).rgb;
        color = mix(color, texture2D(glow, vUv).rgb, glowStrength);
        color = clamp(TONE_MAP(color), 0.0, 1.0);

        color = sRGBTransferOETF(vec4(color, 1.0)).rgb;
        float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
        color *= mix(shadowTint, highlightTint, smoothstep(0.1, 0.8, luma));
        color = mix(vec3(luma), color, saturation);
        color = (color - 0.5) * contrast + 0.5;
        vec2 edge = vUv - 0.5;
        color *= 1.0 - vignette * smoothstep(0.2, 0.75, dot(edge, edge) * 2.0);
        color = mix(color, fadeColor, fade);
        color += (hash(gl_FragCoord.xy + seed) - 0.5) / 255.0;
        gl_FragColor = vec4(color, 1.0);
      }`,
    depthTest: false, depthWrite: false, toneMapped: false,
  });
}
