const fs = require("fs");

const p = "app/page.tsx";
let s = fs.readFileSync(p, "utf8");

s = s.replace(
  /  const queueSheetsBefore=.*\r?\n/,
  ""
);

s = s.replace(
  /  const currentSheets=.*\r?\n/,
  ""
);

s = s.replace(
  /  const estimatedMinutes=.*\r?\n/,
  ""
);

s = s.replace(
  /  const queueText=.*\r?\n/,
  '  const queueText=job?.status==="queued"?`Menunggu antrean Aú Posisi ${queuePosition}`:job?.status_detail||"";\n'
);

s = s.replace(
  /\{job\.status==="queued"&&<div className="queue-info">.*?<\/div>\}\r?\n/,
  '{job.status==="queued"&&<div className="queue-info"><div><small>POSISI ANTREAN</small><strong>#{queuePosition}</strong></div><div><small>DI DEPAN ANDA</small><strong>{Math.max(0,queuePosition-1)} konsumen</strong></div></div>}\n'
);

s = s.replace(
  /\{\\?\["claimed","printing"\]\.includes\(job\.status\)&&<div className="queue-info">.*?<\/div>\}\r?\n/,
  ""
);

fs.writeFileSync(p, s, "utf8");

console.log("QUEUE TANPA ESTIMASI WAKTU OK");