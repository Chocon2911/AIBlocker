// Ghép bản extension đang phát hành với phần nhận diện AI vào experiments/ai/build. Không sửa thư mục extension/.
const fs = require("node:fs");
const path = require("node:path");
const here = __dirname, out = path.join(here, "build"), base = path.join(here, "..", "..", "extension");
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(base, out, { recursive: true });
fs.cpSync(path.join(here, "src"), out, { recursive: true });
fs.mkdirSync(path.join(out, "ai"));
for (const dir of ["model", "vendor"]) fs.cpSync(path.join(here, dir), path.join(out, "ai"), { recursive: true });

const manifest = JSON.parse(fs.readFileSync(path.join(out, "manifest.json"), "utf8"));
manifest.permissions.push("offscreen");
manifest.background = { service_worker: "background.js" };
manifest.content_security_policy = { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" };
// Cần để chạy đa luồng.
manifest.cross_origin_embedder_policy = { value: "require-corp" };
manifest.cross_origin_opener_policy = { value: "same-origin" };
manifest.content_scripts[0].js.push("ai.js");
manifest.content_scripts[0].css.push("ai.css");
fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2));

const popup = path.join(out, "popup.html");
fs.writeFileSync(popup, fs.readFileSync(popup, "utf8")
  .replace("<label><span data-i18n=\"language\">", `<label><input type="checkbox" id="aiEnabled"> <span id="ai-toggle"></span></label>
  <p id="ai-note" style="margin:0 0 6px;color:#666;font-size:11px"></p>
  <p id="ai-status" style="margin:0 0 8px;font-size:11px"></p>
  <label><span data-i18n="language">`)
  .replace('<script src="popup.js"></script>', '<script src="popup.js"></script>\n  <script src="popup-ai.js"></script>'));
console.log("build:", out);
