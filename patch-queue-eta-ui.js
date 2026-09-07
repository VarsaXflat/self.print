const fs = require("fs");

const p = "app/page.tsx";
const s = fs.readFileSync(p, "utf8");

const old =
'      <p className="status-detail">{queueText}</p>\n' +
'      <div className="summary">';

const neu =
'      <p className="status-detail">{queueText}</p>\n' +
'      {job.status==="queued"&&<div className="queue-info"><div><small>POSISI ANTREAN</small><strong>#{queuePosition}</strong></div><div><small>DI DEPAN ANDA</small><strong>{Math.max(0,queuePosition-1)} konsumen</strong></div><div><small>PERKIRAAN MENUNGGU</small><strong>ñ {estimatedMinutes} menit</strong></div></div>}\n' +
'      {["claimed","printing"].includes(job.status)&&<div className="queue-info"><div><small>STATUS ANTREAN</small><strong>Sedang diproses</strong></div><div><small>LEMBAR PESANAN</small><strong>{currentSheets}</strong></div></div>}\n' +
'      <div className="summary">';

if (!s.includes(old)) {
  throw new Error("BLOK STATUS UI TIDAK DITEMUKAN - STOP");
}

fs.writeFileSync(p, s.replace(old, neu), "utf8");

console.log("QUEUE ETA UI OK");