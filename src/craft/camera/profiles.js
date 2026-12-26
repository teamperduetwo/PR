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
  curve: 0, // 0 leaves the contrast alone, 1 is a full S-curve
  shadowTint: [1, 1, 1],
  highlightTint: [1, 1, 1],
  vignette: 0.12,
};

export const profiles = {
  cinematic: { ...base },
  loading: { ...base },
  village: { ...base, shadowTint: [0.95, 0.99, 1.08] },
  battle: { ...base, shadowTint: [0.95, 0.99, 1.08] },
};
