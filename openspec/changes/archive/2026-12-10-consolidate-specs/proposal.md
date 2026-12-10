# Proposal: Consolidate and Standardize OpenSpec Specifications

## Why

After shipping 10+ incremental feature changes, the main specifications under `openspec/specs/` have accumulated one direct contradiction (always-grouped vs. ungrouped-by-default day board), two overlapping requirement pairs in `habit-tracking` (daily target adjustments and future-day management), mixed normative wording (`The system SHALL` vs. `The application MUST`), and a few minor spec-vs-code gaps (such as `Skip` popover behavior on future dates or 0-Shield/0-streak states). Cleaning up and consolidating the specs now keeps the specification suite accurate, unambiguous, and aligned with the live application without modifying any application code.

## What Changes

- **Resolve default grouping contradiction (`habit-categories`):** Update `Category-grouped day check-off board` so category-headed sections apply *when `Group by category` is enabled*, aligning with `habit-card-category-and-grouping` and the live app.
- **Consolidate overlapping requirements in `habit-tracking`:**
  - Fold `Adjust Daily Target Without Altering Historic Records` into `Habit editing and deletion` so daily target increases, decreases, and historic completion preservation live in one canonical requirement.
  - Fold `View and Manage Habits on Future Days` into `Date navigation, backfilling, and bounded future planning` so the 30-day cap, disabled future check-offs, and future-day planning actions (add, edit, move, skip, reorder, bonus day) live in one canonical requirement.
- **Standardize normative language:** Normalize requirement statements across `habit-tracking` and `habit-notes` to **`The system SHALL`** (matching the rest of `openspec/specs/`), and explicitly state the current `SHIELD_EARN_STREAK_DAYS = 2` (configurable) value in `Habit Shields (Earned Freeze & Auto-Deduction)`.
- **Close minor spec-vs-code gaps:**
  - Update `Skip an everyday habit with optional Shield protection` in `habit-tracking` to document confirmation behavior when `0 Shields` are available, when the habit has a `0-day` streak, or when skipping on a future date, and to note that partial same-day check-offs are preserved on Restore.
  - Update `Visual daily progress and history heatmap` and `Single-browser persistence` in `habit-tracking` to reflect category filtering, paused/ended labels, and the full persisted v1 state (categories, notes, target history, inactive periods, Shields, and skip flags).
  - Update `Compact habit card layout and controls` in `habit-board-layout` to cover both `Move day` and `Skip` inline popovers.
- **Non-Goals:**
  - Zero application code or test modifications (specs-only cleanup).

## Capabilities

### New Capabilities
- None.

### Modified Capabilities
- `habit-categories`: Align `Category-grouped day check-off board` with the ungrouped-by-default toggle behavior.
- `habit-board-layout`: Include `Skip` confirmation popovers alongside `Move day` popovers in compact cards.
- `habit-notes`: Standardize normative wording to `The system SHALL`.
- `habit-tracking`: Consolidate overlapping daily-target and future-day requirements, standardize `The system SHALL` wording, and document exact `Skip` confirmation edge cases, heatmap filters, and full persisted state.

## Impact

- **Specs only (`openspec/specs/`):** Updates `habit-categories`, `habit-board-layout`, `habit-notes`, and `habit-tracking` upon sync/archive.
- **Application code (`src/`):** None — zero code or test files touched.
