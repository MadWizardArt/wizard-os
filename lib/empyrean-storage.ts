import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "../app/generated/prisma/client";
import { cleanTags, orderedRelation, titleKey, type ImportEntry } from "./empyrean";

const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const nodeSelect = { id:true, title:true, kind:true, tags:true, museIds:true } as const;
const sourceSelect = {id:true,label:true,url:true,occurredAt:true} as const;
export const entrySelect = {...nodeSelect,content:true,createdAt:true,archivedAt:true,sources:{select:sourceSelect,orderBy:{id:"asc" as const}}} as const;

export async function importKnowledge(db: PrismaClient, inputs: ImportEntry[]) {
  return db.$transaction(async (tx) => {
    const records: Array<{ id:string; title:string; created:boolean; archived:boolean }> = [];
    const warnings: string[] = [];
    for (const input of inputs) {
      const fingerprint = hash([titleKey(input.title),input.content,input.kind]);
      const existing = await tx.empyreanEntry.findUnique({ where:{fingerprint}, select:{id:true,archivedAt:true,tags:true,museIds:true} });
      const row = await tx.empyreanEntry.upsert({
        where:{fingerprint},
        create:{ title:input.title,titleKey:titleKey(input.title),content:input.content,kind:input.kind,
          tags:cleanTags(input.tags),museIds:[...new Set(input.museIds)],fingerprint },
        update: existing && !existing.archivedAt ? {
          tags:cleanTags([...existing.tags,...input.tags]),
          museIds:[...new Set([...existing.museIds,...input.museIds])],
        } : {},
        select:{id:true,title:true,archivedAt:true},
      });
      records.push({id:row.id,title:row.title,created:!existing,archived:Boolean(row.archivedAt)});
      if (row.archivedAt) {
        warnings.push(`"${row.title}" is archived. Restore it before adding sources or connections.`);
        continue;
      }
      for (const source of input.sources) {
        const fingerprint=hash([titleKey(source.label),source.url??null,source.date??null]);
        await tx.empyreanSource.upsert({
          where:{entryId_fingerprint:{entryId:row.id,fingerprint}},
          create:{entryId:row.id,label:source.label,url:source.url,occurredAt:source.date?new Date(source.date+"T00:00:00.000Z"):null,fingerprint},
          update:{},
        });
      }
    }
    for (let i=0;i<inputs.length;i++) {
      const row=records[i];
      if (row.archived) continue;
      for (const relation of inputs[i].related) {
        const matches=await tx.empyreanEntry.findMany({
          where:{archivedAt:null,...(relation.entryId?{id:relation.entryId}:{titleKey:titleKey(relation.title!)})},
          select:{id:true},take:2,
        });
        if (matches.length!==1) {
          warnings.push(`"${row.title}": connection to "${relation.title??relation.entryId}" was ${matches.length?"ambiguous":"not found"}; use the exact entry ID to link a revision.`);
          continue;
        }
        const pair=orderedRelation(row.id,matches[0].id);
        if (!pair) continue;
        const stored=await tx.empyreanRelation.upsert({
          where:{fromId_toId:{fromId:pair[0],toId:pair[1]}},
          create:{fromId:pair[0],toId:pair[1],reason:relation.reason},
          update:{},
          select:{reason:true},
        });
        if(stored.reason!==relation.reason) warnings.push(`"${row.title}": an earlier connection to "${relation.title??relation.entryId}" was preserved.`);
      }
    }
    return {records,warnings};
  }, {isolationLevel:"Serializable",timeout:20000});
}

export function knowledgeWhere(q: string, muse: string, archived: boolean): Prisma.EmpyreanEntryWhereInput {
  const query=q.trim();
  return {
    archivedAt: archived ? {not:null} : null,
    ...(muse ? {museIds:{has:muse}} : {}),
    ...(query ? {OR:[
      {title:{contains:query,mode:"insensitive"}},
      {content:{contains:query,mode:"insensitive"}},
      {tags:{has:titleKey(query)}},
      {sources:{some:{label:{contains:query,mode:"insensitive"}}}},
    ]} : {}),
  };
}
