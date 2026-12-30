# Go Score Estimator

A phone-first web app for a finished Go game. Photograph the board or place the stones yourself, correct anything the reader got wrong, and see the score. Photos stay on the device.

## Prerequisites

- Node.js 22.17 or newer
- npm
- Python 3 (only to retrain the stone classifier)

## Scripts

```bash
npm install
npm run dev          # http://127.0.0.1:5173/go-score-estimator/
npm run check
npm run lint
npm run test:unit
npm run test:e2e
npm run build        # static site in build/
npm run preview      # http://127.0.0.1:4173/go-score-estimator/
npm run vision:diagnose       # fixture accuracy report
npm run vision:disagreements  # crops where CNN ≠ board.txt
npm run vision:train          # retrain stones.onnx (needs trainer/.venv)
```

`npm run build` writes a static site under the `/go-score-estimator/` base path. The app has no server, account, database, or analytics.

## Live site

The app is published at https://barrybecker4.github.io/go-score-estimator/

To publish (or update) with GitHub Pages:

1. On GitHub, open Settings, then Pages, and choose "GitHub Actions" as the source. You only have to do this once.
2. Open Actions, pick "Publish the website", and press "Run workflow".

That is also how you publish a new version. It never happens by itself, and only if the unit tests pass.

Committed model files live in `static/models/` (`stones.onnx`, `stones.json`, ORT wasm). Retrain with:

```bash
python3 -m venv trainer/.venv
trainer/.venv/bin/pip install -r trainer/requirements.txt
npm run vision:train
```

## Offline and privacy

After the first online visit, the installed app caches its shell, the OpenCV script, the stone model, and the life-and-death worker. Later visits can reload without a network.

Photos, the straightened preview, and the SGF file are kept only for the current session. They are not added to the offline cache.

On a phone, the top banner offers Install (or Share → Add to Home Screen on iOS). The installed app opens in standalone mode.

## Scoring

Japanese territory is the default, with komi 6.5. Chinese area scoring is available, and choosing it does not change komi.

Japanese scoring needs the prisoners from the bowls. A photo cannot see those stones, so both prisoner fields start at 0. Dame and seki score for neither player.

Every stone and every alive or dead mark can be changed. The score matches the board on screen, including those corrections.

## Photographing a board

Use a finished 9×9, 13×13, or 19×19 game, photographed from above in ordinary, even light. Drag each circle onto a wooden corner, just outside the last grid line, and keep the table outside the outline.

Orange rings are intersections the reader was unsure about. Purple dashed rings are groups it was unsure about. Tap a stone in a purple group to flip that whole group between alive and dead. Groups counted as dead look faded.

## Limitations

- Late/finished positions use flood-fill territory; earlier positions show an MC-based score estimate (Estimate badge). There is no move history.
- Stones are read by a small three-class ONNX model after the board is straightened. There is no KataGo.
- The first reading of corners, stones, and groups is a draft. An uncorrected photo is not a final score.
- Unit checks include real board photos in `tests/fixtures/boards` (9×9 and 19×19), alongside synthetic positions and a phone-sized browser. Confirm a real photo on your own phone before relying on it.
