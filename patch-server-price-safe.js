const fs = require("fs");

const p = "app/api/jobs/route.ts";
let s = fs.readFileSync(p, "utf8");

const old = `const pricePerSheet = Number(
    media === "hvs"
      ? (color === "color" ? s.prices.color : s.prices.hvs)
      : s.prices.other
  ) || 0;`;

const neu = `const pricePerSheet = Math.max(
    0,
    Number(
      media === "hvs"
        ? (color === "color" ? s.prices?.color : s.prices?.hvs)
        : s.prices?.other
    ) || 0
  );`;

if (!s.includes(old)) {
  console.error("TARGET HARGA TIDAK DITEMUKAN");
  process.exit(1);
}

s = s.replace(old, neu);
fs.writeFileSync(p, s, "utf8");

console.log("SERVER PRICE VALIDATION PATCHED");