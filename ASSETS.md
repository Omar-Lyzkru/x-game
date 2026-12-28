# Asset log

Everything not listed here (models, textures, icons, sounds, the worlds) is made by this project's own code.
No outside textures or sounds are used. The hand mesh is the one outside model.

| What | Where in the project | Source | License |
| --- | --- | --- | --- |
| Jersey 20 (font) | `app/fonts/` | Google Fonts, "Jersey 20" | SIL Open Font License 1.1, text in `app/fonts/OFL.txt` |
| Hand mesh and joints | `app/hand/` | npm package `@webxr-input-profiles/assets` 1.0.20, file `dist/profiles/generic-hand/right.glb` | MIT, text in `app/hand/LICENSE.txt` |
| three.js r170 (3D library) | `app/lib/` | https://github.com/mrdoob/three.js | MIT, text in `app/lib/three.LICENSE` |

Before adding a file from outside: check the license of that exact download, make sure it allows changes and use in a game, and add a row.

The hand was changed for this game by `tools/build-hand.cjs`: smoothed, given a forearm, and re-weighted at the wrist. Its skin (`hand.png`) and every pose and movement are made here.
