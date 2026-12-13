export type LedgerMoneyRow={type:string;amountCents:number;isNonArt:boolean;incomeClass?:string|null;receivedAt?:Date|string|null};
export function summarizeReceivedLedger(rows:LedgerMoneyRow[],expensesCents:number){
  const received=rows.filter(t=>t.receivedAt&&["INCOME","REFUND"].includes(t.type));
  const total=(items:LedgerMoneyRow[])=>items.reduce((sum,t)=>sum+(t.type==="REFUND"?-1:1)*t.amountCents,0);
  const totalCents=total(received);
  const artCents=total(received.filter(t=>!t.isNonArt));
  const nonArtCents=total(received.filter(t=>t.isNonArt));
  const qualifyingCents=total(received.filter(t=>t.isNonArt&&["RECURRING","PASSIVE_LIKE"].includes(t.incomeClass??"")));
  return {totalCents,artCents,nonArtCents,qualifyingCents,expensesCents,netCashCents:totalCents-expensesCents};
}
