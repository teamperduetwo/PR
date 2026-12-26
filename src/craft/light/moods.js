// All colours are scene-linear. A white matte surface facing the sun lands near 3.5 and
// the sky between 0.3 and 1.2, which is the balance the valley was painted in. Exposure
// stays the same for every mood, and grading belongs to the camera.
// `azimuth` is degrees from +Z towards +X; `elevation` degrees above the horizon.
export const moods = {
  // Default. Low warm sun, long shadows, blue overhead.
  golden: {
    azimuth: -116.565, elevation: 26.2,
    sun: [1.0, 0.777, 0.491], sunIntensity: 11,
    zenith: [0.115, 0.30, 0.62], upper: [0.41, 0.68, 0.92], horizon: [0.88, 0.84, 0.72],
    aureole: [1.30, 0.90, 0.42],
    glow: [1.14, 0.94, 0.62], glowTightness: 6,
    hazeNear: [0.52, 0.70, 0.76], hazeFar: [0.64, 0.75, 0.80], hazeWarm: [0.94, 0.86, 0.68],
    hazeDensity: 0.0008, hazeStart: 30, hazeMax: 0.93,
    mist: 0.0006, mistFalloff: 0.055, mistBase: 0, mistWisps: 0.3,
    ground: [0.24, 0.20, 0.075], fill: 1.0,
    cloudLit: [1.60, 1.36, 1.06], cloudShade: [0.72, 0.78, 0.88], cover: 0.475,
    cloudShadow: 0.55, shadowWarmth: 0.8, shafts: 1.4,
  },
  // Cool, quiet, mist lying in the valley.
  morning: {
    azimuth: -115, elevation: 14,
    sun: [1.0, 0.72, 0.46], sunIntensity: 8.5,
    zenith: [0.12, 0.29, 0.62], upper: [0.36, 0.56, 0.82], horizon: [1.00, 0.78, 0.62],
    aureole: [1.08, 0.84, 0.60],
    glow: [1.02, 0.80, 0.56], glowTightness: 5,
    hazeNear: [0.36, 0.52, 0.66], hazeFar: [0.68, 0.76, 0.82], hazeWarm: [0.85, 0.75, 0.66],
    hazeDensity: 0.0011, hazeStart: 14, hazeMax: 0.98,
    mist: 0.010, mistFalloff: 0.13, mistBase: 0, mistWisps: 0.8,
    ground: [0.20, 0.19, 0.10], fill: 1.12,
    cloudLit: [1.25, 1.0, 0.82], cloudShade: [0.50, 0.55, 0.66], cover: 0.44,
    cloudShadow: 0.25, shadowWarmth: 0.6, shafts: 1.5,
  },
  // Clear working day, crisp and green.
  day: {
    azimuth: -150, elevation: 47,
    sun: [1.0, 0.91, 0.76], sunIntensity: 11,
    zenith: [0.075, 0.23, 0.62], upper: [0.24, 0.48, 0.86], horizon: [0.70, 0.82, 0.90],
    aureole: [1.02, 1.02, 0.96],
    glow: [0.86, 0.90, 0.84], glowTightness: 9,
    hazeNear: [0.38, 0.54, 0.70], hazeFar: [0.64, 0.76, 0.84], hazeWarm: [0.70, 0.80, 0.84],
    hazeDensity: 0.0008, hazeStart: 40, hazeMax: 0.95,
    mist: 0.0005, mistFalloff: 0.05, mistBase: 0, mistWisps: 0,
    ground: [0.17, 0.19, 0.07], fill: 1.0,
    cloudLit: [1.60, 1.52, 1.40], cloudShade: [0.58, 0.69, 0.86], cover: 0.485,
    cloudShadow: 0.6, shadowWarmth: 0.45, shafts: 0.5,
  },
  // Sun on the hills, windows start to matter.
  dusk: {
    azimuth: -98, elevation: 7,
    sun: [1.0, 0.47, 0.20], sunIntensity: 7,
    zenith: [0.060, 0.105, 0.28], upper: [0.22, 0.24, 0.44], horizon: [0.80, 0.42, 0.30],
    aureole: [1.35, 0.66, 0.28],
    glow: [1.20, 0.54, 0.22], glowTightness: 5,
    hazeNear: [0.20, 0.23, 0.42], hazeFar: [0.52, 0.36, 0.42], hazeWarm: [0.84, 0.44, 0.32],
    hazeDensity: 0.0013, hazeStart: 20, hazeMax: 0.97,
    mist: 0.003, mistFalloff: 0.09, mistBase: 0, mistWisps: 0.5,
    ground: [0.15, 0.115, 0.07], fill: 1.2,
    cloudLit: [1.35, 0.62, 0.34], cloudShade: [0.26, 0.24, 0.38], cover: 0.47,
    cloudShadow: 0.2, shadowWarmth: 0.7, shafts: 0.8,
  },
};

export const cloneMood = (m) => Object.fromEntries(
  Object.entries(m).map(([k, v]) => [k, Array.isArray(v) ? v.slice() : v]));

// Writes a blend of a and b into out, without allocating.
export function mixMoods(out, a, b, t) {
  for (const k in out) {
    if (Array.isArray(out[k])) for (let i = 0; i < 3; i++) out[k][i] = a[k][i] + (b[k][i] - a[k][i]) * t;
    else if (k === 'azimuth') {
      const d = ((b[k] - a[k]) % 360 + 540) % 360 - 180;
      out[k] = a[k] + d * t;
    } else out[k] = a[k] + (b[k] - a[k]) * t;
  }
  return out;
}
