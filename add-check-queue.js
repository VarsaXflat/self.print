const fs = require("fs");

const p = "app/page.tsx";
let s = fs.readFileSync(p, "utf8");

if (s.includes("CEK ANTREAN CETAK")) {
  throw new Error("FITUR CEK ANTREAN SUDAH ADA - STOP");
}

s = s.replace(
  'const [chat,setChat]=useState<any[]>([]); const [chatText,setChatText]=useState("");',
  'const [chat,setChat]=useState<any[]>([]); const [chatText,setChatText]=useState(""); const [queueLookup,setQueueLookup]=useState(""); const [lookupMessage,setLookupMessage]=useState(""); const [lookupLoading,setLookupLoading]=useState(false);'
);

s = s.replace(
  '  useEffect(()=>{load(); const t=setInterval(load,3000); return()=>clearInterval(t)},[]);',
  `  useEffect(()=>{load(); const t=setInterval(load,3000); return()=>clearInterval(t)},[]);

  useEffect(()=>{
    try{
      const saved=localStorage.getItem("printstand_job_id");
      if(saved) setQueueLookup(saved);
    }catch{}
  },[]);`
);

s = s.replace(
  'const d=await r.json();if(!r.ok){setMessage(d.error||"Gagal membuat antrean.");return}setJob(d);setChat([]);',
  'const d=await r.json();if(!r.ok){setMessage(d.error||"Gagal membuat antrean.");return}setJob(d);setChat([]);try{localStorage.setItem("printstand_job_id",String(d.id));}catch{}'
);

const marker =
'  async function sendChat(){if(!job||!chatText.trim())return;await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({job:job.id,from:"consumer",message:chatText})});setChatText("");}';

const lookupFn = `
  async function checkQueue(e:React.FormEvent){
    e.preventDefault();
    setLookupMessage("");
    const id=queueLookup.trim();
    if(!id){
      setLookupMessage("Masukkan nomor antrean.");
      return;
    }
    setLookupLoading(true);
    try{
      const r=await fetch(\`/api/jobs/\${encodeURIComponent(id)}\`,{cache:"no-store"});
      const d=await r.json();
      if(!r.ok){
        setLookupMessage(d.error||"Nomor antrean tidak ditemukan.");
        return;
      }
      setJob(d);
      setChat([]);
      try{localStorage.setItem("printstand_job_id",id);}catch{}
    }catch{
      setLookupMessage("Gagal mengecek antrean.");
    }finally{
      setLookupLoading(false);
    }
  }
`;

if (!s.includes(marker)) {
  throw new Error("FUNGSI SEND CHAT TIDAK DITEMUKAN");
}

s = s.replace(marker, marker + lookupFn);

const oldFormStart = '    {!job?<form onSubmit={submit}>';

const newFormStart = `    {!job?<div>
      <form onSubmit={submit}>`;

if (!s.includes(oldFormStart)) {
  throw new Error("BLOK FORM AWAL TIDAK DITEMUKAN");
}

s = s.replace(oldFormStart, newFormStart);

const oldFormEnd =
'      <button className="primary" type="submit">KIRIM KE ANTREAN</button>{message&&<div className="message">{message}</div>}\\n     </form>:<div>';

const newFormEnd = `      <button className="primary" type="submit">KIRIM KE ANTREAN</button>{message&&<div className="message">{message}</div>}
      </form>

      <div className="queue-check">
        <div className="section-title">Cek antrean cetak</div>
        <p className="description">Sudah pernah mengirim dokumen? Masukkan nomor antrean untuk melihat posisi terbaru.</p>
        <form onSubmit={checkQueue}>
          <label>Nomor antrean
            <input value={queueLookup} onChange={e=>setQueueLookup(e.target.value)} placeholder="Contoh: 1756712345678" />
          </label>
          <button className="secondary" type="submit" disabled={lookupLoading}>
            {lookupLoading?"MENGECEK...":"CEK ANTREAN CETAK"}
          </button>
          {lookupMessage&&<div className="message">{lookupMessage}</div>}
        </form>
      </div>
    </div>:<div>`;

if (!s.includes(oldFormEnd)) {
  throw new Error("AKHIR FORM AWAL TIDAK DITEMUKAN");
}

s = s.replace(oldFormEnd, newFormEnd);

const oldJobHead =
'       <div className="job-head"><div><small>ANTREAN #{job.id}</small><h2>{job.original_name}</h2></div><span className={`status ${job.status}`}>{statusLabel(job.status)}</span></div>';

const newJobHead =
'       <div className="job-head"><div><small>NOMOR ANTREAN</small><h2>#{job.id}</h2><div>{job.original_name}</div></div><span className={`status ${job.status}`}>{statusLabel(job.status)}</span></div>';

if (!s.includes(oldJobHead)) {
  throw new Error("JOB HEAD TIDAK DITEMUKAN");
}

s = s.replace(oldJobHead, newJobHead);

fs.writeFileSync(p, s, "utf8");

console.log("FITUR CEK ANTREAN CETAK OK");