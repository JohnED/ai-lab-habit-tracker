# Tasks

## 1. Vitest Configuration

- [x] 1.1 Add `exclude: ['node_modules', 'dist', 'e2e_tests/**']` under `test:` in `vite.config.ts`. Verify with `npm test` that Vitest runs only unit/integration tests under `src/` and does not collect files from `e2e_tests/`.
- [x] 1.2 Run `npm run check` and `openspec validate --all --strict` and verify all lint, format, typecheck, test, build, and OpenSpec checks pass.
