// Copies the web app (kept at the repository root for GitHub Pages) into www/,
// the folder Capacitor packages into the Android app.
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const out = path.join(root, "www");
const files = ["index.html", "style.css", "script.js", "manifest.webmanifest", "sw.js", "icons"];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const file of files) fs.cpSync(path.join(root, file), path.join(out, file), { recursive: true });
console.log(`Copied ${files.length} items to www/`);
