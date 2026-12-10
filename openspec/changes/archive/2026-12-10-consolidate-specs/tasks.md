# Tasks

## 1. Sync & Validate Consolidated Specifications (Specs-Only)

- [x] 1.1 Sync the validated delta specs from `openspec/changes/consolidate-specs/specs/` (`habit-categories`, `habit-board-layout`, `habit-notes`, `habit-tracking`) into `openspec/specs/` using `openspec sync` (or archive `consolidate-specs` to sync and archive in one step).
- [x] 1.2 Run `openspec validate --all` and review `git diff openspec/specs/` to confirm zero contradictions, zero duplicate requirements, consistent `The system SHALL` wording, and zero changes outside `openspec/`.
