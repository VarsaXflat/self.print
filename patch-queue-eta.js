const fs = require("fs");

const p = "app/page.tsx";
const s = fs.readFileSync(p, "utf8");

const old =
'  const queuePosition=job?queue.filter(x=>x.status==="queued" && new Date(x.created_at).getTime()<=new Date(job.created_at).getTime()).length:0;\n' +
'  const queueText=job?.status==="queued"?`Tertunda / menunggu antrean${queuePosition?` Aú Posisi ${queuePosition}`:""}`:job?.status_detail||"";';

const neu =
'  const queueBefore=job?queue.filter(x=>{const t=new Date(x.created_at).getTime();const jt=new Date(job.created_at).getTime();return t<jt&&["queued","claimed","printing"].includes(x.status)}):[];\n' +
'  const queuePosition=job&&job.status==="queued"?queueBefore.length+1:0;\n' +
'  const queueSheetsBefore=queueBefore.reduce((sum,x)=>sum+Math.max(1,Number(x.total_sheets)||Number(x.detected_pages)||1),0);\n' +
'  const currentSheets=Math.max(1,Number(job?.total_sheets)||Number(job?.detected_pages)||1);\n' +
'  const estimatedMinutes=job?.status==="queued"?Math.max(1,queueSheetsBefore+queueBefore.length):0;\n' +
'  const queueText=job?.status==="queued"?`Menunggu antrean Aú Posisi ${queuePosition} Aú Perkiraan ${estimatedMinutes} menit lagi`:job?.status_detail||"";';

if (!s.includes(old)) {
  throw new Error("BLOK QUEUE LAMA TIDAK DITEMUKAN - STOP");
}

const result = s.replace(old, neu);

fs.writeFileSync(p, result, "utf8");

console.log("QUEUE ETA LOGIC OK");