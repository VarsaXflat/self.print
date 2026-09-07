"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Job = any;
type Settings = any;

const money=(n:number)=>`Rp ${Number(n||0).toLocaleString("id-ID")}`;const mediaLabel=(m:any)=>({hvs:"Plain paper",matte:"Matte paper",premium_glossy:"Premium Glossy",photo_glossy:"Photo Paper Glossy"}[m]||m||"-");

export default function Home(){
  const [queue,setQueue]=useState<Job[]>([]);
  const [settings,setSettings]=useState<Settings>({maintenance:false,defaultPaper:"A4",defaultMedia:"hvs",prices:{hvs:500,color:1000,other:1000},printer:{paperSizes:[]}});
  const [file,setFile]=useState<File|null>(null); const [copies,setCopies]=useState(1); const [color,setColor]=useState("color");
  const [detectedPages,setDetectedPages]=useState<number|null>(null);
  const [countingPages,setCountingPages]=useState(false);
  const [size,setSize]=useState("A4"); const [orientation,setOrientation]=useState("portrait"); const [media,setMedia]=useState("hvs"); const [laminating,setLaminating]=useState(false); const [pages,setPages]=useState("all"); const [note,setNote]=useState(""); const [job,setJob]=useState<Job|null>(null); const [message,setMessage]=useState("");
  const [senderName,setSenderName]=useState(String()); const [senderPhone,setSenderPhone]=useState(String());
  const [chat,setChat]=useState<any[]>([]); const [chatText,setChatText]=useState(""); const fileExt=file?.name.split(".").pop()?.toLowerCase()||"";
  const timer=useRef<any>(null);

  async function load(){try{const r=await fetch("/api/jobs",{cache:"no-store"});const d=await r.json();setQueue(d.jobs||[]);setSettings((x:any)=>({
  ...x,
  maintenance: Boolean(d.maintenance),
  defaultPaper: d.defaultPaper || x.defaultPaper || "A4",
  defaultMedia: d.defaultMedia || x.defaultMedia || "hvs",
  prices: d.prices || x.prices,
   printer: d.printer || x.printer,
   announcement: d.announcement || x.announcement || ""
})); if(!job && d.jobs?.length===0){}}catch{}}
  useEffect(()=>{load(); const t=setInterval(load,3000); return()=>clearInterval(t)},[]);
  useEffect(()=>{if(settings.defaultPaper) setSize((x:string)=>x==="A4"?settings.defaultPaper:x)},[settings.defaultPaper]);
  useEffect(()=>{if(!job)return; const poll=async()=>{const r=await fetch(`/api/jobs/${job.id}`,{cache:"no-store"});if(r.ok){const d=await r.json();setJob(d);}}; poll();timer.current=setInterval(poll,1500); return()=>clearInterval(timer.current)},[job?.id]);
  useEffect(()=>{if(!job)return; const poll=async()=>{const r=await fetch(`/api/chat?job=${job.id}`,{cache:"no-store"});if(r.ok)setChat((await r.json()).messages||[])};poll();const t=setInterval(poll,2000);return()=>clearInterval(t)},[job?.id]);

  const pricePerSheet=useMemo(()=>media==="hvs"?settings.prices.hvs:media==="matte"?settings.prices.matte:settings.prices.other,[media,settings]);
  const laminatingPrice=laminating?5000:0;
  const selectedSheets=detectedPages===null?0:(pages.toLowerCase()==='all'?detectedPages:Math.min(detectedPages,pages.split(',').reduce((n,part)=>{const x=part.trim();if(/^\d+$/.test(x))return n+1;const r=x.match(/^(\d+)\s*-\s*(\d+)$/);return r&&Number(r[2])>=Number(r[1])?n+Number(r[2])-Number(r[1])+1:n},0))); const sheets=selectedSheets;
  const total=(pricePerSheet+laminatingPrice)*sheets*copies;
  const queueBefore=job?queue.filter(x=>{const t=new Date(x.created_at).getTime();const jt=new Date(job.created_at).getTime();return t<jt&&["queued","claimed","printing"].includes(x.status)}):[];
  const queuePosition=job&&job.status==="queued"?queueBefore.length+1:0;
  const queueText=job?.status==="queued"?`Menunggu antrean AÃ¯Â¿Â½ Posisi ${queuePosition}`:job?.status_detail||"";

  async function handleFileChange(nextFile: File|null) {
    setFile(nextFile);
    setDetectedPages(null);
    setMessage("");
    if (!nextFile) return;
    setCountingPages(true);
    try {
      const f = new FormData();
      f.append("file", nextFile);
      const r = await fetch("/api/jobs/page-count", { method: "POST", body: f });
      const d = await r.json();
      if (!r.ok) {
        setMessage(d.error || "Jumlah halaman tidak dapat dihitung.");
        return;
      }
      setDetectedPages(Math.max(1, Number(d.detected_pages) || 1));
    } catch {
      setMessage("Gagal menghitung jumlah halaman.");
    } finally {
      setCountingPages(false);
    }
  }
  async function submit(e:React.FormEvent){e.preventDefault();setMessage("");if(settings.maintenance){setMessage("Layanan sedang maintenance oleh admin.");return}if(!file){setMessage("Silakan pilih file.");return}if(!senderName.trim()){setMessage("Nama pengirim wajib diisi.");return}if(size==="custom"&&!note.trim()){setMessage("Untuk ukuran Custom, jelaskan kebutuhan ukuran pada Note / Catatan.");return}if(countingPages||detectedPages===null){setMessage("Tunggu sampai jumlah halaman selesai dihitung.");return}
    const f=new FormData();f.append("file",file);f.append("sender_name",senderName.trim());f.append("sender_phone",senderPhone.trim());f.append("copies",String(copies));f.append("detected_pages",String(detectedPages||1));f.append("color",color);f.append("size",size);f.append("orientation",orientation);f.append("orientation",orientation);f.append("media",media);f.append('laminating',String(laminating));f.append("pages",pages);f.append("note",note);f.append("native_settings","true");
    const r=await fetch("/api/jobs",{method:"POST",body:f});const d=await r.json();if(!r.ok){setMessage(d.error||"Gagal membuat antrean.");return}setJob(d);setChat([]);
  }
  async function sendChat(){if(!job||!chatText.trim())return;await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({job:job.id,from:"consumer",message:chatText})});setChatText("");}

  if(settings.maintenance&&!job) return <main className="container"><section className="card"><div className="brand">PRINT STAND</div><div className="maintenance"><div className="big-icon">ÃƒÂ°Ã…Â¸Ã¢â‚¬ÂÃ‚Â§</div><h1>Sedang Maintenance</h1><p>Aktivitas pencetakan sementara ditutup. Silakan coba kembali setelah admin membuka layanan.</p></div></section></main>;
  return <main className="container"><section className="card wide-card"><header className="topbar"><div><div className="brand">PRINT STAND</div><h1>Cetak dari HP</h1><p className="description">Upload file, pilih pengaturan, lalu pantau antrean sampai selesai.</p></div><a href="/admin" className="admin-link">Admin</a></header>
    <a href="/queue" className="queue-check-button">CEK ANTREAN CETAK</a>

      {settings.announcement&&<div className="announcement"><strong>PENGUMUMAN</strong><div>{settings.announcement}</div></div>}

    {!job?<form onSubmit={submit}>
       <div className="grid three">
         <label>Nama Pengirim<input value={senderName} onChange={e=>setSenderName(e.target.value)} placeholder="Nama untuk pengambilan" required /></label>
         <label>Nomor HP <small>(opsional)</small><input value={senderPhone} onChange={e=>setSenderPhone(e.target.value)} placeholder="Contoh: 08123456789" inputMode="tel" /></label>
       </div>
      <label className="upload"><span>ÃƒÂ°Ã…Â¸Ã¢â‚¬Å“Ã¢â‚¬Å¾ Pilih Dokumen / Foto</span><input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" onChange={e=>handleFileChange(e.target.files?.[0]||null)}/>{file&&<small>{file.name}</small>}<small>PDF, Word, Excel, PowerPoint, JPG, PNG, WebP, TXT ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â maks. 50 MB</small></label>
      <div className="section-title">Pengaturan cetak</div>
      <div className="grid three">
        <label>Media<select value={media} onChange={e=>setMedia(e.target.value)}><option value="hvs">Plain paper</option><option value="matte">Matte paper</option><option value="premium_glossy">Premium Glossy</option><option value="photo_glossy">Photo Paper Glossy</option></select><small>Jenis media/kertas printer. <span className="media-info-wrap"><span className="media-info-bubble">i</span><span className="media-info-note">Plain paper = HVS untuk dokumen umum. Matte paper = kertas doff sejenis kertas sampul. Jika ingin request warna tertentu untuk Matte paper, tuliskan detailnya pada Note / Catatan. Premium Glossy = kertas foto glossy sekitar 200 gsm, lebih tipis. Photo Paper Glossy = kertas foto glossy sekitar 260 gsm, lebih tebal dan memiliki tekstur.</span></span></small></label>
        <label>Ukuran<select value={size} onChange={e=>setSize(e.target.value)}><option value="A4">A4</option><option value="F4">F4</option><option value="custom">Custom</option></select><small>{size==="custom"?"Ukuran custom harus dijelaskan pada Note / Catatan. Admin akan memprosesnya secara manual.":"Ukuran kertas yang tersedia: A4, F4, atau Custom."}</small></label><label>Orientasi<select value={orientation} onChange={e=>setOrientation(e.target.value)}><option value="portrait">Portrait (Tegak)</option><option value="landscape">Landscape (Mendatar)</option></select><small>Dokumen akan dicetak mengikuti orientasi yang dipilih.</small></label><label className="checkbox-option"><input type="checkbox" checked={laminating} onChange={e=>setLaminating(e.target.checked)}/><span>Laminating Ã¢â‚¬â€ Rp 5.000 / lembar</span></label>
        <label>Warna<select value={color} onChange={e=>setColor(e.target.value)}><option value="bw">Hitam Putih</option><option value="color">Warna</option></select></label>
      </div>
      <label>Halaman yang dicetak<input value={pages} onChange={e=>setPages(e.target.value)} placeholder="all atau contoh: 1-3,5,8"/><small>Untuk PDF dapat memilih halaman/range. File Office dipertahankan dalam format asli dan agent tidak memaksa layout.</small></label>
      <div className="total"><span>Jumlah halaman</span><strong>{countingPages?"Menghitung...":detectedPages===null?"-":selectedSheets}</strong></div>
      <label>Jumlah Copy<div className="counter"><button type="button" onClick={()=>setCopies(Math.max(1,copies-1))}>ÃƒÂ¢Ã‹â€ Ã¢â‚¬â„¢</button><strong>{copies}</strong><button type="button" onClick={()=>setCopies(copies+1)}>+</button></div></label>
      <label>Note / Catatan{size==="custom"&&<small className="warning">Untuk ukuran Custom, wajib jelaskan kebutuhan ukuran pada catatan.</small>}<textarea value={note} onChange={e=>setNote(e.target.value)} placeholder={size==="custom"?"Contoh: ukuran 20 x 30 cm, portrait, potong sesuai ukuran...":"Contoh: tolong staples 2 lembar..."}/></label>
      <div className="total"><span>Harga per lembar</span><strong>{money(pricePerSheet)}</strong></div><div className="total"><span>Total</span><strong>{money(total)}</strong></div><p className="payment-note">Pembayaran ditampilkan sebagai total harga. Proses penentuan harga dilakukan oleh sistem berdasarkan tarif admin.</p>
      {media!=="hvs"&&<div className="warning">ÃƒÂ¢Ã…Â¡Ã‚Â ÃƒÂ¯Ã‚Â¸Ã‚Â Media selain HVS memerlukan verifikasi admin sebelum diproses.</div>}
      <button className="primary" type="submit">KIRIM KE ANTREAN</button>{message&&<div className="message">{message}</div>}

    </form>:<div>
       <div className="job-head"><div><small>NAMA PENGIRIM</small><h2>{job.sender_name||"Konsumen"}</h2><div>{job.original_name}</div>{job.sender_phone&&<small>HP: {job.sender_phone}</small>}</div><span className={`status ${job.status}`}>{statusLabel(job.status)}</span></div>
      <div className="progress"><div className={job.status==="queued"?"on":"on"}></div><div className={['claimed','printing','completed'].includes(job.status)?"on":""}></div><div className={['printing','completed'].includes(job.status)?"on":""}></div><div className={job.status==="completed"?"on":""}></div></div>
      <p className="status-detail">{queueText}</p>
       {job.status==="queued"&&<div className="queue-info"><div><small>NAMA PENGIRIM</small><strong>{job.sender_name||"Konsumen"}</strong></div><div><small>POSISI ANTREAN</small><strong>#{queuePosition}</strong></div><div><small>DI DEPAN ANDA</small><strong>{Math.max(0,queuePosition-1)} konsumen</strong></div></div>}
            <div className="summary"><div><small>Media</small><b>{job.media}</b></div><div><small>Kertas</small><b>{job.size}</b></div><div><small>Copy</small><b>{job.copies}</b></div><div><small>Total</small><b>{money(job.total_price)}</b></div></div>
      {job.paper_alert_pending&&!job.paper_verified&&<div className="warning">Menunggu admin memverifikasi kertas.</div>}
      <div className="chat"><h3>Chat dengan Admin</h3><div className="chat-box">{chat.length?chat.map((m,i)=><div key={i} className={`bubble ${m.from}`}>{m.message}<small>{new Date(m.at).toLocaleTimeString("id-ID")}</small></div>):<small>Belum ada pesan.</small>}</div><div className="chat-send"><input value={chatText} onChange={e=>setChatText(e.target.value)} placeholder="Tulis pertanyaan..." onKeyDown={e=>{if(e.key==="Enter")sendChat()}}/><button type="button" onClick={sendChat}>Kirim</button></div></div>
      <button className="secondary" onClick={()=>location.reload()}>CETAK DOKUMEN LAIN</button>
    </div>}</section></main>
}
function statusLabel(s:string){return ({queued:"TERTUNDA",claimed:"DIPROSES",printing:"DICETAK",completed:"SELESAI ÃƒÂ¢Ã…â€œÃ¢â‚¬Å“",failed:"GAGAL",cancelled:"DIBATALKAN"} as any)[s]||s}



















