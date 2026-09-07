const fs = require("fs");

const p = "app/admin/page.tsx";
let s = fs.readFileSync(p, "utf8");

const old =
`async function save(body:any){await fetch("/api/admin/settings",{method:"POST",headers:{"Content-Type":"application/json","x-admin-pin":pin},body:JSON.stringify(body)});load()}`;

const neu =
`async function save(body:any){
    const r=await fetch("/api/admin/settings",{
      method:"POST",
      headers:{"Content-Type":"application/json","x-admin-pin":pin},
      body:JSON.stringify(body)
    });
    if(r.status===401){
      setOk(false);
      setMessage("PIN administrator salah atau sudah berubah.");
      return;
    }
    if(!r.ok){
      setMessage("Gagal menyimpan pengaturan.");
      return;
    }
    setMessage("Pengaturan berhasil disimpan.");
    load();
  }`;

if (!s.includes(old)) {
  console.error("TARGET SAVE TIDAK DITEMUKAN");
  process.exit(1);
}

s = s.replace(old, neu);

const oldLogin =
`if(!ok)return <main className="admin-container"><section className="admin-card"><h1>Print Stand Admin</h1><p>Masukkan PIN administrator.</p><input type="password" placeholder="PIN" value={pin} onChange={e=>setPin(e.target.value)}/><button onClick={()=>setOk(true)}>MASUK</button></section></main>;`;

const newLogin =
`if(!ok)return <main className="admin-container"><section className="admin-card"><h1>Print Stand Admin</h1><p>Masukkan PIN administrator.</p><input type="password" placeholder="PIN" value={pin} onChange={e=>setPin(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")login()}}/><button onClick={login}>MASUK</button>{message&&<div className="message">{message}</div>}</section></main>;`;

if (!s.includes(oldLogin)) {
  console.error("TARGET LOGIN TIDAK DITEMUKAN");
  process.exit(1);
}

s = s.replace(oldLogin, newLogin);

const marker =
`const load=async()=>{if(!ok)return;`;

const loginFunction =
`const login=async()=>{
    setMessage("");
    const r=await fetch("/api/admin/settings",{
      headers:{"x-admin-pin":pin},
      cache:"no-store"
    });
    if(r.ok){
      setOk(true);
      return;
    }
    setOk(false);
    setMessage("PIN administrator salah.");
  };
  const load=async()=>{if(!ok)return;`;

if (!s.includes(marker)) {
  console.error("MARKER LOAD TIDAK DITEMUKAN");
  process.exit(1);
}

s = s.replace(marker, loginFunction);

fs.writeFileSync(p, s, "utf8");

console.log("ADMIN LOGIN VALIDATION PATCHED");