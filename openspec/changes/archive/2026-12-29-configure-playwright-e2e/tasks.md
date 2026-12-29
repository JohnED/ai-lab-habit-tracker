# Tasks

## 1. Playwright Configuration

- [x] 1.1 Update `playwright.config.ts` to keep `testDir: './e2e_tests'`, set `fullyParallel: true` and `retries: 0`, configure `use` (`baseURL: 'http://localhost:5173'`, `screenshot: 'only-on-failure'`, `trace: 'on-first-retry'`), target only `chromium` (`Desktop Chrome`) and `mobile-chrome` (`Pixel 5`), and enable `webServer` (`command: 'npm run dev'`, `url: 'http://localhost:5173'`, `reuseExistingServer: !process.env.CI`). Verify with `npx playwright test --list` that tests under `./e2e_tests` are listed only for `chromium` and `mobile-chrome`.
- [x] 1.2 Run `npm run check` and `openspec validate --all --strict` and verify all lint, format, typecheck, test, build, and OpenSpec checks pass.
