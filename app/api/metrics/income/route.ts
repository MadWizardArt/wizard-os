import { NextRequest, NextResponse } from "next/server";
import { summarizeReceivedLedger } from "../../../../lib/ledger-summary";
import { prisma } from "../../../../lib/prisma";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const rawMonth = request.nextUrl.searchParams.get("month");
  const month = rawMonth && /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : new Date().toISOString().slice(0, 7);
  const [year, monthNumber] = month.split("-").map(Number);
  const start = new Date(Date.UTC(year, monthNumber - 1, 1));
  const end = new Date(Date.UTC(year, monthNumber, 1));
  const [received, expenses] = await Promise.all([
    prisma.transaction.findMany({where:{receivedAt:{gte:start,lt:end},type:{in:["INCOME","REFUND"]}}}),
    prisma.transaction.aggregate({where:{occurredAt:{gte:start,lt:end},type:"EXPENSE"},_sum:{amountCents:true}}),
  ]);
  const summary=summarizeReceivedLedger(received,expenses._sum.amountCents??0);
  const {totalCents,qualifyingCents}=summary;
  const qualifying=received.filter(t=>t.isNonArt&&["RECURRING","PASSIVE_LIKE"].includes(t.incomeClass??""));
  const targets = [100000, 250000, 500000].map((targetCents) => ({
    targetCents,
    progress: Math.max(0, Math.min(100, Math.round((qualifyingCents / targetCents) * 100))),
    remainingCents: Math.max(0, targetCents - qualifyingCents),
  }));
  const nextTarget = targets.find((target) => qualifyingCents < target.targetCents) ?? targets[targets.length - 1];

  return NextResponse.json({ month, ...summary, qualifyingShare: totalCents > 0 ? Math.round((qualifyingCents / totalCents) * 1000) / 10 : 0, targets, nextTarget, qualifyingTransactions: qualifying });
}
