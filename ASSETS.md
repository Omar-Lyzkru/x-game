# Asset log

Everything not listed here (models, textures, icons, sounds, the worlds) is made by this project's own code.
No outside textures or sounds are used. The hand mesh and the bare body shapes behind the people are the only outside models.

| What | Where in the project | Source | License |
| --- | --- | --- | --- |
| Jersey 20 (font) | `app/fonts/` | Google Fonts, "Jersey 20" | SIL Open Font License 1.1, text in `app/fonts/OFL.txt` |
| Hand mesh and joints | `app/hand/` | npm package `@webxr-input-profiles/assets` 1.0.20, file `dist/profiles/generic-hand/right.glb` | MIT, text in `app/hand/LICENSE.txt` |
| Body shapes behind the people (base mesh, body and face shapes, joint weights) | `app/people/people.bin` | MakeHuman, from https://github.com/makehumancommunity/mpfb2 commit `30c159e4632ce72a6c0c6ec9650987cf432608cc`, folder `src/mpfb/data` | CC0 1.0, text in `app/people/LICENSE.txt` |
| three.js r170 (3D library) | `app/lib/` | https://github.com/mrdoob/three.js | MIT, text in `app/lib/three.LICENSE` |

Before adding a file from outside: check the license of that exact download, make sure it allows changes and use in a game, and add a row.

The hand was changed for this game by `tools/build-hand.cjs`: smoothed, given a forearm, and re-weighted at the wrist. Its skin (`hand.png`) and every pose and movement are made here.

The people are made by two tools. `tools/build-people.mjs` blends three bodies from the MakeHuman shapes, cuts and sews their clothes, shoes and gear, thins them out for the game, and paints the textures. `tools/build-heads.mjs` sculpts the heads, hair, hats, animal ears and tails from its own shapes and paints the faces; nothing outside goes into those. How they are put together at random, their colours, poses and movement are in `app/js/people.js`, and what they say is in `app/js/talk.js`. Both tools use meshoptimizer (MIT) to thin the shapes; no part of that is in the game.
