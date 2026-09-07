const fs = require("fs");
const p = "app/api/jobs/route.ts";

let s = fs.readFileSync(p, "utf8");

const oldCode = `return NextResponse.json({ jobs, maintenance: Boolean(s.maintenance) });`;

const newCode = `return NextResponse.json({
    jobs,
    maintenance: Boolean(s.maintenance),
    defaultPaper: s.defaultPaper || "A4",
    defaultMedia: s.defaultMedia || "hvs",
    prices: s.prices || { hvs: 500, color: 1500, other: 1000 },
    printer: s.printer || { name: "", paperSizes: [] },
  });`;

if (!s.includes(oldCode)) {
  console.error("TARGET GET /api/jobs TIDAK DITEMUKAN");
  process.exit(1);
}

s = s.replace(oldCode, newCode);

fs.writeFileSync(p, s, "utf8");
console.log("CONSUMER SETTINGS SYNC PATCHED");