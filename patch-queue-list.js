const fs=require("fs");

const p="app/page.tsx";
let s=fs.readFileSync(p,"utf8");

if(!s.includes("queueLookup"))throw new Error("QUEUE LOOKUP TIDAK DITEMUKAN - STOP");

s=s.replace(
'const [chat,setChat]=useState<any[]>([]); const [chatText,setChatText]=useState(""); const [queueLookup,setQueueLookup]=useState(""); const [lookupMessage,setLookupMessage]=useState(""); const [lookupLoading,setLookupLoading]=useState(false);',
'const [chat,setChat]=useState<any[]>([]); const [chatText,setChatText]=useState(""); const [showQueue,setShowQueue]=useState(false);'
);

const start=s.indexOf('  async function checkQueue(');
if(start<0)throw new Error("CHECK QUEUE FUNCTION TIDAK DITEMUKAN");

const end=s.indexOf('\n  async function sendChat',start);
if(end<0)throw new Error("SEND CHAT MARKER TIDAK DITEMUKAN");

s=s.slice(0,start)+s.slice(end+1);

s=s.replace(
'try{localStorage.setItem("printstand_job_id",String(d.id));}catch{}',
''
);

s=s.replace(
'try{localStorage.setItem("printstand_job_id",String(d.id))}catch{}',
''
);

const savedEffect=`  useEffect(()=>{
    try{
      const saved=localStorage.getItem("printstand_job_id");
      if(saved) setQueueLookup(saved);
    }catch{}
  },[]);

`;

s=s.replace(savedEffect,"");

const oldHeader='<header className="topbar"><div><div className="brand">PRINT STAND</div><h1>Cetak dari HP</h1><p className="description">Upload file, pilih pengaturan, lalu pantau antrean sampai selesai.</p></div><a href="/admin" className="admin-link">Admin</a></header>';

const newHeader=`<header className="topbar"><div><div className="brand">PRINT STAND</div><h1>Cetak dari HP</h1><p className="description">Upload file, pilih pengaturan, lalu pantau antrean sampai selesai.</p></div><a href="/admin" className="admin-link">Admin</a></header>

    <button type="button" className="queue-check-button" onClick={()=>setShowQueue(x=>!x)}>
      {showQueue?"TUTUP ANTREAN":"CEK ANTREAN CETAK"}
    </button>

    {showQueue&&<div className="queue-list">
      <div className="section-title">Antrean cetak saat ini</div>
      {queue.filter(x=>["queued","claimed","printing"].includes(x.status)).length===0?
        <p className="description">Tidak ada pesanan yang sedang diproses.</p>:
        queue
          .filter(x=>["queued","claimed","printing"].includes(x.status))
          .sort((a,b)=>new Date(a.created_at).getTime()-new Date(b.created_at).getTime())
          .map((x,i)=>{
            const before=queue.filter(y=>{
              const yt=new Date(y.created_at).getTime();
              const xt=new Date(x.created_at).getTime();
              return yt<xt&&["queued","claimed","printing"].includes(y.status);
            }).length;
            return <div className="queue-item" key={x.id}>
              <div>
                <strong>#{i+1}</strong>
                <div>{x.original_name}</div>
                <small>{x.status==="queued"?\`Menunggu antrean Aú \${before} konsumen di depan\`:x.status==="claimed"?"Sedang diproses":"Sedang dicetak"}</small>
              </div>
              <span className={\`status \${x.status}\`}>{statusLabel(x.status)}</span>
            </div>;
          })
      }
    </div>}`;

if(!s.includes(oldHeader))throw new Error("HEADER TIDAK DITEMUKAN - STOP");

s=s.replace(oldHeader,newHeader);

const oldQueueBlock=`      <div className="queue-check">
        <div className="section-title">Cek antrean cetak</div>
        <p className="description">Sudah pernah mengirim dokumen? Masukkan nomor antrean untuk melihat posisi terbaru.</p>
        <form onSubmit={checkQueue}>
          <label>Nomor antrean
            <input value={queueLookup} onChange={e=>setQueueLookup(e.target.value)} placeholder="Masukkan nomor antrean" />
          </label>
          <button className="secondary" type="submit" disabled={lookupLoading}>
            {lookupLoading?"MENGECEK...":"CEK ANTREAN CETAK"}
          </button>
          {lookupMessage&&<div className="message">{lookupMessage}</div>}
        </form>
      </div>`;

if(s.includes(oldQueueBlock)){
  s=s.replace(oldQueueBlock,"");
}

fs.writeFileSync(p,s,"utf8");
console.log("QUEUE LIST TANPA NOMOR OK");