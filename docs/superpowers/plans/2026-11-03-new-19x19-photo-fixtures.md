# New 19×19 Photo Fixtures Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Incorporate four new wooden 19×19 board JPEGs into photo unit tests, vision diagnosis, and the CNN disagreement queue with audited `board.txt` ground truth and exact-match preference.

**Architecture:** Photos become fixtures only when `board.txt` exists in a case directory under `tests/fixtures/boards/` (`collectPhotoFixtures`). Draft labels from detect → align → warp → `readBoard`, then visually correct them against the photo. Prefer exact `photos.test.ts` matches; ask the user for `corners.json` when geometry blocks that. Refresh `tests/vision-diagnosis.txt`. Do not retrain the CNN in this plan.

**Tech Stack:** Vitest (node env for vision tests), `@techstark/opencv-js`, `jpeg-js`, existing helpers in `src/lib/vision/photo-fixtures.ts`, classical `readBoard`, optional ONNX CNN for cross-check only.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-11-03-new-19x19-photo-fixtures-design.md`
- Image size for all four: `5712×4284`; board header must be `19 5712 4284`
- Ground truth is the stones in the photo, never uncorrected reader output
- No `confirmed.json` updates and no `npm run vision:train` in this plan
- User supplies corners via app “Save corners” when asked; place file as `tests/fixtures/boards/<stem>/corners.json`

## File map

| Path | Role |
|------|------|
| `tests/fixtures/boards/wood-19x19-earlygame-jaiying/wood-19x19-earlygame-jaiying.jpeg` | Already committed image |
| `tests/fixtures/boards/wood-19x19-earlygame-oldboard/wood-19x19-earlygame-oldboard.jpeg` | Already committed image |
| `tests/fixtures/boards/wood-19x19-earlygame-sherwood/wood-19x19-earlygame-sherwood.jpeg` | Already committed image |
| `tests/fixtures/boards/wood-19x19-midgame-sherwood/wood-19x19-midgame-sherwood.jpeg` | Already committed image |
| `tests/fixtures/boards/<stem>/board.txt` | Create: audited ground truth |
| `tests/fixtures/boards/<stem>/corners.json` | Create only if user provides / exact gate needs it |
| `src/lib/vision/photo-fixtures.ts` | Modify lists only when needed (`savedCornerFixtures`, `imperfectPhotoFixtures`, `deferredDisagreementFixtures`) |
| `tests/vision-diagnosis.txt` | Regenerate via `npm run vision:diagnose` |
| `src/lib/vision/draft-new-fixtures.test.ts` | Temporary dump helper; delete before finishing |

Stems (exact):

```text
wood-19x19-earlygame-jaiying
wood-19x19-earlygame-oldboard
wood-19x19-earlygame-sherwood
wood-19x19-midgame-sherwood
```

---

### Task 1: Draft `board.txt` from the reader (all four)

**Files:**
- Create: `src/lib/vision/draft-new-fixtures.test.ts` (temporary)
- Create: `tests/fixtures/boards/wood-19x19-earlygame-jaiying/board.txt`
- Create: `tests/fixtures/boards/wood-19x19-earlygame-oldboard/board.txt`
- Create: `tests/fixtures/boards/wood-19x19-earlygame-sherwood/board.txt`
- Create: `tests/fixtures/boards/wood-19x19-midgame-sherwood/board.txt`
- Create: `/tmp/go-new-fixtures/<stem>-warped.jpg` (local dumps only; do not commit)

**Interfaces:**
- Consumes: `loadPhotoFixture`, `loadSavedCorners` from `#lib/vision/photo-fixtures`; `detectBoardCorners`, `alignPhoto`, `warpBoard`, `straightenedSide`, `readBoard`
- Produces: four draft `board.txt` files with header `19 5712 4284` and 19 rows of length 19 using only `.`, `B`, `W`

- [ ] **Step 1: Confirm images exist and measure size**

Run:

```bash
python3 - <<'PY'
from PIL import Image
from pathlib import Path
root = Path('tests/fixtures/boards')
for stem in [
  'wood-19x19-earlygame-jaiying',
  'wood-19x19-earlygame-oldboard',
  'wood-19x19-earlygame-sherwood',
  'wood-19x19-midgame-sherwood',
]:
  p = root / stem / f'{stem}.jpeg'
  im = Image.open(p)
  print(stem, im.size, im.mode, 'board', (root / stem / 'board.txt').exists())
PY
```

Expected: each prints `(5712, 4284) RGB board False`.

- [ ] **Step 2: Add a temporary draft dump test**

Create `src/lib/vision/draft-new-fixtures.test.ts`:

```ts
// @vitest-environment node

import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { CV } from '@techstark/opencv-js';
import { encode } from 'jpeg-js';
import { beforeAll, it } from 'vitest';
import { alignPhoto } from './board/align';
import { detectBoardCorners } from './board/detect';
import { straightenedSide } from './geometry/quad';
import {
  loadPhotoFixture,
  loadSavedCorners,
  photoFixturesDir
} from './photo-fixtures';
import { readBoard } from './stones/classify';
import { warpBoard } from './warp';

const require = createRequire(import.meta.url);
const stems = [
  'wood-19x19-earlygame-jaiying',
  'wood-19x19-earlygame-oldboard',
  'wood-19x19-earlygame-sherwood',
  'wood-19x19-midgame-sherwood'
] as const;
const out = '/tmp/go-new-fixtures';

let cv: CV;

beforeAll(async () => {
  mkdirSync(out, { recursive: true });
  cv = await require('@techstark/opencv-js');
}, 30000);

it('drafts board.txt and warped dumps for new fixtures', () => {
  for (const name of stems) {
    const image = loadPhotoFixture(name);
    const saved = loadSavedCorners(name, image.width, image.height);
    const aligned = saved
      ? { corners: saved, found: true as const }
      : alignPhoto(image, detectBoardCorners(cv, image));
    const warped = warpBoard(cv, image, aligned.corners, straightenedSide);
    writeFileSync(
      join(out, `${name.replaceAll('/', '__')}-warped.jpg`),
      encode({ data: warped.data, width: warped.width, height: warped.height }, 85).data
    );
    const read = readBoard(warped, 19);
    const rows = read.samples.map((row) =>
      row.map((s) => (s.stone === 'black' ? 'B' : s.stone === 'white' ? 'W' : '.')).join('')
    );
    const text = `19 ${image.width} ${image.height}\n${rows.join('\n')}\n`;
    writeFileSync(join(photoFixturesDir, name, 'board.txt'), text);
    console.log(name, 'found', aligned.found, 'stones', countStones(rows));
  }
}, 600000);

function countStones(rows: string[]): { B: number; W: number } {
  const joined = rows.join('');
  return { B: [...joined].filter((c) => c === 'B').length, W: [...joined].filter((c) => c === 'W').length };
}
```

Note: `loadPhotoFixture` will throw until `board.txt` exists because of how discovery works for tests that collect fixtures — but this dump loads by stem path directly via `loadPhotoFixture(name)`, which only needs the image file. If it fails looking for `board.txt`, temporarily write empty-placeholder boards first:

```text
19 5712 4284
...................
...................
...................
...................
...................
...................
...................
...................
...................
...................
...................
...................
...................
...................
...................
...................
...................
...................
...................
```

(19 empty rows). `loadPhotoFixture` itself does not read `board.txt`; only `collectPhotoFixtures` / `loadExpectedBoard` do. Placeholders are only needed if something else collects the name before drafts exist.

- [ ] **Step 3: Run the draft dump**

Run:

```bash
npx vitest run src/lib/vision/draft-new-fixtures.test.ts --disableConsoleIntercept
```

Expected: four `board.txt` files written; four warped JPEGs under `/tmp/go-new-fixtures/`; console shows `found true/false` and stone counts.

- [ ] **Step 4: Sanity-check board file format**

Run:

```bash
python3 - <<'PY'
from pathlib import Path
root = Path('tests/fixtures/boards')
for stem in [
  'wood-19x19-earlygame-jaiying',
  'wood-19x19-earlygame-oldboard',
  'wood-19x19-earlygame-sherwood',
  'wood-19x19-midgame-sherwood',
]:
  lines = (root / stem / 'board.txt').read_text().splitlines()
  assert lines[0] == '19 5712 4284', lines[0]
  rows = lines[1:]
  assert len(rows) == 19
  assert all(len(r) == 19 and set(r) <= set('.BW') for r in rows)
  print(stem, 'ok', 'B', sum(r.count('B') for r in rows), 'W', sum(r.count('W') for r in rows))
PY
```

Expected: all four `ok`.

- [ ] **Step 5: Park drafts on `imperfectPhotoFixtures` until audited**

Until Task 2–3 finish, exact `photos.test.ts` would fail on reader-draft labels. Add all four stems to `imperfectPhotoFixtures` in `src/lib/vision/photo-fixtures.ts` (diagnose still scores them). Remove each stem from that list only when its exact test PASSes (or leave it there permanently per Task 3 if residual stone errors remain after good geometry).

- [ ] **Step 6: Commit drafts + temporary imperfect entries**

```bash
git add \
  tests/fixtures/boards/wood-19x19-earlygame-jaiying/board.txt \
  tests/fixtures/boards/wood-19x19-earlygame-oldboard/board.txt \
  tests/fixtures/boards/wood-19x19-earlygame-sherwood/board.txt \
  tests/fixtures/boards/wood-19x19-midgame-sherwood/board.txt \
  src/lib/vision/photo-fixtures.ts
git commit -m "$(cat <<'EOF'
Draft board.txt labels for four new 19x19 photo fixtures.

EOF
)"
```

Keep `draft-new-fixtures.test.ts` uncommitted (or local-only); delete it in Task 5.

---

### Task 2: Audit and correct each `board.txt` against the photo

**Files:**
- Modify: each of the four `tests/fixtures/boards/<stem>/board.txt`
- Read (do not commit): `/tmp/go-new-fixtures/<stem>-warped.jpg` and the original JPEGs
- Test: `src/lib/vision/photos.test.ts` (exact path after labels/corners)

**Interfaces:**
- Consumes: draft boards from Task 1; warped dumps
- Produces: audited boards matching stones on the photographs

Work **one stem at a time** in this order (sparser boards first):

1. `wood-19x19-earlygame-jaiying`
2. `wood-19x19-earlygame-oldboard`
3. `wood-19x19-earlygame-sherwood`
4. `wood-19x19-midgame-sherwood`

- [ ] **Step 1: Open warped dump and original for the current stem**

Use the Read tool on `/tmp/go-new-fixtures/<stem>-warped.jpg` (re-run Task 1 dump if missing). Compare stone positions to `board.txt`. For crowded or ambiguous areas, also open crops of the original JPEG via a small Python slice to `/tmp/...` and Read those images.

- [ ] **Step 2: Correct every wrong cell**

Edit `tests/fixtures/boards/<stem>/board.txt` so each of the 361 intersections matches the photo. Rules:

- Top line of stones = row 0 (top of board in the photo after normal orientation).
- Leftmost character = column 0.
- Never “fix” a label to match a bad read when the photo shows a different stone or empty point.
- Keep header `19 5712 4284`.

- [ ] **Step 3: Re-validate format after edits**

```bash
python3 - <<'PY'
from pathlib import Path
stem = 'REPLACE_STEM'
lines = Path(f'tests/fixtures/boards/{stem}/board.txt').read_text().splitlines()
assert lines[0] == '19 5712 4284'
rows = lines[1:]
assert len(rows) == 19 and all(len(r)==19 and set(r)<=set('.BW') for r in rows)
print('ok', stem, 'B', sum(r.count('B') for r in rows), 'W', sum(r.count('W') for r in rows))
PY
```

- [ ] **Step 4: Exact-gate attempt for this stem**

Temporarily remove this stem from `imperfectPhotoFixtures` so `photos.test.ts` includes it, then run:

```bash
npx vitest run src/lib/vision/photos.test.ts -t 'REPLACE_STEM' --reporter=verbose
```

Expected outcomes:

- **PASS** → leave it off `imperfectPhotoFixtures`; label+geometry good; move to next stem.
- **FAIL with stone diffs** → either label still wrong (put it back on imperfect, return to Step 1–2) or reader residual after correct labels (keep on imperfect for Task 3 corners attempt).
- **FAIL aligned.found false / bad warp** → put it back on imperfect; record that corners are needed for Task 3.

- [ ] **Step 5: Commit per audited stem**

```bash
git add tests/fixtures/boards/REPLACE_STEM/board.txt
git commit -m "$(cat <<'EOF'
Audit board.txt for REPLACE_STEM against the photo.

EOF
)"
```

- [ ] **Step 6: Repeat Steps 1–5 for the remaining stems**

After all four are audited, list any stems that still fail exact match (for Task 3).

- [ ] **Step 7: Flag uncertain cells for the user**

If any intersection could not be resolved confidently from the image, stop and ask the user with coordinates `(x,y)` (0-based) and a crop path before treating that cell as final.

---

### Task 3: Corners + fixture lists for exact preference

**Files:**
- Create as needed: `tests/fixtures/boards/<stem>/corners.json`
- Modify as needed: `src/lib/vision/photo-fixtures.ts` (`savedCornerFixtures`, `imperfectPhotoFixtures`, `deferredDisagreementFixtures`)

**Interfaces:**
- Consumes: `formatSavedCorners` / app download shape `{ width, height, corners: [{x,y}×4] }` on the fitted preview size (often 1600×1200); `cornersOnImage` scales to full JPEG
- Produces: exact-passing fixtures where possible; imperfect skips only when residual stone errors remain after good corners

- [ ] **Step 1: For each stem still failing exact match, ask the user for corners**

Message the user with the stem name and instructions:

1. `npm run dev`
2. Open the fixture JPEG in the photo flow
3. Place the four corner circles just outside the last grid line
4. Click **Save corners**
5. Save/download as `tests/fixtures/boards/<stem>/corners.json`

Do not invent corner coordinates.

- [ ] **Step 2: Register saved-corner fixtures**

In `src/lib/vision/photo-fixtures.ts`, add each stem that has a `.corners.json` to `savedCornerFixtures` (keep alphabetical-ish grouping with other `wood-19x19-*` entries):

```ts
export const savedCornerFixtures = [
  // ...existing...
  'wood-19x19-earlygame-jaiying', // only if corners file exists
  'wood-19x19-earlygame-oldboard',
  'wood-19x19-earlygame-sherwood',
  'wood-19x19-earlygame-uclib-dave',
  'wood-19x19-lategame-handmade',
  'wood-19x19-lategame-uclib-dave',
  'wood-19x19-midgame-sherwood'
] as const;
```

Only include stems that actually have corner files.

- [ ] **Step 3: Re-run exact tests with corners**

```bash
npx vitest run src/lib/vision/photos.test.ts -t 'wood-19x19-earlygame-jaiying|wood-19x19-earlygame-oldboard|wood-19x19-earlygame-sherwood|wood-19x19-midgame-sherwood' --reporter=verbose
```

Expected: as many PASS as geometry+labels allow.

- [ ] **Step 4: Imperfect list only for residual stone errors after good geometry**

If a stem still has diffs after a correct label and checked corners, add it to `imperfectPhotoFixtures` (diagnose still scores it). Add to `deferredDisagreementFixtures` only if outline/warp drift would poison disagreement crops (same rationale as existing uclib-dave entries).

Example pattern (only names that need it):

```ts
export const imperfectPhotoFixtures = [
  ...deferredDisagreementFixtures,
  // ...existing...
  'wood-19x19-midgame-sherwood'
] as const;
```

- [ ] **Step 5: Confirm imperfect fixtures are skipped by exact suite**

```bash
npx vitest run src/lib/vision/photos.test.ts -t 'wood-19x19-earlygame-jaiying|wood-19x19-earlygame-oldboard|wood-19x19-earlygame-sherwood|wood-19x19-midgame-sherwood' --reporter=verbose
```

Expected: every non-imperfect new stem PASS; imperfect names do not appear as failing cases (they are filtered out of `fixtures` in `photos.test.ts`).

- [ ] **Step 6: Commit corners and list updates**

```bash
git add tests/fixtures/boards/*/corners.json src/lib/vision/photo-fixtures.ts
git commit -m "$(cat <<'EOF'
Add saved corners and fixture list updates for new 19x19 photos.

EOF
)"
```

(Only stage corner files that exist.)

---

### Task 4: Refresh diagnosis report

**Files:**
- Modify: `tests/vision-diagnosis.txt`
- Test: `src/lib/vision/photos-diagnose.test.ts` via npm script

**Interfaces:**
- Consumes: all fixtures from `collectPhotoFixtures()` including the four new stems
- Produces: committed diagnosis table with auto + corners sections

- [ ] **Step 1: Run diagnose**

```bash
npm run vision:diagnose
```

Expected: exits 0; console prints tables; `tests/vision-diagnosis.txt` rewritten. Confirm each new stem appears in the **auto** section. Stems with `.corners.json` also appear in the **corners** section.

- [ ] **Step 2: Spot-check new rows**

```bash
rg 'jaiying|oldboard|sherwood' tests/vision-diagnosis.txt
```

Expected: four auto rows; corners rows for any stems that have corner files.

- [ ] **Step 3: Commit diagnosis**

```bash
git add tests/vision-diagnosis.txt
git commit -m "$(cat <<'EOF'
Update vision diagnosis for four new 19x19 photo fixtures.

EOF
)"
```

---

### Task 5: Cleanup and final verification

**Files:**
- Delete: `src/lib/vision/draft-new-fixtures.test.ts` if still present
- Verify: unit photo tests + diagnosis presence

- [ ] **Step 1: Remove temporary draft test**

```bash
rm -f src/lib/vision/draft-new-fixtures.test.ts
git add -u src/lib/vision/draft-new-fixtures.test.ts
# commit only if the file was previously committed
```

- [ ] **Step 2: Full photo unit suite**

```bash
npx vitest run src/lib/vision/photos.test.ts --reporter=dot
```

Expected: all included fixtures PASS (new exact ones included; imperfect skipped).

- [ ] **Step 3: Confirm CNN queue wiring without retraining**

```bash
node -e "
import { collectPhotoFixtures } from './src/lib/vision/photo-fixtures.ts';
const names = collectPhotoFixtures();
for (const s of [
  'wood-19x19-earlygame-jaiying',
  'wood-19x19-earlygame-oldboard',
  'wood-19x19-earlygame-sherwood',
  'wood-19x19-midgame-sherwood',
]) {
  console.log(s, names.includes(s) ? 'in collectPhotoFixtures' : 'MISSING');
}
"
```

If the bare `node` import fails under the project’s ESM setup, use:

```bash
npx vitest run src/lib/vision/photos.test.ts -t 'wood-19x19-earlygame-jaiying' --reporter=verbose
```

Presence in collect is already implied by board.txt + image; disagreements remain opt-in via `npm run vision:disagreements` (do **not** require running it for this plan; do **not** run `npm run vision:train`).

- [ ] **Step 4: Final commit if cleanup left changes**

```bash
git status --short
# commit any leftover cleanup with an accurate message
```

---

## Spec coverage self-check

| Spec requirement | Task |
|------------------|------|
| Create audited `.board.txt` for four stems | Tasks 1–2 |
| Prefer exact tests; ask user for corners | Task 3 |
| Update `savedCornerFixtures` / imperfect / deferred only as needed | Task 3 |
| Run diagnose; update `tests/vision-diagnosis.txt` | Task 4 |
| CNN: fixtures in collect/disagreements queue; no retrain | Tasks 1 + 5 |
| Spot-check uncertain cells with user | Task 2 Step 7 |
| Out of scope: confirmed.json, train, README, unrelated fixtures | Honored (no tasks) |
