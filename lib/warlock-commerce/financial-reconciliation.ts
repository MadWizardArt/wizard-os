// Exact external-ID candidates only. Identity convention must be confirmed
// against live shop evidence before any candidate becomes an accounting match.
type Row = Record<string,unknown>;
function id(v:unknown):string|null {
  if(typeof v==="number" && Number.isSafeInteger(v) && v>0) return String(v);
  return typeof v==="string" && /^[1-9][0-9]{0,18}$/.test(v)?v:null;
}
export function reconcileOrderCandidates(receipts:readonly Row[], orders:readonly Row[]) {
  const byReceipt = new Map<string,Row>();
  const byExternal = new Map<string,Row[]>();
  const seenOrders = new Set<string>();
  const gaps = new Set<string>();
  for(const r of receipts) {
    const key=id(r.receipt_id);
    if(!key || byReceipt.has(key)) throw Error("finance_invalid_or_duplicate_receipt");
    byReceipt.set(key,r);
  }
  const unmatchedSupplierIds:string[]=[];
  for(const o of orders) {
    const key=id(o.id);
    if(!key || seenOrders.has(key)) throw Error("finance_invalid_or_duplicate_supplier_order");
    seenOrders.add(key);
    const external=id(o.external_id);
    if(!external || !byReceipt.has(external)) { unmatchedSupplierIds.push(key); continue; }
    const group=byExternal.get(external)??[];
    group.push(o); byExternal.set(external,group);
  }
  const candidates=[];
  const unmatchedPhysicalReceiptIds:string[]=[];
  for(const [key,r] of byReceipt) {
    const tx=r.transactions;
    const known=Array.isArray(tx)&&tx.length>0&&tx.every(t=>t&&typeof t.is_digital==="boolean");
    const digital=known&&tx.every(t=>t.is_digital===true);
    const physical=known&&tx.some(t=>t.is_digital===false);
    if(!known) gaps.add("receipt_fulfillment_unknown");
    const group=byExternal.get(key)??[];
    if(physical && group.length===0) unmatchedPhysicalReceiptIds.push(key);
    if(group.length) candidates.push({receiptId:key,supplierOrderIds:group.map(o=>id(o.id)!),state: digital?"DIGITAL_CONFLICT":!physical?"UNKNOWN_FULFILLMENT":group.length>1?"MULTIPLE_ORDERS_REVIEW":"EXACT_ID_CANDIDATE",supplierStatuses:group.map(o=>typeof o.status==="string"?o.status:null)});
  }
  if(unmatchedPhysicalReceiptIds.length) gaps.add("unmatched_physical_receipts");
  if(unmatchedSupplierIds.length) gaps.add("unmatched_supplier_orders");
  gaps.add("external_id_convention_not_attested");
  return {status:"PROVISIONAL",candidates,unmatchedPhysicalReceiptIds,unmatchedSupplierIds,gaps:[...gaps]};
}
