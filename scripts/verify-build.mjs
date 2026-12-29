import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const imageAssets = [
  "assets/images/hero-waves.jpg",
  "assets/images/service-portfolio.jpg",
  "assets/images/service-business.jpg",
  "assets/images/service-academy.jpg",
  "assets/images/service-ecommerce.jpg",
  "assets/images/service-dashboard.jpg",
  "assets/images/service-custom.jpg",
  "assets/images/about-studio.jpg",
];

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
  ...imageAssets,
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

// Assemble clean static output directory for Vercel hosting (never expose backend/server files)
const publicDir = path.join(rootDir, "public");
fs.rmSync(publicDir, { recursive: true, force: true });
fs.mkdirSync(path.join(publicDir, "admin"), { recursive: true });
fs.mkdirSync(path.join(publicDir, "assets", "images"), { recursive: true });

const staticFiles = [
  "index.html",
  "styles.css",
  "main.js",
  "admin/index.html",
  "admin/admin.css",
  "admin/admin.js",
  ...imageAssets,
];

for (const rel of staticFiles) {
  fs.copyFileSync(path.join(rootDir, rel), path.join(publicDir, rel));
}

console.log(
  `WHALEREX build verification passed (${requiredFiles.length} files checked, ${staticFiles.length} static assets staged in public/).`
);
