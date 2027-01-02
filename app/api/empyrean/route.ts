import { NextRequest, NextResponse } from "next/server";
import { prisma } from "../../../lib/prisma";
import { verifyArtistSession } from "../../../lib/museum-artist-auth";
import { isSameOrigin } from "../../../lib/request-security";
import { isMuseId } from "../../../lib/museum";
import { ENTRY_PAGE_SIZE, MAX_IMPORT_BYTES, empyreanImportSchema } from "../../../lib/empyrean";
import { entrySelect, importKnowledge, knowledgeWhere, nodeSelect } from "../../../lib/empyrean-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const json = (value: unknown, status=200) => NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});

function authorize(request: NextRequest, write=false) {
  if (!verifyArtistSession(request)) return json({error:"Artist session required."},401);
  if (write && !isSameOrigin(request)) return json({error:"Same-origin Artist action required."},403);
  return null;
}
function dbError(error: unknown) {
  const code=typeof error==="object"&&error&&"code" in error?String(error.code):"";
  if (code==="P2021") return json({error:"The Empyrean database migration is not available in this environment yet."},503);
  if (code==="P2034"||code==="P2002") return json({error:"Another import changed these records. Please retry; existing entries will not be duplicated."},409);
  return json({error:"The Empyrean could not access its knowledge records. Please retry."},503);
}

async function boundedBody(request: NextRequest) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new Error("JSON content is required.");
  const reader=request.body?.getReader();
  if (!reader) throw new Error("JSON content is required.");
  const decoder=new TextDecoder(); let length=0; let raw="";
  try {
    while (true) {
      const {done,value}=await reader.read();
      if (done) break;
      length+=value.byteLength;
      if (length>MAX_IMPORT_BYTES) { await reader.cancel(); throw new Error("Import exceeds 256 KB."); }
      raw+=decoder.decode(value,{stream:true});
    }
    raw+=decoder.decode();
    return JSON.parse(raw) as unknown;
  } finally { reader.releaseLock(); }
}

export async function GET(request: NextRequest) {
  const denied=authorize(request);
  if (denied) return denied;
  const params=request.nextUrl.searchParams;
  const id=params.get("entryId");
  try {
    if (id) {
      if (id.length>120) return json({error:"Invalid entry ID."},400);
      const entry=await prisma.empyreanEntry.findUnique({where:{id},select:entrySelect});
      if (!entry) return json({error:"Entry not found."},404);
      const relations=entry.archivedAt?[]:await prisma.empyreanRelation.findMany({
        where:{OR:[{fromId:id},{toId:id}],from:{archivedAt:null},to:{archivedAt:null}},
        select:{from: {select:nodeSelect},to:{select:nodeSelect},reason:true}, take:40,orderBy:{id:"asc"},
      });
      return json({entry,related:relations.map(link=>({entry:link.from.id===id?link.to:link.from,reason:link.reason}))});
    }
    const muse=params.get("muse")||"";
    if (muse && !isMuseId(muse)) return json({error:"Invalid Muse filter."},400);
    const q=(params.get("q")||"").slice(0,180);
    const rawPage=Number(params.get("page")||0);
    const page=Number.isSafeInteger(rawPage)&&rawPage>=0?Math.min(rawPage,10000):0;
    const pageSize=params.get("limit")==="9"?9:ENTRY_PAGE_SIZE;
    const where=knowledgeWhere(q,muse,params.get("archived")==="1");
    const [entries,total]=await prisma.$transaction([
      prisma.empyreanEntry.findMany({where,select:entrySelect,orderBy:[{createdAt:"desc"},{id:"asc"}],skip:page*pageSize,take:pageSize}),
      prisma.empyreanEntry.count({where}),
    ]);
    const ids=entries.map(entry=>entry.id);
    const relations=ids.length?await prisma.empyreanRelation.findMany({
      where:{fromId:{in:ids},toId:{in:ids},from:{archivedAt:null},to:{archivedAt:null}},select:{fromId:true,toId:true,reason:true},
    }):[];
    return json({entries,relations,total,page,pageSize});
  } catch(error) { return dbError(error); }
}

export async function POST(request: NextRequest) {
  const denied=authorize(request,true);
  if (denied) return denied;
  let body: unknown;
  try {body=await boundedBody(request);} catch {return json({error:"Provide valid JSON under 256 KB."},400);}
  const result=empyreanImportSchema.safeParse(body);
  if (!result.success) return json({error:"Import was not saved. Correct the invalid fields.",issues:result.error.issues.map(issue=>({path:issue.path.join("."),message:issue.message}))},400);
  try { return json(await importKnowledge(prisma,result.data.entries),201); } catch(error) { return dbError(error); }
}

export async function PATCH(request: NextRequest) {
  const denied=authorize(request,true);
  if (denied) return denied;
  let body: unknown;
  try {body=await boundedBody(request);} catch {return json({error:"Provide valid JSON."},400);}
  if (!body||typeof body!=="object"||!("id" in body)||typeof body.id!=="string"||body.id.length>120||!("action" in body)||!["archive","restore"].includes(String(body.action))) return json({error:"Select an entry and archive or restore action."},400);
  try {
    const entry=await prisma.empyreanEntry.updateMany({where:{id:body.id},data:{archivedAt:body.action==="archive"?new Date():null}});
    return entry.count?json({id:body.id,action:body.action}):json({error:"Entry not found."},404);
  } catch (error) { return dbError(error); }
}
