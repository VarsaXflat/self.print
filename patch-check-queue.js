const fs=require("fs");
const p="app/page.tsx";
let s=fs.readFileSync(p,"utf8");

if(s.includes("queueLookup"))throw new Error("PATCH SUDAH ADA - STOP");

s=s.replace(
'const [chat,setChat]=useState<any[]>([]); const [chatText,setChatText]=useState("");',
'const [chat,setChat]=useState<any[]>([]); const [chatText,setChatText]=useState(""); const [queueLookup,setQueueLookup]=useState(""); const [lookupMessage,setLookupMessage]=useState(""); const [lookupLoading,setLookupLoading]=useState(false);'
);

s=s.replace(
'  const timer=useRef<any>(null);',
'  const timer=useRef<any>(null);'
);

const marker='  async function sendChat(){';
const pos=s.indexOf(marker);
if(pos<0)throw new Error("SEND CHAT TIDAK DITEMUKAN");

const fn=`  async function checkQueue(e){
    e.preventDefault();
    setLookupMessage("");
    const id=queueLookup.trim();
    if(!id){setLookupMessage("Masukkan nomor antrean.");return}
    setLookupLoading(true);
    try{
      const r=await fetch("/api/jobs/"+encodeURIComponent(id),{cache:"no-store"});
      const d=await r.json();
      if(!r.ok){setLookupMessage(d.error||"Nomor antrean tidak ditemukan.");return}
      setJob(d);
      setChat([]);
      try{localStorage.setItem("printstand_job_id",id)}catch{}
    }catch{
      setLookupMessage("Gagal mengecek antrean.");
    }finally{
      setLookupLoading(false);
    }
  }

`;

s=s.slice(0,pos)+fn+s.slice(pos);

const old='      <button className="primary" type="submit">KIRIM KE ANTREAN</button>{message&&<div className="message">{message}</div>}';
const add=old+`
      <div className="queue-check">
        <div className="section-title">Cek antrean cetak</div>
        <p className="description">Sudah pernah mengirim dokumen? Masukkan nomor antrean untuk melihat posisi terbaru.</p>
        <form onSubmit={checkQueue}>
          <label>Nomor antrean<input value={queueLookup} onChange={e=>setQueueLookup(e.target.value)} placeholder="Masukkan nomor antrean"/></label>
          <button className="secondary" type="submit" disabled={lookupLoading}>{lookupLoading?"MENGECEK...":"CEK ANTREAN CETAK"}</button>
          {lookupMessage&&<div className="message">{lookupMessage}</div>}
        </form>
      </div>`;

if(!s.includes(old))throw new Error("TOMBOL KIRIM TIDAK DITEMUKAN");

s=s.replace(old,add);

const oldSubmit='setJob(d);setChat([]);';
if(!s.includes(oldSubmit))throw new Error("SET JOB TIDAK DITEMUKAN");

s=s.replace(
oldSubmit,
oldSubmit+'try{localStorage.setItem("printstand_job_id",String(d.id))}catch{}',
1
);

fs.writeFileSync(p,s,"utf8");
console.log("CHECK QUEUE PATCH OK");