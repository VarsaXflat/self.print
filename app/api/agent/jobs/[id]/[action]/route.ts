import {NextResponse} from "next/server";
import {readFile,writeFile} from "fs/promises";
import {authorized,jobPath} from "../../../_util";
const labels:any={printing:"Sedang dicetak",complete:"Selesai",failed:"Gagal dicetak"};
export async function POST(req:Request,{params}:{params:{id:string,action:string}}){if(!authorized(req))return NextResponse.json({error:"Unauthorized"},{status:401});if(!labels[params.action])return NextResponse.json({error:"bad action"},{status:400});const p=jobPath(params.id);const j=JSON.parse(await readFile(p,"utf8"));j.status=params.action==="complete"?"completed":params.action;j.status_detail=labels[params.action];j.updated_at=new Date().toISOString();await writeFile(p,JSON.stringify(j,null,2));return NextResponse.json(j)}
