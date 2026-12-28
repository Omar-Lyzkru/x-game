# X

A first-person sandbox about moving well. Run, bunny hop, wall-run, flip knives, smoke, drive, rob a bank. The world is endless and built as you go. "X" is a placeholder name (change it in `app/js/state.js` and `package.json`).

## Play

Download from the `latest` release:

- **Windows:** `X-windows-setup.exe` installs it, or unzip `X-windows.zip` and run `X.exe`. The app is not signed, so Windows may ask you to confirm.
- **Linux:** make `X-linux.AppImage` executable and run it, or unpack `X-linux.tar.gz` and run `x-game`.

## Controls

| Key | Does |
| --- | --- |
| WASD | Move, and steer in the air |
| Space | Jump, double jump, hold to bunny hop |
| C or Shift | Slide |
| Left / right click | Hit or shoot / throw a knife or aim |
| F, R | Tricks, reload |
| Q | Left hand: smoke, drink, or a gesture when empty |
| X | Flick the cigarette away |
| E | Inventory |
| G | Buy, rob, get in or out |
| 1–9, wheel, Z | Hotbar, drop |
| T, H, F3, F11 | Respawn, hide HUD, stats, fullscreen |

## Work on it

```bash
npm install
npm start
```

`npm test` plays the game with a robot (needs Playwright). Every push to `main` rebuilds the downloads.

Uses [three.js](https://threejs.org) (MIT) and the Jersey 20 font (OFL). Both licences are in `app/`.
