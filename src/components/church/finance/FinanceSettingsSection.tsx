
import { useCallback, useEffect, useState } from "react";
import { getSupabaseClient } from "../../../lib/supabaseClient";

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

type FinanceSettings = {
  organization_id: string;
  base_currency: string;
  financial_year_start_month: number;
};

type FinanceCurrency = {
  id: string;
  organization_id: string;
  currency_code: string;
  currency_name: string;
  currency_symbol: string;
  is_active: boolean;
};

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export default function FinanceSettingsSection({
  organizationId,
  showToast,
}: Props) {
  const [settings, setSettings] = useState<FinanceSettings | null>(null);
  const [currencies, setCurrencies] = useState<FinanceCurrency[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingCurrency, setSavingCurrency] = useState(false);

  const [baseCurrency, setBaseCurrency] = useState("");
  const [financialYearMonth, setFinancialYearMonth] = useState("1");

  const [currencyCode, setCurrencyCode] = useState("");
  const [currencyName, setCurrencyName] = useState("");
  const [currencySymbol, setCurrencySymbol] = useState("");

  const loadData = useCallback(async () => {
    if (!organizationId) {
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const [settingsResult, currenciesResult] = await Promise.all([
        getSupabaseClient()
          .from("church_finance_settings")
          .select(
            "organization_id, base_currency, financial_year_start_month"
          )
          .eq("organization_id", organizationId)
          .maybeSingle(),

        getSupabaseClient()
          .from("church_finance_currencies")
          .select(
            "id, organization_id, currency_code, currency_name, currency_symbol, is_active"
          )
          .eq("organization_id", organizationId)
          .order("currency_code", { ascending: true }),
      ]);

      if (settingsResult.error) throw settingsResult.error;
      if (currenciesResult.error) throw currenciesResult.error;

      const loadedSettings = settingsResult.data as FinanceSettings | null;
      const loadedCurrencies =
        (currenciesResult.data ?? []) as FinanceCurrency[];

      setSettings(loadedSettings);
      setCurrencies(loadedCurrencies);

      if (loadedSettings) {
        setBaseCurrency(loadedSettings.base_currency);
        setFinancialYearMonth(
          String(loadedSettings.financial_year_start_month)
        );
      } else {
        setBaseCurrency("");
        setFinancialYearMonth("1");
      }
    } catch (error) {
      console.error("Error loading church finance settings:", error);
      showToast?.("Unable to load Finance Settings.", "error");
    } finally {
      setLoading(false);
    }
  }, [organizationId, showToast]);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      await loadData();
    };

    if (!cancelled) {
      void run();
    }

    return () => {
      cancelled = true;
    };
  }, [loadData]);

  const saveSettings = async () => {
    if (!organizationId) return;

    const normalizedCurrency = baseCurrency.trim().toUpperCase();
    const month = Number(financialYearMonth);

    if (!/^[A-Z]{3}$/.test(normalizedCurrency)) {
      showToast?.("Select a valid three-letter base currency code.", "error");
      return;
    }

    if (!currencies.some(
      (currency) =>
        currency.currency_code === normalizedCurrency && currency.is_active
    )) {
      showToast?.(
        "Add and activate the base currency before saving Finance Settings.",
        "error"
      );
      return;
    }

    if (!Number.isInteger(month) || month < 1 || month > 12) {
      showToast?.("Select a valid financial year start month.", "error");
      return;
    }

    setSavingSettings(true);

    try {
      const { data: userResult, error: userError } =
        await getSupabaseClient().auth.getUser();

      if (userError) throw userError;

      const userId = userResult.user?.id;

      if (!userId) {
        throw new Error("Your authenticated user could not be identified.");
      }

      const { error } = await getSupabaseClient()
        .from("church_finance_settings")
        .upsert(
          {
            organization_id: organizationId,
            base_currency: normalizedCurrency,
            financial_year_start_month: month,
            updated_by: userId,
            updated_at: new Date().toISOString(),
            ...(!settings ? { created_by: userId } : {}),
          },
          { onConflict: "organization_id" }
        );

      if (error) throw error;

      showToast?.("Finance Settings saved successfully.", "success");
      await loadData();
    } catch (error) {
      console.error("Error saving church finance settings:", error);
      showToast?.(
        error instanceof Error
          ? error.message
          : "Unable to save Finance Settings.",
        "error"
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const addCurrency = async () => {
    if (!organizationId) return;

    const code = currencyCode.trim().toUpperCase();
    const name = currencyName.trim();
    const symbol = currencySymbol.trim();

    if (!/^[A-Z]{3}$/.test(code)) {
      showToast?.("Currency code must contain exactly three letters.", "error");
      return;
    }

    if (!name || name.length > 100) {
      showToast?.("Enter a currency name of up to 100 characters.", "error");
      return;
    }

    if (!symbol || symbol.length > 10) {
      showToast?.("Enter a currency symbol of up to 10 characters.", "error");
      return;
    }

    if (currencies.some((currency) => currency.currency_code === code)) {
      showToast?.("This currency has already been added.", "error");
      return;
    }

    setSavingCurrency(true);

    try {
      const { data: userResult, error: userError } =
        await getSupabaseClient().auth.getUser();

      if (userError) throw userError;

      const userId = userResult.user?.id;

      if (!userId) {
        throw new Error("Your authenticated user could not be identified.");
      }

      const { error } = await getSupabaseClient()
        .from("church_finance_currencies")
        .insert({
          organization_id: organizationId,
          currency_code: code,
          currency_name: name,
          currency_symbol: symbol,
          is_active: true,
          created_by: userId,
        });

      if (error) throw error;

      setCurrencyCode("");
      setCurrencyName("");
      setCurrencySymbol("");

      showToast?.("Currency added successfully.", "success");
      await loadData();
    } catch (error) {
      console.error("Error adding church currency:", error);
      showToast?.(
        error instanceof Error ? error.message : "Unable to add currency.",
        "error"
      );
    } finally {
      setSavingCurrency(false);
    }
  };

  const toggleCurrency = async (currency: FinanceCurrency) => {
    if (!organizationId) return;

    if (
      currency.is_active &&
      currency.currency_code === baseCurrency
    ) {
      showToast?.(
        "The base reporting currency cannot be deactivated.",
        "error"
      );
      return;
    }

    try {
      const { error } = await getSupabaseClient()
        .from("church_finance_currencies")
        .update({ is_active: !currency.is_active })
        .eq("organization_id", organizationId)
        .eq("id", currency.id);

      if (error) throw error;

      showToast?.(
        currency.is_active ? "Currency deactivated." : "Currency activated.",
        "success"
      );

      await loadData();
    } catch (error) {
      console.error("Error updating currency status:", error);
      showToast?.("Unable to update currency status.", "error");
    }
  };

  if (!organizationId) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
        <p className="text-sm text-amber-800">
          A Church organization is required to manage Finance Settings.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <p className="text-sm text-gray-500">
          Loading Finance Settings...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-900">
          Finance Settings
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Configure the church reporting currency, financial year and
          supported transaction currencies.
        </p>
      </div>

      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 className="font-semibold text-gray-900">
          Reporting Configuration
        </h3>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Base reporting currency
            </label>
            <select
              value={baseCurrency}
              onChange={(event) => setBaseCurrency(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="">Select currency</option>
              {currencies
                .filter((currency) => currency.is_active)
                .map((currency) => (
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
              Financial year starts
            </label>
            <select
              value={financialYearMonth}
              onChange={(event) =>
                setFinancialYearMonth(event.target.value)
              }
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              {MONTHS.map((month, index) => (
                <option key={month} value={String(index + 1)}>
                  {month}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={saveSettings}
          disabled={savingSettings}
          className="mt-5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {savingSettings ? "Saving..." : "Save Finance Settings"}
        </button>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 className="font-semibold text-gray-900">
          Supported Currencies
        </h3>

        <p className="mt-1 text-sm text-gray-500">
          Add currencies in which the church may receive or spend money.
          Deactivating a currency preserves existing financial records.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            value={currencyCode}
            onChange={(event) => setCurrencyCode(event.target.value)}
            placeholder="Code (e.g. GHS)"
            maxLength={3}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm uppercase"
          />

          <input
            value={currencyName}
            onChange={(event) => setCurrencyName(event.target.value)}
            placeholder="Currency name"
            maxLength={100}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />

          <input
            value={currencySymbol}
            onChange={(event) => setCurrencySymbol(event.target.value)}
            placeholder="Symbol (e.g. GH₵)"
            maxLength={10}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="button"
          onClick={addCurrency}
          disabled={savingCurrency}
          className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {savingCurrency ? "Adding..." : "Add Currency"}
        </button>

        <div className="mt-5 overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-600">
                  Code
                </th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">
                  Currency
                </th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">
                  Symbol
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
              {currencies.map((currency) => (
                <tr key={currency.id}>
                  <td className="px-4 py-3 font-medium text-gray-900">
                    {currency.currency_code}
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {currency.currency_name}
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {currency.currency_symbol}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        currency.is_active
                          ? "rounded-full bg-green-100 px-2 py-1 text-xs font-medium text-green-700"
                          : "rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-600"
                      }
                    >
                      {currency.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void toggleCurrency(currency)}
                      className="text-sm font-medium text-blue-600 hover:text-blue-800"
                    >
                      {currency.is_active ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}

              {currencies.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-6 text-center text-gray-500"
                  >
                    No currencies have been added yet.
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
