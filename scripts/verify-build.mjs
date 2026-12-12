import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const requiredFiles = [
  "index.html",
  "styles.css",
  "main.js",
  "server.mjs",
  "vercel.json",
  "package.json",
  "api/index.js",
  "admin/index.html",
  "admin/admin.css",
  "admin/admin.js",
  "supabase/schema.sql",
];

for (const rel of requiredFiles) {
  const full = path.join(rootDir, rel);
  if (!fs.existsSync(full)) {
    console.error(`Missing required production file: ${rel}`);
    process.exit(1);
  }
}

const publicHtml = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
if (publicHtml.includes("/admin")) {
  console.error("Security check failed: public index.html must not expose /admin links.");
  process.exit(1);
}

console.log(`WHALEREX build verification passed (${requiredFiles.length} files checked).`);
