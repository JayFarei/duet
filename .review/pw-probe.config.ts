// Review-only: same as the PR's playwright.config.ts but on :3190, because :3100 is held by another agent's process.
import base from "../playwright.config";
import { defineConfig } from "@playwright/test";
export default defineConfig({ ...base, testDir: "./probe", outputDir: "./pw-results",
  snapshotPathTemplate: "../e2e/baselines/{projectName}/{testFilePath}/{arg}{ext}",
  use: { ...base.use, baseURL: "http://localhost:3190" },
  webServer: { command: "pnpm --filter duet-ui build && cd apps/site && npx next dev -p 3190", cwd: "..", url: "http://localhost:3190/lab", reuseExistingServer: false, timeout: 180000 } });
