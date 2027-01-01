
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseClient } from "../../../lib/supabaseClient";
import {
  getChurchFinanceTransactions,
  createChurchFinanceDraft,
  getChurchFinanceRequestId,
  type ChurchFinanceRequestKey,
  editChurchFinanceDraft,
  postChurchFinanceTransaction,
  editChurchFinancePostedTransaction,
  voidChurchFinanceTransaction,
  createChurchFinanceCorrection,
  type ChurchFinanceDraftInput,
  type ChurchFinanceTransaction,
  type ChurchFinanceTransactionType,
  type ChurchFinanceExchangeRateSource,
  type ChurchFinanceTransactionStatus,
} from "../services/churchFinance";
import {
  getChurchBranches,
  type ChurchBranch,
} from "../services/churchMembers";

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
  transactionType: ChurchFinanceTransactionType;
};

type FinanceAccount = {
  id: string;
  branch_id: string | null;
  account_name: string;
  account_type: string;
  currency_code: string;
  is_active: boolean;
};

type FinanceCategory = {
  id: string;
  branch_id: string | null;
  category_type: ChurchFinanceTransactionType;
  category_name: string;
  is_active: boolean;
};

type FinanceFund = {
  id: string;
  branch_id: string | null;
  fund_name: string;
  fund_type: string;
  is_default: boolean;
  is_active: boolean;
};

type FinanceSettings = {
  base_currency: string;
  financial_year_start_month: number;
};

type AuditRecord = {
  id: string;
  transaction_id: string;
  action_type: string;
  before_values: Record<string, unknown> | null;
  after_values: Record<string, unknown> | null;
  reason: string | null;
  edited_by: string;
  edited_at: string;
};

type FormState = {
  branchId: string;
  accountId: string;
  categoryId: string;
  fundId: string;
  transactionDate: string;
  amount: string;
  currencyCode: string;
  exchangeRate: string;
  exchangeRateSource: ChurchFinanceExchangeRateSource;
  referenceNumber: string;
  description: string;
  notes: string;
};

const today = () => new Date().toISOString().slice(0, 10);

const emptyForm = (): FormState => ({
  branchId: "",
  accountId: "",
  categoryId: "",
  fundId: "",
  transactionDate: today(),
  amount: "",
  currencyCode: "",
  exchangeRate: "1",
  exchangeRateSource: "manual",
  referenceNumber: "",
  description: "",
  notes: "",
});

const formatAmount = (value: number, currency: string) =>
  `${currency} ${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  })}`;

export default function FinanceTransactionsSection({
  organizationId,
  showToast,
  transactionType,
}: Props) {
  const isIncome = transactionType === "income";
  const heading = isIncome ? "Income Transactions" : "Expense Transactions";

  const [accounts, setAccounts] = useState<FinanceAccount[]>([]);
  const [categories, setCategories] = useState<FinanceCategory[]>([]);
  const [funds, setFunds] = useState<FinanceFund[]>([]);
  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [settings, setSettings] = useState<FinanceSettings | null>(null);
  const [transactions, setTransactions] = useState<ChurchFinanceTransaction[]>([]);
  const [auditRecords, setAuditRecords] = useState<AuditRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const draftRequestKeyRef = useRef<ChurchFinanceRequestKey | null>(null);

  const [statusFilter, setStatusFilter] = useState<
    "all" | ChurchFinanceTransactionStatus
  >("all");
  const [branchFilter, setBranchFilter] = useState("all");

  const [form, setForm] = useState<FormState>(emptyForm());
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ChurchFinanceTransaction | null>(null);
  const [correctionOfId, setCorrectionOfId] = useState<string | null>(null);
  const [editReason, setEditReason] = useState("");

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
        categoryResult,
        fundResult,
        settingsResult,
        branchResult,
        transactionResult,
      ] = await Promise.all([
        getSupabaseClient()
          .from("church_finance_accounts")
          .select(
            "id, branch_id, account_name, account_type, currency_code, is_active"
          )
          .eq("organization_id", organizationId)
          .order("account_name"),

        getSupabaseClient()
          .from("church_finance_categories")
          .select("id, branch_id, category_type, category_name, is_active")
          .eq("organization_id", organizationId)
          .eq("category_type", transactionType)
          .order("category_name"),

        getSupabaseClient()
          .from("church_finance_funds")
          .select("id, branch_id, fund_name, fund_type, is_default, is_active")
          .eq("organization_id", organizationId)
          .order("fund_name"),

        getSupabaseClient()
          .from("church_finance_settings")
          .select("base_currency, financial_year_start_month")
          .eq("organization_id", organizationId)
          .maybeSingle(),

        getChurchBranches(organizationId),

        getChurchFinanceTransactions({
          organizationId,
          transactionType,
        }),
      ]);

      if (accountResult.error) throw accountResult.error;
      if (categoryResult.error) throw categoryResult.error;
      if (fundResult.error) throw fundResult.error;
      if (settingsResult.error) throw settingsResult.error;

      setAccounts((accountResult.data || []) as FinanceAccount[]);
      setCategories((categoryResult.data || []) as FinanceCategory[]);
      setFunds((fundResult.data || []) as FinanceFund[]);
      setSettings(settingsResult.data as FinanceSettings | null);
      setBranches(branchResult || []);
      setTransactions(transactionResult || []);
    } catch (error) {
      console.error("Finance transactions load error:", error);
      notify(
        error instanceof Error ? error.message : "Unable to load transactions.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId, notify, transactionType]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeAccounts = useMemo(
    () => accounts.filter((item) => item.is_active),
    [accounts]
  );

  const availableAccounts = useMemo(
    () =>
      activeAccounts.filter(
        (item) =>
          item.branch_id === null ||
          item.branch_id === (form.branchId || null)
      ),
    [activeAccounts, form.branchId]
  );

  const availableCategories = useMemo(
    () =>
      categories.filter(
        (item) =>
          item.is_active &&
          (item.branch_id === null ||
            item.branch_id === (form.branchId || null))
      ),
    [categories, form.branchId]
  );

  const availableFunds = useMemo(
    () =>
      funds.filter(
        (item) =>
          item.is_active &&
          (item.branch_id === null ||
            item.branch_id === (form.branchId || null))
      ),
    [funds, form.branchId]
  );

  const selectedAccount = accounts.find(
    (item) => item.id === form.accountId
  );

  const baseCurrency =
    editing?.status === "posted"
      ? editing.base_currency_code
      : settings?.base_currency || "";

  const exchangeRate = Number(form.exchangeRate);
  const amount = Number(form.amount);

  const calculatedBaseAmount =
    Number.isFinite(amount) &&
    Number.isFinite(exchangeRate) &&
    amount > 0 &&
    exchangeRate > 0
      ? Number((amount * exchangeRate).toFixed(6))
      : 0;

  const visibleTransactions = useMemo(
    () =>
      transactions.filter((item) => {
        const statusMatches =
          statusFilter === "all" || item.status === statusFilter;

        const branchMatches =
          branchFilter === "all" ||
          (branchFilter === "whole-church"
            ? item.branch_id === null
            : item.branch_id === branchFilter);

        return statusMatches && branchMatches;
      }),
    [transactions, statusFilter, branchFilter]
  );

  const updateForm = (field: keyof FormState, value: string) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const resetForm = () => {
    setForm(emptyForm());
    setEditing(null);
    setCorrectionOfId(null);
    setEditReason("");
    setFormOpen(false);
  };

  const openNewForm = () => {
    setEditing(null);
    setCorrectionOfId(null);
    setEditReason("");

    const defaultFund = funds.find(
      (item) => item.is_active && item.is_default
    );

    setForm({
      ...emptyForm(),
      fundId: defaultFund?.id || "",
    });

    setFormOpen(true);
  };

  const openEditForm = (transaction: ChurchFinanceTransaction) => {
    setEditing(transaction);
    setCorrectionOfId(null);
    setEditReason("");

    setForm({
      branchId: transaction.branch_id || "",
      accountId: transaction.account_id,
      categoryId: transaction.category_id,
      fundId: transaction.fund_id,
      transactionDate: transaction.transaction_date,
      amount: String(transaction.amount),
      currencyCode: transaction.currency_code,
      exchangeRate: String(transaction.exchange_rate),
      exchangeRateSource: transaction.exchange_rate_source,
      referenceNumber: transaction.reference_number || "",
      description: transaction.description || "",
      notes: transaction.notes || "",
    });

    setFormOpen(true);
  };

  const openCorrectionForm = (transaction: ChurchFinanceTransaction) => {
    setEditing(null);
    setCorrectionOfId(transaction.id);
    setEditReason("");

    setForm({
      branchId: transaction.branch_id || "",
      accountId: transaction.account_id,
      categoryId: transaction.category_id,
      fundId: transaction.fund_id,
      transactionDate: today(),
      amount: String(transaction.amount),
      currencyCode: transaction.currency_code,
      exchangeRate: String(transaction.exchange_rate),
      exchangeRateSource: transaction.exchange_rate_source,
      referenceNumber: transaction.reference_number || "",
      description: transaction.description || "",
      notes: transaction.notes || "",
    });

    setFormOpen(true);
  };

  const handleAccountChange = (accountId: string) => {
    const account = accounts.find((item) => item.id === accountId);

    setForm((previous) => ({
      ...previous,
      accountId,
      currencyCode: account?.currency_code || "",
      exchangeRate:
        account?.currency_code === baseCurrency ? "1" : previous.exchangeRate,
    }));
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!organizationId) return;

    if (
      !form.accountId ||
      !form.categoryId ||
      !form.fundId ||
      !form.currencyCode ||
      !form.description.trim()
    ) {
      notify("Complete all required transaction fields.", "error");
      return;
    }

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isFinite(exchangeRate) ||
      exchangeRate <= 0
    ) {
      notify("Enter a valid amount and exchange rate.", "error");
      return;
    }

    if (form.currencyCode === baseCurrency && exchangeRate !== 1) {
      notify("The exchange rate must be 1 for the base currency.", "error");
      return;
    }

    if (editing?.status === "posted" && !editReason.trim()) {
      notify("A reason is required when editing a posted transaction.", "error");
      return;
    }

    if (
      selectedAccount &&
      selectedAccount.currency_code !== form.currencyCode
    ) {
      notify("The transaction currency must match the account currency.", "error");
      return;
    }

    const input: ChurchFinanceDraftInput = {
      organizationId,
      branchId: form.branchId || null,
      transactionType,
      accountId: form.accountId,
      categoryId: form.categoryId,
      fundId: form.fundId,
      transactionDate: form.transactionDate,
      amount,
      currencyCode: form.currencyCode,
      exchangeRate,
      exchangeRateSource: form.exchangeRateSource,
      referenceNumber: form.referenceNumber.trim() || null,
      description: form.description.trim(),
      notes: form.notes.trim() || null,
    };

    setSaving(true);

    try {
      if (correctionOfId) {
        await createChurchFinanceCorrection(correctionOfId, input);
        notify("Correction draft created successfully.");
      } else if (editing?.status === "draft") {
        await editChurchFinanceDraft(editing.id, input);
        notify("Draft transaction updated.");
      } else if (editing?.status === "posted") {
        await editChurchFinancePostedTransaction({
          transactionId: editing.id,
          transactionType,
          accountId: input.accountId,
          categoryId: input.categoryId,
          fundId: input.fundId,
          transactionDate: input.transactionDate,
          amount: input.amount,
          currencyCode: input.currencyCode,
          exchangeRate: input.exchangeRate,
          exchangeRateSource: input.exchangeRateSource,
          referenceNumber: input.referenceNumber,
          description: input.description,
          notes: input.notes,
          reason: editReason.trim(),
        });
        notify("Posted transaction updated and audited.");
      } else {
        const requestId = getChurchFinanceRequestId(draftRequestKeyRef);
        await createChurchFinanceDraft(input, requestId);
        draftRequestKeyRef.current = null;
        notify("Transaction draft created successfully.");
      }

      resetForm();
      await loadData();
    } catch (error) {
      console.error("Finance transaction save error:", error);
      notify(
        error instanceof Error ? error.message : "Unable to save transaction.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePost = async (transactionId: string) => {
    if (!window.confirm("Post this transaction? Posted entries require a reason for any later edit.")) {
      return;
    }

    try {
      await postChurchFinanceTransaction(transactionId);
      notify("Transaction posted successfully.");
      await loadData();
    } catch (error) {
      console.error("Finance transaction post error:", error);
      notify(
        error instanceof Error ? error.message : "Unable to post transaction.",
        "error"
      );
    }
  };

  const handleVoid = async () => {
    if (!voidTarget || !voidReason.trim()) {
      notify("A reason is required to void a transaction.", "error");
      return;
    }

    setSaving(true);

    try {
      await voidChurchFinanceTransaction(voidTarget, voidReason.trim());
      notify("Transaction voided. It is now immutable.");
      setVoidTarget(null);
      setVoidReason("");
      await loadData();
    } catch (error) {
      console.error("Finance transaction void error:", error);
      notify(
        error instanceof Error ? error.message : "Unable to void transaction.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const loadHistory = async (transactionId: string) => {
    setHistoryTarget(transactionId);
    setHistoryLoading(true);
    setAuditRecords([]);

    try {
      const { data, error } = await getSupabaseClient()
        .from("church_finance_transaction_audit")
        .select(
          "id, transaction_id, action_type, before_values, after_values, reason, edited_by, edited_at"
        )
        .eq("transaction_id", transactionId)
        .order("edited_at", { ascending: false });

      if (error) throw error;

      setAuditRecords((data || []) as AuditRecord[]);
    } catch (error) {
      console.error("Finance audit history error:", error);
      notify(
        error instanceof Error ? error.message : "Unable to load audit history.",
        "error"
      );
    } finally {
      setHistoryLoading(false);
    }
  };

  const accountName = (id: string) =>
    accounts.find((item) => item.id === id)?.account_name || "Unknown account";

  const categoryName = (id: string) =>
    categories.find((item) => item.id === id)?.category_name || "Unknown category";

  const fundName = (id: string) =>
    funds.find((item) => item.id === id)?.fund_name || "Unknown fund";

  const branchName = (id: string | null) =>
    id
      ? branches.find((item) => item.id === id)?.name || "Branch"
      : "Whole church";

  if (!organizationId) {
    return <p>Please select an organization to manage finance transactions.</p>;
  }

  if (loading) {
    return <p>Loading {heading.toLowerCase()}...</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{heading}</h2>
          <p className="text-sm text-gray-500">
            Record, review and manage {isIncome ? "income" : "expenditure"}.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewForm}
          className="rounded-lg bg-blue-600 px-4 py-2 text-white"
        >
          Record {isIncome ? "Income" : "Expense"}
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold">
              {correctionOfId
                ? "Create Correction Draft"
                : editing
                  ? `Edit ${editing.status} Transaction`
                  : `New ${isIncome ? "Income" : "Expense"} Draft`}
            </h3>

            <button type="button" onClick={resetForm} className="text-sm">
              Cancel
            </button>
          </div>

          {correctionOfId && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              This is a new transaction linked to a voided entry. The original
              voided transaction will remain unchanged.
            </p>
          )}

          {editing?.status === "posted" && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              This posted transaction will retain its historical base currency:
              <strong> {editing.base_currency_code}</strong>. A reason is
              mandatory and the changes will be permanently audited.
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
                    accountId: "",
                    categoryId: "",
                    fundId: "",
                    currencyCode: "",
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
              <span className="text-sm font-medium">Financial Account *</span>
              <select
                required
                value={form.accountId}
                onChange={(event) => handleAccountChange(event.target.value)}
                className="w-full rounded-lg border p-2"
              >
                <option value="">Select account</option>
                {availableAccounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.account_name} ({account.currency_code})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium">Category *</span>
              <select
                required
                value={form.categoryId}
                onChange={(event) => updateForm("categoryId", event.target.value)}
                className="w-full rounded-lg border p-2"
              >
                <option value="">Select category</option>
                {availableCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.category_name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium">Fund *</span>
              <select
                required
                value={form.fundId}
                onChange={(event) => updateForm("fundId", event.target.value)}
                className="w-full rounded-lg border p-2"
              >
                <option value="">Select fund</option>
                {availableFunds.map((fund) => (
                  <option key={fund.id} value={fund.id}>
                    {fund.fund_name} {fund.is_default ? "(Default)" : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium">Transaction Date *</span>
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
              <span className="text-sm font-medium">Amount *</span>
              <input
                required
                min="0.000001"
                step="0.000001"
                type="number"
                value={form.amount}
                onChange={(event) => updateForm("amount", event.target.value)}
                className="w-full rounded-lg border p-2"
              />
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium">Account Currency</span>
              <input
                readOnly
                value={form.currencyCode}
                className="w-full rounded-lg border bg-gray-50 p-2"
              />
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium">
                Exchange Rate (1 {form.currencyCode || "currency"} = ?{" "}
                {baseCurrency || "base currency"})
              </span>
              <input
                required
                min="0.000001"
                step="0.000001"
                type="number"
                value={form.exchangeRate}
                disabled={
                  !form.currencyCode || form.currencyCode === baseCurrency
                }
                onChange={(event) =>
                  updateForm("exchangeRate", event.target.value)
                }
                className="w-full rounded-lg border p-2"
              />
            </label>

            {form.currencyCode !== baseCurrency && form.currencyCode && (
              <label className="space-y-1">
                <span className="text-sm font-medium">Exchange Rate Source</span>
                <select
                  value={form.exchangeRateSource}
                  onChange={(event) =>
                    updateForm(
                      "exchangeRateSource",
                      event.target.value as ChurchFinanceExchangeRateSource
                    )
                  }
                  className="w-full rounded-lg border p-2"
                >
                  <option value="manual">Manual</option>
                  <option value="reference">Reference</option>
                </select>
              </label>
            )}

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
                className="w-full rounded-lg border p-2"
              />
            </label>

            <label className="space-y-1 md:col-span-2">
              <span className="text-sm font-medium">Additional Notes</span>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(event) => updateForm("notes", event.target.value)}
                className="w-full rounded-lg border p-2"
              />
            </label>
          </div>

          {form.currencyCode && baseCurrency && (
            <div className="rounded-lg bg-gray-50 p-3 text-sm">
              <p>
                Reporting currency: <strong>{baseCurrency}</strong>
              </p>
              <p>
                Estimated base amount:{" "}
                <strong>
                  {formatAmount(calculatedBaseAmount, baseCurrency)}
                </strong>
              </p>
              <p className="mt-1 text-gray-500">
                The exchange rate and converted amount are stored with the
                transaction. Historical posted values are not recalculated
                when finance settings change.
              </p>
            </div>
          )}

          {editing?.status === "posted" && (
            <label className="block space-y-1">
              <span className="text-sm font-medium">
                Reason for Editing Posted Transaction *
              </span>
              <textarea
                required
                rows={2}
                value={editReason}
                onChange={(event) => setEditReason(event.target.value)}
                className="w-full rounded-lg border p-2"
              />
            </label>
          )}

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-600 px-5 py-2 text-white disabled:opacity-50"
          >
            {saving
              ? "Saving..."
              : correctionOfId
                ? "Create Correction Draft"
                : editing
                  ? "Save Changes"
                  : "Save Draft"}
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
                event.target.value as "all" | ChurchFinanceTransactionStatus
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
        <table className="w-full min-w-[950px] text-left text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="p-3">Date</th>
              <th className="p-3">Description</th>
              <th className="p-3">Branch</th>
              <th className="p-3">Account</th>
              <th className="p-3">Category / Fund</th>
              <th className="p-3">Amount</th>
              <th className="p-3">Base Amount</th>
              <th className="p-3">Status</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>

          <tbody>
            {visibleTransactions.map((transaction) => (
              <tr key={transaction.id} className="border-t align-top">
                <td className="p-3 whitespace-nowrap">
                  {transaction.transaction_date}
                </td>
                <td className="p-3">
                  <div className="font-medium">{transaction.description}</div>
                  {transaction.reference_number && (
                    <div className="text-xs text-gray-500">
                      Ref: {transaction.reference_number}
                    </div>
                  )}
                  {transaction.correction_of_id && (
                    <div className="text-xs text-amber-700">
                      Correction entry
                    </div>
                  )}
                </td>
                <td className="p-3">{branchName(transaction.branch_id)}</td>
                <td className="p-3">{accountName(transaction.account_id)}</td>
                <td className="p-3">
                  <div>{categoryName(transaction.category_id)}</div>
                  <div className="text-xs text-gray-500">
                    {fundName(transaction.fund_id)}
                  </div>
                </td>
                <td className="p-3 whitespace-nowrap">
                  {formatAmount(transaction.amount, transaction.currency_code)}
                </td>
                <td className="p-3 whitespace-nowrap">
                  {formatAmount(
                    transaction.base_amount,
                    transaction.base_currency_code
                  )}
                </td>
                <td className="p-3">
                  <span className="rounded-full bg-gray-100 px-2 py-1 text-xs">
                    {transaction.status}
                  </span>
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-2">
                    {transaction.status !== "voided" && (
                      <button
                        type="button"
                        onClick={() => openEditForm(transaction)}
                        className="text-blue-600"
                      >
                        Edit
                      </button>
                    )}

                    {transaction.status === "draft" && (
                      <button
                        type="button"
                        onClick={() => void handlePost(transaction.id)}
                        className="text-green-700"
                      >
                        Post
                      </button>
                    )}

                    {transaction.status === "posted" && (
                      <button
                        type="button"
                        onClick={() => {
                          setVoidTarget(transaction.id);
                          setVoidReason("");
                        }}
                        className="text-red-600"
                      >
                        Void
                      </button>
                    )}

                    {transaction.status === "voided" && (
                      <button
                        type="button"
                        onClick={() => openCorrectionForm(transaction)}
                        className="text-blue-600"
                      >
                        Correct
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void loadHistory(transaction.id)}
                      className="text-gray-600"
                    >
                      History
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {visibleTransactions.length === 0 && (
              <tr>
                <td colSpan={9} className="p-6 text-center text-gray-500">
                  No transactions found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {voidTarget && (
        <div className="space-y-3 rounded-xl border border-red-200 p-4">
          <h3 className="font-semibold text-red-700">
            Void Transaction
          </h3>
          <p className="text-sm text-gray-600">
            Voided transactions cannot be edited. A correction must be recorded
            as a new linked transaction.
          </p>
          <textarea
            rows={3}
            required
            value={voidReason}
            onChange={(event) => setVoidReason(event.target.value)}
            placeholder="Enter the reason for voiding this transaction..."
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
            <h3 className="font-semibold">Transaction Audit History</h3>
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
            <p>Loading audit history...</p>
          ) : auditRecords.length === 0 ? (
            <p className="text-sm text-gray-500">
              No audit records are available for this transaction.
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
