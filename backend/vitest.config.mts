import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Run only the TypeScript sources. A previous `npm run build` leaves compiled
    // copies of the tests under dist/, which cannot be loaded by vitest.
    include: ["src/**/*.test.ts"],
    exclude: ["dist/**", "node_modules/**"],
    setupFiles: ["./src/test/setupEnv.ts"],
  },
});
