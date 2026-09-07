const fs = require("fs");

const p = "app/page.tsx";
const lines = fs.readFileSync(p, "utf8").split(/\r?\n/);

const index = lines.findIndex(x =>
  x.includes("const queuePosition=")
);

if (index < 0) {
  throw new Error("QUEUE POSITION TIDAK DITEMUKAN - STOP");
}

const newLines = [
  '  const queueBefore=job?queue.filter(x=>{const t=new Date(x.created_at).getTime();const jt=new Date(job.created_at).getTime();return t<jt&&["queued","claimed","printing"].includes(x.status)}):[];',
  '  const queuePosition=job&&job.status==="queued"?queueBefore.length+1:0;',
  '  const queueSheetsBefore=queueBefore.reduce((sum,x)=>sum+Math.max(1,Number(x.total_sheets)||Number(x.detected_pages)||1),0);',
  '  const currentSheets=Math.max(1,Number(job?.total_sheets)||Number(job?.detected_pages)||1);',
  '  const estimatedMinutes=job?.status==="queued"?Math.max(1,queueSheetsBefore+queueBefore.length):0;',
  '  const queueText=job?.status==="queued"?`Menunggu antrean Aú Posisi ${queuePosition} Aú Perkiraan ${estimatedMinutes} menit lagi`:job?.status_detail||"";'
];

lines.splice(index, 2, ...newLines);

fs.writeFileSync(p, lines.join("\n"), "utf8");

console.log("QUEUE LOGIC FIX OK");