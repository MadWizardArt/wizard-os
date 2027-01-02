import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {empyreanImportSchema,phaseForHour,titleKey,cleanTags,orderedRelation,constellation} from "../lib/empyrean.ts";

const entry={title:"A color study",content:"Short note.",sources:[{label:"Test discussion",date:"2027-01-02"}]};
const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("single and batch knowledge imports validate and require provenance",()=>{
 const one=empyreanImportSchema.parse(entry);
 assert.equal(one.entries[0].kind,"concept");
 assert.deepEqual(one.entries[0].tags,[]);
 assert.equal(empyreanImportSchema.parse({entries:[entry,entry]}).entries.length,2);
 for(const bad of [{...entry,title:" "},{...entry,sources:[]},{...entry,sources:[{label:"Source",url:"javascript:alert(1)"}]},{...entry,sources:[{label:"Source",url:"https://user:password@example.com"}]},{...entry,sources:[{label:"Source",date:"2027-02-30"}]},{...entry,kind:"unknown"},{...entry,museIds:["unknown"]},{...entry,verifiedByArtist:true},{...entry,related:[{title:"One",entryId:"two",reason:"Ambiguous"}]},{entries:[]},{entries:Array.from({length:21},()=>entry)}]) assert.equal(empyreanImportSchema.safeParse(bad).success,false,JSON.stringify(bad));
});
test("local time moves through the four ambient states without network calls",()=>{
 assert.deepEqual([0,5,8,9,16,17,20,21,23].map(phaseForHour),["midnight","dawn","dawn","zenith","zenith","twilight","twilight","midnight","midnight"]);
 assert.equal(titleKey("  COLOR   Theory "),"color theory");
 assert.deepEqual(cleanTags([" Color theory ","COLOR THEORY","painting"]),["color theory","painting"]);
 assert.deepEqual(orderedRelation("b","a"),["a","b"]); assert.equal(orderedRelation("a","a"),null);
});
test("constellation is bounded, preserves explicit edge reasons, and distinguishes inferred tags",()=>{
 const a={id:"a",title:"Color",kind:"concept",tags:["art"],museIds:[]};
 const b={...a,id:"b",title:"Light"};
 const c={...a,id:"c",title:"Composition"};
 const nodes=[a,b,c,...Array.from({length:15},(_,i)=>({...a,id:"x"+i,title:"Node "+i,tags:[]}))];
 const graph=constellation(nodes,[{fromId:"b",toId:"a",reason:"Optical relationship"}],a,[{entry:b,reason:"Optical relationship"}]);
 assert.equal(graph.nodes.length,9);
 assert.equal(graph.nodes[0].id,"a");
 assert.equal(graph.links.filter(edge=>!edge.inferred).length,1);
 assert.ok(graph.links.some(edge=>edge.inferred&&edge.reason==="Shared tags: art"));
 assert.ok(graph.links.every(edge=>edge.fromId!==edge.toId));
});
test("knowledge remains behind existing auth with no Project, AI, or MCP integration",()=>{
 const route=read("app/api/empyrean/route.ts"), storage=read("lib/empyrean-storage.ts");
 assert.match(route,/verifyArtistSession\(request\)/);
 assert.match(route,/isSameOrigin\(request\)/);
 assert.match(route,/private, no-store/);
 assert.match(route,/MAX_IMPORT_BYTES/);
 assert.match(storage,/Serializab/);
 assert.doesNotMatch(route+storage,/\.project\.|\/api\/mcp|openai|intelligenceFuel/);
 assert.match(read("prisma/schema.prisma"),/model EmpyreanEntry/);
});
