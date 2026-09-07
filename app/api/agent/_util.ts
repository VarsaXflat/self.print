import path from "path";
export function authorized(req:Request){return req.headers.get("x-api-key")===(process.env.AGENT_API_KEY||"TEST-123")}
export const jobPath=(id:string)=>path.join(process.cwd(),"data","jobs",`${id}.json`);
export const filePath=(filename:string)=>path.join(process.cwd(),"data","jobs",path.basename(filename));
