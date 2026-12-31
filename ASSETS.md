# Asset log

Everything not listed here (models, textures, icons, sounds, the worlds) is made by this project's own code.
No outside textures or sounds are used. The hand mesh and the bare body shapes behind the people are the only outside models.

| What | Where in the project | Source | License |
| --- | --- | --- | --- |
| Mochiy Pop One (font), cut down to the letters the game uses | `app/fonts/mochiy-pop-one-subset.woff2` | Google Fonts, "Mochiy Pop One", from https://github.com/google/fonts folder `ofl/mochiypopone` | SIL Open Font License 1.1, text in `app/fonts/OFL.txt` |
| Hand mesh and joints | `app/hand/` | npm package `@webxr-input-profiles/assets` 1.0.20, file `dist/profiles/generic-hand/right.glb` | MIT, text in `app/hand/LICENSE.txt` |
| Body shapes behind the people (base mesh, body and face shapes, joint weights) | `app/people/people.bin`, `faces.bin`, `faces.png` | MakeHuman, from https://github.com/makehumancommunity/mpfb2 commit `33c2ef9af463d4e3c245026dfb5e27902584102c`, folder `src/mpfb/data` | CC0 1.0, text in `app/people/LICENSE.txt` |
| three.js r170 (3D library) | `app/lib/` | https://github.com/mrdoob/three.js | MIT, text in `app/lib/three.LICENSE` |

Before adding a file from outside: check the license of that exact download, make sure it allows changes and use in a game, and add a row.

The hand was changed for this game by `tools/build-hand.cjs`: smoothed, given a forearm, and re-weighted at the wrist. Its skin (`hand.png`) and every pose and movement are made here.

The people are made by three tools. `tools/build-people.mjs` blends five bodies (three men, two women) from the MakeHuman shapes, cuts and sews their clothes, shoes and gear, thins them out for the game, and paints the textures. `tools/build-faces.mjs` makes the fourteen faces, men and women of different ages, from the same MakeHuman shapes; it paints their skin and grows their hair itself. What both share is in `tools/human.mjs`. `tools/build-heads.mjs` makes the hats, glasses, animal ears and tails from its own shapes; nothing outside goes into those. How they are put together at random, their colours, poses and movement are in `app/js/people.js`, and what they say is in `app/js/talk.js`. The tools use meshoptimizer (MIT) to thin the shapes; no part of that is in the game. After any of them, run `tools/pad-skins.mjs`: it closes the seams between the painted pieces.

The cats (`app/critters/cat.bin`) are sculpted from plain shapes by `tools/build-cat.mjs`; their coat is worked out in `app/js/critters.js`. The other animals (`app/critters/beasts.bin`) are sculpted the same way by `tools/build-beasts.mjs`; their fur and feathers are drawn, and their legs and wings bent, in `app/js/beasts.js`. The skin on your own hands (`app/hand/hand.png`) is painted by `tools/build-hand.cjs`.

The look: every wall, road, poster and face is drawn in code when the game starts (`app/js/paint.js`). Ink outlines and flat light are in `app/js/world.js`, the clutter in `app/js/decor.js`, the cats and small birds in `app/js/critters.js`, and the wild animals, dogs and flocks in `app/js/wildlife.js`. The style takes after cel-drawn anime. No picture, character or logo from any show is copied.
