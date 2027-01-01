import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CreditCard, LockKeyhole, ShieldCheck, Wallet } from "lucide-react";
import PaystackSubaccountSetup from "./PaystackSubaccountSetup";
import { supabase } from "../../lib/supabaseClient";

const PLANS = [
  ["monthly", "Monthly", "monthly_price"],
  ["yearly", "Yearly", "yearly_price"],
  ["one-time", "Lifetime", "one_time_price"],
];

export default function WorkspacePaymentsPage({ organizationId, organizationName, productId, userRole, children }) {
  const [access, setAccess] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState("monthly");
  const [subaccount, setSubaccount] = useState(null);
  const [pinConfigured, setPinConfigured] = useState(false);
  const [pin, setPin] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [amount, setAmount] = useState("");
  const [email, setEmail] = useState("");
  const [description, setDescription] = useState("Workspace payment");
  const [checkoutUrl, setCheckoutUrl] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const canPurchase = userRole === "owner";

  const invoke = useCallback(async (action, extra = {}) => {
    if (!supabase) throw new Error("Supabase is not configured.");
    const { data, error: invokeError } = await supabase.functions.invoke("paystack-subaccounts", {
      body: { action, organizationId, productId, ...extra },
    });
    if (invokeError) throw invokeError;
    if (data?.error) throw new Error(data.error);
    return data;
  }, [organizationId, productId]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error: rpcError } = await supabase.rpc("get_workspace_payments_addon_access", {
        p_organization_id: organizationId, p_product_id: productId,
      });
      if (rpcError) throw rpcError;
      const row = Array.isArray(data) ? data[0] : data;
      setAccess(row || { has_access: false });
      if (row?.has_access) {
        const [account, pinState] = await Promise.all([
          invoke("subaccount_status"),
          invoke("payment_pin_status"),
        ]);
        setSubaccount(account?.subaccount || null);
        setPinConfigured(Boolean(pinState?.configured));
      }
    } catch (loadError) {
      setError(true);
      setMessage(loadError instanceof Error ? loadError.message : "Could not load Payments access.");
    } finally { setLoading(false); }
  }, [invoke, organizationId, productId]);

  useEffect(() => { refresh(); }, [refresh]);

  const checkoutAddon = async () => {
    setBusy(true); setError(false); setMessage("");
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!session?.access_token) throw new Error("Sign in again before purchasing Payments access.");
      const { data, error: functionError } = await supabase.functions.invoke("subscription-payment", {
        body: { action: "initialize-workspace-payments", organizationId, productId, planType: plan },
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (functionError) throw functionError;
      if (!data?.authorizationUrl) throw new Error(data?.error || "Paystack did not provide a checkout link.");
      window.location.assign(data.authorizationUrl);
    } catch (checkoutError) {
      setError(true); setMessage(checkoutError instanceof Error ? checkoutError.message : "Could not start checkout.");
    } finally { setBusy(false); }
  };

  const savePin = async (event) => {
    event.preventDefault(); setBusy(true); setError(false); setMessage("");
    try {
      if (pin.length < 4 || pin !== confirmPin) throw new Error("Enter matching 4 to 8 digit PINs.");
      await invoke("set_payment_pin", { pin, currentPin });
      setPinConfigured(true); setPin(""); setConfirmPin(""); setCurrentPin("");
      setMessage("Transaction PIN saved securely.");
    } catch (saveError) {
      setError(true); setMessage(saveError instanceof Error ? saveError.message : "Could not save PIN.");
    } finally { setBusy(false); }
  };

  const createCheckout = async (event) => {
    event.preventDefault(); setBusy(true); setError(false); setMessage("");
    try {
      const result = await invoke("initialize_split_payment", {
        amountGhs: Number(amount), customerEmail: email, description, pin,
      });
      if (!result?.authorization_url) throw new Error("Paystack did not return a checkout link.");
      setCheckoutUrl(result.authorization_url);
      setMessage(`Paystack checkout opened. Reference: ${result.reference}`);
      setPin("");
    } catch (checkoutError) {
      setError(true); setMessage(checkoutError instanceof Error ? checkoutError.message : "Could not create checkout.");
    } finally { setBusy(false); }
  };

  const callEdge = (body) => invoke(String(body.action || ""), Object.fromEntries(Object.entries(body).filter(([key]) => key !== "action")));

  if (loading) return <div className="rounded-2xl border p-6 text-sm">Loading Payments access…</div>;
  if (!access?.has_access) return <section className="mx-auto max-w-3xl rounded-3xl border border-cyan-200 bg-gradient-to-br from-white to-cyan-50 p-7 shadow-sm dark:border-cyan-900 dark:from-slate-900 dark:to-slate-950">
    <div className="flex items-center gap-3"><span className="rounded-2xl bg-cyan-100 p-3 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200"><LockKeyhole/></span><div><p className="text-xs font-bold uppercase tracking-wide text-cyan-800 dark:text-cyan-200">Separate feature access</p><h2 className="text-2xl font-black">Payments & Collections</h2></div></div>
    <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">Connect a verified Paystack settlement account, create payment links and record collections for {organizationName}. Access is purchased separately for this workspace.</p>
    {message && <p role="status" className={`mt-4 rounded-xl p-3 text-sm ${error ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"}`}>{message}</p>}
    {!canPurchase ? <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Ask the workspace owner to purchase Payments access.</p> : <div className="mt-6 flex flex-wrap items-end gap-3"><label className="text-xs font-semibold">Access plan<select className="inp mt-1 block min-w-44" value={plan} onChange={(e) => setPlan(e.target.value)}>{PLANS.map(([id, label, key]) => <option key={id} value={id}>{label} · GH₵{Number(access?.[key] || 0).toFixed(2)}</option>)}</select></label><button type="button" disabled={busy || Number(access?.[PLANS.find(([id]) => id === plan)?.[2]] || 0) <= 0} onClick={checkoutAddon} className="inline-flex items-center gap-2 rounded-xl bg-[#0B3B45] px-5 py-3 text-sm font-bold text-white disabled:opacity-50"><CreditCard size={17}/>{busy ? "Opening Paystack…" : "Purchase Payments access"}</button></div>}
    {PLANS.every(([, , key]) => Number(access?.[key] || 0) <= 0) && <p className="mt-3 text-xs text-slate-500">Payments access is not currently priced for this workspace. The platform administrator can set its price in Subscription Portal.</p>}
  </section>;

  return <div className="space-y-5">
    {children || <>
      <PaystackSubaccountSetup organizationId={organizationId} productId={productId} businessNameDefault={organizationName} userRole={userRole} existingSubaccount={subaccount} invokeEdge={callEdge} onConnected={() => invoke("subaccount_status").then((result) => setSubaccount(result?.subaccount || null)).catch(() => undefined)}/>
      <section className="rounded-2xl border bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2"><ShieldCheck size={19}/><h3 className="font-bold">Transaction authorization</h3></div>
        <p className="mt-1 text-sm text-slate-500">Each payment link requires the initiating staff member’s PIN. PINs are isolated by workspace and product.</p>
        <form onSubmit={savePin} className="mt-4 grid gap-3 sm:grid-cols-3">{pinConfigured && <input aria-label="Current PIN" type="password" inputMode="numeric" maxLength={8} value={currentPin} onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ""))} placeholder="Current PIN" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/>}<input aria-label="New PIN" required type="password" inputMode="numeric" minLength={4} maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="4 to 8 digit PIN" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/><input aria-label="Confirm PIN" required type="password" inputMode="numeric" minLength={4} maxLength={8} value={confirmPin} onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ""))} placeholder="Confirm PIN" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/><button disabled={busy} className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-50">{pinConfigured ? "Update PIN" : "Set transaction PIN"}</button></form>
      </section>
      <section className="rounded-2xl border bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"><div className="flex items-center gap-2"><Wallet size={19}/><h3 className="font-bold">Create a Paystack collection link</h3></div><p className="mt-1 text-sm text-slate-500">Settlements go directly to this workspace’s verified subaccount.</p>
        {!subaccount && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Connect a verified settlement account above first.</p>}
        <form onSubmit={createCheckout} className="mt-4 grid gap-3 sm:grid-cols-2"><input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Payer email" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/><input required type="number" min="1" max="100000" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount in GHS" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/><input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Payment description" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/><input required type="password" inputMode="numeric" minLength={4} maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="Initiator PIN" className="rounded-lg border px-3 py-2 dark:bg-slate-950"/><button disabled={busy || !subaccount || !pinConfigured} className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-700 px-4 py-3 font-bold text-white disabled:opacity-50"><CheckCircle2 size={17}/>{busy ? "Creating link…" : "Create Paystack link"}</button></form>
        {checkoutUrl && <a href={checkoutUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">Open Paystack checkout</a>}
        {message && <p role="status" className={`mt-3 rounded-xl p-3 text-sm ${error ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"}`}>{message}</p>}
      </section>
    </>}
  </div>;
}
