/**
 * Packs the server function the way Netlify does and requests real pages from the packed copy.
 * Run after `npm run build`. `vite dev` and the build itself cannot catch a package that Netlify's
 * packer turns into a failing `require()`, which takes every page down.
 */
import { spawnSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const PAGES = ["/", "/new-arrivals", "/collections", "/cart", "/login", "/admin"];
// Netlify's runtime refuses `require()` of ES modules, which newer Node versions allow.
const NETLIFY_LIKE_NODE = ["--no-experimental-require-module"];

async function requestPages(entry) {
  const loaded = await import(pathToFileURL(entry).href);
  let handler = loaded.default;
  while (handler && typeof handler !== "function") handler = handler.default;
  let failures = 0;
  for (const page of PAGES) {
    const response = await handler(new Request(`https://example.test${page}`), {});
    const html = await response.text();
    const ok = response.status < 400 && html.includes("</html>");
    if (!ok) failures += 1;
    console.log(`${ok ? "ok  " : "FAIL"} ${page} ${response.status} ${html.length} bytes`);
  }
  process.exit(failures ? 1 : 0);
}

/** The page function must be the only one, answer every address itself, and not be hidden by a redirect. */
async function findPageFunction(root) {
  const folder = path.join(root, ".netlify/v1/functions");
  const files = (await readdir(folder)).filter((file) => file.endsWith(".mjs"));
  if (files.length !== 1) throw new Error(`Expected one page function, found: ${files.join(", ") || "none"}`);
  const source = await readFile(path.join(folder, files[0]), "utf8");
  if (!/"?path"?:\s*"\/\*"/.test(source)) throw new Error(`${files[0]} does not answer every address.`);
  for (const file of ["netlify.toml", "dist/_redirects"]) {
    const rules = await readFile(path.join(root, file), "utf8").catch(() => "");
    if (/^[^#\n]*\/\.netlify\/functions\//m.test(rules)) throw new Error(`${file} still sends visitors to a function by name.`);
  }
  return path.join(folder, files[0]);
}

async function findFunctionFile(folder, name) {
  const files = await readdir(folder, { recursive: true });
  const own = files.filter((f) => !f.includes("node_modules") && path.parse(f).name === name);
  if (own.length !== 1) throw new Error(`Expected one server file, found: ${own.join(", ") || "none"}`);
  return path.join(folder, own[0]);
}

async function packAndCheck() {
  const { zipFunction } = await import("@netlify/zip-it-and-ship-it");
  const root = process.cwd();
  const pageFunction = await findPageFunction(root);
  const output = await mkdtemp(path.join(tmpdir(), "reevibes-function-"));
  try {
    const packed = await zipFunction(pageFunction, output, {
      archiveFormat: "none",
      basePath: root,
      config: { "*": { nodeVersion: "22" } },
    });
    // Netlify's own entry file needs its cloud runtime, so the site's function is loaded directly.
    const own = await findFunctionFile(packed.path, path.parse(pageFunction).name);
    console.log(`packed with ${packed.bundler}: ${path.relative(packed.path, own)}`);
    const run = spawnSync(
      process.execPath,
      [...NETLIFY_LIKE_NODE, process.argv[1], "--load", own],
      { cwd: packed.path, stdio: "inherit" },
    );
    return run.status ?? 1;
  } finally {
    await rm(output, { recursive: true, force: true });
  }
}

const target = process.argv.indexOf("--load");
if (target > 0) await requestPages(process.argv[target + 1]);
else process.exitCode = await packAndCheck();
