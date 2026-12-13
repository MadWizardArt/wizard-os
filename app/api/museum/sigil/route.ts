import {NextRequest,NextResponse} from "next/server";
import {verifyArtistSession} from "../../../../lib/museum-artist-auth";
import {NATAL_SIGIL} from "./asset";

export const dynamic="force-dynamic";
export function GET(request:NextRequest){
 if(!verifyArtistSession(request))return NextResponse.json({error:"Artist session required."},{status:401});
 return new Response(NATAL_SIGIL,{headers:{"Content-Type":"image/svg+xml; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; sandbox"}});
}
