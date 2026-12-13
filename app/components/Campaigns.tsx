"use client";
import ArtworkLifecycle, { artworkSaleEditor } from "./ArtworkLifecycle";
import CollectionPicker from "./CollectionPicker";
import {paintingDefaults,PAINTING_DEFAULTS_KEY} from "../../lib/painting-defaults";
import {artworkPhase} from "../../lib/artwork-lifecycle";
import { campaignPotential, suggestArtworkCampaign } from "../../lib/campaign-quick";
import { useEffect, useState, type FormEvent } from "react";
import {
  campaignStatuses,
  taskCategories,
  easternDate,
  overdue,
  addDays,
} from "../../lib/campaign-rules";
import type {
  SalesData,
  Campaign,
  Task,
  Painting,
} from "../../lib/campaign-types";
const money = (v: number | null) =>
  v == null
    ? "Not priced"
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2,
      }).format(v / 100);
const displayDate = (d: string) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/New_York",
  });
async function preparePaintingImage(file: File) {
  if (file.size <= 2 * 1024 * 1024) {
    return { body: file as Blob, fileName: file.name };
  }

  const bitmap = await createImageBitmap(file);
  try {
    const maxDimension = 1800;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image preparation is unavailable in this browser.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const body = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error("The painting image could not be prepared.")),
        "image/webp",
        0.86,
      ),
    );
    const baseName = file.name.replace(/\.[^.]+$/, "") || "painting";
    return { body, fileName: `${baseName}.webp` };
  } finally {
    bitmap.close();
  }
}
const campaignUrl = (id: string) =>
  `/campaigns?campaign=${encodeURIComponent(id)}`;
function Thumb({ painting }: { painting: Painting }) {
  return painting.thumbnail ? (
    <img
      className="salesThumb"
      src={`/api/artwork/image/${encodeURIComponent(painting.projectId)}`}
      alt={painting.project.title}
    />
  ) : (
    <span className="salesThumb placeholder" aria-label="No artwork image">
      ✦
    </span>
  );
}
function useSales(view:"full"|"summary"="full") {
  const [data, setData] = useState<SalesData | null>(null),
    [error, setError] = useState("");
  async function refresh() {
    try {
      const r = await fetch(view==="summary"?"/api/campaigns?view=summary":"/api/campaigns", { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setData(d);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    refresh();
    const reload = () => refresh();
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, []);
  return { data, error, refresh };
}
export function CampaignDashboard() {
  const { data, error, refresh } = useSales("summary");
  if (error)
    return (
      <section className="panel sales">
        <p role="alert">Painting sales: {error}</p>
        <button onClick={refresh}>Retry</button>
      </section>
    );
  if (!data)
    return <section className="panel sales">Loading painting sales…</section>;
  const g = data.goal,
    active = data.campaigns.filter(
      (c) => !["Draft", "Closed"].includes(c.status),
    );
  return (
    <section className="panel sales salesDashboard">
      <div className="salesBar">
        <div>
          <p className="eyebrow">
            Painting sales · due {displayDate(g.dueDate)}
          </p>
          <h3>
            {money(g.receivedCents)} received of {money(g.targetCents)}
          </h3>
        </div>
        <a href="/campaigns">Open Campaigns →</a>
      </div>
      <progress max={g.targetCents || 1} value={Math.max(0, g.receivedCents)} />
      <p>
        {money(Math.max(0, g.targetCents - g.receivedCents))} remaining ·{" "}
        {g.basis}
        {g.excludeSalesTax ? " · excludes sales tax" : ""}
        {g.excludeShipping ? " and shipping" : ""}
      </p>
      {!!g.inferredReceivedCents && <p>Includes {money(g.inferredReceivedCents)} historically assumed paid; not linked to receipts.</p>}
      {data.attention && (data.attention.waiting>0||data.attention.outstanding>0) && <p><strong>Needs attention · </strong><a href="/inventory?phase=sold">{data.attention.waiting} awaiting shipment or packing · {data.attention.outstanding} sales with outstanding recorded payments</a></p>}
      <div><strong>Active campaigns · {active.length}</strong>
        {active.map(c=><p key={c.id}><a href={campaignUrl(c.id)}>{c.title}</a> · {money(c.bookedCents)} booked</p>)}
        {!active.length&&<p>No active campaigns.</p>}
      </div>
    </section>
  );
}

export type Field = {
  name: string;
  label: string;
  type?: string;
  options?: { value: string; label: string }[];
  required?: boolean;
};
export type Editor = {
  title: string;
  action: string;
  values: Record<string, unknown>;
  fields: Field[];
  collection?: {paintings: Painting[]; reprice?: boolean};
  autoCampaign?: boolean;
};
const textField = (
  name: string,
  label: string,
  type = "text",
  required = false,
): Field => ({ name, label, type, required });
const selectField = (name: string, label: string, items: string[]): Field => ({
  name,
  label,
  options: items.map((value) => ({ value, label: value })),
});
export default function Campaigns({
  mode = "campaigns",
}: {
  mode?: "campaigns" | "calendar" | "inventory";
}) {
  const { data, error, refresh } = useSales();
  const [selected, setSelected] = useState("");
  const [tab, setTab] = useState("Tasks");
  const [calendarView, setCalendarView] = useState("Month");
  const [month, setMonth] = useState(easternDate().slice(0, 7));
  const [editor, setEditor] = useState<Editor | null>(null);
  const [busy, setBusy] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [imageUploadStatus, setImageUploadStatus] = useState("");
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const [initializedQuery, setInitializedQuery] = useState(false);
  const [paintingFocus,setPaintingFocus]=useState<{phase:string}|null>(null);
  const c = data?.campaigns.find((c) => c.id === selected);
  const opts =
    data?.campaigns.map((c) => ({ value: c.id, label: c.title })) ?? [];
  async function mutate(payload: Record<string, unknown>, close = true) {
    setBusy(true);
    setSaveError("");
    try {
      const r = await fetch(
        [
          "complete",
          "status",
          "costs",
          "sale",
          "editSale",
          "linkPayment",
        ].includes(String(payload.action))
          ? "/api/artwork"
          : "/api/campaigns",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      await refresh();
      if (payload.action === "campaign" && !payload.id && d.result?.id) {
        setSelected(d.result.id);
        window.history.replaceState(null,"",campaignUrl(d.result.id));
      }
      if (close) {setEditor(null); const url=new URL(location.href); if(url.searchParams.has("new")){url.searchParams.delete("new");window.history.replaceState(null,"",url.pathname+url.search);}}
      setNotice("Saved to Wizard OS.");
      return true;
    } catch (e) {
      setSaveError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  function open(e: Editor) {
    setSaveError("");
    setImageUploadStatus("");
    setEditor(e);
  }
  async function uploadPaintingImage(file: File) {
    if (!editor || editor.action !== "painting") return;
    setImageUploading(true);
    setSaveError("");
    setImageUploadStatus(
      file.size > 2 * 1024 * 1024
        ? "Preparing image for upload…"
        : `Uploading ${file.name}…`,
    );
    try {
      const prepared = await preparePaintingImage(file);
      if (prepared.body.size > 3 * 1024 * 1024) {
        throw new Error("The prepared image is still too large. Choose a JPG or WebP image.");
      }
      setImageUploadStatus("Uploading prepared image…");
      const form = new FormData();
      form.set("image", prepared.body, prepared.fileName);
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 45_000);
      let response: Response;
      try {
        response = await fetch("/api/artwork/upload", {
          method: "POST",
          body: form,
          signal: controller.signal,
        });
      } finally {
        window.clearTimeout(timeout);
      }
      const result = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !result.url) {
        throw new Error(result.error || "Painting image upload failed.");
      }
      setEditor((current) =>
        current?.action === "painting"
          ? {
              ...current,
              values: { ...current.values, thumbnail: result.url },
            }
          : current,
      );
      setImageUploadStatus("Image uploaded and ready to save.");
    } catch (error) {
      setImageUploadStatus("");
      setSaveError(
        error instanceof DOMException && error.name === "AbortError"
          ? "The image upload timed out. Please try again."
          : error instanceof Error
            ? error.message
            : "Painting image upload failed.",
      );
    } finally {
      setImageUploading(false);
    }
  }
  function campaignForm(c?: Campaign) {
    open({
      title: c ? "Edit campaign" : "New Campaign",
      action: "campaign",
      values: c
        ? { ...c, targetCents: c.targetCents / 100 }
        : {
            title: "",
            status: "Live",
            startDate: easternDate(),
            endDate: addDays(easternDate(),30),
            projectIds: [],
            discountPercent: "",
            targetCents: 0,
            notes: "",
          },
      ...(!c && data ? {collection:{paintings:data.paintings.filter(p=>p.availability==="Available" && data.projects.some(project=>project.id===p.projectId))}} : {}),
      fields: [
        textField("title", "Campaign title", "text", true),
        selectField("status", "Status", campaignStatuses),
        textField("startDate", "Sale starts", "date", true),
        textField("endDate", "Sale ends (inclusive)", "date", true),
        textField("targetCents", "Revenue goal ($)", "number", true),
        textField("notes", "Notes", "textarea"),
      ],
    });
  }
  function collectionForm(reprice=false) {
    if (!data || !c) return;
    const linked = new Set(c.artwork.map(a=>a.projectId));
    const paintings = data.paintings.filter(p=>p.availability==="Available" && data.projects.some(pj=>pj.id===p.projectId) && (reprice ? linked.has(p.projectId) : !linked.has(p.projectId)));
    open({title:reprice?"Adjust collection prices":"Add artwork to campaign", action:"bulkCollection", values:{campaignId:c.id,projectIds:reprice?paintings.map(p=>p.projectId):[],discountPercent:"",reprice},fields:[],collection:{paintings,reprice}});
  }
  function taskForm(t?: Task) {
    open({
      title: t ? "Edit task" : "New task",
      action: "task",
      values: t
        ? { ...t }
        : {
            campaignId: c?.id ?? opts[0]?.value,
            title: "",
            dueDate: easternDate(),
            dueTime: "",
            category: "Preparation",
            completed: false,
          },
      fields: [
        ...(t
          ? []
          : [
              {
                name: "campaignId",
                label: "Campaign",
                options: opts,
                required: true,
              },
            ]),
        textField("title", "Task", "text", true),
        textField("dueDate", "Due date", "date", true),
        textField("dueTime", "Optional time · Eastern", "time"),
        selectField("category", "Category", taskCategories),
        textField("completed", "Completed", "checkbox"),
      ],
    });
  }
  function paintingForm(p?: Painting, campaignId = !p && mode === "campaigns" ? c?.id ?? "" : "", availability="Available") {
    let defaults=paintingDefaults(null);
    try{defaults=paintingDefaults(JSON.parse(localStorage.getItem(PAINTING_DEFAULTS_KEY)||"null"));}catch{}
    open({
      title: p ? "Edit painting" : "Add Painting",
      action: "painting",
      values: p
        ? {
            ...p,
            title: p.project.title,
            regularPriceCents:
              p.regularPriceCents == null ? "" : p.regularPriceCents / 100,
          }
        : {
            title: "",
            thumbnail: "",
            ...defaults,
            availability,
            regularPriceCents: "",
            batchId: "",
            campaignId,
          },
      fields: [
        textField("title", "Artwork title", "text", true),
        textField("imageUpload", "Upload painting image", "file"),
        textField("thumbnail", "Or use an image URL", "url"),
        textField("dimensions", "Dimensions (include units)"),
        textField("medium", "Medium"),
        textField("framing", "Framing"),
        ...(!p
          ? [
              selectField("availability", "Painting status", [
                "Available",
                "Not ready",
              ]),
            ]
          : []),
        textField("regularPriceCents", "Regular price ($)", "number"),
        ...(!p ? [{name:"campaignId",label:"Add to campaign (optional)",options:[{value:"",label:"No campaign"},...opts]}] : []),
        {
          name: "batchId",
          label: "Production batch (optional)",
          options: [
            { value: "", label: "No batch" },
            ...(data?.campaigns.flatMap((c) =>
              c.batches.map((b) => ({ value: b.id, label: b.title })),
            ) ?? []),
          ],
        },
      ],
    });
  }
  function receiptForm() {
    open({
      title: "Record received payment or refund",
      action: "receipt",
      values: {
        campaignId: c?.id ?? "",
        projectId: "",
        type: "INCOME",
        amountCents: "",
        salesTaxCents: 0,
        shippingCents: 0,
        receivedDate: easternDate(),
        source: "Artwork sale",
        markSold: false,
        notes: "",
        receiptKey: crypto.randomUUID(),
      },
      fields: [
        {
          name: "campaignId",
          label: "Campaign (optional)",
          options: [{ value: "", label: "No campaign" }, ...opts],
        },
        {
          name: "projectId",
          label: "Painting (optional; must belong to selected campaign)",
          options: [
            { value: "", label: "No individual painting" },
            ...(data?.paintings.map((p) => ({
              value: p.projectId,
              label: `${p.project.title} · ${p.availability}`,
            })) ?? []),
          ],
        },
        selectField("type", "Payment type", ["INCOME", "REFUND"]),
        textField(
          "amountCents",
          "Total actually received / refunded ($)",
          "number",
          true,
        ),
        textField("salesTaxCents", "Sales tax portion ($)", "number", true),
        textField("shippingCents", "Shipping portion ($)", "number", true),
        textField("receivedDate", "Payment / refund date", "date", true),
        textField("source", "Payment source or reference", "text", true),

        textField("notes", "Notes", "textarea"),
      ],
    });
  }
  useEffect(() => {
    if (!data || initializedQuery) return;
    setInitializedQuery(true);
    const q = new URLSearchParams(location.search);
    setSelected(q.get("campaign") ?? "");
    if (q.get("new") === "campaign") campaignForm();
    if (q.get("new") === "painting") paintingForm(undefined,q.get("campaign")??"",q.get("phase")==="wip"?"Not ready":"Available");
    if (q.get("new") === "receipt") receiptForm();
  }, [data, initializedQuery]);
  const allTasks =
    data?.campaigns.flatMap((c) =>
      c.tasks.map((t) => ({ ...t, campaignTitle: c.title })),
    ) ?? [];
  const late = allTasks.filter((t) => overdue(t));
  function taskRow(t: Task) {
    return (
      <div
        className={`salesTask ${overdue(t) ? "salesOverdue" : ""}`}
        key={t.id}
      >
        <input
          type="checkbox"
          aria-label={`Complete ${t.title}`}
          checked={t.completed}
          disabled={busy}
          onChange={(e) =>
            mutate(
              { action: "completeTask", id: t.id, completed: e.target.checked },
              false,
            )
          }
        />
        <button
          className={t.completed ? "salesDone" : ""}
          onClick={() => taskForm(t)}
        >
          {t.title}
          <small>
            {t.dueDate}
            {t.dueTime ? ` at ${t.dueTime} ET` : " · all day"} · {t.category}
            {overdue(t) ? " · OVERDUE" : ""}
          </small>
        </button>
      </div>
    );
  }
  function linkForm(projectId = "", salePriceCents: number | null = null) {
    open({
      title: "Link artwork / set sale price",
      action: "linkPainting",
      values: {
        campaignId: c?.id,
        projectId,
        salePriceCents: salePriceCents == null ? "" : salePriceCents / 100,
      },
      fields: [
        {
          name: "projectId",
          label: "Existing artwork record",
          required: true,
          options:
            data?.projects.filter(p => p.id === projectId || data.paintings.some(a => a.projectId === p.id && a.availability === "Available") || (p.status === "COMPLETE" && !data.paintings.some(a => a.projectId === p.id))).map((p) => ({ value: p.id, label: p.title })) ?? [],
        },
        textField(
          "salePriceCents",
          "Campaign sale price ($) · blank uses regular price",
          "number",
        ),
      ],
    });
  }
  function contentForm(content?: Campaign["content"][number]) {
    open({
      title: "Facebook draft",
      action: "content",
      values: content
        ? { ...content }
        : {
            campaignId: c?.id,
            title: "",
            text: "",
            postingDate: easternDate(),
            status: "Draft",
          },
      fields: [
        textField("title", "Draft title", "text", true),
        textField("text", "Facebook text", "textarea"),
        textField("postingDate", "Intended posting date", "date", true),
        selectField("status", "Status", ["Draft", "Posted"]),
      ],
    });
  }
  function batchForm(b?: Campaign["batches"][number]) {
    open({
      title: b ? "Edit production batch" : "New production batch",
      action: "batch",
      values: b
        ? { ...b, unitPriceCents: b.unitPriceCents / 100 }
        : {
            campaignId: c?.id,
            title: "",
            plannedQuantity: 1,
            weeklyQuantity: 1,
            unitPriceCents: 100,
            startDate: easternDate(),
            completionDate: easternDate(),
          },
      fields: [
        textField("title", "Batch title", "text", true),
        textField("plannedQuantity", "Planned quantity", "number", true),
        textField("weeklyQuantity", "Paintings per week", "number", true),
        textField("unitPriceCents", "Planned unit price ($)", "number", true),
        textField("startDate", "Production starts", "date", true),
        textField("completionDate", "Painting completion target", "date", true),
      ],
    });
  }
  function goalForm() {
    if (!data) return;
    open({
      title: "Annual artwork goal",
      action: "goal",
      values: { ...data.goal, targetCents: data.goal.targetCents / 100 },
      fields: [
        textField("targetCents", "Goal ($)", "number", true),
        textField("startDate", "Receipts counted from", "date", true),
        textField("dueDate", "Goal due", "date", true),
        textField(
          "basis",
          "Provisional basis label (received artwork payments only)",
          "text",
          true,
        ),
        textField("excludeSalesTax", "Exclude sales tax", "checkbox"),
        textField("excludeShipping", "Exclude shipping", "checkbox"),
      ],
    });
  }
  function changeEditorField(field: string, value: unknown) {
    setEditor(current => {
      if (!current) return current;
      const next = {...current.values,[field]:value};
      let autoCampaign=current.autoCampaign;
      if(current.action==="painting" && field==="availability" && value==="Not ready") next.campaignId="";
      if(current.action === "sale") {
        const painting=data?.paintings.find(p=>p.projectId===current.values.projectId);
        if(field==="saleDate") {
          if(current.values.receivedDate===current.values.saleDate) next.receivedDate=value;
          if(autoCampaign && data && painting) next.campaignId=suggestArtworkCampaign(data.campaigns,painting.projectId,String(value))?.id??"";
        }
        if(field==="campaignId") autoCampaign=false;
        if(painting && (field==="campaignId" || next.campaignId!==current.values.campaignId)) {
          const campaignPrice=(id:unknown)=>data?.campaigns.find(c=>c.id===id)?.artwork.find(a=>a.projectId===painting.projectId)?.salePriceCents??painting.regularPriceCents;
          const previous=campaignPrice(current.values.campaignId);
          if(current.values.salePriceCents==="" || (previous!=null && Number(current.values.salePriceCents)===previous/100)) {
            const price=campaignPrice(next.campaignId);
            next.salePriceCents=price==null?"":price/100;
          }
        }
        if(painting?.regularPriceCents!=null && (field==="salePriceCents" || next.salePriceCents!==current.values.salePriceCents) && next.salePriceCents!=="") {
          const original=painting.regularPriceCents/100;
          const oldDiscount=Math.max(0,original-Number(current.values.salePriceCents));
          if(Math.abs(Number(current.values.discountCents)-oldDiscount)<.011 || current.values.salePriceCents==="") {
            next.discountCents=Math.max(0,Math.round((original-Number(next.salePriceCents))*100)/100);
          }
        }
      }
      return {...current,values:next,autoCampaign};
    });
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editor) return;
    const payload: Record<string, unknown> = {
      ...editor.values,
      action: editor.action,
    };
    for (const f of editor.fields) {
      if (f.name.endsWith("Cents")) {
        payload[f.name] =
          payload[f.name] === ""
            ? null
            : Math.round(Number(payload[f.name]) * 100);
      } else if (f.type === "number") payload[f.name] = Number(payload[f.name]);
    }
    const another = editor.action === "painting" && !editor.values.projectId && (e.nativeEvent as SubmitEvent).submitter?.getAttribute("data-repeat") === "true";
    const saved = await mutate(payload);
    if(saved && editor.action==="painting" && !editor.values.projectId){
      try{localStorage.setItem(PAINTING_DEFAULTS_KEY,JSON.stringify(paintingDefaults(editor.values)));}catch{}
      if(mode==="inventory")setPaintingFocus({phase:artworkPhase(String(editor.values.availability))});
    }
    if (saved && another) {
      open({...editor,values:{...editor.values,title:"",thumbnail:"",imageUpload:""}});
    }
  }
  const days = (() => {
    const first = month + "-01";
    const offset = new Date(first + "T12:00:00Z").getUTCDay();
    return Array.from({ length: 42 }, (_, i) => addDays(first, i - offset));
  })();
  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="sigil">✦</span>
          <div>
            <h1>Wizard OS</h1>

          </div>
        </div>
        <nav>
          {[
            ["/", "The Crucible"],
            ["/campaigns", "Campaigns"],
            ["/calendar", "Calendar"],
            ["/inventory", "Inventory"],
            ["/?view=money", "Money"],
            ["/?view=projects", "Projects"],
          ].map(([url, label]) => (
            <a
              key={url}
              className={`navItem ${mode === label.toLowerCase() ? "active" : ""}`}
              href={url}
            >
              {label}
            </a>
          ))}
        </nav>
        <a className="primary warlockLink" href="/etsy">
          Warlock
        </a>
      </aside>
      <section className="workspace sales">
        <nav className="salesMobileNav" aria-label="Sales navigation">
          <a href="/">Crucible</a>
          <a href="/campaigns">Campaigns</a>
          <a href="/calendar">Calendar</a>
          <a href="/inventory">Inventory</a>
        </nav>
        <header className="topbar">
          <div>
            <p className="eyebrow">Painting sales · America/New_York</p>
            <h2>
              {mode === "calendar"
                ? "Calendar"
                : mode === "inventory"
                  ? "Artwork inventory"
                  : (c?.title ?? "Campaigns")}
            </h2>
          </div>
          <div className="salesBar">
            <button
              className="primary"
              onClick={() =>
                mode === "calendar"
                  ? taskForm()
                  : mode === "inventory"
                    ? paintingForm()
                    : campaignForm()
              }
              disabled={!data}
            >
              {mode === "calendar"
                ? "New task"
                : mode === "inventory"
                  ? "Add Painting"
                  : "New Campaign"}
            </button>
            <button onClick={refresh}>Refresh</button>
          </div>
        </header>
        {error && (
          <p role="alert" className="salesOverdue">
            {error}
          </p>
        )}
        {!data && !error && <p>Loading saved records…</p>}
        {notice && (
          <p role="status" className="salesSaved">
            {notice}
          </p>
        )}
        {saveError && !editor && (
          <p role="alert" className="salesOverdue">
            {saveError}
          </p>
        )}
        {data && (
          <>
            {mode === "campaigns" && !c && (
              <>
                <section className="panel salesGoal">
                  <div className="salesBar">
                    <div>
                      <p className="eyebrow">
                        Annual artwork goal · {displayDate(data.goal.dueDate)}
                      </p>
                      <h3>
                        {money(data.goal.receivedCents)} /{" "}
                        {money(data.goal.targetCents)}
                      </h3>
                    </div>
                    <button onClick={goalForm}>Edit goal & basis</button>
                  </div>
                  <progress
                    value={Math.max(0, data.goal.receivedCents)}
                    max={data.goal.targetCents || 1}
                  />
                  <p>
                    {money(
                      Math.max(
                        0,
                        data.goal.targetCents - data.goal.receivedCents,
                      ),
                    )}{" "}
                    remaining · {data.goal.basis}
                    {data.goal.excludeSalesTax ? " · excludes tax" : ""}
                    {data.goal.excludeShipping ? " · excludes shipping" : ""}.
                    Refunds reduce progress. Monthly qualifying-income goals are
                    unchanged.
                  </p>
                  {!!data.goal.inferredReceivedCents && <p>Includes {money(data.goal.inferredReceivedCents)} historically assumed paid; not linked to receipts.</p>}
                  <a className="primary" href="/inventory">
                    Record Sale
                  </a>
                </section>
                {["Active seasons", "Drafts & past seasons"].map((group, index) => {
                  const campaigns = data.campaigns.filter(c => index === 0
                    ? !["Draft", "Closed"].includes(c.status)
                    : ["Draft", "Closed"].includes(c.status));
                  return <section key={group}>
                    <h3>{group}</h3>
                    <div className="salesGrid">
                      {campaigns.map(c => <a className="panel salesCard" href={campaignUrl(c.id)} key={c.id}>
                        <div className="salesBar"><span className={`salesStatus ${c.status}`}>{c.status}</span>
                          <span>{displayDate(c.startDate)} – {displayDate(c.endDate)}</span></div>
                        <h3>{c.title}</h3>
                        <div className="salesThumbnails">{c.artwork.slice(0, 4).map(a => <Thumb key={a.projectId} painting={a.painting}/>)}</div>
                        <strong>{money(c.receivedCents)} / {money(c.targetCents)} received</strong>
                        <progress aria-label="Revenue goal progress" max={c.targetCents || 1} value={Math.max(0, c.receivedCents)}/>
                  {!!c.inferredReceivedCents && <p>Includes {money(c.inferredReceivedCents)} historically assumed paid; not linked to receipts.</p>}
                        <p>{money(c.bookedCents)} booked · {c.artwork.length} artworks linked</p>
                      </a>)}
                      {!campaigns.length && <p>No {group.toLowerCase()}.</p>}
                    </div>
                  </section>;
                })}
                {!data.campaigns.length && (
                  <p>No campaigns yet. Create one when there is something real to track.</p>
                )}
              </>
            )}
            {mode === "campaigns" && c && (
              <>
                <a href="/campaigns">← All campaigns</a>
                <section className="panel">
                  <div className="salesBar">
                    <div><p className="eyebrow">{c.status} · {displayDate(c.startDate)} – {displayDate(c.endDate)}</p>
                      <h3>{money(c.receivedCents)} / {money(c.targetCents)} received</h3></div>
                    <button onClick={() => campaignForm(c)}>Edit campaign</button>
                  </div>
                  <progress aria-label="Revenue goal progress" max={c.targetCents || 1} value={Math.max(0, c.receivedCents)}/>
                  <p>{money(Math.max(0, c.targetCents - c.receivedCents))} remaining · {money(c.bookedCents)} booked</p>
                  {c.status !== "Closed" && <p>{money(campaignPotential(c).potential)} priced available collection value · {campaignPotential(c).gap > 0 ? `${money(campaignPotential(c).gap)} short of goal if all priced available work sells` : "Booked sales plus available work can cover goal"}{campaignPotential(c).unpriced ? ` · ${campaignPotential(c).unpriced} unpriced` : ""}. Not received revenue.</p>}
                  <div className="salesSplit">
                    <p>Artworks sold in season<strong>{new Set(data.paintings.flatMap(p => (p.sales ?? []).filter(s => s.status === "Active" && s.campaignId === c.id).map(s => s.projectId))).size}</strong></p>
                    <p>Available in collection<strong>{c.artwork.filter(a => a.painting.availability === "Available").length}</strong></p>
                  </div>
                  {c.notes && <p className="salesPre">{c.notes}</p>}
                  <div className="salesBar"><a className="primary" href="/inventory">Record Sale</a><a href="/calendar">Calendar →</a></div>
                </section>
                <h3>Featured collection</h3>
                <div className="salesBar"><button className="primary" onClick={() => collectionForm()}>Add artwork</button><button onClick={() => paintingForm()}>New painting</button>{c.artwork.some(a=>a.painting.availability==="Available")&&<button onClick={()=>collectionForm(true)}>Collection discount</button>}<a href="/inventory">Manage inventory →</a></div>
                <div className="salesGrid">
                  {c.artwork.map(a => <article key={a.projectId} className="panel">
                    <Thumb painting={a.painting}/><h3>{a.painting.project.title}</h3>
                    <p>{a.painting.dimensions || "Dimensions not entered"} · {a.painting.medium || "Medium not entered"} · {a.painting.framing || "Framing not entered"}</p>
                    <p>{a.painting.availability}{a.painting.availability === "Sold" ? " · unavailable in every campaign" : ""}</p>
                    <p>{money(a.salePriceCents ?? a.painting.regularPriceCents)}{a.salePriceCents != null && ` · Regular: ${money(a.painting.regularPriceCents)}`}</p>
                    <div className="salesBar">
                      {["Available","Reserved"].includes(a.painting.availability)&&<button className="primary" onClick={()=>open(artworkSaleEditor(data,data.paintings.find(p=>p.projectId===a.projectId)??a.painting,undefined,c.id))}>Record Sale</button>}
                      <button onClick={() => linkForm(a.projectId, a.salePriceCents)}>Sale price</button>
                      <button onClick={() => paintingForm(a.painting)}>Edit painting</button>
                      <button disabled={busy} onClick={() => mutate({action:"unlinkPainting",campaignId:c.id,projectId:a.projectId})}>Unlink</button>
                    </div>
                  </article>)}
                  {!c.artwork.length && <p>Link completed artwork to build this collection.</p>}
                </div>
                <details className="panel">
                  <summary>Additional campaign records · tasks, production, promotion & ledger</summary>
                  {c.project && <p>Linked project: <a href={`/?project=${c.project.id}`}>{c.project.title}</a></p>}
                  <div className="salesTabs" role="tablist">
                    {["Tasks", "Artwork", "Content", "Results"].map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}</button>)}
                  </div>
                {tab === "Tasks" && (
                  <section className="panel">
                    <div className="salesBar">
                      <h3>Campaign tasks</h3>
                      <button onClick={() => taskForm()}>Add task</button>
                    </div>
                    {c.tasks.map(taskRow)}
                    {!c.tasks.length && <p>No tasks yet.</p>}
                  </section>
                )}
                {tab === "Artwork" && (
                  <>
                    <div className="salesBar">
                      <button onClick={() => paintingForm()}>
                        Add Painting
                      </button>
                      <button onClick={() => batchForm()}>
                        New production batch
                      </button>
                    </div>
                    <button onClick={()=>linkForm()}>Link a completed project manually</button>
                    <h3>Production batches</h3>
                    {c.batches.map((b) => (
                      <section className="panel" key={b.id}>
                        <div className="salesBar">
                          <h3>{b.title}</h3>
                          <button onClick={() => batchForm(b)}>
                            Edit batch
                          </button>
                        </div>
                        <p>
                          {b.plannedQuantity} planned · {b._count.paintings}{" "}
                          individual records · {b.weeklyQuantity} per week ·{" "}
                          {money(b.unitPriceCents)} each
                        </p>
                        <p>
                          {displayDate(b.startDate)} – painting completion{" "}
                          {displayDate(b.completionDate)}
                        </p>
                        <p>
                          Planned sales value:{" "}
                          {money(b.plannedQuantity * b.unitPriceCents)}. This is
                          not received revenue.
                        </p>
                      </section>
                    ))}
                  </>
                )}
                {tab === "Content" && (
                  <>
                    <div className="salesBar">
                      <p>Facebook planning only. Copy and post manually.</p>
                      <button onClick={() => contentForm()}>
                        New Facebook draft
                      </button>
                    </div>
                    {c.content.map((p) => (
                      <section className="panel" key={p.id}>
                        <div className="salesBar">
                          <h3>{p.title}</h3>
                          <span>
                            {p.status} · {displayDate(p.postingDate)}
                          </span>
                        </div>
                        <p className="salesPre">{p.text || "Empty draft"}</p>
                        <div className="salesBar">
                          <button onClick={() => contentForm(p)}>
                            Edit draft
                          </button>
                          <button
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(p.text);
                                setNotice("Facebook text copied.");
                              } catch {
                                setSaveError(
                                  "Copy unavailable. Open the draft and select the text to copy manually.",
                                );
                              }
                            }}
                          >
                            Copy text
                          </button>
                        </div>
                      </section>
                    ))}
                  </>
                )}
                {tab === "Results" && (
                  <section className="panel">
                    <h3>
                      {money(c.bookedCents)} sales booked ·{" "}
                      {money(c.receivedCents)} cash received
                    </h3>
                    <p>
                      {money(Math.max(0, c.targetCents - c.bookedCents))} below
                      the proposed sales target. {" "}
                      {data.goal.basis}. Tax and shipping treatment follows the
                      annual goal settings. Each row is an existing Money ledger
                      record.
                    </p>
                    <div className="salesBar">
                      <button onClick={receiptForm}>
                        Record payment / refund
                      </button>
                      <button
                        onClick={() =>
                          open({
                            title: "Link existing ledger receipt",
                            action: "linkReceipt",
                            values: { campaignId: c.id, id: "" },
                            fields: [
                              {
                                name: "id",
                                label: "Received artwork payment or refund",
                                required: true,
                                options: data.transactions
                                  .filter(
                                    (t) =>
                                      t.receivedAt &&
                                      !t.isNonArt &&
                                      (!t.campaignId || t.campaignId === c.id),
                                  )
                                  .map((t) => ({
                                    value: t.id,
                                    label: `${t.type} · ${t.source} · ${money(t.amountCents)} · ${t.receivedAt?.slice(0, 10)}`,
                                  })),
                              },
                            ],
                          })
                        }
                      >
                        Link existing receipt
                      </button>
                    </div>
                    {data.transactions
                      .filter((t) => t.campaignId === c.id)
                      .map((t) => (
                        <p key={t.id}>
                          {t.type} · {t.source} · {money(t.amountCents)} total ·{" "}
                          {t.receivedAt
                            ? easternDate(new Date(t.receivedAt))
                            : "Not received"}
                          <small className="salesBlock">
                            Tax {money(t.salesTaxCents)} · shipping{" "}
                            {money(t.shippingCents)} ·{" "}
                            <a
                              href={`/?view=money&month=${t.receivedAt?.slice(0, 7)}`}
                            >
                              Open Money ledger
                            </a>
                          </small>
                        </p>
                      ))}
                  </section>
                )}
                </details>
              </>
            )}
            {mode === "inventory" && (
              <ArtworkLifecycle
                paintingFocus={paintingFocus}
                data={data}
                open={open}
                mutate={mutate}
                editPainting={paintingForm}
                busy={busy}
              />
            )}
            {mode === "calendar" && (
              <>
                <div className="salesBar">
                  <label>
                    Month{" "}
                    <input
                      aria-label="Calendar month"
                      type="month"
                      value={month}
                      onChange={(e) => {
                        if (e.target.value) setMonth(e.target.value);
                      }}
                    />
                  </label>
                  <div className="salesTabs">
                    {["Month", "Agenda"].map((v) => (
                      <button
                        key={v}
                        aria-pressed={calendarView === v}
                        onClick={() => setCalendarView(v)}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  <button onClick={() => setMonth(easternDate().slice(0, 7))}>
                    Today
                  </button>
                </div>
                <p>
                  All dates and optional times use Eastern time. Sale windows
                  include both start and end dates.
                </p>
                {late.length > 0 && (
                  <details className="panel salesOverdue">
                    <summary>
                      {late.length} incomplete overdue task
                      {late.length === 1 ? "" : "s"}
                    </summary>
                    {late.map(taskRow)}
                  </details>
                )}
                {calendarView === "Month" ? (
                  <div className="salesCalendarWrap">
                    <div className="salesCalendar">
                      {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                        (d) => (
                          <strong key={d}>{d}</strong>
                        ),
                      )}
                      {days.map((day) => (
                        <div
                          key={day}
                          className={`salesDay ${day.slice(0, 7) !== month ? "salesOther" : ""} ${day === easternDate() ? "salesToday" : ""}`}
                        >
                          <time dateTime={day}>{Number(day.slice(-2))}</time>
                          {data.campaigns
                            .filter(
                              (c) => c.startDate <= day && c.endDate >= day,
                            )
                            .map((c) => (
                              <a
                                key={c.id}
                                className="salesWindow"
                                href={campaignUrl(c.id)}
                              >
                                {day === c.startDate
                                  ? "Starts · "
                                  : day === c.endDate
                                    ? "Ends · "
                                    : "↔ "}
                                {c.title}
                              </a>
                            ))}
                          {allTasks
                            .filter((t) => t.dueDate === day)
                            .map((t) => (
                              <button
                                key={t.id}
                                className={`${overdue(t) ? "salesOverdue" : ""} ${t.completed ? "salesDone" : ""}`}
                                onClick={() => taskForm(t)}
                              >
                                {t.completed ? "✓ " : ""}
                                {t.dueTime ? `${t.dueTime} ` : ""}
                                {t.title}
                              </button>
                            ))}
                          {data.campaigns.flatMap((c) =>
                            c.content
                              .filter((p) => p.postingDate === day)
                              .map((p) => (
                                <a
                                  className="salesPost"
                                  key={p.id}
                                  href={campaignUrl(c.id)}
                                >
                                  FB · {p.title} · {p.status}
                                </a>
                              )),
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <section className="panel">
                    {data.campaigns
                      .filter(
                        (c) =>
                          c.startDate.slice(0, 7) <= month &&
                          c.endDate.slice(0, 7) >= month,
                      )
                      .map((c) => (
                        <p key={c.id}>
                          <a href={campaignUrl(c.id)}>{c.title}</a> · Sale
                          window {displayDate(c.startDate)}–
                          {displayDate(c.endDate)}
                        </p>
                      ))}
                    {allTasks
                      .filter((t) => t.dueDate.startsWith(month))
                      .sort((a, b) =>
                        (a.dueDate + (a.dueTime ?? "00:00")).localeCompare(
                          b.dueDate + (b.dueTime ?? "00:00"),
                        ),
                      )
                      .map((t) => (
                        <div key={t.id}>
                          <small>{t.campaignTitle}</small>
                          {taskRow(t)}
                        </div>
                      ))}
                    {data.campaigns.flatMap((c) =>
                      c.content
                        .filter((p) => p.postingDate.startsWith(month))
                        .map((p) => (
                          <p key={p.id}>
                            <a href={campaignUrl(c.id)}>Facebook: {p.title}</a>{" "}
                            · {p.postingDate} · {p.status}
                          </p>
                        )),
                    )}
                  </section>
                )}
              </>
            )}
          </>
        )}
        {editor && (
          <div className="salesOverlay">
            <form
              className="salesModal"
              onSubmit={submit}
              role="dialog"
              aria-modal="true"
              aria-label={editor.title}
            >
              <h2>{editor.title}</h2>
              {(() => {
                const isAdvanced = (f: Field) =>
                  editor.action === "sale" ? !["salePriceCents","saleDate","campaignId","fulfillment"].includes(f.name) :
                  editor.action === "painting" ? ["thumbnail","batchId"].includes(f.name) :
                  editor.action === "campaign" ? ["status","notes"].includes(f.name) : false;
                const renderField = (f: Field) => (
                  <label key={f.name}>
                    <span>{f.label}</span>
                    {f.type === "file" ? (
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                        disabled={imageUploading}
                        onChange={(e) => {
                          const file = e.currentTarget.files?.[0];
                          e.currentTarget.value = "";
                          if (file) void uploadPaintingImage(file);
                        }}
                      />
                    ) : f.options ? (
                      <select
                        aria-label={f.label}
                        required={f.required}
                        disabled={editor.action==="painting" && f.name==="campaignId" && editor.values.availability==="Not ready"}
                        value={String(editor.values[f.name] ?? "")}
                        onChange={(e) => changeEditorField(f.name,e.target.value)}
                      >
                        {!f.options.some(o=>o.value==="") && <option value="" disabled={f.required}>Choose…</option>}
                        {f.options.map((o) => (
                          <option value={o.value} key={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : f.type === "textarea" ? (
                      <textarea
                        rows={6}
                        value={String(editor.values[f.name] ?? "")}
                        onChange={(e) => changeEditorField(f.name,e.target.value)}
                      />
                    ) : f.type === "checkbox" ? (
                      <input
                        type="checkbox"
                        checked={editor.values[f.name] === true}
                        onChange={(e) => changeEditorField(f.name,e.target.checked)}
                      />
                    ) : (
                      <input
                        type={f.type ?? "text"}
                        required={f.required}
                        min={f.type === "number" ? 0 : undefined}
                        step={
                          f.name.endsWith("Cents")
                            ? "0.01"
                            : f.type === "number"
                              ? "1"
                              : undefined
                        }
                        value={String(editor.values[f.name] ?? "")}
                        onChange={(e) => changeEditorField(f.name,e.target.value)}
                      />
                    )}
                  </label>
                );
                const basic=editor.fields.filter(f=>!isAdvanced(f));
                const advanced=editor.fields.filter(isAdvanced);
                return <>
                  <div className="salesForm">{basic.map(renderField)}</div>
                  {editor.action === "sale" && <p>Defaults to paid in full; open payment &amp; costs for a partial payment, tax, shipping, fees or an existing Money receipt.</p>}
                  {editor.action==="campaign" && <p>Status: {String(editor.values.status)} · customize below if needed.</p>}
                  {advanced.length>0 && <details className="panel" key={editor.action}><summary>{editor.action==="sale"?"Payment, discounts & costs":editor.action==="campaign"?"Status & notes":"Additional painting details"}</summary><div className="salesForm">{advanced.map(renderField)}</div></details>}
                  {editor.collection && <CollectionPicker paintings={editor.collection.paintings} reprice={editor.collection.reprice} disabled={busy}
                    selected={editor.values.projectIds as string[]} discount={String(editor.values.discountPercent??"")}
                    onChange={ids=>setEditor({...editor,values:{...editor.values,projectIds:ids}})}
                    onDiscount={discountPercent=>setEditor({...editor,values:{...editor.values,discountPercent}})}/>}
                </>;
              })()}
              {editor.action === "painting" && imageUploadStatus && (
                <p aria-live="polite">{imageUploadStatus}</p>
              )}
              {editor.action === "receipt" && (
                <p>
                  Use “Link existing receipt” if this payment is already in
                  Money. A refund reduces income; it does not automatically
                  return artwork to available.
                </p>
              )}
              {saveError && (
                <p role="alert" className="salesOverdue">
                  {saveError}
                </p>
              )}
              <div className="salesBar">
                <button
                  className="primary"
                  type="submit"
                  disabled={busy || imageUploading || (editor.action === "bulkCollection" && !(editor.values.projectIds as string[]).length)}
                >
                  {imageUploading ? "Uploading…" : busy ? "Saving…" : "Save"}
                </button>
                {editor.action==="painting" && !editor.values.projectId && <button type="submit" data-repeat="true" disabled={busy||imageUploading}>Save &amp; add another</button>}
                <button
                  type="button"
                  disabled={busy || imageUploading}
                  onClick={() => setEditor(null)}
                >
                  Cancel
                </button>
                {editor.action === "task" && !!editor.values.id && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      mutate({ action: "deleteTask", id: editor.values.id })
                    }
                  >
                    Delete task
                  </button>
                )}
              </div>
            </form>
          </div>
        )}
      </section>
    </main>
  );
}
