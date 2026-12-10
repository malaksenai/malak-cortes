import { cp, mkdir } from "node:fs/promises";
import { build } from "esbuild";

const url = process.env.SUPABASE_URL?.trim() || "";
const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim() || "";
if (Boolean(url) !== Boolean(key)) throw new Error("Configure as duas variáveis do Supabase.");
if (url && (new URL(url).protocol !== "https:" || !key.startsWith("sb_publishable_"))) {
  throw new Error("Use uma URL HTTPS e uma chave publicável do Supabase (sb_publishable_).");
}

await mkdir("dist", { recursive: true });
await Promise.all([
  ...["index.html", "style.css", "icon-192.png", "icon-512.png", "manifest.webmanifest", "sw.js"]
    .map((file) => cp(file, "dist/" + file)),
  build({
    entryPoints: ["app.js"],
    bundle: true,
    outfile: "dist/app.js",
    target: "es2022",
    define: { __SUPABASE_URL__: JSON.stringify(url), __SUPABASE_KEY__: JSON.stringify(key) }
  })
]);
