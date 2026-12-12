import { createHash } from "node:crypto";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { build, transform } from "esbuild";

const url = process.env.SUPABASE_URL?.trim() || "";
const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim() || "";
if (Boolean(url) !== Boolean(key)) throw new Error("Configure as duas variáveis do Supabase.");
if (url && (new URL(url).protocol !== "https:" || !key.startsWith("sb_publishable_"))) {
  throw new Error("Use uma URL HTTPS e uma chave publicável do Supabase (sb_publishable_).");
}

const financeUrl = process.env.MEUSALDO_SUPABASE_URL?.trim() || "";
const financeKey = process.env.MEUSALDO_SUPABASE_PUBLISHABLE_KEY?.trim() || "";
if (Boolean(financeUrl) !== Boolean(financeKey)) throw new Error("Configure as duas variáveis do MeuSaldo.");
if (financeUrl) {
  const endpoint = new URL(financeUrl);
  let role;
  if (financeKey.split(".").length === 3) {
    try { role = JSON.parse(Buffer.from(financeKey.split(".")[1], "base64url")).role; } catch {}
  }
  if (endpoint.protocol !== "https:" || endpoint.origin !== financeUrl ||
    (!financeKey.startsWith("sb_publishable_") && role !== "anon")) {
    throw new Error("Use o endereço HTTPS e a chave publicável do MeuSaldo.");
  }
}

const fingerprint = (content) => createHash("sha256").update(content).digest("hex").slice(0, 12);
const staticFiles = ["malak-du-corte-192.png", "malak-du-corte-512.png", "malak-du-corte-maskable-512.png", "manifest.webmanifest", "logo-fkl.webp", "logo-fim-de-ano.webp"];
const [html, css, worker, bundle, ...staticContents] = await Promise.all([
  readFile("index.html", "utf8"),
  readFile("style.css", "utf8"),
  readFile("sw.js", "utf8"),
  build({
    entryPoints: ["app.js"],
    bundle: true,
    minify: true,
    write: false,
    target: "es2022",
    define: {
      __SUPABASE_URL__: JSON.stringify(url), __SUPABASE_KEY__: JSON.stringify(key),
      __MEUSALDO_URL__: JSON.stringify(financeUrl), __MEUSALDO_KEY__: JSON.stringify(financeKey)
    }
  }),
  ...staticFiles.map((file) => readFile(file))
]);
const script = bundle.outputFiles[0].contents;
const { code: stylesheet } = await transform(css, { loader: "css", minify: true });
const jsPath = "./assets/app-" + fingerprint(script) + ".js";
const cssPath = "./assets/style-" + fingerprint(stylesheet) + ".css";
const page = html.replace("./app.js", jsPath).replace("./style.css", cssPath);
const revision = fingerprint(JSON.stringify([page, worker, ...staticContents.map(fingerprint)]));
const files = ["./", "./index.html", jsPath, cssPath, ...staticFiles.map((file) => "./" + file)];

await rm("dist", { recursive: true, force: true });
await mkdir("dist/assets", { recursive: true });
await Promise.all([
  ...staticFiles.map((file) => cp(file, "dist/" + file)),
  writeFile("dist/index.html", page),
  writeFile("dist/" + jsPath, script),
  writeFile("dist/" + cssPath, stylesheet),
  writeFile("dist/sw.js", worker.replace("__REVISION__", revision).replace("__APP_FILES__", JSON.stringify(files)))
]);
