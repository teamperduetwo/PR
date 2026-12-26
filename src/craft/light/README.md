# Light

One sun, one sky and one haze for every scene. `apply(stage)` builds it, `setMood(name, seconds)` changes it.

| file | what |
|---|---|
| `moods.js` | all colours and strengths: golden (default), morning, day, dusk. Start here to change the look |
| `atmosphere.js` | upgrades three's fog and sun-shadow shader code, so every built-in material gets haze, cloud shade and soft shadows with no setup |
| `shadows.js` | shadow maps that slide in whole texels, so edges stay still while the camera moves |
| `sky.js` | the sky, plus the fill light and reflections that come from it |
| `clouds.js` | clouds with real volume, drawn once into a picture of the sky while loading |
| `shafts.js` | soft sunbeams at places a world lists in `anchors.shafts`: `{ position, width, length, strength }` |
| `painted.js` | moving shadows for a world with its own shaders, sky and baked light (the valley) |

- Values are scene-linear: matte white facing the sun is about 3.5, the sky 0.3 to 1.2. Exposure and grading belong to the Camera team.
- A built-in material needs nothing. A `ShaderMaterial` needs `UniformsLib.fog` in its uniforms, `fog: true`, and three's fog chunks, with `<fog_fragment>` before `<tonemapping_fragment>`.
- Scenes that never called `apply`, such as the opening, keep three's normal lights and fog.
- The valley draws its own sun, sky and haze, because they are part of the approved look. This folder lights the characters in it, with the valley's own tree shade and cloud shade. Moods do nothing there yet.

To judge light by itself, run `npm run dev` and open `/tools/light/` (options are listed in `sample.js`).
