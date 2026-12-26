import { HalfFloatType, ShaderMaterial, Vector2, WebGLRenderTarget } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const LEVELS = 5;

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** A soft, wide glow made by shrinking the bright parts of the image and growing them back. */
export class Bloom {
  constructor() {
    this.targets = Array.from({ length: LEVELS }, () =>
      new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false }));
    this.down = new ShaderMaterial({
      uniforms: { source: { value: null }, texel: { value: new Vector2() }, threshold: { value: -1 } },
      vertexShader,
      fragmentShader: /* glsl */ `
        uniform sampler2D source; uniform vec2 texel; uniform float threshold; varying vec2 vUv;
        void main() {
          vec3 c = texture2D(source, vUv).rgb * 4.0;
          c += texture2D(source, vUv + texel).rgb + texture2D(source, vUv - texel).rgb;
          c += texture2D(source, vUv + vec2(texel.x, -texel.y)).rgb;
          c += texture2D(source, vUv + vec2(-texel.x, texel.y)).rgb;
          c /= 8.0;
          if (threshold >= 0.0) {
            float peak = max(c.r, max(c.g, c.b));
            c *= smoothstep(threshold, threshold * 2.0, peak);
            c = min(c, vec3(12.0)); // one very bright pixel must not flicker across the screen
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.up = new ShaderMaterial({
      uniforms: { source: { value: null }, texel: { value: new Vector2() } },
      vertexShader,
      fragmentShader: /* glsl */ `
        uniform sampler2D source; uniform vec2 texel; varying vec2 vUv;
        void main() {
          vec3 c = texture2D(source, vUv).rgb * 4.0;
          c += (texture2D(source, vUv + vec2(texel.x, 0.0)).rgb + texture2D(source, vUv - vec2(texel.x, 0.0)).rgb) * 2.0;
          c += (texture2D(source, vUv + vec2(0.0, texel.y)).rgb + texture2D(source, vUv - vec2(0.0, texel.y)).rgb) * 2.0;
          c += texture2D(source, vUv + texel).rgb + texture2D(source, vUv - texel).rgb;
          c += texture2D(source, vUv + vec2(texel.x, -texel.y)).rgb + texture2D(source, vUv + vec2(-texel.x, texel.y)).rgb;
          gl_FragColor = vec4(c / 16.0, 0.6);
        }`,
      transparent: true, depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad();
  }

  get texture() {
    return this.targets[0].texture;
  }

  setSize(width, height) {
    this.targets.forEach((target, i) => {
      const divisor = 2 ** (i + 1);
      target.setSize(Math.max(2, Math.ceil(width / divisor)), Math.max(2, Math.ceil(height / divisor)));
    });
  }

  render(renderer, input, threshold) {
    this.quad.material = this.down;
    let source = input;
    this.targets.forEach((target, i) => {
      this.#draw(renderer, this.down, source, target, i === 0 ? threshold : -1);
      source = target;
    });
    // Each smaller level is blended over the next larger one, so the glow widens smoothly.
    this.quad.material = this.up;
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    for (let i = LEVELS - 1; i > 0; i -= 1) {
      this.#draw(renderer, this.up, this.targets[i], this.targets[i - 1]);
    }
    renderer.autoClear = autoClear;
  }

  #draw(renderer, material, source, target, threshold) {
    material.uniforms.source.value = source.texture;
    material.uniforms.texel.value.set(1 / source.width, 1 / source.height);
    if (threshold !== undefined) material.uniforms.threshold.value = threshold;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }
}
