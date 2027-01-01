
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseClient } from "../../../lib/supabaseClient";
import {
  getChurchFinanceRequestId,
  type ChurchFinanceRequestKey,
} from "../services/churchFinance";
import {
  createChurchFinanceTransferDraft,
  editChurchFinanceTransferDraft,
  getChurchFinanceTransfers,
  getChurchFinanceTransferAudit,
  postChurchFinanceTransfer,
  voidChurchFinanceTransfer,
  type ChurchFinanceTransfer,
  type ChurchFinanceTransferAudit,
  type ChurchFinanceTransferStatus,
  type ChurchFinanceTransferInput,
} from "../services/churchFinanceTransfers";
import {
  getChurchBranches,
  type ChurchBranch,
} from "../services/churchMembers";

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

type FinanceAccount = {
  id: string;
  branch_id: string | null;
  account_name: string;
  account_type: string;
  currency_code: string;
  is_active: boolean;
};

type FinanceSettings = {
  base_currency: string;
  financial_year_start_month: number;
};

type TransferForm = {
  branchId: string;
  fromAccountId: string;
  toAccountId: string;
  fromAmount: string;
  toAmount: string;
  exchangeRate: string;
  fromBaseRate: string;
  toBaseRate: string;
  transactionDate: string;
  referenceNumber: string;
  description: string;
};

const today = () => new Date().toISOString().slice(0, 10);

const emptyForm = (): TransferForm => ({
  branchId: "",
  fromAccountId: "",
  toAccountId: "",
  fromAmount: "",
  toAmount: "",
  exchangeRate: "1",
  fromBaseRate: "1",
  toBaseRate: "1",
  transactionDate: today(),
  referenceNumber: "",
  description: "",
});

const formatAmount = (value: number, currency: string) =>
  `${currency} ${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  })}`;

export default function FinanceTransfersSection({
  organizationId,
  showToast,
}: Props) {
  const [accounts, setAccounts] = useState<FinanceAccount[]>([]);
  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [settings, setSettings] = useState<FinanceSettings | null>(null);
  const [transfers, setTransfers] = useState<ChurchFinanceTransfer[]>([]);
  const [auditRecords, setAuditRecords] = useState<ChurchFinanceTransferAudit[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const draftRequestKeyRef = useRef<ChurchFinanceRequestKey | null>(null);

  const [statusFilter, setStatusFilter] = useState<
    "all" | ChurchFinanceTransferStatus
  >("all");
  const [branchFilter, setBranchFilter] = useState("all");

  const [form, setForm] = useState<TransferForm>(emptyForm());
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ChurchFinanceTransfer | null>(null);

  const [voidTarget, setVoidTarget] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState("");

  const [historyTarget, setHistoryTarget] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const notify = useCallback((message: string, type = "success") => {
    showToast?.(message, type);
  }, [showToast]);

  const loadData = useCallback(async () => {
    if (!organizationId) {
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const [
        accountResult,
        settingsResult,
        branchResult,
        transferResult,
      ] = await Promise.all([
        getSupabaseClient()
          .from("church_finance_accounts")
          .select(
            "id, branch_id, account_name, account_type, currency_code, is_active"
          )
          .eq("organization_id", organizationId)
          .order("account_name"),

        getSupabaseClient()
          .from("church_finance_settings")
          .select("base_currency, financial_year_start_month")
          .eq("organization_id", organizationId)
          .maybeSingle(),

        getChurchBranches(organizationId),

        getChurchFinanceTransfers({
          organizationId,
        }),
      ]);

      if (accountResult.error) throw accountResult.error;
      if (settingsResult.error) throw settingsResult.error;

      setAccounts((accountResult.data || []) as FinanceAccount[]);
      setSettings(settingsResult.data as FinanceSettings | null);
      setBranches(branchResult || []);
      setTransfers(transferResult || []);
    } catch (error) {
      console.error("Finance transfers load error:", error);
      notify(
        error instanceof Error ? error.message : "Unable to load transfers.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeAccounts = useMemo(
    () => accounts.filter((account) => account.is_active),
    [accounts]
  );

  const availableAccounts = useMemo(
    () =>
      activeAccounts.filter(
        (account) =>
          account.branch_id === null ||
          account.branch_id === (form.branchId || null)
      ),
    [activeAccounts, form.branchId]
  );

  const fromAccount = accounts.find(
    (account) => account.id === form.fromAccountId
  );

  const toAccount = accounts.find(
    (account) => account.id === form.toAccountId
  );

  const baseCurrency = settings?.base_currency || "";

  const fromAmount = Number(form.fromAmount);
  const toAmount = Number(form.toAmount);
  const exchangeRate = Number(form.exchangeRate);
  const fromBaseRate = Number(form.fromBaseRate);
  const toBaseRate = Number(form.toBaseRate);

  const calculatedFromBase =
    Number.isFinite(fromAmount) &&
    Number.isFinite(fromBaseRate) &&
    fromAmount > 0 &&
    fromBaseRate > 0
      ? Number((fromAmount * fromBaseRate).toFixed(6))
      : 0;

  const calculatedToBase =
    Number.isFinite(toAmount) &&
    Number.isFinite(toBaseRate) &&
    toAmount > 0 &&
    toBaseRate > 0
      ? Number((toAmount * toBaseRate).toFixed(6))
      : 0;

  const visibleTransfers = useMemo(
    () =>
      transfers.filter((transfer) => {
        const statusMatches =
          statusFilter === "all" || transfer.status === statusFilter;

        const branchMatches =
          branchFilter === "all" ||
          (branchFilter === "whole-church"
            ? transfer.branch_id === null
            : transfer.branch_id === branchFilter);

        return statusMatches && branchMatches;
      }),
    [transfers, statusFilter, branchFilter]
  );

  const updateForm = (field: keyof TransferForm, value: string) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const resetForm = () => {
    setForm(emptyForm());
    setEditing(null);
    setFormOpen(false);
  };

  const openNewForm = () => {
    setEditing(null);
    setForm(emptyForm());
    setFormOpen(true);
  };

  const openEditForm = (transfer: ChurchFinanceTransfer) => {
    setEditing(transfer);

    setForm({
      branchId: transfer.branch_id || "",
      fromAccountId: transfer.from_account_id,
      toAccountId: transfer.to_account_id,
      fromAmount: String(transfer.from_amount),
      toAmount: String(transfer.to_amount),
      exchangeRate: String(transfer.exchange_rate),
      fromBaseRate: String(transfer.from_base_rate),
      toBaseRate: String(transfer.to_base_rate),
      transactionDate: transfer.transaction_date,
      referenceNumber: transfer.reference_number || "",
      description: transfer.description || "",
    });

    setFormOpen(true);
  };

  const handleFromAccountChange = (accountId: string) => {
    const account = accounts.find((item) => item.id === accountId);

    setForm((previous) => ({
      ...previous,
      fromAccountId: accountId,
      fromBaseRate:
        account?.currency_code === baseCurrency
          ? "1"
          : previous.fromBaseRate,
    }));
  };

  const handleToAccountChange = (accountId: string) => {
    const account = accounts.find((item) => item.id === accountId);

    setForm((previous) => ({
      ...previous,
      toAccountId: accountId,
      toBaseRate:
        account?.currency_code === baseCurrency
          ? "1"
          : previous.toBaseRate,
    }));
  };

  const handleFromAmountChange = (value: string) => {
    setForm((previous) => {
      const next = { ...previous, fromAmount: value };
      const amountValue = Number(value);

      if (
        Number.isFinite(amountValue) &&
        amountValue > 0 &&
        Number.isFinite(Number(previous.toAmount)) &&
        Number(previous.toAmount) > 0
      ) {
        next.exchangeRate = String(
          Number((Number(previous.toAmount) / amountValue).toFixed(8))
        );
      }

      return next;
    });
  };

  const handleToAmountChange = (value: string) => {
    setForm((previous) => {
      const next = { ...previous, toAmount: value };
      const amountValue = Number(value);

      if (
        Number.isFinite(amountValue) &&
        amountValue > 0 &&
        Number.isFinite(Number(previous.fromAmount)) &&
        Number(previous.fromAmount) > 0
      ) {
        next.exchangeRate = String(
          Number((amountValue / Number(previous.fromAmount)).toFixed(8))
        );
      }

      return next;
    });
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!organizationId) return;

    if (
      !form.fromAccountId ||
      !form.toAccountId ||
      !form.transactionDate ||
      !form.description.trim()
    ) {
      notify("Complete all required transfer fields.", "error");
      return;
    }

    if (form.fromAccountId === form.toAccountId) {
      notify("The source and destination accounts must be different.", "error");
      return;
    }

    if (!fromAccount || !toAccount) {
      notify("Select valid source and destination accounts.", "error");
      return;
    }

    if (!fromAccount.is_active || !toAccount.is_active) {
      notify("Both transfer accounts must be active.", "error");
      return;
    }

    if (
      !Number.isFinite(fromAmount) ||
      fromAmount <= 0 ||
      !Number.isFinite(toAmount) ||
      toAmount <= 0 ||
      !Number.isFinite(exchangeRate) ||
      exchangeRate <= 0 ||
      !Number.isFinite(fromBaseRate) ||
      fromBaseRate <= 0 ||
      !Number.isFinite(toBaseRate) ||
      toBaseRate <= 0
    ) {
      notify("Enter valid positive amounts and exchange rates.", "error");
      return;
    }

    if (
      fromAccount.currency_code === toAccount.currency_code &&
      (fromAmount !== toAmount || exchangeRate !== 1)
    ) {
      notify(
        "For transfers between accounts using the same currency, both amounts must be equal and the transfer rate must be 1.",
        "error"
      );
      return;
    }

    const expectedExchangeRate = toAmount / fromAmount;

    if (Math.abs(exchangeRate - expectedExchangeRate) > 0.000001) {
      notify(
        "The transfer exchange rate must equal the destination amount divided by the source amount.",
        "error"
      );
      return;
    }

    if (
      fromAccount.currency_code === baseCurrency &&
      fromBaseRate !== 1
    ) {
      notify("The source base-currency rate must be 1.", "error");
      return;
    }

    if (
      toAccount.currency_code === baseCurrency &&
      toBaseRate !== 1
    ) {
      notify("The destination base-currency rate must be 1.", "error");
      return;
    }

    if (
      fromAccount.currency_code === toAccount.currency_code &&
      Math.abs(fromBaseRate - toBaseRate) > 0.000001
    ) {
      notify(
        "Accounts using the same currency must use the same base-currency conversion rate.",
        "error"
      );
      return;
    }

    const input: ChurchFinanceTransferInput = {
      organizationId,
      branchId: form.branchId || null,
      fromAccountId: form.fromAccountId,
      toAccountId: form.toAccountId,
      fromAmount,
      toAmount,
      exchangeRate,
      fromBaseRate,
      toBaseRate,
      transactionDate: form.transactionDate,
      referenceNumber: form.referenceNumber.trim() || null,
      description: form.description.trim(),
    };

    setSaving(true);

    try {
      if (editing) {
        await editChurchFinanceTransferDraft(editing.id, input);
        notify("Transfer draft updated successfully.");
      } else {
        const requestId = getChurchFinanceRequestId(draftRequestKeyRef);
        await createChurchFinanceTransferDraft(input, requestId);
        draftRequestKeyRef.current = null;
        notify("Transfer draft created successfully.");
      }

      resetForm();
      await loadData();
    } catch (error) {
      console.error("Finance transfer save error:", error);
      notify(
        error instanceof Error ? error.message : "Unable to save transfer.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePost = async (transferId: string) => {
    if (
      !window.confirm(
        "Post this transfer? The source and destination account movements will be recorded."
      )
    ) {
      return;
    }

    setSaving(true);

    try {
      await postChurchFinanceTransfer(transferId);
      notify("Transfer posted successfully.");
      await loadData();
    } catch (error) {
      console.error("Finance transfer post error:", error);
      notify(
        error instanceof Error ? error.message : "Unable to post transfer.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = async () => {
    if (!voidTarget || !voidReason.trim()) {
      notify("A reason is required to void a transfer.", "error");
      return;
    }

    setSaving(true);

    try {
      await voidChurchFinanceTransfer(voidTarget, voidReason.trim());
      notify("Transfer voided successfully.");
      setVoidTarget(null);
      setVoidReason("");
      await loadData();
    } catch (error) {
      console.error("Finance transfer void error:", error);
      notify(
        error instanceof Error ? error.message : "Unable to void transfer.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const loadHistory = async (transferId: string) => {
    if (!organizationId) return;

    setHistoryTarget(transferId);
    setHistoryLoading(true);
    setAuditRecords([]);

    try {
      const records = await getChurchFinanceTransferAudit(
        organizationId,
        transferId
      );

      setAuditRecords(records);
    } catch (error) {
      console.error("Finance transfer audit error:", error);
      notify(
        error instanceof Error ? error.message : "Unable to load transfer history.",
        "error"
      );
    } finally {
      setHistoryLoading(false);
    }
  };

  const accountName = (id: string) =>
    accounts.find((account) => account.id === id)?.account_name ||
    "Unknown account";

  const branchName = (id: string | null) =>
    id
      ? branches.find((branch) => branch.id === id)?.name || "Branch"
      : "Whole church";

  if (!organizationId) {
    return <p>Please select an organization to manage finance transfers.</p>;
  }

  if (loading) {
    return <p>Loading finance transfers...</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Account Transfers</h2>
          <p className="text-sm text-gray-500">
            Move funds between church accounts without recording income or expenditure.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewForm}
          className="rounded-lg bg-blue-600 px-4 py-2 text-white"
        >
          New Transfer
        </button>
      </div>

      {formOpen && (
        <form onSubmit={handleSave} className="space-y-4 rounded-xl border p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold">
              {editing ? "Edit Transfer Draft" : "New Transfer Draft"}
            </h3>

            <button type="button" onClick={resetForm} className="text-sm">
              Cancel
            </button>
          </div>

          {editing && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              Only draft transfers can be edited. Posted transfers must be voided
              if they need correction.
            </p>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1">
              <span className="text-sm font-medium">Branch</span>
              <select
                value={form.branchId}
                onChange={(event) => {
                  const branchId = event.target.value;
                  setForm((previous) => ({
                    ...previous,
                    branchId,
                    fromAccountId: "",
                    toAccountId: "",
                  }));
                }}
                className="w-full rounded-lg border p-2"
              >
                <option value="">Whole church</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium">Transfer Date *</span>
              <input
                required
                type="date"
                value={form.transactionDate}
                onChange={(event) =>
                  updateForm("transactionDate", event.target.value)
                }
                className="w-full rounded-lg border p-2"
              />
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium">Source Account *</span>
              <select
                required
                value={form.fromAccountId}
                onChange={(event) =>
                  handleFromAccountChange(event.target.value)
                }
                className="w-full rounded-lg border p-2"
              >
                <option value="">Select source account</option>
                {availableAccounts.map((account) => (
                  <option
                    key={account.id}
                    value={account.id}
                    disabled={account.id === form.toAccountId}
                  >
                    {account.account_name} ({account.currency_code})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium">Destination Account *</span>
              <select
                required
                value={form.toAccountId}
                onChange={(event) =>
                  handleToAccountChange(event.target.value)
                }
                className="w-full rounded-lg border p-2"
              >
                <option value="">Select destination account</option>
                {availableAccounts.map((account) => (
                  <option
                    key={account.id}
                    value={account.id}
                    disabled={account.id === form.fromAccountId}
                  >
                    {account.account_name} ({account.currency_code})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium">
                Source Amount ({fromAccount?.currency_code || "currency"}) *
              </span>
              <input
                required
                type="number"
                min="0.000001"
                step="0.000001"
                value={form.fromAmount}
                onChange={(event) =>
                  handleFromAmountChange(event.target.value)
                }
                className="w-full rounded-lg border p-2"
              />
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium">
                Destination Amount ({toAccount?.currency_code || "currency"}) *
              </span>
              <input
                required
                type="number"
                min="0.000001"
                step="0.000001"
                value={form.toAmount}
                onChange={(event) =>
                  handleToAmountChange(event.target.value)
                }
                className="w-full rounded-lg border p-2"
              />
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium">
                Transfer Rate (1 {fromAccount?.currency_code || "source"} = ?{" "}
                {toAccount?.currency_code || "destination"})
              </span>
              <input
                required
                type="number"
                min="0.000001"
                step="0.000001"
                value={form.exchangeRate}
                onChange={(event) =>
                  updateForm("exchangeRate", event.target.value)
                }
                disabled={
                  !!fromAccount &&
                  !!toAccount &&
                  fromAccount.currency_code === toAccount.currency_code
                }
                className="w-full rounded-lg border p-2"
              />
            </label>

            <div className="space-y-1">
              <span className="text-sm font-medium">
                Reporting Currency
              </span>
              <input
                readOnly
                value={baseCurrency}
                className="w-full rounded-lg border bg-gray-50 p-2"
              />
            </div>

            <label className="space-y-1">
              <span className="text-sm font-medium">
                Source Rate (1 {fromAccount?.currency_code || "source"} = ? {baseCurrency})
              </span>
              <input
                required
                type="number"
                min="0.000001"
                step="0.000001"
                value={form.fromBaseRate}
                disabled={!fromAccount || fromAccount.currency_code === baseCurrency}
                onChange={(event) =>
                  updateForm("fromBaseRate", event.target.value)
                }
                className="w-full rounded-lg border p-2"
              />
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium">
                Destination Rate (1 {toAccount?.currency_code || "destination"} = ? {baseCurrency})
              </span>
              <input
                required
                type="number"
                min="0.000001"
                step="0.000001"
                value={form.toBaseRate}
                disabled={!toAccount || toAccount.currency_code === baseCurrency}
                onChange={(event) =>
                  updateForm("toBaseRate", event.target.value)
                }
                className="w-full rounded-lg border p-2"
              />
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium">Reference Number</span>
              <input
                value={form.referenceNumber}
                onChange={(event) =>
                  updateForm("referenceNumber", event.target.value)
                }
                className="w-full rounded-lg border p-2"
              />
            </label>

            <label className="space-y-1 md:col-span-2">
              <span className="text-sm font-medium">Description *</span>
              <input
                required
                value={form.description}
                onChange={(event) =>
                  updateForm("description", event.target.value)
                }
                placeholder="e.g. Transfer from main bank to branch cash account"
                className="w-full rounded-lg border p-2"
              />
            </label>
          </div>

          {fromAccount && toAccount && baseCurrency && (
            <div className="space-y-2 rounded-lg bg-gray-50 p-3 text-sm">
              <p className="font-semibold">Transfer conversion summary</p>

              <div className="grid gap-2 md:grid-cols-2">
                <p>
                  Source equivalent:{" "}
                  <strong>
                    {formatAmount(calculatedFromBase, baseCurrency)}
                  </strong>
                </p>
                <p>
                  Destination equivalent:{" "}
                  <strong>
                    {formatAmount(calculatedToBase, baseCurrency)}
                  </strong>
                </p>
              </div>

              <p className="text-gray-500">
                Each account's base-currency rate and converted amount will be
                stored with the transfer. Any difference between the two base
                equivalents is visible and is not silently treated as income
                or expenditure.
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-600 px-5 py-2 text-white disabled:opacity-50"
          >
            {saving ? "Saving..." : editing ? "Save Draft Changes" : "Save Transfer Draft"}
          </button>
        </form>
      )}

      <div className="flex flex-wrap gap-3">
        <label className="text-sm">
          Status
          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(
                event.target.value as "all" | ChurchFinanceTransferStatus
              )
            }
            className="ml-2 rounded-lg border p-2"
          >
            <option value="all">All statuses</option>
            <option value="draft">Draft</option>
            <option value="posted">Posted</option>
            <option value="voided">Voided</option>
          </select>
        </label>

        <label className="text-sm">
          Branch
          <select
            value={branchFilter}
            onChange={(event) => setBranchFilter(event.target.value)}
            className="ml-2 rounded-lg border p-2"
          >
            <option value="all">All accessible branches</option>
            <option value="whole-church">Whole church</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full min-w-[1100px] text-left text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="p-3">Date</th>
              <th className="p-3">Description</th>
              <th className="p-3">Branch</th>
              <th className="p-3">From Account</th>
              <th className="p-3">To Account</th>
              <th className="p-3">Source Amount</th>
              <th className="p-3">Destination Amount</th>
              <th className="p-3">Base Equivalents</th>
              <th className="p-3">Status</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>

          <tbody>
            {visibleTransfers.map((transfer) => (
              <tr key={transfer.id} className="border-t align-top">
                <td className="p-3 whitespace-nowrap">
                  {transfer.transaction_date}
                </td>

                <td className="p-3">
                  <div className="font-medium">{transfer.description}</div>
                  {transfer.reference_number && (
                    <div className="text-xs text-gray-500">
                      Ref: {transfer.reference_number}
                    </div>
                  )}
                </td>

                <td className="p-3">{branchName(transfer.branch_id)}</td>

                <td className="p-3">
                  {accountName(transfer.from_account_id)}
                </td>

                <td className="p-3">
                  {accountName(transfer.to_account_id)}
                </td>

                <td className="p-3 whitespace-nowrap">
                  {formatAmount(
                    transfer.from_amount,
                    transfer.from_currency_code
                  )}
                </td>

                <td className="p-3 whitespace-nowrap">
                  {formatAmount(
                    transfer.to_amount,
                    transfer.to_currency_code
                  )}
                </td>

                <td className="p-3 whitespace-nowrap">
                  <div>
                    From:{" "}
                    {formatAmount(
                      transfer.from_base_amount,
                      transfer.base_currency_code
                    )}
                  </div>
                  <div>
                    To:{" "}
                    {formatAmount(
                      transfer.to_base_amount,
                      transfer.base_currency_code
                    )}
                  </div>
                </td>

                <td className="p-3">
                  <span className="rounded-full bg-gray-100 px-2 py-1 text-xs">
                    {transfer.status}
                  </span>
                </td>

                <td className="p-3">
                  <div className="flex flex-wrap gap-2">
                    {transfer.status === "draft" && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditForm(transfer)}
                          className="text-blue-600"
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handlePost(transfer.id)}
                          className="text-green-700 disabled:opacity-50"
                        >
                          Post
                        </button>
                      </>
                    )}

                    {transfer.status === "posted" && (
                      <button
                        type="button"
                        onClick={() => {
                          setVoidTarget(transfer.id);
                          setVoidReason("");
                        }}
                        className="text-red-600"
                      >
                        Void
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void loadHistory(transfer.id)}
                      className="text-gray-600"
                    >
                      History
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {visibleTransfers.length === 0 && (
              <tr>
                <td colSpan={10} className="p-6 text-center text-gray-500">
                  No transfers found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {voidTarget && (
        <div className="space-y-3 rounded-xl border border-red-200 p-4">
          <h3 className="font-semibold text-red-700">Void Transfer</h3>

          <p className="text-sm text-gray-600">
            A posted transfer cannot be edited. Voiding it preserves its
            history and records the reason for the reversal.
          </p>

          <textarea
            rows={3}
            required
            value={voidReason}
            onChange={(event) => setVoidReason(event.target.value)}
            placeholder="Enter the reason for voiding this transfer..."
            className="w-full rounded-lg border p-2"
          />

          <div className="flex gap-2">
            <button
              type="button"
              disabled={saving || !voidReason.trim()}
              onClick={() => void handleVoid()}
              className="rounded-lg bg-red-600 px-4 py-2 text-white disabled:opacity-50"
            >
              {saving ? "Processing..." : "Confirm Void"}
            </button>

            <button
              type="button"
              onClick={() => {
                setVoidTarget(null);
                setVoidReason("");
              }}
              className="rounded-lg border px-4 py-2"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {historyTarget && (
        <div className="space-y-3 rounded-xl border p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Transfer Audit History</h3>

            <button
              type="button"
              onClick={() => {
                setHistoryTarget(null);
                setAuditRecords([]);
              }}
              className="text-sm"
            >
              Close
            </button>
          </div>

          {historyLoading ? (
            <p>Loading transfer history...</p>
          ) : auditRecords.length === 0 ? (
            <p className="text-sm text-gray-500">
              No audit records are available for this transfer.
            </p>
          ) : (
            <div className="space-y-3">
              {auditRecords.map((record) => (
                <div key={record.id} className="rounded-lg bg-gray-50 p-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <strong>{record.action_type.replaceAll("_", " ")}</strong>
                    <span className="text-xs text-gray-500">
                      {new Date(record.edited_at).toLocaleString()}
                    </span>
                  </div>

                  {record.reason && (
                    <p className="mt-2 text-sm">
                      <strong>Reason:</strong> {record.reason}
                    </p>
                  )}

                  <p className="mt-1 text-xs text-gray-500">
                    Editor ID: {record.edited_by}
                  </p>

                  {(record.before_values || record.after_values) && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm">
                        View recorded changes
                      </summary>

                      <div className="mt-2 grid gap-3 md:grid-cols-2">
                        <div>
                          <p className="mb-1 text-xs font-semibold">Before</p>
                          <pre className="overflow-auto rounded bg-white p-2 text-xs">
                            {JSON.stringify(record.before_values, null, 2) || "—"}
                          </pre>
                        </div>

                        <div>
                          <p className="mb-1 text-xs font-semibold">After</p>
                          <pre className="overflow-auto rounded bg-white p-2 text-xs">
                            {JSON.stringify(record.after_values, null, 2) || "—"}
                          </pre>
                        </div>
                      </div>
                    </details>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
