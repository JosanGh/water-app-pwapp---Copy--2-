
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
import type { ChurchBranch } from "../services/churchMembers";

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

type FinanceCurrency = {
  id: string;
  currency_code: string;
  currency_name: string;
  currency_symbol: string;
  is_active: boolean;
};

type FinanceAccount = {
  id: string;
  organization_id: string;
  branch_id: string | null;
  account_name: string;
  account_type: "cash" | "bank" | "mobile_money" | "other";
  currency_code: string;
  account_number: string | null;
  institution_name: string | null;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

const ACCOUNT_TYPES = [
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank" },
  { value: "mobile_money", label: "Mobile Money" },
  { value: "other", label: "Other" },
] as const;

export default function FinanceAccountsSection({
  organizationId,
  showToast,
}: Props) {
  const [accounts, setAccounts] = useState<FinanceAccount[]>([]);
  const [currencies, setCurrencies] = useState<FinanceCurrency[]>([]);
  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [accountName, setAccountName] = useState("");
  const [accountType, setAccountType] =
    useState<FinanceAccount["account_type"]>("cash");
  const [currencyCode, setCurrencyCode] = useState("");
  const [branchId, setBranchId] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [institutionName, setInstitutionName] = useState("");
  const [description, setDescription] = useState("");

  const activeCurrencies = useMemo(
    () => currencies.filter((currency) => currency.is_active),
    [currencies],
  );

  const branchNames = useMemo(
    () => new Map(branches.map((branch) => [branch.id, branch.name])),
    [branches],
  );

  const loadData = useCallback(async () => {
    if (!organizationId || !supabase) {
        setLoading(false);
        return;
    }

    setLoading(true);

    try {
        const [accountsResult, currenciesResult, branchesResult] =
        await Promise.all([
            supabase
            .from("church_finance_accounts")
            .select(
                "id, organization_id, branch_id, account_name, account_type, currency_code, account_number, institution_name, description, is_active, created_at, updated_at",
            )
            .eq("organization_id", organizationId)
            .order("account_name", { ascending: true }),

            supabase
            .from("church_finance_currencies")
            .select(
                "id, currency_code, currency_name, currency_symbol, is_active",
            )
            .eq("organization_id", organizationId)
            .order("currency_code", { ascending: true }),

            supabase.rpc("get_church_finance_branches", {
            p_organization_id: organizationId,
            }),
        ]);

        if (accountsResult.error) throw accountsResult.error;
        if (currenciesResult.error) throw currenciesResult.error;

        setAccounts((accountsResult.data ?? []) as FinanceAccount[]);

        const loadedCurrencies =
        (currenciesResult.data ?? []) as FinanceCurrency[];

        setCurrencies(loadedCurrencies);

        if (!currencyCode || !loadedCurrencies.some(
        (currency) =>
            currency.currency_code === currencyCode && currency.is_active,
        )) {
        setCurrencyCode(
            loadedCurrencies.find((currency) => currency.is_active)
            ?.currency_code ?? "",
        );
        }

        if (branchesResult.error) {
        console.error(
            "Unable to load finance branches:",
            branchesResult.error,
        );
        setBranches([]);
        showToast?.("Unable to load active branches.", "error");
        } else {
        setBranches((branchesResult.data ?? []) as ChurchBranch[]);
        }
    } catch (error) {
        console.error("Error loading finance accounts:", error);
        showToast?.(
        error instanceof Error
            ? error.message
            : "Unable to load Finance Accounts.",
        "error",
        );
    } finally {
        setLoading(false);
    }
  }, [organizationId, showToast, currencyCode]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resetForm = () => {
    setAccountName("");
    setAccountType("cash");
    setCurrencyCode(activeCurrencies[0]?.currency_code ?? "");
    setBranchId("");
    setAccountNumber("");
    setInstitutionName("");
    setDescription("");
  };

  const addAccount = async () => {
    if (!organizationId) return;

    if (!supabase) {
      showToast?.("Supabase is not configured.", "error");
      return;
    }

    const normalizedName = accountName.trim();
    const normalizedNumber = accountNumber.trim();
    const normalizedInstitution = institutionName.trim();
    const normalizedDescription = description.trim();

    if (!normalizedName || normalizedName.length > 150) {
      showToast?.(
        "Enter an account name of up to 150 characters.",
        "error",
      );
      return;
    }

    if (
      !activeCurrencies.some(
        (currency) => currency.currency_code === currencyCode,
      )
    ) {
      showToast?.(
        "Select an active supported currency.",
        "error",
      );
      return;
    }

    if (branchId && !branches.some((branch) => branch.id === branchId)) {
      showToast?.("Select a valid active branch.", "error");
      return;
    }

    setSaving(true);

    try {
      const { data: userResult, error: userError } =
        await supabase.auth.getUser();

      if (userError) throw userError;

      const userId = userResult.user?.id;

      if (!userId) {
        throw new Error("Your authenticated user could not be identified.");
      }

      const { error } = await supabase
        .from("church_finance_accounts")
        .insert({
          organization_id: organizationId,
          branch_id: branchId || null,
          account_name: normalizedName,
          account_type: accountType,
          currency_code: currencyCode,
          account_number: normalizedNumber || null,
          institution_name: normalizedInstitution || null,
          description: normalizedDescription || null,
          created_by: userId,
          updated_by: userId,
        });

      if (error) throw error;

      showToast?.("Finance account added successfully.", "success");
      resetForm();
      await loadData();
    } catch (error) {
      console.error("Error creating finance account:", error);
      showToast?.(
        error instanceof Error
          ? error.message
          : "Unable to create finance account.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleAccountStatus = async (account: FinanceAccount) => {
    if (!organizationId || !supabase) return;

    try {
      const { data: userResult, error: userError } =
        await supabase.auth.getUser();

      if (userError) throw userError;

      const userId = userResult.user?.id;

      if (!userId) {
        throw new Error("Your authenticated user could not be identified.");
      }

      const { error } = await supabase
        .from("church_finance_accounts")
        .update({
          is_active: !account.is_active,
          updated_by: userId,
          updated_at: new Date().toISOString(),
        })
        .eq("organization_id", organizationId)
        .eq("id", account.id);

      if (error) throw error;

      showToast?.(
        account.is_active
          ? "Account deactivated."
          : "Account activated.",
        "success",
      );

      await loadData();
    } catch (error) {
      console.error("Error updating finance account:", error);
      showToast?.(
        error instanceof Error
          ? error.message
          : "Unable to update account status.",
        "error",
      );
    }
  };

  if (!organizationId) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
        <p className="text-sm text-amber-800">
          A Church organization is required to manage Finance Accounts.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <p className="text-sm text-gray-500">
          Loading Finance Accounts...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-900">
          Finance Accounts
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Manage the church's cash, bank and mobile-money accounts.
        </p>
      </div>

      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 className="font-semibold text-gray-900">
          Add Financial Account
        </h3>

        {activeCurrencies.length === 0 && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            No active currencies are available. Add and activate a currency
            in Finance Settings before creating an account.
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Account name *
            </label>
            <input
              value={accountName}
              onChange={(event) => setAccountName(event.target.value)}
              maxLength={150}
              placeholder="e.g. Main Church Bank Account"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Account type *
            </label>
            <select
              value={accountType}
              onChange={(event) =>
                setAccountType(
                  event.target.value as FinanceAccount["account_type"],
                )
              }
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              {ACCOUNT_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Account currency *
            </label>
            <select
              value={currencyCode}
              onChange={(event) => setCurrencyCode(event.target.value)}
              disabled={activeCurrencies.length === 0}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-100"
            >
              <option value="">Select currency</option>
              {activeCurrencies.map((currency) => (
                <option
                  key={currency.id}
                  value={currency.currency_code}
                >
                  {currency.currency_code} — {currency.currency_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Branch
            </label>
            <select
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="">Whole church / organization</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Account number
            </label>
            <input
              value={accountNumber}
              onChange={(event) => setAccountNumber(event.target.value)}
              maxLength={100}
              placeholder="Optional"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Institution name
            </label>
            <input
              value={institutionName}
              onChange={(event) => setInstitutionName(event.target.value)}
              maxLength={150}
              placeholder="Bank or mobile-money provider"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Description
            </label>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              placeholder="Optional account details"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => void addAccount()}
          disabled={saving || activeCurrencies.length === 0}
          className="mt-5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Saving..." : "Add Account"}
        </button>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 className="font-semibold text-gray-900">
          Registered Accounts
        </h3>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-600">
                  Account
                </th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">
                  Type
                </th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">
                  Currency
                </th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">
                  Branch
                </th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">
                  Status
                </th>
                <th className="px-4 py-3 text-right font-medium text-gray-600">
                  Action
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {accounts.map((account) => (
                <tr key={account.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900">
                      {account.account_name}
                    </p>
                    {account.institution_name && (
                      <p className="mt-1 text-xs text-gray-500">
                        {account.institution_name}
                      </p>
                    )}
                    {account.account_number && (
                      <p className="mt-1 text-xs text-gray-500">
                        {account.account_number}
                      </p>
                    )}
                  </td>

                  <td className="px-4 py-3 capitalize text-gray-700">
                    {account.account_type.replace("_", " ")}
                  </td>

                  <td className="px-4 py-3 text-gray-700">
                    {account.currency_code}
                  </td>

                  <td className="px-4 py-3 text-gray-700">
                    {account.branch_id
                      ? branchNames.get(account.branch_id) ?? "Branch"
                      : "Whole church"}
                  </td>

                  <td className="px-4 py-3">
                    <span
                      className={
                        account.is_active
                          ? "rounded-full bg-green-100 px-2 py-1 text-xs font-medium text-green-700"
                          : "rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-600"
                      }
                    >
                      {account.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>

                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void toggleAccountStatus(account)}
                      className="text-sm font-medium text-blue-600 hover:text-blue-800"
                    >
                      {account.is_active ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}

              {accounts.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-6 text-center text-gray-500"
                  >
                    No financial accounts have been registered.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
