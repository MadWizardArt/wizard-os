import { discountedPrice } from "../../../lib/campaign-quick";
import type { Prisma } from "../../generated/prisma/client";
import { saleSummary } from "../../../lib/artwork-lifecycle";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "../../../lib/prisma";
import { syncCompletedArtworkProject } from "../../../lib/artwork-project-state";
import {
  campaignStatuses,
  taskCategories,
  validDate,
  goalReceived,
  receiptValue,
} from "../../../lib/campaign-rules";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const defaultGoal = {
  id: "painting-2026",
  targetCents: 1400000,
  startDate: "2026-01-01",
  dueDate: "2026-12-31",
  basis: "Gross artwork receipts",
  excludeSalesTax: true,
  excludeShipping: true,
};
const include = {
  tasks: { orderBy: { dueDate: "asc" as const } },
  artwork: { include: { painting: { include: { project: true } } } },
  content: { orderBy: { postingDate: "asc" as const } },
  batches: { include: { _count: { select: { paintings: true } } } },
  project: { select: { id: true, title: true } },
};
function required(v: unknown, label: string) {
  if (typeof v !== "string" || !v.trim())
    throw new Error(`${label} is required.`);
  return v.trim();
}
function date(v: unknown) {
  if (!validDate(v)) throw new Error("Enter a valid date.");
  return v;
}
function cents(v: unknown, nullable = false): number {
  if ((v === "" || v == null) && nullable) return 0;
  const n = Number(v);
  if (
    v === "" ||
    v == null ||
    !Number.isSafeInteger(n) ||
    n < 0 ||
    n > 2000000000
  )
    throw new Error("Enter a valid amount in cents.");
  return n;
}
function choice(v: unknown, options: string[]) {
  if (typeof v !== "string" || !options.includes(v))
    throw new Error("Choose a valid status or category.");
  return v;
}
function windowDates(start: unknown, end: unknown) {
  const s = date(start),
    e = date(end);
  if (e < s) throw new Error("End date must be on or after start date.");
  return { startDate: s, endDate: e };
}

async function dashboardSummary(){
  const [campaigns,activeSales,transactions,savedGoal]=await Promise.all([
    prisma.campaign.findMany({where:{status:{notIn:["Draft","Closed"]}},select:{id:true,title:true,status:true, targetCents:true,startDate:true,endDate:true},orderBy:{startDate:"asc"}}),
    prisma.artworkSale.findMany({where:{status:"Active"},select:{campaignId:true,saleDate:true,salePriceCents:true,fulfillment:true,shippingIncomeCents:true,salesTaxCents:true,transactions:{select:{type:true,receivedAt:true,amountCents:true}}}}),
    prisma.transaction.findMany({where:{type:{in:["INCOME","REFUND"]}},include:{project:{select:{type:true,title:true}}}}),
    prisma.salesGoal.findUnique({where:{id:defaultGoal.id}}),
  ]);
  const goal=savedGoal??defaultGoal;
  const unrecorded=activeSales.filter(s=>!s.transactions.some(t=>t.receivedAt&&["INCOME","REFUND"].includes(t.type)));
  const inferred=unrecorded.filter(s=>s.saleDate>=goal.startDate&&s.saleDate<=goal.dueDate).reduce((sum,s)=>sum+s.salePriceCents,0);
  const waiting=activeSales.filter(s=>["Awaiting shipment","Packing"].includes(s.fulfillment)).length;
  const outstanding=activeSales.filter(s=>s.transactions.some(t=>t.receivedAt&&["INCOME","REFUND"].includes(t.type))&&s.transactions.filter(t=>t.receivedAt&&["INCOME","REFUND"].includes(t.type)).reduce((sum,t)=>sum+(t.type==="REFUND"?-1:1)*t.amountCents,0)<s.salePriceCents+s.shippingIncomeCents+s.salesTaxCents).length;
  return {attention:{waiting,outstanding},campaigns:campaigns.map(c=>({...c,bookedCents:activeSales.filter(s=>s.campaignId===c.id).reduce((sum,s)=>sum+s.salePriceCents,0)})),
    goal:{...goal,inferredReceivedCents:inferred,receivedCents:goalReceived(transactions,goal)+inferred}};
}

export async function GET(request:NextRequest) {
  try {
    if(request.nextUrl.searchParams.get("view")==="summary")return NextResponse.json(await dashboardSummary(),{headers:{"Cache-Control":"no-store"}});
    const [campaigns, paintings, projects, transactions, savedGoal] =
      await Promise.all([
        prisma.campaign.findMany({ include, orderBy: { startDate: "asc" } }),
        prisma.painting.findMany({
          include: {
            project: true,
            sales: {
              include: { transactions: true },
              orderBy: { createdAt: "desc" },
            },
            history: { orderBy: { createdAt: "desc" } },
          },
        }),
        prisma.project.findMany({
          where: { type: "ARTWORK", archivedAt: null },
          include: { stages: true, artwork: true },
        }),
        prisma.transaction.findMany({
          where: { type: { in: ["INCOME", "REFUND"] } },
          include: { project: { select: { type: true, title: true } } },
          orderBy: { receivedAt: "desc" },
        }),
        prisma.salesGoal.findUnique({ where: { id: defaultGoal.id } }),
      ]);
    const goal = savedGoal ?? defaultGoal;
    const activeSales = paintings
      .flatMap((painting) => painting.sales)
      .filter((sale) => sale.status === "Active");
    const unrecordedSales = activeSales.filter(
      (sale) =>
        !sale.transactions.some(
          (transaction) =>
            transaction.receivedAt &&
            ["INCOME", "REFUND"].includes(transaction.type),
        ),
    );
    const assumedReceived = (sales: typeof unrecordedSales) =>
      sales.reduce((sum, sale) => sum + sale.salePriceCents, 0);
    return NextResponse.json(
      {
        campaigns: campaigns.map((c) => ({
          ...c,
          bookedCents: activeSales
            .filter((sale) => sale.campaignId === c.id)
            .reduce((sum, sale) => sum + sale.salePriceCents, 0),
          inferredReceivedCents: assumedReceived(unrecordedSales.filter(s=>s.campaignId===c.id)),
          receivedCents: transactions
            .filter((t) => t.campaignId === c.id)
            .reduce((s, t) => s + receiptValue(t, goal), 0) +
            assumedReceived(
              unrecordedSales.filter((sale) => sale.campaignId === c.id),
            ),
        })),
        paintings: paintings.map((p) => ({
          ...p,
          sales: p.sales.map((s) => {
            const summary = saleSummary(s, p);
            const manuallyRecordedAsPaid = unrecordedSales.some(
              (sale) => sale.id === s.id,
            );
            return {
              ...s,
              summary: manuallyRecordedAsPaid
                ? {
                    ...summary,
                    receivedCents: s.salePriceCents,
                    balanceCents: 0,
                    paymentStatus: "Assumed paid (legacy)",
                  }
                : summary,
            };
          }),
        })),
        projects,
        transactions,
        goal: {
          ...goal,
          inferredReceivedCents: assumedReceived(unrecordedSales.filter(s=>s.saleDate>=goal.startDate&&s.saleDate<=goal.dueDate)),
          receivedCents:
            goalReceived(transactions, goal) +
            assumedReceived(
              unrecordedSales.filter(
                (sale) =>
                  sale.saleDate >= goal.startDate &&
                  sale.saleDate <= goal.dueDate,
              ),
            ),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Campaign read failed", error);
    return NextResponse.json(
      {
        error:
          "Campaign storage is unavailable. No fallback or demonstration records are shown. Please retry.",
      },
      { status: 503 },
    );
  }
}

async function bulkCollection(tx: Prisma.TransactionClient, campaignId: string, rawIds: unknown, rawDiscount: unknown, reprice = false) {
  if (!Array.isArray(rawIds) || rawIds.length > 500 || rawIds.some(id => typeof id !== "string" || !id.trim())) throw Error("Choose up to 500 completed artworks.");
  const ids = [...new Set(rawIds as string[])];
  const discount = rawDiscount == null || rawDiscount === "" ? null : Number(rawDiscount);
  if (discount !== null && (!Number.isFinite(discount) || discount < 0 || discount > 100)) throw Error("Discount must be between 0 and 100 percent.");
  await tx.campaign.findUniqueOrThrow({where:{id:campaignId}});
  if (!ids.length) return {count:0};
  const paintings = await tx.painting.findMany({where:{projectId:{in:ids},availability:"Available",project:{archivedAt:null,type:"ARTWORK"}}});
  if (paintings.length !== ids.length) throw Error("An artwork is no longer available. Refresh and try again.");
  if (reprice) {
    if (discount === null) throw Error("Enter a collection discount.");
    for (const painting of paintings) {
      await tx.campaignPainting.update({where:{campaignId_projectId:{campaignId,projectId:painting.projectId}},
        data:{salePriceCents:discount === 0 ? null : discountedPrice(painting.regularPriceCents,discount)}});
    }
  } else {
    await tx.campaignPainting.createMany({data:paintings.map(p=>({campaignId,projectId:p.projectId,salePriceCents:discount && discount > 0 ? discountedPrice(p.regularPriceCents,discount) : null})),skipDuplicates:true});
  }
  return {count:ids.length};
}

export async function POST(request: NextRequest) {
  try {
    const b = await request.json();
    let result: unknown;
    switch (b.action) {
      case "campaign": {
        const data = {
          title: required(b.title, "Title"),
          status: choice(b.status, campaignStatuses),
          ...windowDates(b.startDate, b.endDate),
          targetCents: cents(b.targetCents),
          notes: typeof b.notes === "string" ? b.notes : "",
        };
        result = await prisma.$transaction(async tx => {
          const campaign = b.id ? await tx.campaign.update({where:{id:b.id},data}) : await tx.campaign.create({data});
          if (b.projectIds !== undefined) await bulkCollection(tx,campaign.id,b.projectIds,b.discountPercent);
          return campaign;
        }, {isolationLevel:"Serializable"});
        break;
      }
      case "bulkCollection": {
        result = await prisma.$transaction(tx => bulkCollection(tx,required(b.campaignId,"Campaign"),b.projectIds,b.discountPercent,b.reprice === true),{isolationLevel:"Serializable"});
        break;
      }
      case "task": {
        const dueTime = b.dueTime || null;
        if (dueTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(dueTime))
          throw new Error("Enter a valid Eastern time.");
        const data = {
          title: required(b.title, "Task"),
          dueDate: date(b.dueDate),
          dueTime,
          category: choice(b.category, taskCategories),
          completed: b.completed === true,
        };
        result = b.id
          ? await prisma.campaignTask.update({ where: { id: b.id }, data })
          : await prisma.campaignTask.create({
              data: { ...data, campaignId: required(b.campaignId, "Campaign") },
            });
        break;
      }
      case "completeTask":
        result = await prisma.campaignTask.update({
          where: { id: required(b.id, "Task") },
          data: { completed: b.completed === true },
        });
        break;
      case "deleteTask":
        result = await prisma.campaignTask.delete({
          where: { id: required(b.id, "Task") },
        });
        break;
      case "content": {
        const data = {
          title: required(b.title, "Title"),
          text: typeof b.text === "string" ? b.text : "",
          postingDate: date(b.postingDate),
          status: choice(b.status, ["Draft", "Posted"]),
        };
        result = b.id
          ? await prisma.campaignContent.update({ where: { id: b.id }, data })
          : await prisma.campaignContent.create({
              data: { ...data, campaignId: required(b.campaignId, "Campaign") },
            });
        break;
      }
      case "painting": {
        const thumbnail =
          typeof b.thumbnail === "string" ? b.thumbnail.trim() : "";
        if (thumbnail && !/^https?:\/\//.test(thumbnail))
          throw new Error("Use an HTTP or HTTPS thumbnail URL.");
        const data = {
          thumbnail,
          dimensions: typeof b.dimensions === "string" ? b.dimensions : "",
          medium: typeof b.medium === "string" ? b.medium : "",
          framing: typeof b.framing === "string" ? b.framing : "",
          availability: choice(b.availability, [
            "Available",
            "Reserved",
            "Sold",
            "Not ready",
          ]),
          regularPriceCents:
            b.regularPriceCents == null ? null : cents(b.regularPriceCents),
          batchId: b.batchId || null,
        };
        result = await prisma.$transaction(async (tx) => {
          let projectId = b.projectId;
          if (projectId) {
            const current = await tx.painting.findUnique({
              where: { projectId },
            });
            if (current && current.availability !== data.availability)
              throw Error(
                "Use Correct status to change an existing painting's lifecycle.",
              );
          }
          if (projectId) {
            const p = await tx.project.findUniqueOrThrow({
              where: { id: projectId },
            });
            if (p.type !== "ARTWORK")
              throw new Error("Choose an artwork project.");
            await tx.project.update({
              where: { id: projectId },
              data: { title: required(b.title, "Title") },
            });
          } else {
            const template = await tx.workflowTemplate.findFirst({
              where: { projectType: "ARTWORK" },
              include: { stages: { orderBy: { position: "asc" } } },
            });
            const p = await tx.project.create({
              data: {
                title: required(b.title, "Title"),
                type: "ARTWORK",
                templateId: template?.id,
                stages: {
                  create: template?.stages.map((s) => ({
                    name: s.name,
                    position: s.position,
                    fieldsJson: s.defaultFieldsJson,
                  })) ?? [
                    { name: "Paint", position: 0 },
                    { name: "Prepare for sale", position: 1 },
                    { name: "Fulfill", position: 2 },
                  ],
                },
              },
            });
            projectId = p.id;
          }
          const painting = await tx.painting.upsert({
            where: { projectId },
            update: data,
            create: { projectId, ...data },
          });
          await syncCompletedArtworkProject(tx, projectId, painting.availability);
          if (!b.projectId && b.campaignId) {
            if (painting.availability !== "Available") throw Error("Complete the painting before adding it to a campaign.");
            await tx.campaignPainting.create({data:{campaignId:required(b.campaignId,"Campaign"),projectId}});
          }
          return painting;
        });
        break;
      }
      case "linkPainting": {
        const campaignId = required(b.campaignId, "Campaign"),
          projectId = required(b.projectId, "Painting");
        const salePriceCents =
          b.salePriceCents == null ? null : cents(b.salePriceCents);
        result = await prisma.$transaction(async (tx) => {
          const p = await tx.project.findUniqueOrThrow({
            where: { id: projectId },
            include: { artwork: true, stages: true },
          });
          if (p.type !== "ARTWORK")
            throw new Error("Choose an artwork project.");
          if (
            p.artwork?.availability === "Not ready" ||
            (!p.artwork && p.status !== "COMPLETE")
          )
            throw Error(
              "Complete the painting before adding it to a sale campaign.",
            );
          let availability = p.artwork?.availability ?? "Available";
          if (!p.artwork) {
            const fields = p.stages.map((s) => {
              try {
                return JSON.parse(s.fieldsJson);
              } catch {
                return {};
              }
            });
            const pick = (key: string) =>
              fields.find((f) => f[key] != null)?.[key];
            const price = pick("price");
            availability = pick("sold") === true ? "Sold" : "Available";
            await tx.painting.create({
              data: {
                projectId,
                regularPriceCents:
                  price && Number.isFinite(Number(price))
                    ? Math.round(Number(price) * 100)
                    : p.valueCents,
                availability,
                dimensions: String(pick("dimensions") ?? ""),
                medium: String(pick("medium") ?? ""),
              },
            });
          }
          await syncCompletedArtworkProject(tx, projectId, availability);
          return tx.campaignPainting.upsert({
            where: { campaignId_projectId: { campaignId, projectId } },
            update: { salePriceCents },
            create: { campaignId, projectId, salePriceCents },
          });
        });
        break;
      }
      case "unlinkPainting":
        result = await prisma.campaignPainting.delete({
          where: {
            campaignId_projectId: {
              campaignId: required(b.campaignId, "Campaign"),
              projectId: required(b.projectId, "Painting"),
            },
          },
        });
        break;
      case "batch": {
        const plannedQuantity = Number(b.plannedQuantity),
          weeklyQuantity = Number(b.weeklyQuantity);
        if (
          !Number.isInteger(plannedQuantity) ||
          plannedQuantity < 1 ||
          !Number.isInteger(weeklyQuantity) ||
          weeklyQuantity < 1
        )
          throw new Error("Quantities must be positive whole numbers.");
        const dates = windowDates(b.startDate, b.completionDate);
        const data = {
          title: required(b.title, "Title"),
          plannedQuantity,
          weeklyQuantity,
          unitPriceCents: cents(b.unitPriceCents),
          startDate: dates.startDate,
          completionDate: dates.endDate,
        };
        result = b.id
          ? await prisma.productionBatch.update({ where: { id: b.id }, data })
          : await prisma.productionBatch.create({
              data: { ...data, campaignId: required(b.campaignId, "Campaign") },
            });
        break;
      }
      case "goal": {
        const dates = windowDates(b.startDate, b.dueDate);
        const data = {
          targetCents: cents(b.targetCents),
          startDate: dates.startDate,
          dueDate: dates.endDate,
          basis: required(b.basis, "Basis"),
          excludeSalesTax: b.excludeSalesTax === true,
          excludeShipping: b.excludeShipping === true,
        };
        result = await prisma.salesGoal.upsert({
          where: { id: defaultGoal.id },
          update: data,
          create: { id: defaultGoal.id, ...data },
        });
        break;
      }
      case "linkReceipt": {
        result = await prisma.$transaction(async (tx) => {
          const t = await tx.transaction.findUniqueOrThrow({
            where: { id: required(b.id, "Receipt") },
          });
          if (!t.receivedAt || t.type === "EXPENSE" || t.isNonArt)
            throw new Error("Choose a received artwork payment or refund.");
          if (t.campaignId && t.campaignId !== b.campaignId)
            throw new Error(
              "This receipt is already assigned to another campaign.",
            );
          return tx.transaction.update({
            where: { id: t.id },
            data: {
              campaignId: required(b.campaignId, "Campaign"),
              isArtworkReceipt: true,
            },
          });
        });
        break;
      }
      case "receipt": {
        const amountCents = cents(b.amountCents),
          salesTaxCents = cents(b.salesTaxCents),
          shippingCents = cents(b.shippingCents);
        if (amountCents <= 0 || salesTaxCents + shippingCents > amountCents)
          throw new Error(
            "Payment must be positive, with tax and shipping no greater than its total.",
          );
        const receivedAt = new Date(date(b.receivedDate) + "T17:00:00Z");
        const type = choice(b.type, ["INCOME", "REFUND"]) as
          "INCOME" | "REFUND";
        const receiptKey = required(b.receiptKey, "Receipt key");
        result = await prisma.$transaction(
          async (tx) => {
            const existing = await tx.transaction.findUnique({
              where: { receiptKey },
            });
            if (existing) return existing;
            if (b.projectId) {
              const p = await tx.painting.findUniqueOrThrow({
                where: { projectId: b.projectId },
              });
              if (type === "INCOME" && b.markSold && p.availability === "Sold")
                throw new Error(
                  "Already sold. Record an additional payment without marking sold again.",
                );
              if (b.campaignId) {
                await tx.campaignPainting.findUniqueOrThrow({
                  where: {
                    campaignId_projectId: {
                      campaignId: b.campaignId,
                      projectId: b.projectId,
                    },
                  },
                });
              }
            }
            const sale = b.artworkSaleId
              ? await tx.artworkSale.findFirstOrThrow({
                  where: { id: b.artworkSaleId, projectId: b.projectId },
                })
              : b.projectId
                ? await tx.artworkSale.findFirst({
                    where: { projectId: b.projectId, status: "Active" },
                  })
                : null;
            const t = await tx.transaction.create({
              data: {
                receiptKey,
                artworkSaleId: sale?.id ?? null,
                type,
                amountCents,
                salesTaxCents,
                shippingCents,
                receivedAt,
                occurredAt: receivedAt,
                source: required(b.source, "Source"),
                incomeClass: "ACTIVE",
                isNonArt: false,
                isArtworkReceipt: true,
                campaignId: sale?.campaignId || b.campaignId || null,
                projectId: b.projectId || null,
                notes: typeof b.notes === "string" ? b.notes : null,
              },
            });
            if (b.projectId && b.markSold && type === "INCOME") {
              await tx.painting.update({
                where: { projectId: b.projectId },
                data: { availability: "Sold" },
              });
              await syncCompletedArtworkProject(tx, b.projectId, "Sold");
            }
            return t;
          },
          { isolationLevel: "Serializable" },
        );
        break;
      }
      default:
        throw new Error("Unknown campaign action.");
    }
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    const error = e as { code?: string; message?: string };
    const message =
      error.code === "P2002" || error.code === "P2034"
        ? "This record changed while saving. Refresh and try again."
        : error.code
          ? "Could not save: a linked record is missing or unavailable."
          : (error.message ?? "Could not save.");
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
