// Đóng gói file .zip để nộp store.
//   node scripts/package.js             bản đủ 3 trang
//   node scripts/package.js --youtube   bản chỉ YouTube (xin ít quyền hơn)
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.join(__dirname, "..");
const youtubeOnly = process.argv.includes("--youtube");
const out = path.join(root, "dist", youtubeOnly ? "youtube" : "full");
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, "extension"), out, { recursive: true });

const manifestFile = path.join(out, "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
if (youtubeOnly) {
  manifest.description = "Che video AI trên YouTube theo hashtag, nhãn AI và danh sách kênh bạn chặn.";
  manifest.content_scripts[0].matches = ["*://*.youtube.com/*"];
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
}

const zip = `${out}-${manifest.version}.zip`;
fs.rmSync(zip, { force: true });
// tar có sẵn trên Windows 10+ và ghi đường dẫn trong zip bằng dấu "/".
const tar = process.platform === "win32" ? path.join(process.env.SystemRoot, "System32", "tar.exe") : "bsdtar";
execFileSync(tar, ["-a", "-c", "-f", zip, "-C", out, ...fs.readdirSync(out)]);
console.log(zip);
