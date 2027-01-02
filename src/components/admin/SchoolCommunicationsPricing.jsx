import React, { useCallback, useEffect, useState } from "react";

const EMPTY_SMS = { name: "", sms_credits: "", price: "", active: true };
const EMPTY_DATA = {
  name: "",
  provider_network: "YELLO",
  capacity: "",
  data_mb: "",
  price: "",
  active: true,
};

function priceToPesewas(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
    throw new Error("Enter a price greater than GH₵0 and no more than GH₵100,000,000.");
  }
  return Math.round(amount * 100);
}

function toSmsDraft(row) {
  return { ...row, sms_credits: String(row.sms_credits), price: (row.price_pesewas / 100).toFixed(2) };
}

function toDataDraft(row) {
  return { ...row, data_mb: String(row.data_mb), price: (row.price_pesewas / 100).toFixed(2) };
}

export function SchoolCommunicationsPricing({ supabase, showToast }) {
  const [smsPackages, setSmsPackages] = useState([]);
  const [dataPackages, setDataPackages] = useState([]);
  const [smsDraft, setSmsDraft] = useState(EMPTY_SMS);
  const [dataDraft, setDataDraft] = useState(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");

  const notify = useCallback((message, tone) => {
    if (typeof showToast === "function") showToast(message, tone);
  }, [showToast]);

  const loadPricing = useCallback(async () => {
    setLoading(true);
    try {
      const [smsResult, dataResult] = await Promise.all([
        supabase.rpc("admin_list_school_sms_packages"),
        supabase.rpc("admin_list_school_data_packages"),
      ]);
      if (smsResult.error) throw smsResult.error;
      if (dataResult.error) throw dataResult.error;
      setSmsPackages((smsResult.data || []).map(toSmsDraft));
      setDataPackages((dataResult.data || []).map(toDataDraft));
    } catch (error) {
      notify(error.message || "Could not load communications prices.", "warn");
    } finally {
      setLoading(false);
    }
  }, [notify, supabase]);

  useEffect(() => { loadPricing(); }, [loadPricing]);

  const saveSmsPackage = async (event, row) => {
    event.preventDefault();
    const id = row.id || globalThis.crypto?.randomUUID?.();
    if (!id) return notify("Secure package IDs are unavailable in this browser.", "warn");
    setSavingId(row.id || "new-sms");
    try {
      const { error } = await supabase.rpc("admin_save_school_sms_package", {
        p_id: id,
        p_name: row.name.trim(),
        p_sms_credits: Number(row.sms_credits),
        p_price_pesewas: priceToPesewas(row.price),
        p_active: Boolean(row.active),
      });
      if (error) throw error;
      notify("SMS credit package price saved.");
      setSmsDraft(EMPTY_SMS);
      await loadPricing();
    } catch (error) {
      notify(error.message || "Could not save the SMS credit package.", "warn");
    } finally {
      setSavingId("");
    }
  };

  const saveDataPackage = async (event, row) => {
    event.preventDefault();
    const id = row.id || globalThis.crypto?.randomUUID?.();
    if (!id) return notify("Secure package IDs are unavailable in this browser.", "warn");
    setSavingId(row.id || "new-data");
    try {
      const { error } = await supabase.rpc("admin_save_school_data_package", {
        p_id: id,
        p_name: row.name.trim(),
        p_provider_network: row.provider_network,
        p_capacity: String(row.capacity).trim(),
        p_data_mb: Number(row.data_mb),
        p_price_pesewas: priceToPesewas(row.price),
        p_active: Boolean(row.active),
      });
      if (error) throw error;
      notify("Data bundle price saved.");
      setDataDraft(EMPTY_DATA);
      await loadPricing();
    } catch (error) {
      notify(error.message || "Could not save the data bundle.", "warn");
    } finally {
      setSavingId("");
    }
  };

  const updateSms = (id, patch) => setSmsPackages((rows) =>
    rows.map((row) => row.id === id ? { ...row, ...patch } : row),
  );
  const updateData = (id, patch) => setDataPackages((rows) =>
    rows.map((row) => row.id === id ? { ...row, ...patch } : row),
  );

  const smsRow = (row, isNew = false) => (
    <form key={row.id || "new-sms"} onSubmit={(event) => saveSmsPackage(event, row)} className="grid gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700 sm:grid-cols-[1.3fr_0.8fr_0.8fr_auto_auto]">
      <label className="text-[11px] font-semibold">Package name<input required minLength={2} maxLength={80} value={row.name} onChange={(event) => isNew ? setSmsDraft({ ...row, name: event.target.value }) : updateSms(row.id, { name: event.target.value })} className="inp mt-1 w-full" /></label>
      <label className="text-[11px] font-semibold">SMS credits<input required type="number" min="1" max="10000000" step="1" value={row.sms_credits} onChange={(event) => isNew ? setSmsDraft({ ...row, sms_credits: event.target.value }) : updateSms(row.id, { sms_credits: event.target.value })} className="inp mt-1 w-full" /></label>
      <label className="text-[11px] font-semibold">Your price · GHS<input required type="number" min="0.01" step="0.01" value={row.price} onChange={(event) => isNew ? setSmsDraft({ ...row, price: event.target.value }) : updateSms(row.id, { price: event.target.value })} className="inp mt-1 w-full" /></label>
      <label className="flex items-center gap-2 self-end pb-2 text-[11px] font-semibold"><input type="checkbox" checked={row.active} onChange={(event) => isNew ? setSmsDraft({ ...row, active: event.target.checked }) : updateSms(row.id, { active: event.target.checked })} /> Active</label>
      <button type="submit" disabled={savingId === (row.id || "new-sms")} className="self-end rounded-lg bg-[#0B3B45] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{savingId === (row.id || "new-sms") ? "Saving…" : isNew ? "Add package" : "Save"}</button>
    </form>
  );

  const dataRow = (row, isNew = false) => (
    <form key={row.id || "new-data"} onSubmit={(event) => saveDataPackage(event, row)} className="grid gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700 sm:grid-cols-[1.2fr_0.85fr_0.7fr_0.7fr_0.8fr_auto_auto]">
      <label className="text-[11px] font-semibold">Bundle name<input required minLength={2} maxLength={80} value={row.name} onChange={(event) => isNew ? setDataDraft({ ...row, name: event.target.value }) : updateData(row.id, { name: event.target.value })} className="inp mt-1 w-full" /></label>
      <label className="text-[11px] font-semibold">Network<select value={row.provider_network} onChange={(event) => isNew ? setDataDraft({ ...row, provider_network: event.target.value }) : updateData(row.id, { provider_network: event.target.value })} className="inp mt-1 w-full"><option value="YELLO">MTN</option><option value="TELECEL">Telecel</option><option value="AT_PREMIUM">AT</option></select></label>
      <label className="text-[11px] font-semibold">Data GB<input required value={row.capacity} onChange={(event) => isNew ? setDataDraft({ ...row, capacity: event.target.value }) : updateData(row.id, { capacity: event.target.value })} className="inp mt-1 w-full" placeholder="e.g. 5" /></label>
      <label className="text-[11px] font-semibold">Data MB<input required type="number" min="1" max="1000000" step="1" value={row.data_mb} onChange={(event) => isNew ? setDataDraft({ ...row, data_mb: event.target.value }) : updateData(row.id, { data_mb: event.target.value })} className="inp mt-1 w-full" /></label>
      <label className="text-[11px] font-semibold">Your price · GHS<input required type="number" min="0.01" step="0.01" value={row.price} onChange={(event) => isNew ? setDataDraft({ ...row, price: event.target.value }) : updateData(row.id, { price: event.target.value })} className="inp mt-1 w-full" /></label>
      <label className="flex items-center gap-2 self-end pb-2 text-[11px] font-semibold"><input type="checkbox" checked={row.active} onChange={(event) => isNew ? setDataDraft({ ...row, active: event.target.checked }) : updateData(row.id, { active: event.target.checked })} /> Active</label>
      <button type="submit" disabled={savingId === (row.id || "new-data")} className="self-end rounded-lg bg-[#0B3B45] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{savingId === (row.id || "new-data") ? "Saving…" : isNew ? "Add bundle" : "Save"}</button>
    </form>
  );

  return (
    <section className="space-y-5 rounded-2xl border border-violet-200 bg-violet-50/50 p-5 shadow-sm dark:border-violet-900 dark:bg-violet-950/20">
      <div>
        <h3 className="text-sm font-bold text-[#0B3B45] dark:text-violet-200">School SMS and data bundle prices</h3>
        <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">Set the prices organizations see. SMS credits are consumed per SMS segment and per WhatsApp recipient. Data bundles are shown only when Datamart has a matching provider offer.</p>
      </div>
      {loading ? <p className="text-sm opacity-70">Loading communication prices…</p> : (
        <div className="space-y-3">
          <h4 className="font-semibold">SMS credit packages</h4>
          {smsPackages.map((row) => smsRow(row))}
          {smsRow(smsDraft, true)}
          <h4 className="pt-3 font-semibold">Mobile data bundles</h4>
          {dataPackages.map((row) => dataRow(row))}
          {dataRow(dataDraft, true)}
        </div>
      )}
    </section>
  );
}
