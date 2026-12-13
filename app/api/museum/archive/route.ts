import {NextRequest,NextResponse} from "next/server";
import {prisma} from "../../../../lib/prisma";
import {verifyArtistSession} from "../../../../lib/museum-artist-auth";
import {MUSEUM_INTERNAL_PROJECT_PREFIXES} from "../../../../lib/museum-project-hygiene";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const size=40;
export async function GET(request:NextRequest){
  if(!verifyArtistSession(request))return NextResponse.json({error:"Artist session required."},{status:401});
  const kind=request.nextUrl.searchParams.get("kind")??"records";
  const page=Number(request.nextUrl.searchParams.get("page")??"0");
  if(!["records","proposals","intelligence"].includes(kind)||!Number.isInteger(page)||page<0||page>10000)return NextResponse.json({error:"Invalid archive page."},{status:400});
  const options={skip:page*size,take:size+1,orderBy:[{createdAt:"desc" as const},{id:"desc" as const}]};
  try{
    const rows=kind==="records"?(await prisma.project.findMany({...options,where:{type:"INTERNAL",OR:MUSEUM_INTERNAL_PROJECT_PREFIXES.map(prefix=>({notes:{startsWith:prefix}}))},select:{id:true,title:true,notes:true,createdAt:true,status:true}})).map(r=>({id:r.id,title:r.title,payload:r.notes??"",createdAt:r.createdAt,status:r.status}))
      :kind==="proposals"?(await prisma.museumProposal.findMany({...options,select:{id:true,payload:true,createdAt:true,status:true}})).map(r=>({...r,title:"Proposal"}))
      :(await prisma.museumIntelligenceQuest.findMany({...options,select:{id:true,payload:true,createdAt:true,status:true}})).map(r=>({...r,title:"Intelligence record"}));
    return NextResponse.json({records:rows.slice(0,size),hasMore:rows.length>size},{headers:{"Cache-Control":"no-store"}});
  }catch{return NextResponse.json({error:"Archive is unavailable. No records were changed."},{status:503});}
}
