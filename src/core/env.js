import { Color, Vector2, Vector3 } from 'three';

/**
 * The one sun, sky, fog and wind. Whoever owns the current scene writes these;
 * everything else reads them. The objects are shared, so change them in place.
 */
export function createEnvironment() {
  return {
    sunDirection: new Vector3(-0.62, 0.36, -0.7).normalize(),
    sunColor: new Color(1.0, 0.82, 0.58),
    sunIntensity: 3.6,
    skyColor: new Color(0.62, 0.74, 0.86),
    groundColor: new Color(0.42, 0.38, 0.22),
    ambientIntensity: 1.3,
    fogColor: new Color(0.9, 0.8, 0.62),
    fogDensity: 0.0042,
    wind: new Vector2(2.4, 1.1),
    time: { value: 0 },
  };
}
