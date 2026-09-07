import { NextResponse } from "next/server";
import { adminOk, jobsPath } from "../../../_util";
import { readFile, writeFile } from "fs/promises";
export async function POST(req: Request,{params}:{params:{id:string}}){if(!await adminOk(req))return NextResponse.json({error:"Unauthorized"},{status:401});const p=jobsPath(params.id);const original=JSON.parse(await readFile(p,"utf8"));const b=await req.json();const pages=String(b.pages||"all");const j={...original,id:`${Date.now()}-reprint`,original_job_id:original.id,pages,status:"queued",status_detail:`Cetak ulang halaman ${pages}`,paper_alert_pending:false,paper_verified:true,created_at:new Date().toISOString(),updated_at:new Date().toISOString()};await writeFile(jobsPath(j.id),JSON.stringify(j,null,2));return NextResponse.json(j)}
