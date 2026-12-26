# Working on the game

**Read [elijah's own messages](../original/messages.md) first.** They are the human source of what this
game should be, and they rank above this guide and every other document written by an AI.

An original dragon-raising game for desktop browsers, for players of 13 and up. How it looks is
its main selling point. Read [CONVENTIONS.md](CONVENTIONS.md) for scale, colour, light and budgets.
Read [STYLE.md](STYLE.md) before you make or change anything that players see.

## The first rule: visual quality is the number one goal

A stranger who glances at the game should be impressed. Take the time that needs, and build strong
systems underneath. Speed comes from smarter methods, never from making the picture look worse.

The approved look is [docs/look/arrival.webp](look/arrival.webp), the first view of the village.
**Before any change to the picture merges**, run `npm run arrival` and open
`tests/output/arrival-compare.png`. Merge only if the new picture looks as good or better at a
glance. Put that picture in the pull request. The approved picture is replaced only when elijah
prefers a new one.

The village keeps its own ground, plants, water, sky, haze and light (`keepsScenery`, `drawsSky`),
because they are part of that look. Other teams' systems come in where they pass the same check.

## Commands

    npm install
    npm run dev                       # play it locally
    npm test                          # rules and movement
    npm run smoke                     # plays the opening in a real browser with stand-ins
    npm run battle                    # a lesson and a ranked match of clan battles
    npm run interface                 # pictures of the interface over the village
    npm run film                      # pictures of the opening, from title to village
    npm run arrival                   # the first view beside the approved picture
    npm run look                      # pictures of the finished pieces in tests/output/ (slow)
    node tools/camera/views.mjs       # the views along a new player's path, after a build

Useful addresses: `?skip` (straight to the village), `?battle` (straight to clan battles), `?debug` (frame rate, draw calls),
`?standin=village,hero` or `?standin=all` (simple stand-ins), `?craft=light,world` (only those teams'
work), `?manual` (the clock stops; `game.step(0.1)` in the console moves it).

## Where things live

| folder | what | who changes it |
|---|---|---|
| `src/pieces/<name>/` | hero, dragon, village, cinematic, loading, ui. `registry.js` picks the version | the thread that made the piece |
| `src/craft/<team>/` | one folder for each craft team | that team only |
| `src/stages/` | one file for each place or mode the player can be in | the game thread |
| `src/play/` | movement and behaviour shared by stages | the game thread |
| `src/battle/` | clan battles: `rules/` are plain data and functions, `view/` draws them. See [BATTLE.md](BATTLE.md) | the battle thread |
| `src/render/` | drawing, bloom, quality levels, automatic resolution | Optimization |
| `src/services/` | saves now; accounts, matches and purchases later | the game thread |
| `src/core/` | start-up, loading, input, sound, the shared environment | the game thread |
| `public/assets/<name>/` | binary files of a piece or team | same as its code |
| `tools/<name>/` | scripts that bake those files | same as its code |

## Craft teams

| team | words | owns |
|---|---|---|
| Form | silhouette, proportion, sculpting | `src/craft/form/`, meshes made by `tools/hero`, `tools/dragon`, `tools/village` |
| Surface | textures, materials, shaders | `src/craft/surface/`, `public/assets/surface/` |
| Light | lighting, shadows, atmosphere | `src/craft/light/`: sun, sky, fog, shadows, `ctx.env` values |
| World | terrain, foliage, water | `src/craft/world/`, wind in `ctx.env.wind` |
| Motion | rigging, animation, simulation | `src/craft/motion/`, clips and moving cloth or hair |
| Camera | composition, cinematography, color grading | `src/craft/camera/`: follow camera, shots, `profiles.js` (tone mapping, bloom, grade) |
| Optimization | optimization | `src/render/`, `tools/measure/`, budgets |

**How a team plugs in.** `src/craft/<team>/index.js` exports `apply(stage)`. The game calls it once
for each stage, when the pieces are already in the scene. It gets the scene, camera, environment,
quality level and pieces (see `src/craft/index.js`), and may return `{ update, dispose }`. You never
need to edit another team's folder or the game's start-up code. Find things by mesh and material
name, and keep names stable, because other teams look them up.

If you need a change in a folder you don't own, ask that owner in the thread, or make it in a
separate small pull request.

**Work order.** Branch from `main`, keep a pull request to one subject, and merge often. Before
you open it, run the checks above and look at the pictures in `tests/output/`. Put before and after
pictures and the `?debug` numbers in the description when the look or speed changes.

**Merging.** Pull requests that the project's own threads open are merged without a review, once the
build passes and the author has looked at the pictures. Each merge to `main` publishes the site, so
`main` must always be playable. Pull requests from outside need elijah's approval.

## Ready for another platform

After the proof of concept, the game may be rebuilt on another platform. New work follows these
three rules, so that the rules and models can move with it. Existing code changes when it is next
worked on, not before.

- Game rules and numbers are plain data and plain functions. They don't import three.js or touch the
  page, and `npm test` can run them alone. Drawing code reads their results.
- Every new model has a full version and a light version, with the same size, origin and part names.
- Gameplay never depends on something only a browser can do, such as a shader or a page element.
  Effects may show what happened, but never decide it.

This never makes the browser game plainer. Visual quality stays the first rule.

## Built for the whole game

The village is the first stage. The open world, homestead, battle board and ranked play are further
stages: a stage has `scene`, `camera`, `look` and `update(dt, t)`, and `Game.setStage` shows it.

- Battle rules must not touch three.js or the clock: input in, result out, with a seeded random
  number, so that the same battle can run in the browser and on a server.
- Anything saved, bought or matched goes through `src/services/`. Those calls are async, because
  GitHub Pages has no server and a separate service will take over. The browser's copy can be
  edited by the player, so nothing competitive or paid may trust it.
- Coins buy cosmetics and the dragon pass. Nothing that is sold may change a battle.
- GitHub Pages does not allow sites mainly for selling things or that take payments, so the game
  needs another host before it sells anything. The build is plain files and moves as it is.
