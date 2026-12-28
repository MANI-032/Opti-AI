import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const apiDir = path.join(root, "src", "app", "api");
const stashDir = path.join(root, ".api-stash");

let stashed = false;
try {
  if (fs.existsSync(apiDir)) {
    fs.rmSync(stashDir, { recursive: true, force: true });
    fs.renameSync(apiDir, stashDir);
    stashed = true;
  }

  const typesDir = path.join(root, ".next", "types");
  if (fs.existsSync(typesDir)) {
    fs.rmSync(typesDir, { recursive: true, force: true });
  }

  execSync("npx next build", {
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_EXPORT: "true",
    },
  });
} finally {
  if (stashed && fs.existsSync(stashDir)) {
    fs.renameSync(stashDir, apiDir);
  }
}
