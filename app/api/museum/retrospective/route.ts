import {NextRequest,NextResponse} from "next/server";
import {prisma} from "../../../../lib/prisma";
import {verifyArtistSession} from "../../../../lib/museum-artist-auth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:NextRequest){
 if(!verifyArtistSession(request))return NextResponse.json({error:"Artist session required."},{status:401});
 try{
  const paintings=await prisma.painting.findMany({where:{availability:{in:["Available","Reserved","Sold"]},project:{archivedAt:null}},
    select:{projectId:true,thumbnail:true,medium:true,dimensions:true,availability:true,project:{select:{title:true,createdAt:true}}},orderBy:{project:{createdAt:"desc"}}});
  return NextResponse.json(paintings.map(p=>({id:p.projectId,title:p.project.title,recordedAt:p.project.createdAt,hasImage:Boolean(p.thumbnail),medium:p.medium,dimensions:p.dimensions,status:p.availability})),{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Artwork records unavailable."},{status:503});}
}
