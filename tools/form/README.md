# Form tools: sculpt, lighten, bake

A prop is a list of parts in `props/<name>.js`. Each part is a signed distance shape (`sdf.js`,
`parts.js`, `rocks.js`), a material (`materials.js`) and a place. `bake.js` meshes each part,
removes what nobody can see, unwraps, bakes relief, shade and a starter colour, and writes a GLB
with two meshes: `<name>` and the light far version `<name>_far` (same texture).

    npm install                              # in this folder
    node bake.js barrel 1024                 # out/barrel.glb, out/barrel.json, masks/barrel_masks.webp
    node preview/all.mjs barrel,pail         # pictures in shots/ (needs Playwright)
    cp out/* ../../public/assets/form/

Masks: red = worn edges, green = creases, blue = part number. They are for the Surface team, who
replace the starter colours in `materials.js` with real materials.

## Where this stopped (26 December 2026, paused by elijah)

Done: the tools, and nine props (barrel, pail, stump, trough, nest, sacks, lamp, boulders, fence),
1.5k to 11.7k triangles and 0.3 to 0.8 MB each. They have only been looked at in the preview, not in the game.

Known problems
- pail: the water inside does not show; check whether the visibility pass removes it.
- nest: 11.7k triangles, the heaviest; use fewer rings on the weavers.
- lamp: grain lines bunch up into ribs around the curl.
- Total is about 4 MB. Try 512 textures on the small props.

Next
1. Fix the above.
2. Write the shape language guide (`docs/SHAPES.md`). Rules used so far: low belly and tapered ends;
   soft edges sized to the material; three clear sizes of shape; slight lean and uneven spacing;
   signature endings are the fern curl (lamp) and the rounded lobe (pail ears, trough lugs, post tops);
   stone is a few broad planes with soft corners. No carved beast heads or ship prows.
3. `src/craft/form/index.js`: load the props, place them by the village's anchors, instance repeats, swap to `_far`.
4. A viewer page for elijah, then the pull request.
5. Read the hero, dragon and village work and send each thread form notes. None have been sent.
