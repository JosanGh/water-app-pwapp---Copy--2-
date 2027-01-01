import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, ExternalLink, LoaderCircle, Smartphone } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";

export default function PaystackMomoTender({ active, organizationId, productId, amountGhs, description, onVerified }) {
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinConfigured, setPinConfigured] = useState(false);
  const [reference, setReference] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const verifiedOnceRef = useRef(false);
  const pollAttemptsRef = useRef(0);

  const run = useCallback(async (action, extra = {}) => {
    setBusy(true); setFailed(false); setNotice("");
    try {
      const { data, error } = await supabase.functions.invoke("paystack-subaccounts", {
        body: { action, organizationId, productId, ...extra },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    } catch (error) {
      setFailed(true); setNotice(error instanceof Error ? error.message : "Paystack request failed.");
      return null;
    } finally { setBusy(false); }
  }, [organizationId, productId]);

  useEffect(() => {
    let mounted = true;
    if (!active) return () => { mounted = false; };
    run("payment_pin_status").then((result) => {
      if (mounted && result) setPinConfigured(Boolean(result.configured));
    });
    return () => { mounted = false; };
  }, [active, organizationId, productId, run]);

  const savePin = async () => {
    if (!/^\d{4,8}$/.test(pin) || pin !== confirmPin) {
      setFailed(true); setNotice("Set matching transaction PINs with 4 to 8 digits."); return;
    }
    const result = await run("set_payment_pin", { pin, currentPin: pinConfigured ? pin : "" });
    if (result?.saved) {
      setPinConfigured(true); setConfirmPin("");
      setNotice("Your transaction PIN is saved. Continue to create the MoMo checkout.");
    }
  };

  const start = async () => {
    if (!pinConfigured) { setFailed(true); setNotice("Set your transaction PIN before starting checkout."); return; }
    if (!email.includes("@") || !/^\d{4,8}$/.test(pin) || Number(amountGhs) < 1) {
      setFailed(true); setNotice("Enter the payer email and your transaction PIN. The total must be at least GH₵1."); return;
    }
    const result = await run("initialize_split_payment", { amountGhs: Number(amountGhs), customerEmail: email.trim(), description, pin, paymentChannel: "mobile_money" });
    if (result?.authorization_url && result?.reference) {
      verifiedOnceRef.current = false;
      pollAttemptsRef.current = 0;
      setReference(String(result.reference)); setUrl(String(result.authorization_url)); setPin("");
      setNotice("Paystack MoMo checkout is ready. Complete the prompt on the payer’s phone, then verify here.");
    }
  };

  const verify = useCallback(async () => {
    if (!reference || verifiedOnceRef.current) return;
    setBusy(true); setFailed(false);
    try {
      const { data, error } = await supabase.functions.invoke("paystack-subaccounts", {
        body: { action: "verify_split_payment", organizationId, productId, reference },
      });
      if (error) {
        const status = error.context?.status;
        if (status === 402) { setNotice("Waiting for the payer to approve the MoMo prompt…"); return; }
        throw error;
      }
      if (data?.error) { setNotice("Waiting for the payer to approve the MoMo prompt…"); return; }
      if (data?.status === "success" && data.reference) {
        verifiedOnceRef.current = true;
        setNotice("Paystack confirmed the MoMo payment. Recording the sale…");
        onVerified?.(String(data.reference));
      }
    } catch (error) {
      setFailed(true); setNotice(error instanceof Error ? error.message : "Could not verify the payment.");
    } finally { setBusy(false); }
  }, [organizationId, productId, reference, onVerified]);

  useEffect(() => {
    if (!reference || busy || verifiedOnceRef.current) return undefined;
    const timer = window.setInterval(() => {
      if (pollAttemptsRef.current >= 36) {
        window.clearInterval(timer);
        setNotice("Payment is still unconfirmed. Complete the MoMo prompt, then use Check now.");
        return;
      }
      pollAttemptsRef.current += 1;
      void verify();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [reference, busy, verify]);

  if (!active) return null;

  return <div className="mt-3 space-y-3 rounded-xl border border-cyan-200 bg-cyan-50/70 p-3 dark:border-cyan-900 dark:bg-cyan-950/20">
    <div className="flex items-center gap-2 text-sm font-bold text-cyan-950 dark:text-cyan-100"><Smartphone size={16}/> Pay with Ghana MoMo through Paystack</div>
    <p className="text-xs text-slate-600 dark:text-slate-300">Amount: GH₵{Number(amountGhs || 0).toFixed(2)}. Choose MTN, Telecel or AirtelTigo in Paystack and approve the prompt on the payer’s phone.</p>
    {!pinConfigured && <div className="grid gap-2 sm:grid-cols-3"><input type="password" inputMode="numeric" minLength={4} maxLength={8} aria-label="Set transaction PIN" value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))} placeholder="Create 4 to 8 digit PIN" className="inp"/><input type="password" inputMode="numeric" minLength={4} maxLength={8} aria-label="Confirm transaction PIN" value={confirmPin} onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, ""))} placeholder="Confirm PIN" className="inp"/><button type="button" disabled={busy} onClick={savePin} className="rounded-lg border border-cyan-800 px-3 py-2 text-sm font-semibold">Save transaction PIN</button></div>}
    {!reference && pinConfigured && <div className="grid gap-2 sm:grid-cols-3"><input type="email" required aria-label="Payer email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Payer email" className="inp"/><input type="password" inputMode="numeric" minLength={4} maxLength={8} required aria-label="Initiator PIN" value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))} placeholder="Your transaction PIN" className="inp"/><button type="button" disabled={busy} onClick={start} className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? <LoaderCircle size={16} className="animate-spin"/> : <Smartphone size={16}/>} Start MoMo checkout</button></div>}
    {reference && <div className="flex flex-wrap items-center gap-2"><a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-cyan-800 px-3 py-2 text-sm font-semibold text-cyan-900 dark:text-cyan-100">Open Paystack checkout <ExternalLink size={15}/></a><button type="button" disabled={busy} onClick={verify} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? <LoaderCircle size={16} className="animate-spin"/> : <CheckCircle2 size={16}/>} Check now</button><span className="font-mono text-[11px] text-slate-500">{reference}</span></div>}
    {notice && <p role="status" className={`text-xs ${failed ? "text-red-700 dark:text-red-300" : "text-emerald-800 dark:text-emerald-300"}`}>{notice}</p>}
  </div>;
}
