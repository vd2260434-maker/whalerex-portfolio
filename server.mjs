import { execFile } from "node:child_process";
import crypto from "node:crypto";
import dns from "node:dns/promises";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { WHALEREX_SCHEMA_SQL } from "./supabase/schema-sql.mjs";

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Resolve dependencies from standalone whalerex-homepage/node_modules (Vercel / standalone),
// falling back to ../server/package.json during local workspace development.
const localNodeModules = path.join(__dirname, "node_modules", "express");
const requireBase = fs.existsSync(localNodeModules)
  ? path.join(__dirname, "package.json")
  : path.resolve(__dirname, "../server/package.json");
const require = createRequire(requireBase);
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const { createClient } = require("@supabase/supabase-js");

dotenv.config({ path: path.join(__dirname, ".env") });

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || "127.0.0.1";
const IS_VERCEL = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
const IS_PRODUCTION = IS_VERCEL || process.env.NODE_ENV === "production";

// Admin authentication configuration (server-side only; never expose in frontend)
const ADMIN_USERNAME = (process.env.ADMIN_USERNAME || "").trim();
const ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || "").trim();
const ADMIN_PASSWORD_HASH = (process.env.ADMIN_PASSWORD_HASH || "").trim();
const ADMIN_SESSION_SECRET = (process.env.ADMIN_SESSION_SECRET || process.env.JWT_SECRET || "").trim();
const AUTH_CREDENTIALS_SET = Boolean(ADMIN_USERNAME && (ADMIN_PASSWORD_HASH || ADMIN_PASSWORD));
const AUTH_REQUIRED = IS_PRODUCTION || AUTH_CREDENTIALS_SET;
const ADMIN_ACCESS_MODE = AUTH_REQUIRED ? "protected" : "temporary_dev_open";
const SESSION_COOKIE_NAME = "whalerex_admin_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const LOGIN_RATE_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_RATE_MAX_ATTEMPTS = 12;
const loginAttemptsByIp = new Map();

const SUPABASE_URL = (
  process.env.WHALEREX_SUPABASE_SUPABASE_URL ||
  process.env.NEXT_PUBLIC_WHALEREX_SUPABASE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  ""
).trim();
const SUPABASE_SERVICE_ROLE_KEY = (
  process.env.WHALEREX_SUPABASE_SUPABASE_SERVICE_ROLE_KEY ||
  process.env.WHALEREX_SUPABASE_SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  ""
).trim();
const SUPABASE_STORAGE_BUCKET = (process.env.SUPABASE_STORAGE_BUCKET || "project-images").trim();
const SUPABASE_ENQUIRY_BUCKET = (process.env.SUPABASE_ENQUIRY_BUCKET || "enquiry-attachments").trim();
const SUPABASE_POSTGRES_URL = (
  process.env.WHALEREX_SUPABASE_POSTGRES_URL_NON_POOLING ||
  process.env.WHALEREX_SUPABASE_POSTGRES_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL ||
  ""
).trim();
const SUPABASE_ENV_READY = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);

// Email notification configuration (server-side only; never exposed to browser)
const ADMIN_NOTIFICATION_EMAIL = (process.env.ADMIN_NOTIFICATION_EMAIL || "whalerex350@gmail.com").trim();
const RESEND_API_KEY = (process.env.RESEND_API_KEY || "").trim();
const RESEND_FROM_EMAIL = (process.env.RESEND_FROM_EMAIL || "WHALEREX Portfolio <onboarding@resend.dev>").trim();
const BREVO_API_KEY = (process.env.BREVO_API_KEY || "").trim();
const BREVO_SENDER_EMAIL = (process.env.BREVO_SENDER_EMAIL || ADMIN_NOTIFICATION_EMAIL).trim();
const ENQUIRY_EMAIL_WEBHOOK_URL = (process.env.ENQUIRY_EMAIL_WEBHOOK_URL || "").trim();
const ENQUIRY_WEBHOOK_SECRET = (process.env.ENQUIRY_WEBHOOK_SECRET || "").trim();

const DATA_DIR = path.join(__dirname, "data");
const UPLOADS_DIR = path.join(__dirname, "uploads");
const ENQUIRY_UPLOADS_DIR = path.join(UPLOADS_DIR, "enquiries");

if (!IS_VERCEL) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(ENQUIRY_UPLOADS_DIR, { recursive: true });
}

let sqliteDb = null;
let supabase = null;
let supabaseInitError = null;

function isPublishableOrAnonSupabaseKey(key) {
  const val = String(key || "").trim();
  if (!val) return false;
  if (val.startsWith("sb_publishable_")) return true;
  if (val.split(".").length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(val.split(".")[1], "base64url").toString("utf8"));
      if (payload && payload.role === "anon") return true;
    } catch {
      // Ignore non-JWT secret format
    }
  }
  return false;
}

if (SUPABASE_ENV_READY) {
  try {
    const parsedSupa = new URL(SUPABASE_URL);
    if (parsedSupa.protocol !== "https:" && parsedSupa.protocol !== "http:") {
      throw new Error("SUPABASE_URL must start with https://");
    }
    if (isPublishableOrAnonSupabaseKey(SUPABASE_SERVICE_ROLE_KEY)) {
      throw new Error(
        "A publishable/anon key was supplied. Server-side admin operations require a Supabase Secret / service_role key."
      );
    }
    supabase = createClient(parsedSupa.toString(), SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } catch (err) {
    supabaseInitError = err.message || "Invalid Supabase configuration.";
    console.error("Supabase initialization error:", supabaseInitError);
  }
}

const USE_SUPABASE = Boolean(supabase);

let schemaBootstrapPromise = null;
let schemaBootstrapChecked = false;

async function ensureSupabaseSchemaReady() {
  if (!USE_SUPABASE) return { ready: false, error: supabaseInitError || "Supabase is not configured." };
  if (schemaBootstrapChecked) return { ready: true, error: null };

  if (!schemaBootstrapPromise) {
    schemaBootstrapPromise = (async () => {
      const { error: checkErr } = await supabase.from("projects").select("id").limit(1);
      const { error: enqErr } = await supabase.from("enquiries").select("id").limit(1);
      if (!checkErr && !enqErr) {
        schemaBootstrapChecked = true;
        return { ready: true, error: null };
      }

      const missingSchema =
        (checkErr && (checkErr.code === "PGRST205" || /schema cache|does not exist/i.test(checkErr.message || ""))) ||
        (enqErr && (enqErr.code === "PGRST205" || /schema cache|does not exist/i.test(enqErr.message || "")));

      if (missingSchema && SUPABASE_POSTGRES_URL) {
        const postgresMod = require("postgres");
        const sql = postgresMod(SUPABASE_POSTGRES_URL, {
          ssl: "require",
          max: 1,
          connect_timeout: 15,
          idle_timeout: 5,
        });
        try {
          await sql.unsafe(WHALEREX_SCHEMA_SQL);
          // Also ensure public storage read policies exist (ignore if already owned by supabase_admin)
          try {
            await sql.unsafe(`
              drop policy if exists "Public can read project images" on storage.objects;
              create policy "Public can read project images" on storage.objects for select to public using (bucket_id = 'project-images');
              drop policy if exists "Public can read enquiry attachments" on storage.objects;
              create policy "Public can read enquiry attachments" on storage.objects for select to public using (bucket_id = 'enquiry-attachments');
            `);
          } catch {
            // Public bucket flag is already set to true above
          }
        } finally {
          await sql.end({ timeout: 5 }).catch(() => {});
        }

        // Wait briefly for PostgREST schema cache reload and verify real query
        for (let i = 0; i < 6; i += 1) {
          const retryProj = await supabase.from("projects").select("id").limit(1);
          const retryEnq = await supabase.from("enquiries").select("id").limit(1);
          if (!retryProj.error && !retryEnq.error) {
            schemaBootstrapChecked = true;
            return { ready: true, error: null };
          }
          await new Promise((r) => setTimeout(r, 400));
        }
      }

      const finalCheck = await supabase.from("projects").select("id").limit(1);
      if (finalCheck.error) {
        return { ready: false, error: finalCheck.error.message || "Projects table is not initialized." };
      }
      schemaBootstrapChecked = true;
      return { ready: true, error: null };
    })().finally(() => {
      schemaBootstrapPromise = null;
    });
  }

  return schemaBootstrapPromise;
}

if (!USE_SUPABASE && !IS_VERCEL) {
  const Database = require("better-sqlite3");
  sqliteDb = new Database(path.join(DATA_DIR, "whalerex.sqlite"));
  sqliteDb.pragma("journal_mode = WAL");
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      short_description TEXT NOT NULL,
      full_description TEXT NOT NULL,
      category TEXT NOT NULL,
      thumbnail_url TEXT,
      gallery_images TEXT NOT NULL DEFAULT '[]',
      live_url TEXT,
      github_url TEXT,
      technologies TEXT NOT NULL DEFAULT '[]',
      completion_date TEXT,
      is_featured INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_projects_status_order
      ON projects (status, is_featured DESC, display_order ASC, created_at DESC);

    CREATE TABLE IF NOT EXISTS enquiries (
      id TEXT PRIMARY KEY,
      client_name TEXT NOT NULL,
      email TEXT NOT NULL,
      mobile_number TEXT,
      project_type TEXT NOT NULL,
      project_description TEXT NOT NULL,
      attachment_url TEXT,
      attachment_name TEXT,
      attachment_mime TEXT,
      attachment_size INTEGER,
      status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'in_progress', 'completed')),
      email_notification_status TEXT NOT NULL DEFAULT 'pending',
      email_notification_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_enquiries_status_created
      ON enquiries (status, created_at DESC);
  `);

  // Non-destructive migration for existing enquiries tables lacking mobile_number
  const enquiryCols = sqliteDb.prepare(`PRAGMA table_info(enquiries)`).all();
  if (!enquiryCols.some((c) => c.name === "mobile_number")) {
    sqliteDb.exec(`ALTER TABLE enquiries ADD COLUMN mobile_number TEXT;`);
  }

  // Non-destructive migration if existing table had thumbnail_url NOT NULL
  const columns = sqliteDb.prepare(`PRAGMA table_info(projects)`).all();
  const thumbCol = columns.find((c) => c.name === "thumbnail_url");
  if (thumbCol && thumbCol.notnull === 1) {
    sqliteDb.exec(`
      BEGIN TRANSACTION;
      CREATE TABLE projects_migrated (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        short_description TEXT NOT NULL,
        full_description TEXT NOT NULL,
        category TEXT NOT NULL,
        thumbnail_url TEXT,
        gallery_images TEXT NOT NULL DEFAULT '[]',
        live_url TEXT,
        github_url TEXT,
        technologies TEXT NOT NULL DEFAULT '[]',
        completion_date TEXT,
        is_featured INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
        display_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO projects_migrated SELECT * FROM projects;
      DROP TABLE projects;
      ALTER TABLE projects_migrated RENAME TO projects;
      CREATE INDEX IF NOT EXISTS idx_projects_status_order
        ON projects (status, is_featured DESC, display_order ASC, created_at DESC);
      COMMIT;
    `);
  }
}

/* ==========================================================================
   IMAGE STORAGE & SSRF-SAFE PUBLIC URL / SCREENSHOT ENGINE
   ========================================================================== */

const ALLOWED_MIME_EXT = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
  "image/svg+xml": ".svg",
};

async function uploadToSupabaseBucket(bucketName, fileName, buffer, contentType, { createIfMissing = false, isPublic = true } = {}) {
  let { error: uploadError } = await supabase.storage
    .from(bucketName)
    .upload(fileName, buffer, { contentType, upsert: false });

  if (uploadError && createIfMissing && /not found|does not exist/i.test(uploadError.message || "")) {
    const { error: bucketErr } = await supabase.storage.createBucket(bucketName, {
      public: isPublic,
      fileSizeLimit: 8 * 1024 * 1024,
    });
    if (!bucketErr || /already exists/i.test(bucketErr.message || "")) {
      const retry = await supabase.storage
        .from(bucketName)
        .upload(fileName, buffer, { contentType, upsert: false });
      uploadError = retry.error;
    }
  }

  if (uploadError) {
    throw new Error(`Supabase Storage upload failed (${bucketName}): ${uploadError.message}`);
  }
}

async function saveImageBuffer(buffer, rawName, contentType, ext) {
  const baseSafe =
    path
      .basename(rawName || "project-image", path.extname(rawName || ""))
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "project-image";

  const fileName = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${baseSafe}${ext}`;

  if (USE_SUPABASE) {
    const resolvedType = contentType.startsWith("image/") ? contentType : `image/${ext.replace(".", "")}`;
    await uploadToSupabaseBucket(SUPABASE_STORAGE_BUCKET, fileName, buffer, resolvedType, {
      createIfMissing: true,
      isPublic: true,
    });

    const { data: publicUrlData } = supabase.storage
      .from(SUPABASE_STORAGE_BUCKET)
      .getPublicUrl(fileName);

    return {
      url: publicUrlData.publicUrl,
      filename: fileName,
      size: buffer.length,
      storageMode: "supabase",
    };
  }

  if (IS_VERCEL) {
    const err = new Error(
      "Permanent cloud image storage is not configured on Vercel. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables."
    );
    err.statusCode = 503;
    throw err;
  }

  const targetPath = path.join(UPLOADS_DIR, fileName);
  fs.writeFileSync(targetPath, buffer);

  return {
    url: `/uploads/${fileName}`,
    filename: fileName,
    size: buffer.length,
    storageMode: "sqlite",
  };
}

function isPrivateOrReservedIp(ip) {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    if (parts[0] === 0 || parts[0] === 10 || parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  const lower = ip.toLowerCase();
  if (
    lower === "::" ||
    lower === "::1" ||
    lower.startsWith("fe80:") ||
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    lower.startsWith("::ffff:127.") ||
    lower.startsWith("::ffff:10.") ||
    lower.startsWith("::ffff:192.168.") ||
    lower.startsWith("::ffff:169.254.")
  ) {
    return true;
  }
  return false;
}

async function validatePublicWebsiteUrl(rawUrl) {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) {
    throw new Error("Please enter a Live Website URL.");
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Live Website URL is not a valid URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only HTTP and HTTPS website URLs are allowed.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Website URL must not contain embedded credentials.");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new Error("Local or internal network addresses cannot be screenshotted.");
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error("Private IP addresses are not allowed.");
    }
  } else {
    let resolved;
    try {
      resolved = await dns.lookup(hostname, { all: true });
    } catch {
      throw new Error(`Could not resolve domain "${hostname}". Please verify the Live Website URL.`);
    }
    if (!resolved.length || resolved.some((entry) => isPrivateOrReservedIp(entry.address))) {
      throw new Error("Website URL resolved to a non-public IP address.");
    }
  }

  return parsed.toString();
}

function findHeadlessBrowserBinary() {
  const candidates = [
    process.env.SCREENSHOT_BROWSER_PATH,
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe")
      : null,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);

  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

async function runBrowserScreenshotOnce(browserBin, targetUrl) {
  const tempProfileDir = fs.mkdtempSync(path.join(os.tmpdir(), "whalerex-shot-prof-"));
  const tempPngPath = path.join(
    os.tmpdir(),
    `whalerex-shot-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.png`
  );

  try {
    await execFileAsync(
      browserBin,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--hide-scrollbars",
        "--disable-extensions",
        "--disable-background-networking",
        "--mute-audio",
        `--user-data-dir=${tempProfileDir}`,
        "--window-size=900,1200",
        "--force-device-scale-factor=1",
        "--virtual-time-budget=8000",
        `--screenshot=${tempPngPath}`,
        targetUrl,
      ],
      { timeout: 28000, maxBuffer: 1024 * 1024 }
    );

    if (!fs.existsSync(tempPngPath)) {
      throw new Error("Browser exited without producing a screenshot image.");
    }

    const buffer = fs.readFileSync(tempPngPath);
    if (buffer.length < 1024) {
      throw new Error("Captured screenshot was empty.");
    }
    return buffer;
  } finally {
    try {
      if (fs.existsSync(tempPngPath)) fs.unlinkSync(tempPngPath);
    } catch {
      // Ignore cleanup error
    }
    try {
      fs.rmSync(tempProfileDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup error
    }
  }
}

function detectImageFormatFromBuffer(buffer, minBytes = 1024) {
  if (!Buffer.isBuffer(buffer) || buffer.length < minBytes || buffer.length > 8 * 1024 * 1024) {
    return null;
  }
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { mime: "image/png", ext: ".png" };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: ".jpg" };
  }
  if (buffer.slice(0, 4).toString("ascii") === "RIFF" && buffer.slice(8, 12).toString("ascii") === "WEBP") {
    return { mime: "image/webp", ext: ".webp" };
  }
  if (buffer.slice(0, 3).toString("ascii") === "GIF") {
    return { mime: "image/gif", ext: ".gif" };
  }
  return null;
}

function isSupportedImageBuffer(buffer) {
  return Boolean(detectImageFormatFromBuffer(buffer, 1024));
}

function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .trim();
}

function parseTagAttributes(tagText) {
  const attrs = {};
  const attrRegex = /([a-zA-Z0-9:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match;
  while ((match = attrRegex.exec(tagText)) !== null) {
    const key = match[1].toLowerCase();
    const val = decodeHtmlEntities(match[2] ?? match[3] ?? match[4] ?? "");
    attrs[key] = val;
  }
  return attrs;
}

async function fetchWithSafeRedirects(rawUrl, options = {}, maxHops = 3) {
  let currentUrl = await validatePublicWebsiteUrl(rawUrl);
  for (let hop = 0; hop <= maxHops; hop += 1) {
    const res = await fetch(currentUrl, {
      ...options,
      redirect: "manual",
    });
    if (res.status >= 300 && res.status < 400) {
      const nextLoc = res.headers.get("location");
      if (!nextLoc) {
        return { res, finalUrl: currentUrl };
      }
      currentUrl = await validatePublicWebsiteUrl(new URL(nextLoc, currentUrl).toString());
      continue;
    }
    return { res, finalUrl: currentUrl };
  }
  throw new Error("Too many redirects while fetching URL.");
}

async function extractWebsiteMetadata(safeUrl) {
  let pageTitle = null;
  let pageDescription = null;
  let metadataBuffer = null;
  let metadataFormat = null;

  try {
    const { res, finalUrl } = await fetchWithSafeRedirects(
      safeUrl,
      {
        method: "GET",
        headers: {
          "User-Agent": "WHALEREX-Portfolio-Preview/1.0 (+https://whalerex-portfolio.vercel.app)",
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
        },
        signal: AbortSignal.timeout(8000),
      },
      3
    );

    if (!res || !res.ok) {
      return { pageTitle, pageDescription, metadataBuffer, metadataFormat };
    }
    const contentType = String(res.headers.get("content-type") || "").toLowerCase();
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return { pageTitle, pageDescription, metadataBuffer, metadataFormat };
    }

    const html = (await res.text()).slice(0, 262144);
    const metaValues = {};
    const linkImages = [];

    const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
    for (const tag of metaTags) {
      const attrs = parseTagAttributes(tag);
      const key = (attrs.property || attrs.name || "").toLowerCase();
      if (key && attrs.content) {
        if (!metaValues[key]) metaValues[key] = [];
        metaValues[key].push(attrs.content);
      }
    }

    const linkTags = html.match(/<link\b[^>]*>/gi) || [];
    for (const tag of linkTags) {
      const attrs = parseTagAttributes(tag);
      const rel = (attrs.rel || "").toLowerCase().split(/\s+/);
      if (attrs.href && rel.includes("image_src")) {
        linkImages.push(attrs.href);
      }
    }

    const titleMatch = html.match(/<title[^>]*>([^<]{1,160})<\/title>/i);
    const rawTitle =
      metaValues["og:title"]?.[0] ||
      metaValues["twitter:title"]?.[0] ||
      (titleMatch ? decodeHtmlEntities(titleMatch[1]) : null);
    pageTitle = rawTitle ? rawTitle.replace(/\s+/g, " ").trim().slice(0, 120) : null;

    const rawDesc =
      metaValues["og:description"]?.[0] ||
      metaValues["twitter:description"]?.[0] ||
      metaValues.description?.[0] ||
      null;
    pageDescription = rawDesc ? rawDesc.replace(/\s+/g, " ").trim().slice(0, 260) : null;

    const candidateRawUrls = [
      ...(metaValues["og:image:secure_url"] || []),
      ...(metaValues["og:image:url"] || []),
      ...(metaValues["og:image"] || []),
      ...(metaValues["twitter:image:src"] || []),
      ...(metaValues["twitter:image"] || []),
      ...linkImages,
    ];

    const triedUrls = new Set();
    for (const rawCandidate of candidateRawUrls) {
      if (!rawCandidate || rawCandidate.startsWith("data:")) continue;
      let resolvedUrl;
      try {
        resolvedUrl = new URL(rawCandidate, finalUrl).toString();
      } catch {
        continue;
      }
      if (triedUrls.has(resolvedUrl) || triedUrls.size >= 3) continue;
      triedUrls.add(resolvedUrl);

      // Skip tiny favicons/SVGs so real preview images win
      if (/\.(ico|svg)(\?|#|$)/i.test(resolvedUrl)) continue;

      try {
        const { res: imgRes } = await fetchWithSafeRedirects(
          resolvedUrl,
          {
            method: "GET",
            headers: {
              "User-Agent": "WHALEREX-Portfolio-Preview/1.0",
              Accept: "image/png,image/jpeg,image/webp,image/gif,*/*;q=0.5",
            },
            signal: AbortSignal.timeout(10000),
          },
          2
        );
        if (!imgRes.ok) continue;
        const imgType = String(imgRes.headers.get("content-type") || "").toLowerCase();
        if (!imgType.startsWith("image/") || imgType.includes("svg")) continue;
        const contentLen = Number(imgRes.headers.get("content-length") || 0);
        if (contentLen > 8 * 1024 * 1024) continue;

        const arrayBuf = await imgRes.arrayBuffer();
        const buf = Buffer.from(arrayBuf);
        const fmt = detectImageFormatFromBuffer(buf, 2048);
        if (fmt) {
          metadataBuffer = buf;
          metadataFormat = fmt;
          break;
        }
      } catch {
        // Try next candidate or fall back to browser screenshot
      }
    }
  } catch {
    // Ignore HTML metadata parse failures cleanly and fall back to browser screenshot
  }

  return { pageTitle, pageDescription, metadataBuffer, metadataFormat };
}

async function captureViaCloudChromium(safeUrl) {
  const endpoint = new URL("https://api.microlink.io/");
  endpoint.searchParams.set("url", safeUrl);
  endpoint.searchParams.set("screenshot", "true");
  endpoint.searchParams.set("viewport.width", "900");
  endpoint.searchParams.set("viewport.height", "1200");
  endpoint.searchParams.set("viewport.deviceScaleFactor", "1");
  endpoint.searchParams.set("waitUntil", "networkidle2");

  const metaRes = await fetch(endpoint.toString(), {
    redirect: "error",
    headers: { Accept: "application/json", "User-Agent": "WHALEREX-Portfolio-Preview/1.0" },
    signal: AbortSignal.timeout(22000),
  });
  if (!metaRes.ok) {
    throw new Error(`Cloud screenshot service returned HTTP ${metaRes.status}.`);
  }

  const meta = await metaRes.json();
  const shotUrl = meta?.data?.screenshot?.url;
  if (!shotUrl) {
    throw new Error("Could not capture website preview screenshot for this URL.");
  }

  const validatedShotUrl = await validatePublicWebsiteUrl(shotUrl);
  const imgRes = await fetch(validatedShotUrl, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!imgRes.ok) {
    throw new Error(`Failed to download generated screenshot (HTTP ${imgRes.status}).`);
  }
  const imgType = String(imgRes.headers.get("content-type") || "").toLowerCase();
  if (!imgType.startsWith("image/")) {
    throw new Error("Screenshot service returned a non-image content type.");
  }

  const arrayBuf = await imgRes.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);
  if (!isSupportedImageBuffer(buffer)) {
    throw new Error("Screenshot service did not return a valid image.");
  }

  const pageTitle = typeof meta?.data?.title === "string" ? meta.data.title.trim().slice(0, 120) : null;
  const pageDescription =
    typeof meta?.data?.description === "string" ? meta.data.description.trim().slice(0, 260) : null;
  return { buffer, pageTitle, pageDescription };
}

async function captureHomepageScreenshot(rawUrl, slugHint = "website") {
  const safeUrl = await validatePublicWebsiteUrl(rawUrl);

  // 1. Metadata-first: extract Open Graph (og:image) / Twitter card preview image + site metadata
  const metadata = await extractWebsiteMetadata(safeUrl);
  let buffer = metadata.metadataBuffer;
  let imageFormat = metadata.metadataFormat;
  let pageTitle = metadata.pageTitle;
  let pageDescription = metadata.pageDescription;
  let source = buffer ? "metadata" : "screenshot";

  // 2. Fallback: capture a portrait (3:4) browser screenshot when metadata image is unavailable
  if (!buffer) {
    const browserBin = findHeadlessBrowserBinary();
    let lastError = null;

    if (browserBin) {
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        try {
          buffer = await runBrowserScreenshotOnce(browserBin, safeUrl);
          break;
        } catch (err) {
          lastError = err;
        }
      }
    } else if (process.env.SCREENSHOT_API_URL) {
      const endpoint = new URL(await validatePublicWebsiteUrl(process.env.SCREENSHOT_API_URL));
      endpoint.searchParams.set("url", safeUrl);
      endpoint.searchParams.set("width", "900");
      endpoint.searchParams.set("height", "1200");
      const res = await fetch(endpoint.toString(), {
        redirect: "error",
        signal: AbortSignal.timeout(22000),
      });
      if (!res.ok) {
        throw new Error(`Screenshot service returned HTTP ${res.status}.`);
      }
      const resType = String(res.headers.get("content-type") || "").toLowerCase();
      if (!resType.startsWith("image/")) {
        throw new Error("Configured screenshot service returned a non-image response.");
      }
      const arrayBuf = await res.arrayBuffer();
      buffer = Buffer.from(arrayBuf);
    } else {
      const cloud = await captureViaCloudChromium(safeUrl);
      buffer = cloud.buffer;
      if (!pageTitle) pageTitle = cloud.pageTitle;
      if (!pageDescription) pageDescription = cloud.pageDescription;
    }

    imageFormat = detectImageFormatFromBuffer(buffer, 1024);
    if (!buffer || !imageFormat) {
      throw new Error(
        lastError?.message || "Automatic website preview generation timed out or failed for this URL."
      );
    }
  }

  const resolvedSlug = normalizeSlug(slugHint !== "website" ? slugHint : pageTitle || new URL(safeUrl).hostname);
  const baseName = `${resolvedSlug || "homepage"}-${source === "metadata" ? "og" : "portrait"}${imageFormat.ext}`;
  const saved = await saveImageBuffer(buffer, baseName, imageFormat.mime, imageFormat.ext);
  return { ...saved, source, pageTitle, pageDescription };
}

/* ==========================================================================
   VALIDATION & NORMALIZATION HELPERS
   ========================================================================== */

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function normalizeSlug(input) {
  return String(input || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function sanitizeOptionalUrl(value, fieldLabel) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(`${fieldLabel} must start with http:// or https://`);
    }
    return parsed.toString();
  } catch {
    throw new Error(`${fieldLabel} must be a valid URL starting with http:// or https://`);
  }
}

function normalizeStringArray(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || "").trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function parseJsonArray(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapSqliteRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    short_description: row.short_description,
    full_description: row.full_description,
    category: row.category,
    thumbnail_url: row.thumbnail_url || null,
    gallery_images: parseJsonArray(row.gallery_images),
    live_url: row.live_url || null,
    github_url: row.github_url || null,
    technologies: parseJsonArray(row.technologies),
    completion_date: row.completion_date || null,
    is_featured: Boolean(row.is_featured),
    status: row.status === "published" ? "published" : "draft",
    display_order: Number(row.display_order || 0),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function validateProjectPayload(body, fallbackStatus = "draft") {
  const live_url = sanitizeOptionalUrl(body.live_url, "Live Website URL");
  const github_url = sanitizeOptionalUrl(body.github_url, "GitHub Repository URL");
  const urlHost = live_url ? new URL(live_url).hostname.replace(/^www\./i, "") : "";

  const title = String(body.title || "").trim() || urlHost;
  const slug = normalizeSlug(body.slug || title);
  const short_description =
    String(body.short_description || "").trim() || (urlHost ? `Live website at ${urlHost}` : "");
  const full_description =
    String(body.full_description || "").trim() ||
    (live_url ? `Live website showcase: ${live_url}` : short_description);
  const category = String(body.category || "").trim() || (live_url ? "Web Project" : "");
  const thumbnail_url = String(body.thumbnail_url || "").trim() || null;
  const status =
    body.status === "published" ? "published" : fallbackStatus === "published" ? "published" : "draft";
  const is_featured = Boolean(body.is_featured);
  const display_order = Number.isFinite(Number(body.display_order))
    ? Math.trunc(Number(body.display_order))
    : 0;
  const completion_date = String(body.completion_date || "").trim() || null;

  if (!title) throw new Error("Project Name or Live Website URL is required.");
  if (!slug || !SLUG_REGEX.test(slug)) {
    throw new Error("Project Slug must contain lowercase letters, numbers, and hyphens only.");
  }
  if (!short_description) throw new Error("Short Description is required.");
  if (!full_description) throw new Error("Full Project Description is required.");
  if (!category) throw new Error("Project Category is required.");

  if (completion_date && !/^\d{4}-\d{2}-\d{2}$/.test(completion_date)) {
    throw new Error("Completion Date must be in YYYY-MM-DD format.");
  }

  const technologies = normalizeStringArray(body.technologies);
  const gallery_images = normalizeStringArray(body.gallery_images);

  return {
    title,
    slug,
    short_description,
    full_description,
    category,
    thumbnail_url,
    gallery_images,
    live_url,
    github_url,
    technologies,
    completion_date,
    is_featured,
    status,
    display_order,
  };
}

/* ==========================================================================
   DATA ACCESS LAYER (SQLITE + SUPABASE)
   ========================================================================== */

const store = {
  async listPublished() {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from("projects")
        .select("*")
        .eq("status", "published")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []).map((row) => ({
        ...row,
        thumbnail_url: row.thumbnail_url || null,
        gallery_images: parseJsonArray(row.gallery_images),
        technologies: parseJsonArray(row.technologies),
        is_featured: Boolean(row.is_featured),
      }));
    }

    const rows = sqliteDb
      .prepare(
        `SELECT * FROM projects
         WHERE status = 'published'
         ORDER BY created_at DESC, display_order ASC`
      )
      .all();
    return rows.map(mapSqliteRow);
  },

  async getPublishedBySlug(slug) {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from("projects")
        .select("*")
        .eq("slug", slug)
        .eq("status", "published")
        .maybeSingle();
      if (error) throw error;
      return data
        ? {
            ...data,
            thumbnail_url: data.thumbnail_url || null,
            gallery_images: parseJsonArray(data.gallery_images),
            technologies: parseJsonArray(data.technologies),
            is_featured: Boolean(data.is_featured),
          }
        : null;
    }

    const row = sqliteDb
      .prepare(`SELECT * FROM projects WHERE slug = ? AND status = 'published'`)
      .get(slug);
    return mapSqliteRow(row);
  },

  async listAllAdmin() {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from("projects")
        .select("*")
        .order("display_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []).map((row) => ({
        ...row,
        thumbnail_url: row.thumbnail_url || null,
        gallery_images: parseJsonArray(row.gallery_images),
        technologies: parseJsonArray(row.technologies),
        is_featured: Boolean(row.is_featured),
      }));
    }

    const rows = sqliteDb
      .prepare(`SELECT * FROM projects ORDER BY display_order ASC, created_at DESC`)
      .all();
    return rows.map(mapSqliteRow);
  },

  async getByIdAdmin(id) {
    if (USE_SUPABASE) {
      const { data, error } = await supabase.from("projects").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data
        ? {
            ...data,
            thumbnail_url: data.thumbnail_url || null,
            gallery_images: parseJsonArray(data.gallery_images),
            technologies: parseJsonArray(data.technologies),
            is_featured: Boolean(data.is_featured),
          }
        : null;
    }

    const row = sqliteDb.prepare(`SELECT * FROM projects WHERE id = ?`).get(id);
    return mapSqliteRow(row);
  },

  async findBySlugAny(slug, excludeId = null) {
    if (USE_SUPABASE) {
      let query = supabase.from("projects").select("id, slug").eq("slug", slug);
      if (excludeId) query = query.neq("id", excludeId);
      const { data, error } = await query.maybeSingle();
      if (error) throw error;
      return data || null;
    }

    if (excludeId) {
      return (
        sqliteDb.prepare(`SELECT id, slug FROM projects WHERE slug = ? AND id != ?`).get(slug, excludeId) ||
        null
      );
    }
    return sqliteDb.prepare(`SELECT id, slug FROM projects WHERE slug = ?`).get(slug) || null;
  },

  async create(payload) {
    const now = new Date().toISOString();
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from("projects")
        .insert({
          ...payload,
          created_at: now,
          updated_at: now,
        })
        .select("*")
        .single();
      if (error) throw error;
      return {
        ...data,
        thumbnail_url: data.thumbnail_url || null,
        gallery_images: parseJsonArray(data.gallery_images),
        technologies: parseJsonArray(data.technologies),
        is_featured: Boolean(data.is_featured),
      };
    }

    const id = crypto.randomUUID();
    sqliteDb
      .prepare(
        `INSERT INTO projects (
          id, title, slug, short_description, full_description, category,
          thumbnail_url, gallery_images, live_url, github_url, technologies,
          completion_date, is_featured, status, display_order, created_at, updated_at
        ) VALUES (
          @id, @title, @slug, @short_description, @full_description, @category,
          @thumbnail_url, @gallery_images, @live_url, @github_url, @technologies,
          @completion_date, @is_featured, @status, @display_order, @created_at, @updated_at
        )`
      )
      .run({
        id,
        ...payload,
        gallery_images: JSON.stringify(payload.gallery_images),
        technologies: JSON.stringify(payload.technologies),
        is_featured: payload.is_featured ? 1 : 0,
        created_at: now,
        updated_at: now,
      });

    return this.getByIdAdmin(id);
  },

  async update(id, payload) {
    const now = new Date().toISOString();
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from("projects")
        .update({
          ...payload,
          updated_at: now,
        })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
      return {
        ...data,
        thumbnail_url: data.thumbnail_url || null,
        gallery_images: parseJsonArray(data.gallery_images),
        technologies: parseJsonArray(data.technologies),
        is_featured: Boolean(data.is_featured),
      };
    }

    sqliteDb
      .prepare(
        `UPDATE projects SET
          title = @title,
          slug = @slug,
          short_description = @short_description,
          full_description = @full_description,
          category = @category,
          thumbnail_url = @thumbnail_url,
          gallery_images = @gallery_images,
          live_url = @live_url,
          github_url = @github_url,
          technologies = @technologies,
          completion_date = @completion_date,
          is_featured = @is_featured,
          status = @status,
          display_order = @display_order,
          updated_at = @updated_at
        WHERE id = @id`
      )
      .run({
        id,
        ...payload,
        gallery_images: JSON.stringify(payload.gallery_images),
        technologies: JSON.stringify(payload.technologies),
        is_featured: payload.is_featured ? 1 : 0,
        updated_at: now,
      });

    return this.getByIdAdmin(id);
  },

  async patchFields(id, fields) {
    const now = new Date().toISOString();
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from("projects")
        .update({ ...fields, updated_at: now })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
      return {
        ...data,
        thumbnail_url: data.thumbnail_url || null,
        gallery_images: parseJsonArray(data.gallery_images),
        technologies: parseJsonArray(data.technologies),
        is_featured: Boolean(data.is_featured),
      };
    }

    const keys = Object.keys(fields);
    if (!keys.length) return this.getByIdAdmin(id);
    const sets = keys.map((k) => `${k} = @${k}`).concat("updated_at = @updated_at");
    const params = { id, updated_at: now };
    for (const k of keys) {
      params[k] = typeof fields[k] === "boolean" ? (fields[k] ? 1 : 0) : fields[k];
    }
    sqliteDb.prepare(`UPDATE projects SET ${sets.join(", ")} WHERE id = @id`).run(params);
    return this.getByIdAdmin(id);
  },

  async reorder(orderedIds) {
    const now = new Date().toISOString();
    if (USE_SUPABASE) {
      for (let i = 0; i < orderedIds.length; i += 1) {
        const { error } = await supabase
          .from("projects")
          .update({ display_order: i + 1, updated_at: now })
          .eq("id", orderedIds[i]);
        if (error) throw error;
      }
      return;
    }

    const updateStmt = sqliteDb.prepare(
      `UPDATE projects SET display_order = ?, updated_at = ? WHERE id = ?`
    );
    const tx = sqliteDb.transaction((ids) => {
      ids.forEach((id, idx) => updateStmt.run(idx + 1, now, id));
    });
    tx(orderedIds);
  },

  async remove(id) {
    if (USE_SUPABASE) {
      const { error } = await supabase.from("projects").delete().eq("id", id);
      if (error) throw error;
      return;
    }

    sqliteDb.prepare(`DELETE FROM projects WHERE id = ?`).run(id);
  },
};

/* ==========================================================================
   ENQUIRY ATTACHMENT STORAGE, VALIDATION, STORE & EMAIL NOTIFICATION
   ========================================================================== */

const ENQUIRY_ALLOWED_MIME_EXT = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
  "application/pdf": ".pdf",
};

const ENQUIRY_STATUSES = ["new", "contacted", "in_progress", "completed"];

function getConfiguredEmailProvider() {
  if (RESEND_API_KEY) return "resend";
  if (BREVO_API_KEY) return "brevo";
  if (ENQUIRY_EMAIL_WEBHOOK_URL) return "webhook";
  return "not_configured";
}

function escapeEmailHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function saveEnquiryAttachmentBuffer(buffer, rawName, contentType, ext) {
  const baseSafe =
    path
      .basename(rawName || "attachment", path.extname(rawName || ""))
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "attachment";

  const fileName = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${baseSafe}${ext}`;

  if (USE_SUPABASE) {
    const resolvedType = contentType || (ext === ".pdf" ? "application/pdf" : `image/${ext.replace(".", "")}`);
    const { error: uploadError } = await supabase.storage
      .from(SUPABASE_ENQUIRY_BUCKET)
      .upload(fileName, buffer, { contentType: resolvedType, upsert: false });

    if (uploadError) throw uploadError;

    const { data: publicUrlData } = supabase.storage
      .from(SUPABASE_ENQUIRY_BUCKET)
      .getPublicUrl(fileName);

    return {
      url: publicUrlData.publicUrl,
      filename: fileName,
      originalName: String(rawName || fileName).slice(0, 120),
      mime: resolvedType,
      size: buffer.length,
      storageMode: "supabase",
    };
  }

  if (IS_VERCEL) {
    const err = new Error(
      "Enquiry attachment storage is not configured on Vercel. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables."
    );
    err.statusCode = 503;
    throw err;
  }

  const targetPath = path.join(ENQUIRY_UPLOADS_DIR, fileName);
  fs.writeFileSync(targetPath, buffer);

  return {
    url: `/uploads/enquiries/${fileName}`,
    filename: fileName,
    originalName: String(rawName || fileName).slice(0, 120),
    mime: contentType || (ext === ".pdf" ? "application/pdf" : `image/${ext.replace(".", "")}`),
    size: buffer.length,
    storageMode: "sqlite",
  };
}

function validateEnquiryPayload(body) {
  const client_name = String(body.client_name || body.name || "").trim();
  const email = String(body.email || "").trim();
  const mobile_number = String(body.mobile_number || body.mobileNumber || "").trim();
  const project_type = String(body.project_type || body.projectType || "").trim();
  const project_description = String(body.project_description || body.description || "").trim();

  if (!client_name || client_name.length < 2) {
    throw new Error("Full Name is required (at least 2 characters).");
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Please enter a valid email address.");
  }

  const mobileDigits = mobile_number.replace(/\D/g, "");
  if (
    !mobile_number ||
    !/^\+?[\d\s().-]+$/.test(mobile_number) ||
    mobile_number.indexOf("+", 1) !== -1 ||
    mobileDigits.length < 7 ||
    mobileDigits.length > 15
  ) {
    throw new Error("Please enter a valid mobile number (7–15 digits, optional + country code).");
  }

  if (!project_type) {
    throw new Error("Please select a Project Type.");
  }
  if (!project_description || project_description.length < 5) {
    throw new Error("Please provide a Project Description.");
  }

  let attachment_url = String(body.attachment_url || "").trim() || null;
  const attachment_name = String(body.attachment_name || "").trim().slice(0, 160) || null;
  const attachment_mime = String(body.attachment_mime || "").trim().slice(0, 80) || null;
  const attachment_size = Number.isFinite(Number(body.attachment_size))
    ? Math.max(0, Math.trunc(Number(body.attachment_size)))
    : null;

  if (attachment_url) {
    const isLocalAttachment = attachment_url.startsWith("/uploads/enquiries/");
    let isValidRemote = false;
    if (!isLocalAttachment) {
      try {
        const parsed = new URL(attachment_url);
        isValidRemote = parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        isValidRemote = false;
      }
    }
    if (!isLocalAttachment && !isValidRemote) {
      throw new Error("Invalid attachment URL reference.");
    }
  }

  return {
    client_name: client_name.slice(0, 140),
    email: email.slice(0, 180),
    mobile_number: mobile_number.slice(0, 32),
    project_type: project_type.slice(0, 160),
    project_description: project_description.slice(0, 5000),
    attachment_url,
    attachment_name,
    attachment_mime,
    attachment_size,
  };
}

function mapEnquiryRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    client_name: row.client_name,
    email: row.email,
    mobile_number: row.mobile_number || null,
    project_type: row.project_type,
    project_description: row.project_description,
    attachment_url: row.attachment_url || null,
    attachment_name: row.attachment_name || null,
    attachment_mime: row.attachment_mime || null,
    attachment_size: row.attachment_size != null ? Number(row.attachment_size) : null,
    status: ENQUIRY_STATUSES.includes(row.status) ? row.status : "new",
    email_notification_status: row.email_notification_status || "pending",
    email_notification_error: row.email_notification_error || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

const enquiryStore = {
  async create(payload) {
    const now = new Date().toISOString();
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from("enquiries")
        .insert({
          ...payload,
          status: "new",
          email_notification_status: "pending",
          created_at: now,
          updated_at: now,
        })
        .select("*")
        .single();
      if (error) throw error;
      return mapEnquiryRow(data);
    }

    const id = crypto.randomUUID();
    sqliteDb
      .prepare(
        `INSERT INTO enquiries (
          id, client_name, email, mobile_number, project_type, project_description,
          attachment_url, attachment_name, attachment_mime, attachment_size,
          status, email_notification_status, email_notification_error, created_at, updated_at
        ) VALUES (
          @id, @client_name, @email, @mobile_number, @project_type, @project_description,
          @attachment_url, @attachment_name, @attachment_mime, @attachment_size,
          'new', 'pending', NULL, @created_at, @updated_at
        )`
      )
      .run({
        id,
        ...payload,
        created_at: now,
        updated_at: now,
      });

    return this.getByIdAdmin(id);
  },

  async listAllAdmin() {
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from("enquiries")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []).map(mapEnquiryRow);
    }

    const rows = sqliteDb.prepare(`SELECT * FROM enquiries ORDER BY created_at DESC`).all();
    return rows.map(mapEnquiryRow);
  },

  async getByIdAdmin(id) {
    if (USE_SUPABASE) {
      const { data, error } = await supabase.from("enquiries").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return mapEnquiryRow(data);
    }

    const row = sqliteDb.prepare(`SELECT * FROM enquiries WHERE id = ?`).get(id);
    return mapEnquiryRow(row);
  },

  async updateStatus(id, status) {
    const now = new Date().toISOString();
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from("enquiries")
        .update({ status, updated_at: now })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
      return mapEnquiryRow(data);
    }

    sqliteDb.prepare(`UPDATE enquiries SET status = ?, updated_at = ? WHERE id = ?`).run(status, now, id);
    return this.getByIdAdmin(id);
  },

  async updateEmailStatus(id, emailStatus, emailError = null) {
    const now = new Date().toISOString();
    if (USE_SUPABASE) {
      const { data, error } = await supabase
        .from("enquiries")
        .update({
          email_notification_status: emailStatus,
          email_notification_error: emailError,
          updated_at: now,
        })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
      return mapEnquiryRow(data);
    }

    sqliteDb
      .prepare(
        `UPDATE enquiries SET email_notification_status = ?, email_notification_error = ?, updated_at = ? WHERE id = ?`
      )
      .run(emailStatus, emailError, now, id);
    return this.getByIdAdmin(id);
  },

  async remove(id) {
    if (USE_SUPABASE) {
      const { error } = await supabase.from("enquiries").delete().eq("id", id);
      if (error) throw error;
      return;
    }

    sqliteDb.prepare(`DELETE FROM enquiries WHERE id = ?`).run(id);
  },
};

async function sendEnquiryNotificationEmail(enquiry) {
  const provider = getConfiguredEmailProvider();
  if (provider === "not_configured") {
    return {
      status: "not_configured",
      detail:
        "No email provider API key is configured on the server (set RESEND_API_KEY, BREVO_API_KEY, or ENQUIRY_EMAIL_WEBHOOK_URL in .env).",
    };
  }

  const subject = `New WHALEREX Enquiry: ${enquiry.project_type} — ${enquiry.client_name}`;
  const textBody = [
    "New WHALEREX Client Enquiry",
    "----------------------------",
    `Client Name: ${enquiry.client_name}`,
    `Email Address: ${enquiry.email}`,
    `Mobile Number: ${enquiry.mobile_number || "Not provided"}`,
    `Project Type: ${enquiry.project_type}`,
    `Submitted At: ${enquiry.created_at}`,
    enquiry.attachment_url ? `Attachment: ${enquiry.attachment_name || "File"} (${enquiry.attachment_url})` : "",
    "",
    "Project Description:",
    enquiry.project_description,
  ]
    .filter(Boolean)
    .join("\n");

  const htmlBody = `
    <div style="font-family:Inter,Arial,sans-serif;background:#050708;color:#f4f7f7;padding:24px;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#00f0d8;">New WHALEREX Client Enquiry</h2>
      <p style="margin:4px 0;"><strong>Client Name:</strong> ${escapeEmailHtml(enquiry.client_name)}</p>
      <p style="margin:4px 0;"><strong>Email:</strong> ${escapeEmailHtml(enquiry.email)}</p>
      <p style="margin:4px 0;"><strong>Mobile Number:</strong> ${escapeEmailHtml(enquiry.mobile_number || "Not provided")}</p>
      <p style="margin:4px 0;"><strong>Project Type:</strong> ${escapeEmailHtml(enquiry.project_type)}</p>
      <p style="margin:4px 0;"><strong>Submitted:</strong> ${escapeEmailHtml(enquiry.created_at)}</p>
      ${
        enquiry.attachment_url
          ? `<p style="margin:4px 0;"><strong>Attachment:</strong> ${escapeEmailHtml(enquiry.attachment_name || "Uploaded file")} (${escapeEmailHtml(enquiry.attachment_url)})</p>`
          : ""
      }
      <hr style="border:0;border-top:1px solid rgba(255,255,255,0.12);margin:16px 0;" />
      <p style="margin:0 0 6px;color:#00f0d8;"><strong>Project Description:</strong></p>
      <p style="margin:0;white-space:pre-line;">${escapeEmailHtml(enquiry.project_description)}</p>
    </div>
  `;

  try {
    if (provider === "resend") {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: RESEND_FROM_EMAIL,
          to: [ADMIN_NOTIFICATION_EMAIL],
          reply_to: enquiry.email,
          subject,
          text: textBody,
          html: htmlBody,
        }),
      });
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Resend HTTP ${response.status}: ${errText}`);
      }
      return { status: "sent", detail: `Notification emailed to ${ADMIN_NOTIFICATION_EMAIL} via Resend.` };
    }

    if (provider === "brevo") {
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": BREVO_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender: { name: "WHALEREX Portfolio", email: BREVO_SENDER_EMAIL },
          to: [{ email: ADMIN_NOTIFICATION_EMAIL, name: "WHALEREX" }],
          replyTo: { email: enquiry.email, name: enquiry.client_name },
          subject,
          textContent: textBody,
          htmlContent: htmlBody,
        }),
      });
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Brevo HTTP ${response.status}: ${errText}`);
      }
      return { status: "sent", detail: `Notification emailed to ${ADMIN_NOTIFICATION_EMAIL} via Brevo.` };
    }

    if (provider === "webhook") {
      const headers = { "Content-Type": "application/json" };
      if (ENQUIRY_WEBHOOK_SECRET) {
        headers.Authorization = `Bearer ${ENQUIRY_WEBHOOK_SECRET}`;
      }
      const response = await fetch(ENQUIRY_EMAIL_WEBHOOK_URL, {
        method: "POST",
        headers,
        body: JSON.stringify(enquiry),
      });
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Webhook HTTP ${response.status}: ${errText}`);
      }
      return { status: "sent", detail: `Notification dispatched via webhook to ${ADMIN_NOTIFICATION_EMAIL}.` };
    }
  } catch (err) {
    console.error("Enquiry email notification error:", err.message);
    return {
      status: "failed",
      detail: err.message || "Email notification failed.",
    };
  }

  return { status: "not_configured", detail: "Email provider not configured." };
}

/* ==========================================================================
   EXPRESS APP & ROUTES
   ========================================================================== */

const app = express();
app.disable("x-powered-by");
app.use(cors());
app.use(express.json({ limit: "2mb" }));

/* ==========================================================================
   ADMIN SESSION AUTHENTICATION (HMAC-SHA256 SIGNED HTTPONLY COOKIE)
   ========================================================================== */

function safeEqual(a, b) {
  const hashA = crypto.createHash("sha256").update(String(a || "")).digest();
  const hashB = crypto.createHash("sha256").update(String(b || "")).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyAdminPassword(plainPassword) {
  const candidate = String(plainPassword || "");
  if (!candidate) return false;
  if (ADMIN_PASSWORD_HASH && ADMIN_PASSWORD_HASH.startsWith("scrypt$")) {
    const parts = ADMIN_PASSWORD_HASH.split("$");
    if (parts.length !== 3) return false;
    const [, saltHex, expectedHex] = parts;
    try {
      const expectedBuf = Buffer.from(expectedHex, "hex");
      const actualBuf = crypto.scryptSync(candidate, saltHex, expectedBuf.length);
      return expectedBuf.length > 0 && crypto.timingSafeEqual(actualBuf, expectedBuf);
    } catch {
      return false;
    }
  }
  return Boolean(ADMIN_PASSWORD) && safeEqual(candidate, ADMIN_PASSWORD);
}

function getClientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || req.ip || req.socket?.remoteAddress || "unknown";
}

function isLoginRateLimited(ip) {
  const now = Date.now();
  const timestamps = (loginAttemptsByIp.get(ip) || []).filter((ts) => now - ts < LOGIN_RATE_WINDOW_MS);
  loginAttemptsByIp.set(ip, timestamps);
  return timestamps.length >= LOGIN_RATE_MAX_ATTEMPTS;
}

function recordFailedLoginAttempt(ip) {
  const now = Date.now();
  const timestamps = (loginAttemptsByIp.get(ip) || []).filter((ts) => now - ts < LOGIN_RATE_WINDOW_MS);
  timestamps.push(now);
  loginAttemptsByIp.set(ip, timestamps);
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of String(cookieHeader).split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function signAdminSession(username) {
  const payload = Buffer.from(
    JSON.stringify({ u: username, exp: Date.now() + SESSION_TTL_MS }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", ADMIN_SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyAdminSession(token) {
  if (!token || !ADMIN_SESSION_SECRET) return null;
  const parts = String(token).split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", ADMIN_SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  if (!safeEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) return null;
    if (!parsed.u || !safeEqual(parsed.u, ADMIN_USERNAME)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function buildCookieString(req, value, maxAgeSeconds) {
  const isHttps = Boolean(req.secure || req.headers["x-forwarded-proto"] === "https" || IS_VERCEL);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) parts.push("Secure");
  return parts.join("; ");
}

async function ensureDatabaseReady(req, res, next) {
  if (!USE_SUPABASE && !sqliteDb) {
    const missing = [];
    if (!SUPABASE_URL) missing.push("WHALEREX_SUPABASE_SUPABASE_URL / SUPABASE_URL");
    if (!SUPABASE_SERVICE_ROLE_KEY) {
      missing.push("WHALEREX_SUPABASE_SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SERVICE_ROLE_KEY");
    }
    const reason = supabaseInitError
      ? `Database configuration issue: ${supabaseInitError}`
      : "Cloud database is not connected yet. Configure WHALEREX_SUPABASE_SUPABASE_URL and WHALEREX_SUPABASE_SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables and redeploy.";
    return res.status(503).json({
      error: reason,
      missingEnv: missing,
    });
  }
  if (USE_SUPABASE && !schemaBootstrapChecked) {
    try {
      const schemaState = await ensureSupabaseSchemaReady();
      if (!schemaState.ready) {
        return res.status(503).json({
          error: schemaState.error || "Supabase schema is not ready.",
        });
      }
    } catch (err) {
      return res.status(503).json({
        error: err?.message || "Failed to verify Supabase database schema.",
      });
    }
  }
  return next();
}

function requireAdminAccess(req, res, next) {
  if (!AUTH_REQUIRED) {
    return next();
  }
  if (!AUTH_CREDENTIALS_SET || !ADMIN_SESSION_SECRET) {
    return res.status(503).json({
      error:
        "Admin authentication is not configured on the server. Set ADMIN_USERNAME, ADMIN_PASSWORD, and ADMIN_SESSION_SECRET.",
    });
  }
  const cookies = parseCookies(req.headers.cookie);
  const session = verifyAdminSession(cookies[SESSION_COOKIE_NAME]);
  if (!session) {
    return res.status(401).json({ error: "Admin authentication required." });
  }
  req.adminUser = session.u;
  return next();
}

app.get("/api/admin/session", (req, res) => {
  if (!AUTH_REQUIRED) {
    return res.json({
      authRequired: false,
      authenticated: true,
      configured: true,
      mode: ADMIN_ACCESS_MODE,
      username: "dev-local",
    });
  }

  const configured = AUTH_CREDENTIALS_SET && Boolean(ADMIN_SESSION_SECRET);
  const cookies = parseCookies(req.headers.cookie);
  const session = configured ? verifyAdminSession(cookies[SESSION_COOKIE_NAME]) : null;
  return res.json({
    authRequired: true,
    authenticated: Boolean(session),
    configured,
    mode: ADMIN_ACCESS_MODE,
    username: session ? session.u : null,
  });
});

app.post("/api/admin/login", (req, res) => {
  if (!AUTH_REQUIRED) {
    return res.json({ ok: true, authenticated: true, mode: ADMIN_ACCESS_MODE });
  }
  if (!AUTH_CREDENTIALS_SET || !ADMIN_SESSION_SECRET) {
    return res.status(503).json({
      error:
        "Server admin credentials are missing. Configure ADMIN_USERNAME, ADMIN_PASSWORD (or ADMIN_PASSWORD_HASH), and ADMIN_SESSION_SECRET in environment variables.",
    });
  }

  const clientIp = getClientIp(req);
  if (isLoginRateLimited(clientIp)) {
    return res.status(429).json({
      error: "Too many sign-in attempts. Please wait 15 minutes and try again.",
    });
  }

  const username = String(req.body?.username || "").trim();
  const password = String(req.body?.password || "");
  if (!username || !password || !safeEqual(username, ADMIN_USERNAME) || !verifyAdminPassword(password)) {
    recordFailedLoginAttempt(clientIp);
    return res.status(401).json({ error: "Invalid admin username or password." });
  }

  loginAttemptsByIp.delete(clientIp);
  const token = signAdminSession(ADMIN_USERNAME);
  res.setHeader("Set-Cookie", buildCookieString(req, token, Math.floor(SESSION_TTL_MS / 1000)));
  return res.json({ ok: true, authenticated: true, username: ADMIN_USERNAME });
});

app.post("/api/admin/logout", (req, res) => {
  res.setHeader("Set-Cookie", buildCookieString(req, "", 0));
  return res.json({ ok: true });
});

app.use(["/api/admin/projects", "/api/admin/enquiries", "/api/admin/upload", "/api/admin/screenshot"], requireAdminAccess);
app.use(["/api/projects", "/api/enquiries", "/api/admin/projects", "/api/admin/enquiries", "/api/admin/upload", "/api/admin/screenshot"], ensureDatabaseReady);

app.get("/api/health", async (req, res) => {
  const emailProvider = getConfiguredEmailProvider();
  let databaseReady = false;
  let supabaseConnected = false;
  let storageBucketReady = false;
  let databaseError = supabaseInitError || null;

  if (USE_SUPABASE) {
    try {
      const schemaState = await ensureSupabaseSchemaReady();
      if (!schemaState.ready) {
        databaseError = schemaState.error || "Supabase tables are not accessible.";
      } else {
        const { error: projectsErr } = await supabase.from("projects").select("id").limit(1);
        if (projectsErr) {
          databaseError = projectsErr.message || "Supabase projects query failed.";
        } else {
          supabaseConnected = true;
          databaseReady = true;
        }
      }

      const { error: bucketErr } = await supabase.storage.getBucket(SUPABASE_STORAGE_BUCKET);
      if (!bucketErr) {
        storageBucketReady = true;
      } else if (
        supabaseConnected &&
        /not found|does not exist/i.test(bucketErr.message || "")
      ) {
        const { error: createErr } = await supabase.storage.createBucket(SUPABASE_STORAGE_BUCKET, {
          public: true,
          fileSizeLimit: 8 * 1024 * 1024,
        });
        storageBucketReady = !createErr || /already exists/i.test(createErr.message || "");
      }
    } catch (err) {
      databaseError = err?.message || "Failed to query Supabase database.";
    }
  } else if (sqliteDb) {
    try {
      sqliteDb.prepare("SELECT 1 AS ok").get();
      databaseReady = true;
      storageBucketReady = true;
    } catch (err) {
      databaseError = err?.message || "SQLite health check failed.";
    }
  }

  const storageMode = databaseReady ? (USE_SUPABASE ? "supabase" : "sqlite") : "unconfigured";

  res.json({
    ok: databaseReady || !IS_VERCEL,
    databaseReady,
    storageMode,
    adminAccessMode: ADMIN_ACCESS_MODE,
    authRequired: AUTH_REQUIRED,
    supabaseConfigured: USE_SUPABASE,
    supabaseConnected,
    storageBucketReady,
    hasSupabaseUrl: Boolean(SUPABASE_URL),
    hasSupabaseServiceKey: Boolean(SUPABASE_SERVICE_ROLE_KEY),
    supabaseInitError,
    databaseError,
    screenshotAvailable: true,
    screenshotEngine: findHeadlessBrowserBinary()
      ? "chromium"
      : process.env.SCREENSHOT_API_URL
        ? "custom-service"
        : "cloud-chromium",
    emailProvider,
    emailConfigured: emailProvider !== "not_configured",
    notificationTarget: ADMIN_NOTIFICATION_EMAIL,
  });
});

/* --- PUBLIC ENQUIRY SUBMISSION & ATTACHMENT UPLOAD (WRITE-ONLY FOR PUBLIC) --- */
app.post(
  "/api/enquiries/upload",
  (req, res, next) => {
    express.raw({
      type: ["image/*", "application/pdf", "application/octet-stream"],
      limit: "5mb",
    })(req, res, (err) => {
      if (err) {
        if (err.type === "entity.too.large") {
          return res.status(413).json({ error: "Attachment exceeds the 5 MB size limit." });
        }
        return res.status(400).json({ error: "Invalid attachment upload request." });
      }
      return next();
    });
  },
  async (req, res) => {
    try {
      const buffer = req.body;
      if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        return res.status(400).json({ error: "No attachment file received." });
      }

      const rawContentType = String(req.headers["content-type"] || "")
        .split(";")[0]
        .trim()
        .toLowerCase();
      const rawFilename = String(req.headers["x-filename"] || "attachment.png");
      const extFromName = path.extname(rawFilename).toLowerCase();
      const ext =
        ENQUIRY_ALLOWED_MIME_EXT[rawContentType] ||
        ([".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".pdf"].includes(extFromName)
          ? extFromName
          : "");

      if (!ext) {
        return res.status(400).json({
          error: "Unsupported file type. Upload PNG, JPG, WebP, GIF, AVIF, or PDF (max 5 MB).",
        });
      }

      const saved = await saveEnquiryAttachmentBuffer(buffer, rawFilename, rawContentType, ext);
      return res.status(201).json(saved);
    } catch (err) {
      console.error("Enquiry attachment upload error:", err);
      return res.status(500).json({ error: "Failed to upload attachment." });
    }
  }
);

app.post("/api/enquiries", async (req, res) => {
  try {
    const payload = validateEnquiryPayload(req.body);
    // Step 1: Always persist enquiry permanently in database first
    const created = await enquiryStore.create(payload);

    // Step 2: Attempt email notification without rolling back saved enquiry if email fails
    const emailResult = await sendEnquiryNotificationEmail(created);
    const updated = await enquiryStore.updateEmailStatus(
      created.id,
      emailResult.status,
      emailResult.status === "failed" ? emailResult.detail : null
    );

    return res.status(201).json({
      enquiry: updated,
      emailNotification: emailResult,
    });
  } catch (err) {
    return res.status(400).json({ error: err.message || "Failed to submit enquiry." });
  }
});

/* --- PUBLIC PORTFOLIO API (ALL PUBLISHED PROJECTS, NO LIMIT) --- */
app.get("/api/projects", async (req, res) => {
  try {
    const projects = await store.listPublished();
    return res.json({
      projects,
      total: projects.length,
    });
  } catch (err) {
    console.error("Error fetching published projects:", err);
    return res.status(500).json({ error: "Failed to load published projects." });
  }
});

app.get("/api/projects/:slug", async (req, res) => {
  try {
    const slug = normalizeSlug(req.params.slug);
    const project = await store.getPublishedBySlug(slug);
    if (!project) {
      return res.status(404).json({ error: "Project not found." });
    }
    return res.json({ project });
  } catch (err) {
    console.error("Error fetching project details:", err);
    return res.status(500).json({ error: "Failed to load project details." });
  }
});

/* --- PRIVATE ADMIN API --- */
app.get("/api/admin/projects", requireAdminAccess, async (req, res) => {
  try {
    const all = await store.listAllAdmin();
    const search = String(req.query.search || "").trim().toLowerCase();
    const filter = String(req.query.filter || "all").toLowerCase();

    const stats = {
      total: all.length,
      published: all.filter((p) => p.status === "published").length,
      draft: all.filter((p) => p.status === "draft").length,
      featured: all.filter((p) => p.is_featured).length,
    };

    const filtered = all.filter((project) => {
      if (filter === "published" && project.status !== "published") return false;
      if (filter === "draft" && project.status !== "draft") return false;
      if (filter === "featured" && !project.is_featured) return false;
      if (search) {
        const hay = `${project.title} ${project.category} ${project.slug}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    return res.json({ projects: filtered, stats });
  } catch (err) {
    console.error("Admin list error:", err);
    return res.status(500).json({ error: "Failed to load projects." });
  }
});

app.get("/api/admin/projects/:id", requireAdminAccess, async (req, res) => {
  try {
    const project = await store.getByIdAdmin(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found." });
    return res.json({ project });
  } catch (err) {
    console.error("Admin get error:", err);
    return res.status(500).json({ error: "Failed to fetch project." });
  }
});

/* --- BACKEND HOMEPAGE SCREENSHOT GENERATOR --- */
app.post("/api/admin/screenshot", requireAdminAccess, async (req, res) => {
  try {
    const url = String(req.body?.url || "").trim();
    const slugHint = String(req.body?.slug || "website").trim();
    const saved = await captureHomepageScreenshot(url, slugHint);
    return res.status(201).json(saved);
  } catch (err) {
    console.error("Screenshot generation failed:", err.message);
    return res.status(err.statusCode || 422).json({
      error: err.message || "Automatic screenshot generation failed. Please upload an image manually.",
    });
  }
});

app.post("/api/admin/projects", requireAdminAccess, async (req, res) => {
  try {
    const payload = validateProjectPayload(req.body);
    const existing = await store.findBySlugAny(payload.slug);
    if (existing) {
      return res.status(409).json({
        error: `A project with slug "${payload.slug}" already exists. Please choose a unique slug.`,
      });
    }

    // If no thumbnail was supplied manually and a valid Live URL exists, try auto-capturing server-side
    let screenshotWarning = null;
    if (!payload.thumbnail_url && payload.live_url && req.body.auto_screenshot !== false) {
      try {
        const captured = await captureHomepageScreenshot(payload.live_url, payload.slug);
        payload.thumbnail_url = captured.url;
      } catch (err) {
        screenshotWarning = err.message;
      }
    }

    const created = await store.create(payload);
    return res.status(201).json({ project: created, screenshotWarning });
  } catch (err) {
    return res.status(400).json({ error: err.message || "Invalid project data." });
  }
});

app.put("/api/admin/projects/:id", requireAdminAccess, async (req, res) => {
  try {
    const existingRecord = await store.getByIdAdmin(req.params.id);
    if (!existingRecord) return res.status(404).json({ error: "Project not found." });

    const payload = validateProjectPayload(req.body, existingRecord.status);
    const slugConflict = await store.findBySlugAny(payload.slug, req.params.id);
    if (slugConflict) {
      return res.status(409).json({
        error: `A project with slug "${payload.slug}" already exists. Please choose a unique slug.`,
      });
    }

    let screenshotWarning = null;
    if (!payload.thumbnail_url && payload.live_url && req.body.auto_screenshot === true) {
      try {
        const captured = await captureHomepageScreenshot(payload.live_url, payload.slug);
        payload.thumbnail_url = captured.url;
      } catch (err) {
        screenshotWarning = err.message;
      }
    }

    const updated = await store.update(req.params.id, payload);
    return res.json({ project: updated, screenshotWarning });
  } catch (err) {
    return res.status(400).json({ error: err.message || "Failed to update project." });
  }
});

app.patch("/api/admin/projects/:id/status", requireAdminAccess, async (req, res) => {
  try {
    const existing = await store.getByIdAdmin(req.params.id);
    if (!existing) return res.status(404).json({ error: "Project not found." });

    const nextStatus =
      req.body.status === "published" || req.body.status === "draft"
        ? req.body.status
        : existing.status === "published"
          ? "draft"
          : "published";

    const updated = await store.patchFields(req.params.id, { status: nextStatus });
    return res.json({ project: updated });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update project status." });
  }
});

app.patch("/api/admin/projects/:id/featured", requireAdminAccess, async (req, res) => {
  try {
    const existing = await store.getByIdAdmin(req.params.id);
    if (!existing) return res.status(404).json({ error: "Project not found." });

    const nextFeatured =
      typeof req.body.is_featured === "boolean" ? req.body.is_featured : !existing.is_featured;

    const updated = await store.patchFields(req.params.id, { is_featured: nextFeatured });
    return res.json({ project: updated });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update featured flag." });
  }
});

app.patch("/api/admin/projects/reorder", requireAdminAccess, async (req, res) => {
  try {
    if (Array.isArray(req.body.orderedIds) && req.body.orderedIds.length > 0) {
      await store.reorder(req.body.orderedIds.map(String));
      const projects = await store.listAllAdmin();
      return res.json({ projects });
    }
    return res.status(400).json({ error: "orderedIds array is required." });
  } catch (err) {
    console.error("Reorder error:", err);
    return res.status(500).json({ error: "Failed to save project ordering." });
  }
});

app.delete("/api/admin/projects/:id", requireAdminAccess, async (req, res) => {
  try {
    const existing = await store.getByIdAdmin(req.params.id);
    if (!existing) return res.status(404).json({ error: "Project not found." });

    await store.remove(req.params.id);
    return res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    console.error("Delete error:", err);
    return res.status(500).json({ error: "Failed to delete project." });
  }
});

/* --- PRIVATE ADMIN ENQUIRIES API --- */
app.get("/api/admin/enquiries", requireAdminAccess, async (req, res) => {
  try {
    const all = await enquiryStore.listAllAdmin();
    const search = String(req.query.search || "").trim().toLowerCase();
    const statusFilter = String(req.query.status || "all").toLowerCase();

    const stats = {
      total: all.length,
      new: all.filter((e) => e.status === "new").length,
      contacted: all.filter((e) => e.status === "contacted").length,
      in_progress: all.filter((e) => e.status === "in_progress").length,
      completed: all.filter((e) => e.status === "completed").length,
    };

    const filtered = all.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (search) {
        const hay = `${item.client_name} ${item.email} ${item.project_type} ${item.project_description}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    return res.json({ enquiries: filtered, stats });
  } catch (err) {
    console.error("Admin list enquiries error:", err);
    return res.status(500).json({ error: "Failed to load enquiries." });
  }
});

app.get("/api/admin/enquiries/:id", requireAdminAccess, async (req, res) => {
  try {
    const enquiry = await enquiryStore.getByIdAdmin(req.params.id);
    if (!enquiry) return res.status(404).json({ error: "Enquiry not found." });
    return res.json({ enquiry });
  } catch (err) {
    console.error("Admin get enquiry error:", err);
    return res.status(500).json({ error: "Failed to fetch enquiry." });
  }
});

app.patch("/api/admin/enquiries/:id/status", requireAdminAccess, async (req, res) => {
  try {
    const existing = await enquiryStore.getByIdAdmin(req.params.id);
    if (!existing) return res.status(404).json({ error: "Enquiry not found." });

    const nextStatus = String(req.body?.status || "").trim().toLowerCase();
    if (!ENQUIRY_STATUSES.includes(nextStatus)) {
      return res.status(400).json({
        error: "Invalid status. Allowed values: new, contacted, in_progress, completed.",
      });
    }

    const updated = await enquiryStore.updateStatus(req.params.id, nextStatus);
    return res.json({ enquiry: updated });
  } catch (err) {
    console.error("Update enquiry status error:", err);
    return res.status(500).json({ error: "Failed to update enquiry status." });
  }
});

app.delete("/api/admin/enquiries/:id", requireAdminAccess, async (req, res) => {
  try {
    const existing = await enquiryStore.getByIdAdmin(req.params.id);
    if (!existing) return res.status(404).json({ error: "Enquiry not found." });

    await enquiryStore.remove(req.params.id);

    // Clean up local attachment file if stored on disk
    if (existing.attachment_url && existing.attachment_url.startsWith("/uploads/enquiries/")) {
      const rel = existing.attachment_url.replace(/^\/uploads\//, "");
      const target = path.join(UPLOADS_DIR, rel);
      if (target.startsWith(ENQUIRY_UPLOADS_DIR) && fs.existsSync(target)) {
        try {
          fs.unlinkSync(target);
        } catch {
          // Non-fatal cleanup
        }
      }
    }

    return res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    console.error("Delete enquiry error:", err);
    return res.status(500).json({ error: "Failed to delete enquiry." });
  }
});

/* --- REAL IMAGE FILE UPLOAD (BINARY STREAM -> LOCAL DISK OR SUPABASE STORAGE) --- */
app.post(
  "/api/admin/upload",
  requireAdminAccess,
  express.raw({
    type: ["image/*", "application/octet-stream"],
    limit: "8mb",
  }),
  async (req, res) => {
    try {
      const buffer = req.body;
      if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        return res.status(400).json({ error: "No image file received." });
      }

      const rawContentType = String(req.headers["content-type"] || "")
        .split(";")[0]
        .trim()
        .toLowerCase();
      const rawFilename = String(req.headers["x-filename"] || "upload.png");
      const extFromName = path.extname(rawFilename).toLowerCase();
      const ext =
        ALLOWED_MIME_EXT[rawContentType] ||
        ([".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".svg"].includes(extFromName)
          ? extFromName
          : "");

      if (!ext) {
        return res
          .status(400)
          .json({ error: "Unsupported image format. Use PNG, JPG, WebP, GIF, AVIF, or SVG." });
      }

      const saved = await saveImageBuffer(buffer, rawFilename, rawContentType, ext);
      return res.status(201).json(saved);
    } catch (err) {
      console.error("Upload error:", err);
      return res.status(500).json({ error: "Failed to upload image." });
    }
  }
);

app.use("/api", (req, res) => {
  return res.status(404).json({ error: "API endpoint not found." });
});

/* ==========================================================================
   STATIC FRONTEND ROUTES (PUBLIC PORTFOLIO + PRIVATE /ADMIN)
   ========================================================================== */

if (!IS_VERCEL) {
  app.use("/uploads", express.static(UPLOADS_DIR, { maxAge: "7d" }));

  // Private Admin Dashboard route
  app.use("/admin", express.static(path.join(__dirname, "admin")));
  app.get(["/admin", "/admin/*"], (req, res) => {
    res.sendFile(path.join(__dirname, "admin", "index.html"));
  });

  // Public multi-page & deep-link routes
  app.get(["/", "/projects", "/projects/:slug", "/services", "/services/:slug", "/pricing", "/skills", "/about", "/contact"], (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
  });

  // Public Portfolio static assets
  app.use(express.static(__dirname));
}

const isDirectCli = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectCli && !IS_VERCEL) {
  app.listen(PORT, HOST, () => {
    console.log(
      `WHALEREX Server listening at http://localhost:${PORT} (storage=${USE_SUPABASE ? "supabase" : "sqlite"}, auth=${ADMIN_ACCESS_MODE})`
    );
  });
}

export default app;
