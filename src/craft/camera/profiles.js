/**
 * The final image treatment for each stage: tone mapping, exposure, bloom and grade.
 * The Camera team owns these. The Light team's work ends at scene-linear light, with a white
 * surface in the sun near 1, so a scene that looks too dark or bright is fixed in its light.
 *
 * `base` is the finish of the approved village picture, docs/look/arrival.webp. Every stage starts
 * from it, so the opening, the village and the battle board look like one place. A piece can still
 * bring its own values as `piece.look`.
 */
const base = {
  toneMapping: 'film',
  exposure: 0.8,
  bloomStrength: 0.14,
  bloomThreshold: 1.5,
  saturation: 1.1,
  curve: 0, // 0 leaves the contrast alone, 1 is a full S-curve
  shadowTint: [0.93, 0.99, 1.1],
  highlightTint: [1, 1, 1],
  vignette: 0.2,
};

export const profiles = {
  cinematic: { ...base },
  loading: { ...base },
  village: { ...base },
  battle: { ...base, saturation: base.saturation * 0.92 },
};
