const fs = require("fs");
const p = "app/page.tsx";

let s = fs.readFileSync(p, "utf8");

const oldCode = `setSettings((x:any)=>({...x,maintenance:d.maintenance}))`;

const newCode = `setSettings((x:any)=>({
  ...x,
  maintenance: Boolean(d.maintenance),
  defaultPaper: d.defaultPaper || x.defaultPaper || "A4",
  defaultMedia: d.defaultMedia || x.defaultMedia || "hvs",
  prices: d.prices || x.prices,
  printer: d.printer || x.printer
}))`;

if (!s.includes(oldCode)) {
  console.error("TARGET setSettings TIDAK DITEMUKAN");
  process.exit(1);
}

s = s.replace(oldCode, newCode);

fs.writeFileSync(p, s, "utf8");
console.log("CONSUMER LOAD SYNC PATCHED");