// Read-only financial evidence. Never return raw provider records (buyer PII).
import { etsyHeaders } from "../etsy-client";
import { getWarlockEtsyOperatorContext } from "../warlock-auth";

type Row = Record<string, unknown>;
function row(x: unknown): Row {
  if (!x || typeof x !== "object" || Array.isArray(x)) throw Error("finance_invalid_response");
  return x as Row;
}
function rows(x: unknown): Row[] {
  if (!Array.isArray(x)) throw Error("finance_invalid_response");
  return x.map(row);
}
function pick(x: Row, keys: string[]): Row {
  return Object.fromEntries(keys.filter(k => Object.hasOwn(x,k)).map(k => [k,x[k]]));
}
function money(x: unknown): Row | null {
  if (x == null) return null;
  return pick(row(x), ["amount","divisor","currency_code"]);
}
async function read(url: string, headers: HeadersInit, provider: string) {
  const response = await fetch(url, {method:"GET",headers,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw Error(provider+"_http_"+response.status);
  return row(await response.json());
}
export type EtsyPage = {minCreated:number;maxCreated:number;offset:number;limit:number};
function validatePage(p: EtsyPage) {
  if (!Number.isSafeInteger(p.minCreated) || !Number.isSafeInteger(p.maxCreated) ||
      p.minCreated < 946684800 || p.maxCreated < p.minCreated ||
      !Number.isSafeInteger(p.offset) || p.offset < 0 ||
      !Number.isSafeInteger(p.limit) || p.limit < 1 || p.limit > 100) throw Error("finance_invalid_page");
}
export async function readEtsyFinancialPage(kind: "receipts" | "payment-account/ledger-entries", p: EtsyPage) {
  validatePage(p);
  if (kind !== "receipts" && kind !== "payment-account/ledger-entries") throw Error("finance_path_rejected");
  const {auth,shopId} = await getWarlockEtsyOperatorContext();
  if (!/^[1-9]\d*$/.test(String(shopId))) throw Error("finance_shop_invalid");
  const query = new URLSearchParams({min_created:String(p.minCreated),max_created:String(p.maxCreated),offset:String(p.offset),limit:String(p.limit)});
  const body = await read("https://api.etsy.com/v3/application/shops/"+shopId+"/"+kind+"?"+query,etsyHeaders(auth.session.access_token),"etsy");
  const results = rows(body.results);
  const records = results.map(r => kind === "receipts" ? {
    ...pick(r,["receipt_id","status","is_paid","is_shipped","created_timestamp","updated_timestamp"]),
    ...Object.fromEntries(["grandtotal","subtotal","total_price","total_shipping_cost","total_tax_cost","total_vat_cost","discount_amt","gift_wrap_price"].map(k=>[k,money(r[k])])),
    transactions: Array.isArray(r.transactions) ? rows(r.transactions).map(t=>({...pick(t,["transaction_id","listing_id","quantity","is_digital"]),price:money(t.price),shipping_cost:money(t.shipping_cost)})) : null,
    refunds: Array.isArray(r.refunds) ? rows(r.refunds).map(t=>({...pick(t,["created_timestamp","status"]),amount:money(t.amount)})) : null,
  } : pick(r,["entry_id","ledger_id","sequence_number","amount","currency","balance","create_date","created_timestamp","ledger_type","reference_type","reference_id"]));
  return {source:"Etsy "+kind,shopId,observedAt:new Date().toISOString(),count:body.count,offset:p.offset,limit:p.limit,records,
    nextOffset:results.length === p.limit ? p.offset+results.length : null,
    coverage:"API page only; ledger classification and completeness against statements not yet verified"};
}
export async function readPrintfulFinancialPage(input:{storeId:number;offset:number;limit:number}) {
  const {storeId,offset,limit}=input;
  if (![storeId,offset,limit].every(Number.isSafeInteger)||storeId<1||offset<0||limit<1||limit>100) throw Error("finance_invalid_page");
  const token=process.env.PRINTFUL_PRIVATE_TOKEN?.trim();
  if(!token) throw Error("printful_token_missing");
  const headers={Authorization:"Bearer "+token,"X-PF-Store-Id":String(storeId)};
  const body=await read("https://api.printful.com/orders?"+new URLSearchParams({offset:String(offset),limit:String(limit)}),headers,"printful");
  const results=rows(body.result);
  const records=results.map(r=>({...pick(r,["id","external_id","store","status","created","updated"]),
    costs:r.costs==null?null:pick(row(r.costs),["currency","subtotal","discount","shipping","digitization","additional_fee","fulfillment_fee","retail_delivery_fee","tax","vat","total"]),
  }));
  return {source:"Printful orders API",storeId,observedAt:new Date().toISOString(),offset,limit,records,
    nextOffset:results.length===limit?offset+results.length:null,
    coverage:"Order costs only; not a verified billing ledger. Pending, canceled and refunded orders require reconciliation."};
}
