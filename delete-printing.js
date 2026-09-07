const fs = require("fs");
const path = require("path");

const dir = path.join(process.cwd(), "data", "jobs");

if (!fs.existsSync(dir)) {
  console.log("Folder data/jobs tidak ditemukan.");
  process.exit(1);
}

const files = fs.readdirSync(dir).filter(function (x) {
  return x.endsWith(".json");
});

let deleted = 0;

for (const name of files) {
  const file = path.join(dir, name);

  try {
    const job = JSON.parse(fs.readFileSync(file, "utf8"));

    if (String(job.status || "").toLowerCase() !== "printing") {
      continue;
    }

    console.log("Menghapus job: " + name);
    console.log("Filename: " + (job.filename || "-"));

    fs.unlinkSync(file);
    deleted++;

    if (job.filename) {
      const pdf = path.join(dir, path.basename(String(job.filename)));

      if (fs.existsSync(pdf)) {
        fs.unlinkSync(pdf);
        console.log("PDF dihapus: " + path.basename(pdf));
      }
    }
  } catch (err) {
    console.log("Gagal membaca: " + name);
  }
}

console.log("");
console.log("Selesai. " + deleted + " job printing dihapus.");