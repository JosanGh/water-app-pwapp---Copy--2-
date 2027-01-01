import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { ArrowDownToLine, ArrowUpFromLine, PackageOpen, Plus, RotateCcw } from "lucide-react";
import { computeFinishedGoods, fmt, todayISO, uid } from "../../lib/helpers";

type DepotLocation = { id: string; name: string; active: boolean; createdAt: string };
type Direction = "in" | "out";
type Movement = {
  id: string;
  date: string;
  direction: Direction;
  depotId: string;
  depotName: string;
  quantity: number;
  party: string;
  detail?: string;
};
type Props = {
  data: any;
  mutate: (updater: (prev: any) => any, action: string, detail: string) => boolean | void | Promise<boolean | void>;
  session: { id?: string; name?: string; role?: string };
  showToast: (message: string, tone?: "ok" | "warn" | "info") => void;
};

const MAIN_DEPOT: DepotLocation = { id: "main", name: "Main Factory", active: true, createdAt: "" };
const dateOf = (row: any) => String(row.date || row.timestamp || row.createdAt || todayISO()).slice(0, 10);
const finishedQty = (row: any) => Number(row.netAvailableBags ?? (row.actualBags == null ? row.bagsProduced : Number(row.actualBags) - Number(row.leakageBags || 0) - Number(row.freeBags || 0))) || 0;

function locationsFrom(data: any): DepotLocation[] {
  const saved = Array.isArray(data.settings?.waterDepots)
    ? data.settings.waterDepots.filter((row: any) => row?.id && row?.name)
    : [];
  return [MAIN_DEPOT, ...saved.filter((row: DepotLocation) => row.id !== "main")].filter((row) => row.active !== false);
}

function nameOf(locations: DepotLocation[], id?: string) {
  return locations.find((row) => row.id === (id || "main"))?.name || MAIN_DEPOT.name;
}

function movementsFrom(data: any, locations: DepotLocation[]): Movement[] {
  const movements: Movement[] = [];
  for (const row of data.productionRuns || []) {
    const quantity = finishedQty(row);
    if (quantity > 0) movements.push({ id: `production:${row.id}`, date: dateOf(row), direction: "in", depotId: row.depotId || "main", depotName: nameOf(locations, row.depotId), quantity, party: row.operatorName || row.operator || "Production", detail: row.isInitialBalance ? "Opening finished stock" : "Production output" });
  }
  for (const row of data.sales || []) {
    const quantity = Number(row.bagsSold || 0) + Number(row.creditBags || 0) + Number(row.freeBags || 0) + Number(row.leakageBags || 0);
    if (quantity > 0) movements.push({ id: `sale:${row.id}`, date: dateOf(row), direction: "out", depotId: row.depotId || "main", depotName: nameOf(locations, row.depotId), quantity, party: row.customerName || row.customer || row.broughtByName || "Customer", detail: row.creditBags ? `Sale · ${row.creditBags} bags on credit` : "Sale" });
  }
  for (const row of data.sachetIssuance || []) {
    if (row.reconciled || String(row.status || "").toUpperCase() === "RECONCILED" || row.distributionType === "free") continue;
    const quantity = Number(row.bagsIssued ?? row.qty) || 0;
    if (quantity > 0) movements.push({ id: `supply:${row.id}`, date: dateOf(row), direction: "out", depotId: row.depotId || "main", depotName: nameOf(locations, row.depotId), quantity, party: row.recipientName || row.broughtByName || "Supply recipient", detail: row.distributionType || "Supply issue" });
  }
  for (const row of data.waterDepotMovements || []) {
    if (row.itemCategory !== "finished_goods" && row.itemName !== "Finished sachet bags") continue;
    movements.push({ id: `depot:${row.id}`, date: dateOf(row), direction: row.direction === "out" ? "out" : "in", depotId: row.depotId || row.warehouseId || "main", depotName: nameOf(locations, row.depotId || row.warehouseId), quantity: Number(row.quantity) || 0, party: String(row.counterparty || "—"), detail: row.notes || (row.direction === "out" ? "Depot issue" : "Depot receipt") });
  }
  return movements.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

function stockAt(movements: Movement[], depotId: string) {
  return movements.reduce((sum, row) => row.depotId !== depotId ? sum : sum + (row.direction === "in" ? row.quantity : -row.quantity), 0);
}

export function WaterDepot({ data, mutate, session, showToast }: Props) {
  const locations = locationsFrom(data);
  const movements = movementsFrom(data, locations);
  const [newDepot, setNewDepot] = useState("");
  const [depotId, setDepotId] = useState("main");
  const [receiptSource, setReceiptSource] = useState<"factory" | "supplier">("factory");
  const [quantity, setQuantity] = useState("");
  const [party, setParty] = useState("");
  const [notes, setNotes] = useState("");
  const [paidBags, setPaidBags] = useState("");
  const [creditBags, setCreditBags] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [selectedCreditSaleId, setSelectedCreditSaleId] = useState("");
  const [paybackAmount, setPaybackAmount] = useState("");
  const [paybackMethod, setPaybackMethod] = useState("cash");
  const [busy, setBusy] = useState(false);
  const isOwner = String(session.role || "").toLowerCase() === "owner";
  const canRecord = ["owner", "manager"].includes(String(session.role || "").toLowerCase());
  const pricePerBag = Number(data.settings?.pricePerBag) || 0;
  const selectedStock = stockAt(movements, depotId);
  const totalStock = computeFinishedGoods(data).availableForSale;
  const openCredits = useMemo(() => (data.sales || [])
    .filter((sale: any) => (sale.depotId || "main") === depotId && Number(sale.amountDue ?? Math.max(0, Number(sale.totalAmount || 0) - Number(sale.amountPaid || 0))) > 0), [data.sales, depotId]);
  const selectedCredit = openCredits.find((sale: any) => sale.id === selectedCreditSaleId);
  const savedLocations: DepotLocation[] = Array.isArray(data.settings?.waterDepots) ? data.settings.waterDepots : [];

  const addDepot = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = newDepot.trim();
    if (!isOwner) return showToast("Only the owner can add depot locations.", "warn");
    if (!name || savedLocations.some((row) => row.name.trim().toLowerCase() === name.toLowerCase())) {
      return showToast(name ? "A depot with that name already exists." : "Enter a depot name.", "warn");
    }
    mutate((prev) => ({ ...prev, settings: { ...(prev.settings || {}), waterDepots: [...(prev.settings?.waterDepots || []), { id: uid(), name, active: true, createdAt: new Date().toISOString() }] } }), "Added Water Factory Depot", name);
    setNewDepot("");
  };

  const receiveStock = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const qty = Number(quantity);
    const source = receiptSource === "factory" ? "Main Factory" : party.trim();
    if (!Number.isInteger(qty) || qty <= 0 || !source) return showToast("Enter a whole number of bags and the supplier name.", "warn");
    if (receiptSource === "factory" && depotId === "main") return showToast("Choose a receiving depot outside the main factory.", "warn");
    setBusy(true);
    try {
      const result = await mutate((prev) => {
        const currentMovements = movementsFrom(prev, locations);
        if (receiptSource === "factory" && qty > stockAt(currentMovements, "main")) throw new Error(`Main Factory has only ${Math.max(0, stockAt(currentMovements, "main"))} finished bags available to transfer.`);
        const date = todayISO();
        const createdAt = new Date().toISOString();
        const out = receiptSource === "factory" ? [{ id: uid(), depotId: "main", direction: "out", itemName: "Finished sachet bags", itemCategory: "finished_goods", quantity: qty, unit: "bags", counterparty: nameOf(locations, depotId), notes: "Transfer to depot", date, createdAt, recordedBy: session.name || "Staff", recordedByUserId: session.id }] : [];
        const incoming = { id: uid(), depotId, direction: "in", itemName: "Finished sachet bags", itemCategory: "finished_goods", quantity: qty, unit: "bags", counterparty: source, notes: notes.trim() || (receiptSource === "factory" ? "Transfer from Main Factory" : "Supplier receipt"), date, createdAt, recordedBy: session.name || "Staff", recordedByUserId: session.id };
        return { ...prev, waterDepotMovements: [...out, incoming, ...(prev.waterDepotMovements || [])] };
      }, receiptSource === "factory" ? "Transferred Finished Goods to Depot" : "Received Finished Goods from Supplier", `${qty} bags to ${nameOf(locations, depotId)} from ${source}`);
      if (result === false) return;
      setQuantity(""); setParty(""); setNotes("");
      showToast("Finished bag receipt recorded.");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "The depot receipt could not be recorded.", "warn");
    } finally { setBusy(false); }
  };

  const recordSale = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const paid = Number(paidBags) || 0;
    const credit = Number(creditBags) || 0;
    const qty = paid + credit;
    const customer = party.trim();
    if (!customer || !Number.isInteger(paid) || !Number.isInteger(credit) || paid < 0 || credit < 0 || qty <= 0) return showToast("Enter the customer and whole numbers for paid and credit bags.", "warn");
    if (pricePerBag <= 0) return showToast("Set the price per bag in Water Factory settings before recording a sale or credit.", "warn");
    const date = todayISO();
    const now = new Date().toISOString();
    const totalAmount = qty * pricePerBag;
    const amountPaid = paid * pricePerBag;
    const amountDue = credit * pricePerBag;
    const sale = { id: uid(), kind: "direct_sale", date, timestamp: now, customer, customerName: customer, depotId, bagsSold: paid, creditBags: credit, freeBags: 0, leakageBags: 0, pricePerBag, totalAmount, amountPaid, amountDue, method: paymentMethod, paymentMethod, verificationStatus: "verified", verifiedBy: session.name || "Staff", verifiedByUserId: session.id || null, verifiedAt: now, verifiedAmount: amountPaid, requiresReview: credit > 0, recordedBy: session.name || "Staff", recordedByUserId: session.id || null };
    setBusy(true);
    try {
      const result = await mutate((prev) => {
        const currentStock = stockAt(movementsFrom(prev, locations), depotId);
        if (qty > currentStock || qty > computeFinishedGoods(prev).availableForSale) throw new Error(`Only ${Math.max(0, Math.min(currentStock, computeFinishedGoods(prev).availableForSale))} finished bags are available for this sale.`);
        return { ...prev, sales: [sale, ...(prev.sales || [])] };
      }, "Recorded Depot Customer Sale", `${customer}: ${paid} paid bags and ${credit} credit bags at ${nameOf(locations, depotId)}`);
      if (result === false) return;
      setPaidBags(""); setCreditBags(""); setParty(""); setNotes("");
      showToast(credit ? "Sale recorded with an open credit balance." : "Depot sale recorded.");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "The depot sale could not be recorded.", "warn");
    } finally { setBusy(false); }
  };

  const recordPayback = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const sale = openCredits.find((row: any) => row.id === selectedCreditSaleId);
    const amount = Number(paybackAmount);
    const due = sale ? Number(sale.amountDue ?? Math.max(0, Number(sale.totalAmount || 0) - Number(sale.amountPaid || 0))) : 0;
    if (!sale || !Number.isFinite(amount) || amount <= 0 || amount > due) return showToast("Choose an open credit sale and enter a valid payment up to the balance due.", "warn");
    const now = new Date().toISOString();
    const payment = { id: uid(), saleId: sale.id, depotId, date: todayISO(), timestamp: now, broughtByName: sale.customerName || sale.customer || "Customer", amount, method: paybackMethod, verificationStatus: "verified", verifiedBy: session.name || "Staff", verifiedByUserId: session.id || null, verifiedAt: now, verifiedAmount: amount, recordedBy: session.name || "Staff", recordedByUserId: session.id || null };
    setBusy(true);
    try {
      const result = await mutate((prev) => ({
        ...prev,
        sales: (prev.sales || []).map((row: any) => row.id !== sale.id ? row : { ...row, amountPaid: Number(row.amountPaid || 0) + amount, amountDue: Math.max(0, Number(row.amountDue ?? row.totalAmount - Number(row.amountPaid || 0)) - amount) }),
        creditPaybacks: [payment, ...(prev.creditPaybacks || [])],
      }), "Recorded Depot Credit Payback", `${payment.broughtByName} paid ${fmt(amount, 2)} at ${nameOf(locations, depotId)}`);
      if (result === false) return;
      setSelectedCreditSaleId(""); setPaybackAmount("");
      showToast("Credit payback recorded and linked to the customer sale.");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "The credit payment could not be recorded.", "warn");
    } finally { setBusy(false); }
  };

  const visibleMovements = movements.filter((row) => row.depotId === depotId);
  return (
    <div className="space-y-5">
      <header className="rounded-2xl border border-cyan-200 bg-white p-5 dark:border-cyan-900 dark:bg-slate-900">
        <div className="flex items-start gap-3"><span className="rounded-xl bg-cyan-50 p-3 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200"><PackageOpen size={20} /></span><div><h1 className="text-xl font-bold">Water Factory Finished Goods Depot</h1><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Receive finished sachet bags from the factory or suppliers, sell for cash or credit, and collect outstanding customer balances.</p></div></div>
        {isOwner && <form onSubmit={addDepot} className="mt-4 flex flex-wrap gap-2"><input value={newDepot} onChange={(event) => setNewDepot(event.target.value)} maxLength={100} placeholder="Add a depot location" className="inp min-w-56 flex-1" /><button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-cyan-800 px-4 py-2 text-sm font-semibold text-white"><Plus size={16} />Add depot</button></form>}
      </header>

      <section className="grid gap-3 sm:grid-cols-[minmax(220px,1fr)_repeat(2,minmax(0,1fr))]">
        <label className="rounded-xl border bg-white p-4 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900">Selected depot<select value={depotId} onChange={(event) => setDepotId(event.target.value)} className="inp mt-2">{locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select></label>
        <div className="rounded-xl border bg-white p-4 dark:border-slate-700 dark:bg-slate-900"><p className="text-xs text-slate-500">Finished bags at this depot</p><p className="mt-1 font-mono text-xl font-bold">{fmt(Math.max(0, selectedStock), 0)} bags</p></div>
        <div className="rounded-xl border bg-white p-4 dark:border-slate-700 dark:bg-slate-900"><p className="text-xs text-slate-500">Factory stock available</p><p className="mt-1 font-mono text-xl font-bold">{fmt(totalStock, 0)} bags</p></div>
      </section>

      {canRecord && <section className="grid gap-5 xl:grid-cols-2">
        <form onSubmit={(event) => void receiveStock(event)} className="space-y-3 rounded-2xl border bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <h2 className="font-bold">Receive finished bags</h2>
          <label className="block text-xs font-semibold">Received from<select value={receiptSource} onChange={(event) => setReceiptSource(event.target.value as "factory" | "supplier")} className="inp mt-1"><option value="factory">Main Factory transfer</option><option value="supplier">External supplier</option></select></label>
          {receiptSource === "supplier" && <label className="block text-xs font-semibold">Supplier name<input required value={party} onChange={(event) => setParty(event.target.value)} className="inp mt-1" placeholder="Supplier" /></label>}
          <label className="block text-xs font-semibold">Quantity of finished sachet bags<input type="number" min="1" step="1" required value={quantity} onChange={(event) => setQuantity(event.target.value)} className="inp mt-1" /></label>
          <label className="block text-xs font-semibold">Reference / notes<input value={notes} onChange={(event) => setNotes(event.target.value)} className="inp mt-1" placeholder="Delivery note, vehicle, or batch" /></label>
          <button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-cyan-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><ArrowDownToLine size={16} />Record finished goods receipt</button>
        </form>

        <form onSubmit={(event) => void recordSale(event)} className="space-y-3 rounded-2xl border bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <h2 className="font-bold">Sell or supply to customer</h2>
          <label className="block text-xs font-semibold">Customer / recipient<input required value={party} onChange={(event) => setParty(event.target.value)} className="inp mt-1" placeholder="Customer name" /></label>
          <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold">Paid bags<input type="number" min="0" step="1" value={paidBags} onChange={(event) => setPaidBags(event.target.value)} className="inp mt-1" /></label><label className="text-xs font-semibold">Credit bags<input type="number" min="0" step="1" value={creditBags} onChange={(event) => setCreditBags(event.target.value)} className="inp mt-1" /></label></div>
          <label className="block text-xs font-semibold">Payment method for paid bags<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)} className="inp mt-1"><option value="cash">Cash</option><option value="momo">Mobile Money</option><option value="bank">Bank Deposit</option></select></label>
          <p className="text-xs text-slate-500">Price per bag: {fmt(pricePerBag, 2)} · Sale total: {fmt((Number(paidBags || 0) + Number(creditBags || 0)) * pricePerBag, 2)} · Amount due later: {fmt(Number(creditBags || 0) * pricePerBag, 2)}</p>
          <button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-cyan-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><ArrowUpFromLine size={16} />Record customer sale</button>
        </form>
      </section>}

      {canRecord && openCredits.length > 0 && <form onSubmit={(event) => void recordPayback(event)} className="grid gap-3 rounded-2xl border bg-white p-5 sm:grid-cols-[1.4fr_1fr_1fr_auto] sm:items-end dark:border-slate-700 dark:bg-slate-900">
        <div><h2 className="mb-3 font-bold">Account for customer credit</h2><label className="block text-xs font-semibold">Open customer balance<select required value={selectedCreditSaleId} onChange={(event) => setSelectedCreditSaleId(event.target.value)} className="inp mt-1"><option value="">Select a customer sale</option>{openCredits.map((sale: any) => <option key={sale.id} value={sale.id}>{sale.customerName || sale.customer} · due {fmt(Number(sale.amountDue ?? sale.totalAmount - Number(sale.amountPaid || 0)), 2)}</option>)}</select></label></div>
        <label className="text-xs font-semibold">Payment amount<input type="number" min="0.01" step="0.01" required max={selectedCredit ? Number(selectedCredit.amountDue ?? selectedCredit.totalAmount - Number(selectedCredit.amountPaid || 0)) : undefined} value={paybackAmount} onChange={(event) => setPaybackAmount(event.target.value)} className="inp mt-1" /></label>
        <label className="text-xs font-semibold">Payment method<select value={paybackMethod} onChange={(event) => setPaybackMethod(event.target.value)} className="inp mt-1"><option value="cash">Cash</option><option value="momo">Mobile Money</option><option value="bank">Bank Deposit</option></select></label>
        <button disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><RotateCcw size={16} />Record payback</button>
      </form>}

      <section className="overflow-hidden rounded-2xl border bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="border-b p-4 dark:border-slate-700"><h2 className="font-bold">{nameOf(locations, depotId)} · finished goods register</h2></div>
        <div className="max-h-[540px] overflow-auto"><table className="w-full min-w-[720px] text-left text-xs"><thead className="sticky top-0 bg-slate-50 text-slate-500 dark:bg-slate-800"><tr><th className="p-3">Date</th><th className="p-3">Movement</th><th className="p-3 text-right">Bags</th><th className="p-3">From / to</th><th className="p-3">Details</th></tr></thead><tbody>{visibleMovements.slice(0, 250).map((row) => <tr key={row.id} className="border-t dark:border-slate-700"><td className="p-3">{row.date}</td><td className={`p-3 font-semibold ${row.direction === "in" ? "text-emerald-700" : "text-amber-700"}`}>{row.direction === "in" ? "Incoming" : "Outgoing"}</td><td className="p-3 text-right font-mono">{fmt(row.quantity, 0)}</td><td className="p-3">{row.party}</td><td className="p-3">{row.detail || "—"}</td></tr>)}{visibleMovements.length === 0 && <tr><td colSpan={5} className="p-5 text-center text-slate-500">No finished goods movements recorded for this depot.</td></tr>}</tbody></table></div>
      </section>
    </div>
  );
}
