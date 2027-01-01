import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": at("./src"),
      // The tests run against an in-memory Firebase and a silent toast, not the real services.
      "firebase/app": at("./tests/helpers/fake-firebase.ts"),
      "firebase/auth": at("./tests/helpers/fake-firebase.ts"),
      "firebase/firestore": at("./tests/helpers/fake-firebase.ts"),
      sonner: at("./tests/helpers/fake-sonner.ts"),
    },
  },
  define: {
    __FIREBASE_CONFIG__: JSON.stringify(JSON.stringify({ apiKey: "test", projectId: "test", appId: "test" })),
    __DEV__: "false",
  },
  test: {
    environment: "node",
    setupFiles: ["./tests/helpers/setup.ts"],
    include: ["tests/**/*.test.ts"],
    testTimeout: 15_000,
  },
});
