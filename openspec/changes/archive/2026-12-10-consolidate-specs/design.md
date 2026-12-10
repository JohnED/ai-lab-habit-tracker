# Design: Specs-Only Consolidation Plan

## Context

The 8 capability specs under `openspec/specs/` evolved across multiple archived changes. All implemented behavior in `src/` is verified by 84 passing tests (`npm run check`), so this change brings the durable specs into 100% alignment with each other and with the codebase without altering any runtime code.

## Decisions

1. **Keep `habit-card-category-and-grouping` as a separate capability, and fix the contradiction in `habit-categories`:** Updating `Category-grouped day check-off board` in `habit-categories` to clarify "when `Group by category` is enabled" resolves the conflict cleanly without deleting an existing spec directory.
2. **Use `REMOVED` + `MODIFIED` deltas in `habit-tracking`:**
   - Remove the two duplicate requirements (`Adjust Daily Target Without Altering Historic Records` and `View and Manage Habits on Future Days`) while folding all of their scenarios into `Habit editing and deletion` and `Date navigation, backfilling, and bounded future planning` respectively so zero acceptance criteria are lost.
3. **Preserve existing requirement headings where not duplicated:** Standardize normative wording to `The system SHALL` inside `MODIFIED` requirements without unnecessarily renaming headings that are already clear and uniquely scoped.
4. **Specs-only apply/sync:** Applying this change requires syncing the validated delta specs into `openspec/specs/` (or archiving the change directly, which automatically syncs all delta specs) and verifying `openspec validate --all` passes.
