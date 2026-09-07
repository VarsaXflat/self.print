import { NextResponse } from "next/server";
import { adminOk, jobsPath } from "../../../_util";
import { readFile, writeFile } from "fs/promises";
export async function POST(req: Request,{params}:{params:{id:string}}){if(!await adminOk(req))return NextResponse.json({error:"Unauthorized"},{status:401});const p=jobsPath(params.id);const j=JSON.parse(await readFile(p,"utf8"));j.paper_verified=true;j.paper_alert_pending=false;j.status_detail="Kertas diverifikasi admin";j.updated_at=new Date().toISOString();await writeFile(p,JSON.stringify(j,null,2));return NextResponse.json(j)}
