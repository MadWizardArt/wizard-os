import { z } from "zod";
import { MUSE_IDS } from "./museum.ts";

export const EMPYREAN_KINDS = ["concept", "conversation", "reference", "principle", "artwork", "study"] as const;
export const PHASES = ["dawn", "zenith", "twilight", "midnight"] as const;
export type Phase = (typeof PHASES)[number];
export const ENTRY_PAGE_SIZE = 40;
export const MAX_IMPORT_BYTES = 256 * 1024;

export function phaseForHour(hour: number): Phase {
  return hour >= 5 && hour < 9 ? "dawn" : hour >= 9 && hour < 17 ? "zenith" : hour >= 17 && hour < 21 ? "twilight" : "midnight";
}
export const titleKey = (text: string) => text.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
export const cleanTags = (tags: string[]) => [...new Set(tags.map(titleKey))].filter(Boolean);
const label = (max: number) => z.string().trim().min(1).max(max);
const httpUrl = z.string().trim().max(2000).refine(value => {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}, "Use an HTTP(S) source URL.");

export const empyreanSourceSchema = z.object({
  label: label(300),
  url: httpUrl.optional(),
  date: z.iso.date().optional(),
}).strict();
export const empyreanRelationSchema = z.object({
  title: label(180).optional(),
  entryId: label(120).optional(),
  reason: label(400),
}).strict().refine(entry => Boolean(entry.title) !== Boolean(entry.entryId), "Use either a related title or entryId, not both.");
export const empyreanEntrySchema = z.object({
  title: label(180),
  content: label(8000),
  kind: z.enum(EMPYREAN_KINDS).default("concept"),
  tags: z.array(label(60)).max(12).default([]),
  museIds: z.array(z.enum(MUSE_IDS)).max(9).default([]),
  sources: z.array(empyreanSourceSchema).min(1).max(5),
  related: z.array(empyreanRelationSchema).max(10).default([]),
}).strict();
export const empyreanImportSchema = z.union([
  z.object({ entries: z.array(empyreanEntrySchema).min(1).max(20) }).strict(),
  empyreanEntrySchema.transform(entry => ({ entries: [entry] })),
]);
export type ImportEntry = z.infer<typeof empyreanEntrySchema>;
export type KnowledgeSource = { id: string; label: string; url: string | null; occurredAt: string | null };
export type KnowledgeNode = { id: string; title: string; kind: string; tags: string[]; museIds: string[] };
export type KnowledgeEntry = KnowledgeNode & { content: string; createdAt: string; archivedAt: string | null; sources: KnowledgeSource[] };
export type KnowledgeEdge = { fromId: string; toId: string; reason: string };
export type Relationship = { entry: KnowledgeNode; reason: string };
export type EntryDetail = { entry: KnowledgeEntry; related: Relationship[] };
export type KnowledgePage = { entries: KnowledgeEntry[]; relations: KnowledgeEdge[]; total: number; page: number; pageSize: number };

export function sharedTags(a: KnowledgeNode, b: KnowledgeNode) {
  const bTags = new Set(b.tags);
  return a.tags.filter(tag => bTags.has(tag));
}

export function orderedRelation(a: string, b: string): [string, string] | null {
  return a === b ? null : a < b ? [a, b] : [b, a];
}

// A bounded, deterministic diagram; only explicit links (or clearly marked shared tags).
const POSITIONS: readonly [number, number][] = [
  [50, 47], [21, 21], [77, 19], [17, 49], [83, 48], [23, 78], [75, 79], [50, 87], [50, 9],
];
export function constellation(entries: readonly KnowledgeNode[], edges: readonly KnowledgeEdge[], focus?: KnowledgeNode, neighbors: readonly Relationship[] = []) {
  const pool = new Map(entries.map(entry => [entry.id, entry]));
  for (const neighbor of neighbors) pool.set(neighbor.entry.id, neighbor.entry);
  if (focus) pool.set(focus.id, focus);
  const ranked = [...pool.values()].filter(entry => entry.id !== focus?.id);
  const connected = new Set(neighbors.map(neighbor => neighbor.entry.id));
  if (focus) ranked.sort((a, b) => Number(connected.has(b.id)) - Number(connected.has(a.id)) || sharedTags(focus,b).length - sharedTags(focus,a).length);
  const visible = (focus ? [focus, ...ranked] : ranked).slice(0, POSITIONS.length);
  const nodes = visible.map((entry, index) => ({ ...entry, x: POSITIONS[index][0], y: POSITIONS[index][1] }));
  const ids = new Set(nodes.map(entry => entry.id));
  const explicit = [...edges, ...neighbors.flatMap(neighbor => focus ? [{fromId: focus.id, toId: neighbor.entry.id, reason: neighbor.reason}] : [])];
  const seen = new Set<string>();
  const links: (KnowledgeEdge & { inferred: boolean })[] = [];
  for (const edge of explicit) {
    const pair = orderedRelation(edge.fromId, edge.toId);
    if (!pair || !ids.has(pair[0]) || !ids.has(pair[1])) continue;
    const key = pair.join(":");
    if (seen.has(key)) continue;
    seen.add(key);
    links.push({...edge, inferred: false});
  }
  for (let i=0;i<nodes.length;i++) for (let j=i+1;j<nodes.length;j++) {
    const a=nodes[i], b=nodes[j], pair=orderedRelation(a.id,b.id);
    if (!pair || seen.has(pair.join(":"))) continue;
    const tags=sharedTags(a,b);
    if (tags.length && (focus ? a.id===focus.id || b.id===focus.id : tags.length>=2)) {
      seen.add(pair.join(":"));
      links.push({fromId:a.id,toId:b.id,reason:"Shared tags: "+tags.join(", "),inferred:true});
    }
  }
  return {nodes, links};
}
