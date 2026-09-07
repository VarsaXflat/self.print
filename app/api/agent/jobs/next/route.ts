import {NextResponse} from "next/server";
import {readdir,readFile,writeFile} from "fs/promises";
import path from "path";
import {authorized} from "../../_util";
export async function GET(req:Request){if(!authorized(req))return NextResponse.json({error:"Unauthorized"},{status:401});const dir=path.join(process.cwd(),"data","jobs");const ns=await readdir(dir).catch(()=>[]);const jobs:any[]=[];for(const n of ns.filter(x=>x.endsWith(".json"))){try{jobs.push(JSON.parse(await readFile(path.join(dir,n),"utf8")))}catch{}}jobs.sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));const j=jobs.find(x=>x.status==="queued" && !x.manual_processing && (!x.paper_alert_pending||x.paper_verified));if(!j)return NextResponse.json({job:null});j.status="claimed";j.status_detail="Diterima printer agent";j.updated_at=new Date().toISOString();await writeFile(path.join(dir,`${j.id}.json`),JSON.stringify(j,null,2));return NextResponse.json({job:{...j,file_url:`/api/agent/file/${j.id}`}})}
