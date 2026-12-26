import { ACESFilmicToneMapping } from 'three';

/**
 * The final image treatment for each stage: tone mapping, exposure, bloom and grade.
 * Owned by the Light and Camera teams. A piece can also bring its own profile as `piece.look`.
 */
const base = {
  toneMapping: ACESFilmicToneMapping,
  exposure: 1,
  bloomStrength: 0.12,
  bloomThreshold: 1.1,
  saturation: 1.04,
  contrast: 1.02,
  shadowTint: [1, 1, 1],
  highlightTint: [1, 1, 1],
  vignette: 0.12,
};

export const profiles = {
  cinematic: { ...base },
  loading: { ...base },
  village: { ...base, shadowTint: [0.97, 0.99, 1.05], highlightTint: [1.02, 1.0, 0.96] },
  // Flat graphic shapes need clean color, a little glow on fire and a frame of shade.
  battle: { ...base, exposure: 0.92, bloomStrength: 0.1, saturation: 1.0, contrast: 1.06, shadowTint: [0.95, 0.99, 1.04], highlightTint: [1.03, 1.0, 0.95], vignette: 0.3 },
};
