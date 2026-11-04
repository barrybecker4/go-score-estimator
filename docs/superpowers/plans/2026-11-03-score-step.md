# Score Step Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild step 5 Score to match the mockup (result bar, attention card, score Board + legend, rules steppers, breakdown, Save SGF) with display-only board and pure `scorePosition` arithmetic.

**Architecture:** Update `outcomeText` + attention helper; new `ScoreStep.svelte` owns phone/wide layout and SGF save; page mounts ScoreStep, hides AppShell bar on score, removes ScorePanel/BoardEditor from score.

**Tech Stack:** Svelte 5, TypeScript, Vitest + Testing Library.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-11-03-score-step-design.md`
- `NEUTRAL_ATTENTION_THRESHOLD = 20`; show iff `neutral.length > 20`
- Tie → `"Jigo"`; keep Estimate badge when `estimated`
- Board display-only; Review groups → step 4
- Phone sticky BottomBar; wide ≥900px two-pane with in-pane Groups + Save SGF

## File map

| Path | Responsibility |
|------|----------------|
| `src/lib/go/score-text.ts` | outcomeText Jigo; optional rules line helper |
| `src/lib/go/score-text.test.ts` | Jigo / wins-by |
| `src/lib/go/neutral-attention.ts` | threshold constant + helper |
| `src/lib/go/neutral-attention.test.ts` | threshold tests |
| `src/lib/go/scoring.test.ts` | Screenshot Japanese totals case |
| `src/lib/components/ScoreStep.svelte` | Score step UI |
| `src/lib/components/ScoreStep.test.ts` | Component tests |
| `src/routes/+page.svelte` | Wire ScoreStep; hide AppShell bar |
| `src/routes/page.test.ts` | Update Score assertions |
| `src/lib/components/ScorePanel.svelte` | Remove after ScoreStep replaces it |

---

### Task 1: Text helpers + scoring case + attention

**Files:** score-text*, neutral-attention*, scoring.test.ts

- [ ] **Step 1:** Failing tests — `outcomeText('tie', 0) === 'Jigo'`; `shouldShowNeutralAttention(20) === false`, `(21) === true`; Japanese screenshot totals via `scorePosition` (territory 25/8, dead 13B/25W, komi 6.5 → 50 / 27.5 / margin 22.5)

- [ ] **Step 2:** Run — expect FAIL

- [ ] **Step 3:** Implement Jigo; `NEUTRAL_ATTENTION_THRESHOLD` + helper; board fixture for screenshot case (19×19 programmatic)

- [ ] **Step 4:** Run — expect PASS

- [ ] **Step 5:** Commit `feat: Jigo wording, neutral attention helper, screenshot score case`

---

### Task 2: ScoreStep component

**Files:** ScoreStep.svelte, ScoreStep.test.ts

**Props:** board, result, statuses (or groups), deadPoints, bindable ruleset/komi/captured*, onBack, onReviewGroups, backLabel

- [ ] **Step 1:** Failing tests — result headline/bar; attention above threshold + Review groups; no attention at 20; rules switch breakdown rows; steppers call bind updates; Save SGF button present; board has no toggle chain

- [ ] **Step 2:** Run — expect FAIL

- [ ] **Step 3:** Implement layout (phone + wide CSS), BottomBar, toSgf save, Board mode score + legend

- [ ] **Step 4:** Run — expect PASS

- [ ] **Step 5:** Commit `feat: add ScoreStep UI`

---

### Task 3: Wire page + update tests + remove ScorePanel

**Files:** +page.svelte, page.test.ts, delete ScorePanel.svelte

- [ ] **Step 1:** Update page tests for new chrome (Jigo, no Neutral points, Review groups, Save SGF in step, steppers)

- [ ] **Step 2:** Run — expect FAIL

- [ ] **Step 3:** Wire ScoreStep; `showBottomBar` false on score; remove ScorePanel/BoardEditor from score

- [ ] **Step 4:** Full unit suite PASS

- [ ] **Step 5:** Commit `feat: rebuild Score step with ScoreStep`

---

## Spec coverage

- [x] Result + bar + Estimate
- [x] Attention threshold + Review groups
- [x] Board score + legend display-only
- [x] Settings steppers + breakdown JP/CN
- [x] Phone/wide actions + SGF
- [x] Tests listed in spec
