import { NextRequest, NextResponse } from "next/server";
import { prisma } from "../../../../lib/prisma";
import { intelligenceBudget, intelligenceFuelEnabled, verifyArtistSession } from "../../../../lib/museum-artist-auth";
import { resolveAiGatewayAuthToken } from "../../../../lib/vercel-oidc";
import { councilInput, councilPrompt, parseCouncilOutput } from "../../../../lib/museum-council";
import { encodeIntelligenceQuest, readIntelligenceFuelUsage, type StoredIntelligenceQuest } from "../../../../lib/museum-intelligence";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
  if (!verifyArtistSession(request)) return fail("Artist session required.", 401);
  if (!intelligenceFuelEnabled()) return fail("In-app AI is disabled. Copy the question to ChatGPT instead.", 503);
  const parsed = councilInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Enter a question and choose up to four distinct Muses.");
  const input = parsed.data;
  const auth = await resolveAiGatewayAuthToken();
  if (!auth) return fail("AI Gateway is unavailable. Copy the question to ChatGPT instead.", 503);
  const model = process.env.MUSE_INTELLIGENCE_MODEL || "openai/gpt-5.6-sol";
  const maxOutputTokens = intelligenceBudget().maxOutputTokens;
  const started = new Date().toISOString();
  // Reuse the existing usage ledger only; no proposals, working state, or quest workflow.
  const run: StoredIntelligenceQuest = {
    version: 1, museId: input.museIds[0] ?? "novy", category: "experiment",
    question: "Council session (usage only)", reason: "On-demand Council conversation", expectedValue: "Distinct creative perspectives",
    status: "running", model, maxOutputTokens, answer: null, usage: null,
    contextRefs: [], createdAt: started, executedAt: started,
  };
  let id: string;
  try {
    id = await prisma.$transaction(async tx => {
      const usage = await readIntelligenceFuelUsage(tx);
      if (usage.remainingRuns <= 0 || usage.remainingTokens < maxOutputTokens) throw new Error("budget");
      const row = await tx.museumIntelligenceQuest.create({ data: {
        payload: encodeIntelligenceQuest(run), museId: run.museId, category: run.category, status: run.status,
      }, select: { id: true } });
      return row.id;
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    return fail(error instanceof Error && error.message === "budget" ? "Daily AI allowance reached. You can still use ChatGPT." : "Could not reserve a Council session. Please retry.", 429);
  }
  try {
    const response = await fetch("https://ai-gateway.vercel.sh/v1/responses", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth}` },
      body: JSON.stringify({ model, input: [
        { type: "message", role: "system", content: councilPrompt(input) },
        { type: "message", role: "user", content: `${input.mode}: ${input.question}` },
      ], max_output_tokens: maxOutputTokens, reasoning: { effort: "low" } }),
      signal: AbortSignal.timeout(45000),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error("Gateway response failed");
    const raw = (payload.output ?? []).flatMap((item: { content?: { type: string; text: string }[] }) =>
      (item.content ?? []).filter(part => part.type === "output_text").map(part => part.text)).join("\n");
    const usage = { inputTokens: payload.usage?.input_tokens ?? null, outputTokens: payload.usage?.output_tokens ?? null, totalTokens: payload.usage?.total_tokens ?? null };
    // Account for a paid response even if its presentation did not validate.
    const completed: StoredIntelligenceQuest = { ...run, status: "completed", usage };
    await prisma.museumIntelligenceQuest.update({ where: { id }, data: { status: "completed", payload: encodeIntelligenceQuest(completed) } });
    const result = parseCouncilOutput(raw, input);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    await prisma.museumIntelligenceQuest.updateMany({ where: { id, status: "running" }, data: {
      status: "failed", payload: encodeIntelligenceQuest({ ...run, status: "failed", error: "Council session unavailable" }),
    } }).catch(() => {});
    return fail("The Council could not complete this session. Copy the question to ChatGPT or try again.", 502);
  }
}
