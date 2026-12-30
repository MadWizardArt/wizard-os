import { z } from "zod";
import { MUSE_DIRECTORY } from "./museum-directory.ts";
import { creativeSovereigntyPrompt } from "./creative-sovereignty.ts";

export const councilModes = ["Creative exploration", "Strategic deliberation", "Philosophical symposium", "Casual conversation"] as const;
const museIds = MUSE_DIRECTORY.map(m => m.id);
export const councilInput = z.object({
  question: z.string().trim().min(1).max(900),
  mode: z.enum(councilModes),
  museIds: z.array(z.enum(museIds as [typeof museIds[number], ...typeof museIds])).max(4)
    .refine(ids => new Set(ids).size === ids.length, "Choose distinct Muses"),
});
export type CouncilInput = z.infer<typeof councilInput>;
export const councilOutput = z.object({
  perspectives: z.array(z.object({ museId: z.enum(museIds as [typeof museIds[number], ...typeof museIds]), text: z.string().trim().min(1).max(2000) })).min(1).max(4),
  synthesis: z.string().trim().min(1).max(2000),
});
export type CouncilOutput = z.infer<typeof councilOutput>;
export function councilPrompt(input: CouncilInput, structured = true) {
  const roster = MUSE_DIRECTORY.filter(m => !input.museIds.length || input.museIds.includes(m.id));
  return [
    "Roleplay the Nine Muses of Wizard OS as distinct creative perspectives, not autonomous agents. Do not claim access to records, memories, tools or actions. Be concise and honest about unknowns.",
    creativeSovereigntyPrompt(),
    input.museIds.length ? "Use exactly the selected Muses." : "Select two to four relevant Muses from the roster.",
    "Offer distinct opinions, including constructive disagreement where useful. End with a short synthesis.",
    structured ? "Return JSON only: { \"perspectives\": [{\"museId\": \"id\", \"text\": \"opinion\"}], \"synthesis\": \"summary\" }. Use the listed IDs." : "Use the Muse names as headings and write conversationally.",
    ...roster.map(m => `${m.id}: ${m.name}, ${m.role}. ${m.domain} Voice: ${m.voice}.`),
  ].join("\n");
}
export function parseCouncilOutput(raw: string, input: CouncilInput): CouncilOutput {
  const result = councilOutput.parse(JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/, "")));
  const ids = result.perspectives.map(p => p.museId);
  if (new Set(ids).size !== ids.length || (input.museIds.length
    ? ids.length !== input.museIds.length || ids.some(id => !input.museIds.includes(id))
    : ids.length < 2)) throw new Error("Invalid Council roster");
  return result;
}
