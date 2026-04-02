/**
 * Copies ../shared into bundled-shared/ (with dist built) so Firebase uploads
 * a self-contained package — Cloud Build has no ../shared path.
 */
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const functionsDir = path.join(__dirname, "..");
const repoRoot = path.join(functionsDir, "..");
const sharedSrc = path.join(repoRoot, "shared");
const sharedDest = path.join(functionsDir, "bundled-shared");

if (!fs.existsSync(path.join(sharedSrc, "package.json"))) {
  console.error("sync-deploy-shared: ../shared not found from functions/");
  process.exit(1);
}

execSync("npm run build", { cwd: sharedSrc, stdio: "inherit" });

fs.rmSync(sharedDest, { recursive: true, force: true });
fs.cpSync(sharedSrc, sharedDest, {
  recursive: true,
  filter: (srcPath) => {
    const base = path.basename(srcPath);
    if (base === "node_modules") return false;
    return true;
  },
});

console.log("sync-deploy-shared: updated bundled-shared/");
