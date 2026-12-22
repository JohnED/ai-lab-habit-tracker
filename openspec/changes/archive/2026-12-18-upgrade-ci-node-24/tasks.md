# Tasks

## 1. CI & Repository Node.js 24 Alignment

- [x] 1.1 Update `.github/workflows/ci.yml` to set `node-version: 24` and verify the workflow YAML syntax is valid.
- [x] 1.2 Add `"engines": { "node": ">=24" }` to `package.json` and create `.nvmrc` containing `24`; verify `node -v` satisfies the range.

## 2. Verification

- [x] 2.1 Run `openspec validate "upgrade-ci-node-24" --strict` and confirm the change validates with zero errors or warnings.
- [x] 2.2 Run `npm run check` (`lint`, `format:check`, `typecheck`, `test`, `build`) on Node.js 24 and confirm all checks pass cleanly.
