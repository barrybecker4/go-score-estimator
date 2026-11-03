# Incorporate four new 19×19 board photo fixtures

**Date:** 2026-11-03  
**Status:** Approved for planning

## Goal

Wire four new wooden 19×19 board photos into unit tests, vision diagnosis, and the CNN disagreement queue, with accurate human-audited ground truth and a preference for exact-match photo tests.

## Photos

All under `tests/fixtures/boards/`, JPEG, 5712×4284:

| Stem | Stage |
|------|--------|
| `wood-19x19-earlygame-jaiying` | early |
| `wood-19x19-earlygame-oldboard` | early |
| `wood-19x19-earlygame-sherwood` | early |
| `wood-19x19-midgame-sherwood` | mid |

## Approach

Read → audit → exact gate. Do not treat the current reader as ground truth. The user can supply `.corners.json` via the app when geometry blocks exact match.

## Labeling

For each stem:

1. Load the JPEG; header size must be `19 5712 4284`.
2. Detect and align corners (or use a saved quadrilateral if present).
3. Warp, locate the grid, run classical (and CNN if useful for cross-check).
4. Write a draft `board.txt` (`B` / `W` / `.`) in `tests/fixtures/boards/<stem>/`.
5. Visually audit against the photo and a warped dump; correct cells so the file matches the stones on the board, not reader mistakes.
6. Flag uncertain cells for user spot-check before treating labels as final.

A photo enters `collectPhotoFixtures` only once `board.txt` exists beside the image in that case directory.

## Exact unit tests

Use the same path as `photos.test.ts` (saved corners if present, else auto-align → warp → `readBoard`).

- Prefer residual stone diffs of zero.
- If auto-align or lattice clip blocks exact match, ask the user for `corners.json`, add the stem to `savedCornerFixtures`, and recheck.
- Only if residual stone errors remain after good geometry, add the stem to `imperfectPhotoFixtures` so exact tests skip it while diagnose still scores it.
- Use `deferredDisagreementFixtures` only when outline drift would poison disagreement crops even with (or without) checked corners.

## Diagnose

After labels (and any corners) exist, run `npm run vision:diagnose` and update `tests/vision-diagnosis.txt` so the four fixtures appear in the auto section and in the corners section when a corners file exists.

## CNN infrastructure (this pass)

- In scope: fixtures automatically participate in `collectPhotoFixtures` / `vision:disagreements` once labeled.
- Out of scope: updating `tests/fixtures/stones/confirmed.json`, retraining `stones.onnx` / `stones.json`.

## Files expected to change

- New: `tests/fixtures/boards/<stem>/board.txt` for each of the four stems.
- New as needed: `tests/fixtures/boards/<stem>/corners.json`.
- Possibly: `src/lib/vision/photo-fixtures.ts` (`savedCornerFixtures`, `imperfectPhotoFixtures`, `deferredDisagreementFixtures`).
- Updated: `tests/vision-diagnosis.txt`.
- Images may already be staged; they ship with the labels once ready.

## Verification

- Exact `photos.test.ts` cases pass for every new fixture not on `imperfectPhotoFixtures`.
- Diagnosis report lists all four.
- Uncertain label cells are confirmed with the user before finalizing.

## Out of scope

- Model retraining and confirmed-crop curation.
- App UX changes.
- Fixing unrelated imperfect fixtures.
- README updates (optional; not required for incorporation).
