import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  Smartphone,
  Users,
  WalletCards,
} from "lucide-react";
import { supabase } from "../../../lib/supabaseClient";
import { smsSegments } from "../../../../supabase/functions/_shared/smsCredits";
import { zonedDateTimeToIso } from "../../../lib/zonedDateTime";
import type { SchoolRole, SchoolState } from "../types";

declare global {
  interface Window {
    FB?: {
      init: (options: { appId: string; xfbml: boolean; version: string }) => void;
      login: (callback: (response: { authResponse?: { code?: string } }) => void, options: Record<string, unknown>) => void;
    };
    fbAsyncInit?: () => void;
  }
}

type Channel = "sms" | "whatsapp";
type Audience = "parents" | "students" | "all";

interface PackageRow {
  id: string;
  name: string;
  sms_credits?: number;
  provider_network?: string;
  capacity?: string;
  data_mb?: number;
  price_pesewas: number;
}

interface Recipient {
  id: string;
  name: string;
  phone: string;
  audience: "parents" | "students";
  detail: string;
}

interface CommunicationsData {
  smsPackages: PackageRow[];
  dataPackages: PackageRow[];
  providerConfigured: boolean;
  smsProviderConfigured: boolean;
  whatsappConfigured: boolean;
  whatsappConnection?: { display_phone_number: string; verified_name: string; connected_at: string } | null;
  whatsappAppId?: string | null;
  whatsappConfigId?: string | null;
  whatsappGraphVersion?: string | null;
  providerError?: string | null;
  smsCredits: number;
  walletBalancePesewas: number;
  transactions: Array<{
    reference: string;
    amount_pesewas: number;
    status: string;
    memo: string | null;
    created_at: string;
  }>;
  jobs: Array<{
    reference: string;
    channel: Channel;
    recipient_count: number;
    segments_per_recipient: number;
    credits_charged: number;
    credits_refunded: number;
    status: string;
    created_at: string;
    message_body: string | null;
    message_type: string;
    template_name: string | null;
    scheduled_for: string | null;
    keep_after_90_days: boolean;
  }>;
  orders: Array<{
    reference: string;
    package_name: string;
    provider_network: string;
    capacity: string;
    phone_number: string;
    amount_pesewas: number;
    status: string;
    created_at: string;
  }>;
}

function normalizePhone(value: string): string {
  if (!/^[+\d\s().-]+$/.test(value.trim())) return "";
  const digits = value.replace(/[^\d]/g, "");
  const normalized = digits.length === 10 && digits.startsWith("0")
    ? `233${digits.slice(1)}`
    : digits;
  return /^\+?[1-9]\d{7,14}$/.test(normalized)
    ? `+${normalized.replace(/^\+/, "")}`
    : "";
}

function formatGhs(pesewas: number): string {
  return `GH₵${(Number(pesewas || 0) / 100).toFixed(2)}`;
}

export default function SchoolCommunicationsView({
  organizationId,
  organizationName,
  schoolState,
  userRole,
}: {
  organizationId: string;
  organizationName: string;
  schoolState: SchoolState;
  userRole: SchoolRole;
}) {
  const canManage = userRole === "owner" || userRole === "manager";
  const [data, setData] = useState<CommunicationsData>({
    smsPackages: [],
    dataPackages: [],
    providerConfigured: false,
    smsProviderConfigured: false,
    whatsappConfigured: false,
    providerError: null,
    smsCredits: 0,
    walletBalancePesewas: 0,
    transactions: [],
    jobs: [],
    orders: [],
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const [channel, setChannel] = useState<Channel>("sms");
  const [audience, setAudience] = useState<Audience>("parents");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"text" | "template">("text");
  const [templateName, setTemplateName] = useState("");
  const [templateLanguage, setTemplateLanguage] = useState("en");
  const [templateParameters, setTemplateParameters] = useState("");
  const [messageRequestReference, setMessageRequestReference] = useState("");
  const [smsPackageId, setSmsPackageId] = useState("");
  const [smsPurchaseAttempt, setSmsPurchaseAttempt] = useState<{ reference: string; packageId: string } | null>(null);
  const [dataPackageId, setDataPackageId] = useState("");
  const [bundlePhone, setBundlePhone] = useState(schoolState.settings.contactPhone || "");
  const [dataRequestReference, setDataRequestReference] = useState("");
  const [confirmAuthorizedRecipients, setConfirmAuthorizedRecipients] = useState(false);
  const [keepAfter90Days, setKeepAfter90Days] = useState(false);
  const [scheduledLocalTime, setScheduledLocalTime] = useState("");
  const [whatsappPin, setWhatsappPin] = useState("");
  const [facebookSdkReady, setFacebookSdkReady] = useState(false);
  const [signupCode, setSignupCode] = useState("");
  const [signupAssets, setSignupAssets] = useState<{ wabaId: string; phoneNumberId: string } | null>(null);
  const [connectingWhatsApp, setConnectingWhatsApp] = useState(false);
  const completedSignupCode = useRef("");

  const invoke = useCallback(async (action: string, extra: Record<string, unknown> = {}) => {
    if (!supabase) throw new Error("Supabase is not configured in this workspace.");
    const { data: result, error } = await supabase.functions.invoke("school-communications", {
      body: { action, organizationId, productId: "school", ...extra },
    });
    if (error) {
      let detail = error.message;
      if ("context" in error && error.context instanceof Response) {
        const payload = await error.context.clone().json().catch(() => null);
        if (typeof payload?.error === "string") detail = payload.error;
      }
      throw new Error(detail);
    }
    if (result?.error) throw new Error(String(result.error));
    return result as Record<string, unknown>;
  }, [organizationId]);

  const refresh = useCallback(async () => {
    const result = await invoke("catalog");
    setData(result as unknown as CommunicationsData);
  }, [invoke]);

  useEffect(() => {
    refresh().catch((error) => setNotice({
      error: true,
      text: error instanceof Error ? error.message : "Could not load communications.",
    })).finally(() => setLoading(false));
  }, [refresh]);

  useEffect(() => {
    if (!data.whatsappAppId || !data.whatsappGraphVersion || !data.whatsappConfigId) return;
    const initialize = () => {
      window.FB?.init({ appId: data.whatsappAppId || "", xfbml: true, version: data.whatsappGraphVersion || "" });
      setFacebookSdkReady(Boolean(window.FB));
    };
    if (window.FB) initialize();
    else {
      window.fbAsyncInit = initialize;
      if (!document.getElementById("facebook-jssdk")) {
        const script = document.createElement("script");
        script.id = "facebook-jssdk";
        script.src = "https://connect.facebook.net/en_US/sdk.js";
        script.async = true;
        script.defer = true;
        script.crossOrigin = "anonymous";
        document.head.appendChild(script);
      }
    }
    const handleMessage = (event: MessageEvent) => {
      if (!/(\.|^)facebook\.com$/i.test(new URL(event.origin).hostname)) return;
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (data?.type !== "WA_EMBEDDED_SIGNUP" || data.event !== "FINISH") return;
        const wabaId = String(data.data?.waba_id || data.data?.waba_ids?.[0] || "");
        const phoneNumberId = String(data.data?.phone_number_id || "");
        if (wabaId && phoneNumberId) setSignupAssets({ wabaId, phoneNumberId });
      } catch {
        setNotice({ error: true, text: "Meta returned unreadable WhatsApp signup details. Restart the connection flow." });
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [data.whatsappAppId, data.whatsappConfigId, data.whatsappGraphVersion]);

  useEffect(() => {
    if (!signupCode || !signupAssets || !whatsappPin || completedSignupCode.current === signupCode) return;
    completedSignupCode.current = signupCode;
    setConnectingWhatsApp(true);
    invoke("connect_whatsapp", {
      code: signupCode,
      wabaId: signupAssets.wabaId,
      phoneNumberId: signupAssets.phoneNumberId,
      pin: whatsappPin,
    }).then(async (result) => {
      setNotice({ error: false, text: `WhatsApp sender connected: ${String(result.displayPhoneNumber || "")} (${String(result.verifiedName || organizationName)}).` });
      setSignupCode("");
      setSignupAssets(null);
      setWhatsappPin("");
      await refresh();
    }).catch((error) => {
      setNotice({ error: true, text: error instanceof Error ? error.message : "Could not connect WhatsApp." });
      setSignupCode("");
      setSignupAssets(null);
      completedSignupCode.current = "";
    }).finally(() => setConnectingWhatsApp(false));
  }, [invoke, organizationName, refresh, signupAssets, signupCode, whatsappPin, completedSignupCode]);

  useEffect(() => {
    if (!bundlePhone && schoolState.settings.contactPhone) {
      setBundlePhone(schoolState.settings.contactPhone);
    }
  }, [bundlePhone, schoolState.settings.contactPhone]);

  const recipients = useMemo<Recipient[]>(() => [
    ...schoolState.guardians
      .filter((guardian) => guardian.phone.trim())
      .map((guardian) => ({
        id: `parent:${guardian.id}`,
        name: guardian.fullName,
        phone: guardian.phone,
        audience: "parents" as const,
        detail: guardian.relationship,
      })),
    ...schoolState.students
      .filter((student) => student.status === "active" && student.phone?.trim())
      .map((student) => ({
        id: `student:${student.id}`,
        name: student.fullName,
        phone: student.phone || "",
        audience: "students" as const,
        detail: schoolState.classes.find((item) => item.id === student.classId)?.name || "Student",
      })),
  ], [schoolState.classes, schoolState.guardians, schoolState.students]);

  const filteredRecipients = useMemo(
    () => recipients.filter((recipient) => audience === "all" || recipient.audience === audience),
    [audience, recipients],
  );
  const selectedRecipients = useMemo(
    () => filteredRecipients.filter((recipient) => selectedIds.includes(recipient.id)),
    [filteredRecipients, selectedIds],
  );
  const uniquePhones = useMemo(
    () => [...new Set(selectedRecipients.map((recipient) => normalizePhone(recipient.phone)).filter(Boolean))],
    [selectedRecipients],
  );
  const effectiveSegments = channel === "sms" ? smsSegments(`${organizationName}: ${message}`) : 1;
  const creditsRequired = uniquePhones.length * effectiveSegments;
  const selectedSmsPackage = data.smsPackages.find((item) => item.id === smsPackageId);
  const selectedDataPackage = data.dataPackages.find((item) => item.id === dataPackageId);
  const normalizedBundlePhone = normalizePhone(bundlePhone);
  const canPurchaseDataBundle = normalizedBundlePhone.startsWith("+233") && normalizedBundlePhone.length === 13;

  const run = async (action: string, extra: Record<string, unknown>, successText: string) => {
    setBusy(true);
    setNotice(null);
    let result: Record<string, unknown>;
    try {
      result = await invoke(action, extra);
    } catch (error) {
      setNotice({ error: true, text: error instanceof Error ? error.message : "The request failed." });
      try {
        await refresh();
      } catch {
        setNotice({ error: true, text: `${error instanceof Error ? error.message : "The request failed."} Latest activity could not be refreshed.` });
      }
      return null;
    } finally {
      setBusy(false);
    }
    setNotice({ error: false, text: successText });
    try {
      await refresh();
    } catch (error) {
      setNotice({
        error: true,
        text: `${successText} Latest balances and activity could not be refreshed${error instanceof Error ? `: ${error.message}` : "."}`,
      });
    }
    return result;
  };

  const toggleRecipient = (id: string) => setSelectedIds((ids) =>
    ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
  );
  const toggleVisibleRecipients = () => {
    const visibleIds = filteredRecipients.map((recipient) => recipient.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    setSelectedIds((ids) => allSelected
      ? ids.filter((id) => !visibleIds.includes(id))
      : [...new Set([...ids, ...visibleIds])],
    );
  };

  const submitMessages = async (schedule: boolean) => {
    if (uniquePhones.length === 0) {
      setNotice({ error: true, text: "Select at least one recipient with a valid phone number." });
      return;
    }
    if (channel === "whatsapp" && messageType === "template" && !templateName.trim()) {
      setNotice({ error: true, text: "Enter the name of an approved WhatsApp template." });
      return;
    }
    let scheduledFor: string | undefined;
    if (schedule) {
      try {
        scheduledFor = zonedDateTimeToIso(scheduledLocalTime, schoolState.settings.timeZone || "Africa/Accra");
        if (new Date(scheduledFor).getTime() <= Date.now()) throw new Error("Choose a future scheduled date and time.");
      } catch (error) {
        setNotice({ error: true, text: error instanceof Error ? error.message : "The scheduled date and time are invalid." });
        return;
      }
    }
    const requestReference = messageRequestReference || `msg_${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`;
    setMessageRequestReference(requestReference);
    const result = await run(schedule ? "schedule_messages" : "send_messages", {
      channel,
      reference: requestReference,
      phones: uniquePhones,
      message: messageType === "template" && channel === "whatsapp" ? "" : message,
      messageType,
      templateName,
      templateLanguage,
      templateParameters: templateParameters.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
      scheduledFor,
      keepAfter90Days,
    }, schedule ? "Message scheduled. Credits are reserved until delivery." : "Message batch submitted.");
    if (result) {
      setMessageRequestReference("");
      setMessage("");
      setTemplateParameters("");
      setScheduledLocalTime("");
      setSelectedIds([]);
      setConfirmAuthorizedRecipients(false);
      setKeepAfter90Days(false);
      if (schedule) {
        setNotice({ error: false, text: `Scheduled for ${new Date(String(result.scheduledFor)).toLocaleString(undefined, { timeZone: schoolState.settings.timeZone || "Africa/Accra" })} (${schoolState.settings.timeZone || "Africa/Accra"}). ${Number(result.creditsReserved || 0)} credits reserved.` });
        return;
      }
      if (result.status === "failed") {
        setNotice({ error: true, text: `WhatsApp could not deliver this batch. ${Number(result.creditsUsed || 0)} credits were used.` });
      } else if (result.status === "uncertain") {
        setNotice({ error: true, text: `${Number(result.sent || 0)} message(s) were accepted and the remaining outcome is uncertain. Check the provider and activity before sending again.` });
      } else if (channel === "whatsapp") {
        setNotice({ error: false, text: `WhatsApp accepted ${Number(result.sent || 0)} message(s).` });
      }
    }
  };

  const deleteMessageHistory = async (reference: string, scheduled: boolean) => {
    if (!window.confirm(scheduled
      ? "Cancel this scheduled message, refund its reserved credits, and delete its history?"
      : "Delete this message history? This cannot be undone.")) return;
    await run("delete_message", { reference }, scheduled
      ? "Scheduled message cancelled, credits refunded, and history deleted."
      : "Message history deleted.");
  };

  const startWhatsAppSignup = () => {
    if (!window.FB || !data.whatsappConfigId) {
      setNotice({ error: true, text: "Meta Embedded Signup is not ready. Check the Meta app configuration and try again." });
      return;
    }
    if (!/^\d{6}$/.test(whatsappPin)) {
      setNotice({ error: true, text: "Enter a six-digit WhatsApp registration PIN before connecting." });
      return;
    }
    setSignupCode("");
    setSignupAssets(null);
    completedSignupCode.current = "";
    setConnectingWhatsApp(true);
    window.FB.login((response) => {
      const code = response.authResponse?.code;
      if (code) setSignupCode(code);
      else {
        setConnectingWhatsApp(false);
        setNotice({ error: true, text: "WhatsApp signup was cancelled or did not return an authorization code." });
      }
    }, {
      config_id: data.whatsappConfigId,
      response_type: "code",
      override_default_response_type: true,
      extras: { setup: {} },
    });
  };

  const purchaseDataBundle = async () => {
    const requestReference = dataRequestReference || `dat_${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`;
    setDataRequestReference(requestReference);
    const result = await run("purchase_data_bundle", {
      packageId: dataPackageId,
      phoneNumber: bundlePhone,
      reference: requestReference,
    }, "Data bundle order placed. Check the order status below.");
    if (!result) return;
    setDataRequestReference("");
    if (result.status === "failed") {
      setNotice({ error: true, text: "Datamart rejected the data bundle order. The School Wallet has been refunded." });
    } else if (result.status === "pending") {
      setNotice({ error: false, text: "Data bundle order is pending. The wallet amount remains reserved until Datamart confirms delivery." });
    }
  };

  const purchaseSmsCredits = async () => {
    const attempt = smsPurchaseAttempt?.packageId === smsPackageId
      ? smsPurchaseAttempt
      : { reference: `comms_${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`, packageId: smsPackageId };
    setSmsPurchaseAttempt(attempt);
    const result = await run("purchase_sms_package", {
      packageId: smsPackageId,
      reference: attempt.reference,
    }, "SMS credits purchased from the School Wallet.");
    if (result) setSmsPurchaseAttempt(null);
  };

  return (
    <div className="space-y-5">
      <header className="rounded-2xl bg-gradient-to-br from-[#0b3b45] to-[#147b77] p-6 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <MessageSquare size={27} />
          <div>
            <h2 className="text-xl font-extrabold">School Communications</h2>
            <p className="text-sm text-cyan-100">SMS credits, parent and student messages, and data bundles</p>
          </div>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div><div className="text-3xl font-black">{data.smsCredits.toLocaleString()}</div><p className="text-xs text-cyan-100">Messaging credits</p></div>
          <div><div className="text-3xl font-black">{formatGhs(data.walletBalancePesewas)}</div><p className="text-xs text-cyan-100">School Wallet available</p></div>
        </div>
      </header>

      {notice && <div role="status" className={`flex items-center gap-2 rounded-xl border p-3 text-sm ${notice.error ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{notice.error ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}{notice.text}</div>}
      {!canManage && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Only school owners and managers can purchase bundles or send messages.</p>}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-3 rounded-2xl border bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="flex items-center gap-2 font-bold"><WalletCards size={18} /> Buy SMS credits</h3>
          <p className="text-sm opacity-70">Credits are deducted for each SMS segment sent. Messages longer than one SMS use additional credits per recipient.</p>
          {data.smsPackages.length === 0 ? <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">SMS packages are not available yet. Set prices in Platform Subscription Administration.</p> : (
            <div className="flex flex-wrap gap-2">
              {data.smsPackages.map((item) => <button key={item.id} type="button" onClick={() => setSmsPackageId(item.id)} className={`rounded-xl border p-3 text-left ${smsPackageId === item.id ? "border-cyan-700 bg-cyan-50 dark:bg-cyan-950" : "dark:border-slate-700"}`}><b>{item.name}</b><span className="block text-xs opacity-70">{Number(item.sms_credits).toLocaleString()} credits · {formatGhs(item.price_pesewas)}</span></button>)}
            </div>
          )}
          <button type="button" disabled={!canManage || busy || !selectedSmsPackage} onClick={purchaseSmsCredits} className="rounded-lg bg-cyan-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Purchase selected credits</button>
        </section>

        <section className="space-y-3 rounded-2xl border bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="flex items-center gap-2 font-bold"><Smartphone size={18} /> Buy mobile data bundle</h3>
          {!data.providerConfigured && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Datamart API is not configured. Add DATAMART_API_KEY to Supabase Edge Function secrets to enable fulfillment.</p>}
          {data.providerError && data.providerConfigured && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{data.providerError}</p>}
          {data.dataPackages.length === 0 ? <p className="text-sm opacity-70">No active data bundles match current Datamart offers. Configure the bundles and prices in Platform Subscription Administration.</p> : (
            <div className="grid gap-2 sm:grid-cols-2">
              {data.dataPackages.map((item) => <button key={item.id} type="button" onClick={() => setDataPackageId(item.id)} className={`rounded-xl border p-3 text-left ${dataPackageId === item.id ? "border-cyan-700 bg-cyan-50 dark:bg-cyan-950" : "dark:border-slate-700"}`}><b>{item.name}</b><span className="block text-xs opacity-70">{item.provider_network} · {item.data_mb} MB · {formatGhs(item.price_pesewas)}</span></button>)}
            </div>
          )}
          <label className="block text-sm font-medium">Ghanaian phone number for the bundle<input type="tel" value={bundlePhone} onChange={(event) => setBundlePhone(event.target.value)} placeholder="+233..." className="mt-1 w-full rounded-lg border px-3 py-2 dark:border-slate-700 dark:bg-slate-950" /></label>
          <button type="button" disabled={!canManage || busy || !data.providerConfigured || !selectedDataPackage || !canPurchaseDataBundle} onClick={purchaseDataBundle} className="rounded-lg bg-cyan-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Buy bundle for this number</button>
        </section>
      </div>

      <section className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h3 className="flex items-center gap-2 font-bold"><Send size={18} /> Send to parents or students</h3><p className="mt-1 text-sm opacity-70">SMS uses one credit per segment and recipient. WhatsApp uses one credit per recipient.</p></div>
          <div className="flex gap-2">
            <select aria-label="Messaging channel" value={channel} onChange={(event) => setChannel(event.target.value as Channel)} className="rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="sms">SMS</option><option value="whatsapp">WhatsApp</option></select>
            <select aria-label="Recipient group" value={audience} onChange={(event) => { setAudience(event.target.value as Audience); setSelectedIds([]); }} className="rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="parents">Parents & guardians</option><option value="students">Students</option><option value="all">Parents & students</option></select>
          </div>
        </div>
        {channel === "whatsapp" && <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm dark:border-emerald-900 dark:bg-emerald-950/30">
          <div>
            <h4 className="font-semibold">Organization WhatsApp sender</h4>
            <p className="mt-1 text-xs opacity-75">Each school connects its own Meta-verified WhatsApp Business number; messages are sent from that number, not a shared platform sender.</p>
          </div>
          {data.whatsappConnection ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span><b>{data.whatsappConnection.verified_name}</b> · {data.whatsappConnection.display_phone_number}</span>
              <button type="button" disabled={busy} onClick={() => run("disconnect_whatsapp", {}, "Organization WhatsApp sender disconnected.")} className="rounded border px-3 py-1.5 text-xs">Disconnect</button>
            </div>
          ) : data.whatsappAppId && data.whatsappConfigId ? (
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <label className="text-xs font-medium">WhatsApp registration PIN (6 digits)
                <input inputMode="numeric" maxLength={6} value={whatsappPin} onChange={(event) => setWhatsappPin(event.target.value.replace(/\D/g, "").slice(0, 6))} className="mt-1 block w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" placeholder="Set a six-digit PIN" />
                <span className="mt-1 block font-normal opacity-70">Meta uses this for two-step verification when registering the business number.</span>
              </label>
              <button type="button" disabled={!canManage || busy || connectingWhatsApp || !facebookSdkReady || !/^\d{6}$/.test(whatsappPin)} onClick={startWhatsAppSignup} className="self-end rounded-lg bg-[#1877f2] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                {connectingWhatsApp ? "Connecting…" : "Connect organization number"}
              </button>
            </div>
          ) : <p className="rounded-lg bg-amber-100 p-3 text-xs text-amber-900">WhatsApp Embedded Signup is not configured by the service provider yet.</p>}
        </div>}
        {channel === "whatsapp" && <div className="rounded-lg bg-blue-50 p-3 text-xs text-blue-900 dark:bg-blue-950 dark:text-blue-100">WhatsApp free text is available within Meta’s 24-hour service window. Outside it, use an approved template whose first body variable is reserved for the registered organization name. Each student needs a saved phone number in the Student Directory.</div>}
        {channel === "sms" && !data.smsProviderConfigured && <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Arkesel is not configured. Add ARKESEL_API_KEY and ARKESEL_SENDER_ID to Supabase Edge Function secrets before sending SMS.</div>}
        {channel === "whatsapp" && !data.whatsappConfigured && <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Connect the organization’s verified WhatsApp sender above before sending.</div>}
        {channel === "whatsapp" && <div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2 text-sm"><input type="radio" checked={messageType === "text"} onChange={() => setMessageType("text")} />Free text</label><label className="flex items-center gap-2 text-sm"><input type="radio" checked={messageType === "template"} onChange={() => setMessageType("template")} />Approved template</label></div>}
        {channel === "whatsapp" && messageType === "template" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">Approved template name<input value={templateName} onChange={(event) => setTemplateName(event.target.value)} placeholder="fee_reminder" className="mt-1 w-full rounded-lg border px-3 py-2 dark:border-slate-700 dark:bg-slate-950" /></label>
            <label className="text-sm font-medium">Template language<input value={templateLanguage} onChange={(event) => setTemplateLanguage(event.target.value)} placeholder="en or en_GH" className="mt-1 w-full rounded-lg border px-3 py-2 dark:border-slate-700 dark:bg-slate-950" /></label>
            <label className="text-sm font-medium sm:col-span-2">Template values after organization name (one per line)<textarea rows={3} value={templateParameters} onChange={(event) => setTemplateParameters(event.target.value)} placeholder={"Parent name\nStudent name\nFee balance"} className="mt-1 w-full rounded-lg border px-3 py-2 dark:border-slate-700 dark:bg-slate-950" /><span className="mt-1 block text-xs font-normal opacity-70">First template body parameter is automatically set to “{organizationName}”.</span></label>
          </div>
        ) : (
          <label className="block text-sm font-medium">Message<textarea rows={4} maxLength={4000} value={message} onChange={(event) => setMessage(event.target.value)} placeholder={channel === "sms" ? "Fee reminder, PTA meeting notice, or emergency update…" : "Write a WhatsApp message…"} className="mt-1 w-full rounded-lg border px-3 py-2 dark:border-slate-700 dark:bg-slate-950" /></label>
        )}
        {channel === "sms" && <p className="text-xs opacity-70">{`${organizationName}: ${message}`.length} characters including organization name · {effectiveSegments} SMS segment(s) per number · {creditsRequired.toLocaleString()} credits needed for selected recipients.</p>}
        <div className="rounded-xl border dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3 dark:border-slate-800">
            <div className="flex items-center gap-2 text-sm font-semibold"><Users size={16} /> Recipients <span className="text-xs font-normal opacity-70">{uniquePhones.length} valid unique number(s)</span></div>
            <button type="button" onClick={toggleVisibleRecipients} className="text-xs font-semibold text-cyan-800 underline dark:text-cyan-300">{filteredRecipients.length > 0 && filteredRecipients.every((recipient) => selectedIds.includes(recipient.id)) ? "Clear visible" : "Select visible"}</button>
          </div>
          <div className="max-h-64 divide-y overflow-y-auto dark:divide-slate-800">
            {filteredRecipients.map((recipient) => <label key={recipient.id} className="flex cursor-pointer items-center gap-3 p-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"><input type="checkbox" checked={selectedIds.includes(recipient.id)} onChange={() => toggleRecipient(recipient.id)} /><span className="min-w-0 flex-1"><b>{recipient.name}</b><span className="ml-2 text-xs opacity-60">{recipient.detail}</span></span><span className="text-xs opacity-70">{recipient.phone}</span>{!normalizePhone(recipient.phone) && <span className="text-xs text-rose-700">Invalid phone</span>}</label>)}
            {filteredRecipients.length === 0 && <p className="p-5 text-center text-sm opacity-60">{audience === "students" ? "No active students have a saved phone number. Add numbers in the Student Directory." : "No parent/guardian phone numbers are available."}</p>}
          </div>
        </div>
        <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirmAuthorizedRecipients} onChange={(event) => setConfirmAuthorizedRecipients(event.target.checked)} /><span>I confirm these are the correct numbers and these recipients are authorized to receive school messages.</span></label>
        <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={keepAfter90Days} onChange={(event) => setKeepAfter90Days(event.target.checked)} /><span>Keep this message history beyond 90 days. If unchecked, it is automatically deleted after 90 days.</span></label>
        <label className="block max-w-sm text-xs font-medium">Schedule for ({schoolState.settings.timeZone || "Africa/Accra"})
          <input type="datetime-local" value={scheduledLocalTime} onChange={(event) => setScheduledLocalTime(event.target.value)} className="mt-1 block w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          <span className="mt-1 block font-normal opacity-70">Leave empty to send now. Credits are reserved when you schedule.</span>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!canManage || busy || !confirmAuthorizedRecipients || (channel === "sms" ? !data.smsProviderConfigured : !data.whatsappConfigured) || uniquePhones.length === 0 || data.smsCredits < creditsRequired || (channel === "sms" ? !message.trim() : messageType === "text" && !message.trim())} onClick={() => submitMessages(false)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy && <Loader2 size={16} className="animate-spin" />}Send {channel === "sms" ? "SMS" : "WhatsApp"} now</button>
          <button type="button" disabled={!canManage || busy || !scheduledLocalTime || !confirmAuthorizedRecipients || (channel === "sms" ? !data.smsProviderConfigured : !data.whatsappConfigured) || uniquePhones.length === 0 || data.smsCredits < creditsRequired || (channel === "sms" ? !message.trim() : messageType === "text" && !message.trim())} onClick={() => submitMessages(true)} className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">Schedule message</button>
        </div>
        {data.smsCredits < creditsRequired && uniquePhones.length > 0 && <p className="text-xs text-rose-700">Not enough messaging credits. Buy an SMS credit package above.</p>}
      </section>

      <section className="space-y-3 rounded-2xl border bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3"><h3 className="font-bold">Recent activity</h3><button type="button" disabled={busy || loading} onClick={() => { setLoading(true); refresh().catch((error) => setNotice({ error: true, text: error.message || "Could not refresh activity." })).finally(() => setLoading(false)); }} className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold dark:border-slate-700"><RefreshCw size={14} />Refresh</button></div>
        {loading && <p className="text-sm opacity-60">Loading activity…</p>}
        {!loading && data.transactions.length === 0 && data.jobs.length === 0 && data.orders.length === 0 && <p className="text-sm opacity-60">No communication activity yet.</p>}
        {data.transactions.map((transaction) => <div key={transaction.reference} className="flex flex-wrap items-center justify-between gap-2 border-t py-2 text-sm dark:border-slate-800"><span>{transaction.memo || "Communications wallet purchase"} · {formatGhs(transaction.amount_pesewas)}</span><span className="font-mono text-xs">{transaction.reference}</span><span className="capitalize">{transaction.status}</span></div>)}
        {data.jobs.map((job) => <div key={job.reference} className="space-y-1 border-t py-2 text-sm dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="capitalize">{job.channel} · {job.recipient_count} recipient(s) · {job.status === "scheduled" ? job.credits_charged : job.credits_charged - job.credits_refunded} credit(s) {job.status === "scheduled" ? "reserved" : "used"}</span>
            <span className="font-mono text-xs">{job.reference}</span>
            <span className="capitalize">{job.status}{job.scheduled_for ? ` · ${new Date(job.scheduled_for).toLocaleString(undefined, { timeZone: schoolState.settings.timeZone || "Africa/Accra" })}` : ""}</span>
            {canManage && <button type="button" disabled={busy || job.status === "pending"} onClick={() => deleteMessageHistory(job.reference, job.status === "scheduled")} className="rounded border border-rose-300 px-2 py-1 text-xs text-rose-700 disabled:opacity-40">{job.status === "scheduled" ? "Cancel & delete" : "Delete history"}</button>}
          </div>
          <p className="text-xs opacity-70">{job.message_type === "template" ? `Template: ${job.template_name || "WhatsApp template"}` : job.message_body || "No stored message text"}{job.keep_after_90_days ? " · Retained beyond 90 days" : " · Auto-delete after 90 days"}</p>
        </div>)}
        {data.orders.map((order) => <div key={order.reference} className="flex flex-wrap items-center justify-between gap-2 border-t py-2 text-sm dark:border-slate-800"><span>{order.package_name} · {order.phone_number} · {formatGhs(order.amount_pesewas)}</span><span className="font-mono text-xs">{order.reference}</span><span className="capitalize">{order.status}</span>{order.status === "pending" && <button type="button" disabled={busy} onClick={() => run("refresh_data_order", { reference: order.reference }, "Data bundle status refreshed.")} className="text-xs font-semibold text-cyan-800 underline">Check status</button>}</div>)}
      </section>
    </div>
  );
}
