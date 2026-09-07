const fs = require("fs");

const p = "app/api/jobs/route.ts";
let s = fs.readFileSync(p, "utf8");

const old =
`return NextResponse.json({ jobs, maintenance: Boolean(s.maintenance) });`;

const neu =
`return NextResponse.json({
    jobs,
    maintenance: Boolean(s.maintenance),
    defaultPaper: s.defaultPaper || "A4",
    defaultMedia: s.defaultMedia || "hvs",
    prices: {
      hvs: Number(s.prices?.hvs ?? 500),
      color: Number(s.prices?.color ?? 1500),
      other: Number(s.prices?.other ?? 1000),
    },
    printer: s.printer || { name: "", paperSizes: [] },
  });`;

if (!s.includes(old)) {
  console.error("TARGET TIDAK DITEMUKAN");
  process.exit(1);
}

s = s.replace(old, neu);
fs.writeFileSync(p, s, "utf8");

console.log("JOB API SETTINGS SYNC PATCHED");