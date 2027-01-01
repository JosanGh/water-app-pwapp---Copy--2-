import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Landmark, Loader2, LockKeyhole, Wallet } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import PaystackSubaccountSetup from "./PaystackSubaccountSetup";

type Bank = { code: string; name: string };
type WalletStatus = {
  balancePesewas?: number;
  recipient?: { bank_name?: string; account_name?: string; account_number_masked?: string } | null;
  pinConfigured?: boolean;
  subaccount?: {
    subaccount_code: string;
    business_name: string;
    account_number_masked: string;
    verified_account_name: string;
    settlement_bank_name?: string | null;
  } | null;
  transactions?: Array<{ reference: string; kind: string; amount_pesewas: number; status: string; memo?: string | null; created_at: string }>;
};

export default function SchoolPaymentsView({ organizationId, organizationName, userRole }: {
  organizationId: string;
  organizationName: string;
  userRole: string;
}) {
  const [status, setStatus] = useState<WalletStatus>({});
  const [banks, setBanks] = useState<Bank[]>([]);
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [verifiedName, setVerifiedName] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [recipientPin, setRecipientPin] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [amount, setAmount] = useState("");
  const [depositEmail, setDepositEmail] = useState("");
  const [depositAmount, setDepositAmount] = useState("");
  const [depositUrl, setDepositUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const canManage = userRole === "owner" || userRole === "manager";

  const invoke = useCallback(async (action: string, extra: Record<string, unknown> = {}) => {
    if (!supabase) throw new Error("Supabase is not configured in this workspace.");
    const { data, error } = await supabase.functions.invoke("paystack-subaccounts", {
      body: { action, organizationId, productId: "school", ...extra },
    });
    if (error) throw error;
    if (data?.error) throw new Error(String(data.error));
    return data as Record<string, unknown>;
  }, [organizationId]);

  const refresh = useCallback(async () => {
    const result = await invoke("wallet_status");
    setStatus(result as WalletStatus);
  }, [invoke]);

  useEffect(() => {
    Promise.all([refresh(), invoke("subaccount_status")]).then(([, result]) => setStatus((current) => ({ ...current, subaccount: result.subaccount as WalletStatus["subaccount"] }))).catch((error) => setNotice({ error: true, text: error.message || "Payments are not available yet. Apply the School payments migration first." }));
  }, [invoke, refresh]);

  const run = async (action: string, extra: Record<string, unknown> = {}, success = "Saved.") => {
    setBusy(true); setNotice(null);
    try { await invoke(action, extra); await refresh(); setNotice({ error: false, text: success }); }
    catch (error) { setNotice({ error: true, text: error instanceof Error ? error.message : "Request failed." }); }
    finally { setBusy(false); }
  };

  const loadBanks = async () => {
    setBusy(true); setNotice(null);
    try { const result = await invoke("list_banks"); const list = Array.isArray(result.data) ? result.data as Bank[] : []; setBanks(list); if (list[0]) setBankCode(list[0].code); }
    catch (error) { setNotice({ error: true, text: error instanceof Error ? error.message : "Could not load banks." }); }
    finally { setBusy(false); }
  };

  const verifyRecipient = async () => {
    setBusy(true); setNotice(null);
    try { const result = await invoke("resolve_account", { bankCode, accountNumber }); const data = result.data as { account_name?: string } | undefined; if (!data?.account_name) throw new Error("Paystack could not verify this account."); setVerifiedName(data.account_name); setNotice({ error: false, text: `Verified account holder: ${data.account_name}` }); }
    catch (error) { setNotice({ error: true, text: error instanceof Error ? error.message : "Recipient verification failed." }); }
    finally { setBusy(false); }
  };

  return <div className="school-payments space-y-5">
    <PaystackSubaccountSetup organizationId={organizationId} productId="school" businessNameDefault={organizationName} userRole={userRole} existingSubaccount={status.subaccount} invokeEdge={(body) => { const { action, ...extra } = body; return invoke(String(action), extra); }} onConnected={() => invoke("subaccount_status").then((result) => setStatus((current) => ({ ...current, subaccount: result.subaccount as WalletStatus["subaccount"] }))).catch(() => undefined)} />
    <header className="rounded-2xl bg-gradient-to-br from-[#0b3b45] to-[#147b77] p-6 text-white shadow-lg">
      <div className="flex items-center gap-3"><Wallet size={27}/><div><h2 className="text-xl font-extrabold">School Wallet</h2><p className="text-sm text-cyan-100">{organizationName} · isolated wallet ledger</p></div></div>
      <div className="mt-5 text-3xl font-black">GH₵{((status.balancePesewas ?? 0) / 100).toFixed(2)}</div><p className="text-xs text-cyan-100">Available balance</p>
    </header>
    {notice && <div role="status" className={`flex items-center gap-2 rounded-xl border p-3 text-sm ${notice.error ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{notice.error ? <AlertTriangle size={17}/> : <CheckCircle2 size={17}/>} {notice.text}</div>}
    {!canManage && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Only school owners and managers can configure payouts.</p>}
    {canManage && <div className="grid gap-5 lg:grid-cols-2">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h3 className="flex items-center gap-2 font-bold"><Landmark size={18}/> Verified withdrawal recipient</h3>
        {status.recipient && <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{status.recipient.account_name} · {status.recipient.bank_name} · {status.recipient.account_number_masked}</p>}
        <div className="mt-4 grid gap-3"><button type="button" onClick={loadBanks} disabled={busy} className="w-fit rounded-lg border px-3 py-2 text-sm font-semibold">Load Ghana banks</button><select aria-label="Bank" value={bankCode} onChange={(e) => { setBankCode(e.target.value); setVerifiedName(""); }} className="rounded-lg border px-3 py-2 dark:bg-slate-950">{banks.length === 0 && <option value="">Load banks first</option>}{banks.map((bank) => <option key={bank.code} value={bank.code}>{bank.name}</option>)}</select><input value={accountNumber} onChange={(e) => { setAccountNumber(e.target.value); setVerifiedName(""); }} placeholder="Bank account number" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/><button type="button" disabled={busy || !bankCode || !accountNumber} onClick={verifyRecipient} className="rounded-lg bg-cyan-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Verify bank account</button>{verifiedName && <div className="rounded-xl bg-cyan-50 p-3 text-sm">Paystack verified: <b>{verifiedName}</b><input type="password" inputMode="numeric" maxLength={8} value={recipientPin} onChange={(e) => setRecipientPin(e.target.value.replace(/\D/g, ""))} placeholder="Transaction PIN to save recipient" className="mt-2 block w-full rounded-lg border px-3 py-2 dark:bg-slate-950"/><button type="button" disabled={busy || recipientPin.length < 4 || !status.pinConfigured} onClick={() => run("save_wallet_recipient", { bankCode, accountNumber, verifiedAccountName: verifiedName, pin: recipientPin }, "Verified recipient saved.").then(() => setRecipientPin(""))} className="mt-2 rounded-lg bg-cyan-800 px-3 py-1.5 font-semibold text-white disabled:opacity-50">Save recipient</button></div>}</div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h3 className="flex items-center gap-2 font-bold"><LockKeyhole size={18}/> Transaction PIN</h3><p className="mt-1 text-sm text-slate-500">Your PIN is verified on the server and never stored in the browser.</p>
        <div className="mt-4 grid gap-3">{status.pinConfigured && <input inputMode="numeric" maxLength={8} type="password" value={currentPin} onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ""))} placeholder="Current PIN" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/>}<input inputMode="numeric" pattern="[0-9]{4,8}" maxLength={8} type="password" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="New 4–8 digit PIN" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/><input inputMode="numeric" pattern="[0-9]{4,8}" maxLength={8} type="password" value={confirmPin} onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ""))} placeholder="Confirm new PIN" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/><button type="button" disabled={busy || pin.length < 4 || pin !== confirmPin || (status.pinConfigured && currentPin.length < 4)} onClick={() => run("set_wallet_pin", { pin, currentPin }, "Transaction PIN saved.").then(() => { setPin(""); setCurrentPin(""); setConfirmPin(""); })} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{status.pinConfigured ? "Update PIN" : "Set PIN"}</button></div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2"><h3 className="font-bold">Withdraw to verified bank</h3><p className="mt-1 text-sm text-slate-500">Each payout requires this initiator’s PIN and an available school wallet balance.</p><div className="mt-4 flex flex-wrap gap-3"><input type="number" min="1" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount in GHS" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/><input type="password" inputMode="numeric" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="Transaction PIN" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/><button type="button" disabled={busy || !status.recipient || !status.pinConfigured || Number(amount) <= 0 || pin.length < 4} onClick={() => run("withdraw_wallet", { amountGhs: Number(amount), pin }, "Withdrawal request submitted to Paystack.").then(() => { setPin(""); setAmount(""); })} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2 font-bold text-white disabled:opacity-50">{busy && <Loader2 size={15} className="animate-spin"/>} Submit withdrawal</button></div></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2"><h3 className="font-bold">Collect into school wallet</h3><p className="mt-1 text-sm text-slate-500">This separate checkout credits the school wallet after Paystack confirms payment. The staff member creating the checkout verifies their transaction PIN.</p><div className="mt-4 flex flex-wrap gap-3"><input type="email" required value={depositEmail} onChange={(e) => setDepositEmail(e.target.value)} placeholder="Payer email" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/><input type="number" min="1" step="0.01" value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} placeholder="Amount in GHS" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/><input type="password" inputMode="numeric" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="Initiator PIN" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/><button type="button" disabled={busy || !depositEmail.includes("@") || Number(depositAmount) <= 0 || pin.length < 4} onClick={async () => { setBusy(true); setNotice(null); try { const result = await invoke("initialize_wallet_payment", { amountGhs: Number(depositAmount), customerEmail: depositEmail, pin }); setDepositUrl(String(result.authorization_url || "")); setNotice({ error: false, text: `Checkout created: ${String(result.reference || "")}` }); setPin(""); } catch (error) { setNotice({ error: true, text: error instanceof Error ? error.message : "Could not start checkout." }); } finally { setBusy(false); } }} className="rounded-lg bg-cyan-700 px-5 py-2 font-bold text-white disabled:opacity-50">Create wallet checkout</button></div>{depositUrl && <a href={depositUrl} target="_blank" rel="noreferrer" className="mt-3 inline-block break-all text-sm font-semibold text-cyan-800 underline">Open Paystack checkout</a>}</section>
    </div>}
    <p className="text-xs text-slate-500">Wallet deposits must be collected through the wallet payment action. Subaccount settlement sends money directly to the school bank and does not fund this wallet.</p>
    {canManage && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"><div className="mb-3 flex items-center justify-between"><h3 className="font-bold">Recent wallet activity</h3><button type="button" disabled={busy} onClick={() => refresh().catch((error) => setNotice({ error: true, text: error.message }))} className="rounded-lg border px-3 py-1.5 text-xs font-semibold">Refresh</button></div>{(status.transactions ?? []).length === 0 ? <p className="text-sm text-slate-500">No wallet transactions yet.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="pb-2">Date</th><th>Activity</th><th>Reference</th><th>Amount</th><th>Status</th></tr></thead><tbody>{status.transactions?.map((transaction) => <tr key={transaction.reference} className="border-t border-slate-100 dark:border-slate-800"><td className="py-2">{new Date(transaction.created_at).toLocaleString()}</td><td className="capitalize">{transaction.kind.replaceAll("_", " ")}</td><td className="font-mono text-xs">{transaction.reference}</td><td>GH₵{(Number(transaction.amount_pesewas) / 100).toFixed(2)}</td><td className="capitalize">{transaction.status}</td></tr>)}</tbody></table></div>}</section>}
  </div>;
}
