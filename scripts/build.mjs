/**
 * Builds the static PWA into ./site (deploy this folder to GitHub Pages or any static host).
 *   node scripts/build.mjs          production build
 *   node scripts/build.mjs --dev    watch + local server at http://localhost:5173
 */
import * as esbuild from "esbuild";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const DEV = process.argv.includes("--dev");
const OUT = "site";

function firebaseConfigFromEnv() {
  const raw = (process.env.FIREBASE_CONFIG || "").trim();
  if (!raw) return "";
  const body = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)
    .replace(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\/\/.*$|\/\*[\s\S]*?\*\//gm, (_m, str) => str ?? "") // remove comments, but not "//" inside a value such as a URL
    .replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":')
    .replace(/'([^']*)'/g, '"$1"')
    .replace(/,\s*}/g, "}");
  const cfg = JSON.parse(body);
  if (!cfg.apiKey || !cfg.projectId || !cfg.appId) throw new Error("FIREBASE_CONFIG must include apiKey, projectId and appId");
  console.log(`Built-in Firebase project: ${cfg.projectId}`);
  return JSON.stringify(cfg);
}

const hash = (s) => createHash("sha256").update(s).digest("hex").slice(0, 10);

// Sets the theme before the page paints. It is the only inline script, and the security policy allows exactly this text.
const THEME_SCRIPT = `try{var t=localStorage.getItem("ww-theme")||"system";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);if(d)document.documentElement.classList.add("dark");document.documentElement.style.colorScheme=d?"dark":"light"}catch(e){}`;

/**
 * Content-Security-Policy: the page may only run its own scripts and only talk to the services
 * WordWise uses (Groq, Google sign-in, Firestore, Google Fonts). If a malicious script were ever
 * injected, it could neither run nor send the saved Groq key anywhere else.
 * Build with CSP=off to leave the policy out (for example while debugging sign-in on a new host).
 */
function contentSecurityPolicy(firebaseConfig) {
  if ((process.env.CSP || "").toLowerCase() === "off") return "";
  let authDomain = "";
  try { authDomain = firebaseConfig ? JSON.parse(firebaseConfig).authDomain || "" : ""; } catch {}
  const authFrames = ["https://*.firebaseapp.com", "https://*.web.app", ...(authDomain && !/\.(firebaseapp\.com|web\.app)$/.test(authDomain) ? [`https://${authDomain}`] : [])];
  const policy = {
    "default-src": ["'self'"],
    "script-src": ["'self'", `'sha256-${createHash("sha256").update(THEME_SCRIPT).digest("base64")}'`, "https://apis.google.com"], // apis.google.com: Google sign-in
    "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"], // inline styles are used for chart and progress-bar sizes
    "font-src": ["'self'", "https://fonts.gstatic.com"],
    "img-src": ["'self'", "data:", "blob:", "https:"], // Google account photos
    "connect-src": ["'self'", "https://api.groq.com", "https://*.googleapis.com", "https://*.firebaseio.com", "wss://*.firebaseio.com", "https://apis.google.com", "http://localhost:9099", "http://localhost:8080", ...(DEV ? ["ws://localhost:*", "http://localhost:*"] : [])],
    "frame-src": authFrames, // Google sign-in window helper
    "worker-src": ["'self'"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
  };
  return Object.entries(policy).map(([k, v]) => `${k} ${v.join(" ")}`).join("; ");
}
const FIREBASE = firebaseConfigFromEnv();
const CSP = contentSecurityPolicy(FIREBASE);
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));

function finish(result) {
  // CSS (Tailwind)
  execSync(`npx tailwindcss -i src/pages/globals.css -c tailwind.config.ts -o ${OUT}/assets/app.tmp.css ${DEV ? "" : "--minify"}`, { stdio: "ignore" });
  const css = readFileSync(`${OUT}/assets/app.tmp.css`, "utf8");
  rmSync(`${OUT}/assets/app.tmp.css`);
  readdirSync(`${OUT}/assets`).filter((f) => /^app-.*\.css$/.test(f)).forEach((f) => rmSync(`${OUT}/assets/${f}`));
  const cssFile = `assets/app-${hash(css)}.css`;
  writeFileSync(join(OUT, cssFile), `:root{--font-inter:"Inter"}` + css);

  const entry = Object.entries(result.metafile.outputs).find(([, o]) => o.entryPoint === "src/main.tsx")[0];
  const jsFile = relative(OUT, entry).replace(/\\/g, "/");

  cpSync("public", OUT, { recursive: true });
  writeFileSync(join(OUT, ".nojekyll"), "");
  writeFileSync(join(OUT, "index.html"), `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${CSP ? `<meta http-equiv="Content-Security-Policy" content="${CSP}">\n` : ""}<meta name="referrer" content="strict-origin-when-cross-origin">
<title>WordWise — Learn practical English, one word a day</title>
<meta name="description" content="Daily words, grammar lessons, professional phrases and an AI tutor for confident everyday and workplace English.">
<meta name="theme-color" content="#F7F8FA" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#17191E" media="(prefers-color-scheme: dark)">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" sizes="32x32" href="icons/favicon-32.png">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="WordWise">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<script>${THEME_SCRIPT}</script>
<link rel="stylesheet" href="${cssFile}">
<script type="module" src="${jsFile}"></script>
</head>
<body>
<div id="root"></div>
<noscript>WordWise needs JavaScript to run.</noscript>
</body>
</html>
`);

  // Service worker with a precache list of every built file.
  const files = walk(OUT).map((f) => relative(OUT, f).replace(/\\/g, "/")).filter((f) => f !== "sw.js" && f !== ".nojekyll" && !f.endsWith(".map"));
  const precache = ["./", ...files.map((f) => "./" + f)];
  const sw = readFileSync("scripts/sw-template.js", "utf8")
    .replace("__VERSION__", hash(files.join("|") + css + readFileSync(entry, "utf8")))
    .replace("__PRECACHE__", JSON.stringify(precache));
  if (DEV) rmSync(join(OUT, "sw.js"), { force: true });
  else writeFileSync(join(OUT, "sw.js"), sw);
  console.log(`${DEV ? "Rebuilt" : "Built"} ${OUT}/ — ${files.length} files${DEV ? "" : `, ${(Object.values(result.metafile.outputs).reduce((a, o) => a + o.bytes, 0) / 1024).toFixed(0)} KB JS`}`);
}

if (existsSync(OUT)) rmSync(OUT, { recursive: true });
mkdirSync(`${OUT}/assets`, { recursive: true });

const options = {
  entryPoints: ["src/main.tsx"],
  bundle: true,
  splitting: true,
  format: "esm",
  outdir: `${OUT}/assets`,
  entryNames: "[name]-[hash]",
  chunkNames: "chunks/[name]-[hash]",
  minify: !DEV,
  sourcemap: DEV,
  metafile: true,
  target: "es2020",
  jsx: "automatic",
  tsconfig: "tsconfig.json",
  define: {
    "process.env.NODE_ENV": DEV ? '"development"' : '"production"',
    __FIREBASE_CONFIG__: JSON.stringify(FIREBASE),
    __DEV__: String(DEV),
  },
  logLevel: "warning",
};

if (DEV) {
  const ctx = await esbuild.context({
    ...options,
    plugins: [{ name: "finish", setup: (b) => b.onEnd((r) => { if (!r.errors.length) { readdirSync(`${OUT}/assets`).filter((f) => /^main-.*\.js(\.map)?$/.test(f) && !Object.keys(r.metafile.outputs).some((o) => o.endsWith(f))).forEach((f) => rmSync(`${OUT}/assets/${f}`)); finish(r); } }) }],
  });
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: OUT, port: 5173 });
  console.log(`WordWise dev server: http://localhost:${port}`);
} else {
  finish(await esbuild.build(options));
}
