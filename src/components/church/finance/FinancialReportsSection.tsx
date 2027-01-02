
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
import {
  getChurchFinanceTransactions,
  type ChurchFinanceTransaction,
} from "../services/churchFinance";
import {
  getChurchFinanceTransfers,
  type ChurchFinanceTransfer,
} from "../services/churchFinanceTransfers";
import type { ChurchBranch } from "../services/churchMembers";
import { loadChurchProfile, type ChurchProfile } from "../services/churchSettings";

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

type LookupItem = {
  id: string;
  name: string;
};

type FinanceSettings = {
  base_currency: string;
};

type SummaryRow = {
  name: string;
  income: number;
  expenses: number;
  balance: number;
};

const today = new Date().toISOString().slice(0, 10);
const firstDay = `${today.slice(0, 7)}-01`;

const money = (amount: number, currency: string) =>
  `${currency} ${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function FinancialReportsSection({
  organizationId,
  showToast,
}: Props) {
  const [churchProfile, setChurchProfile] = useState<ChurchProfile | null>(null);
  useEffect(() => {
    let active = true;
    if (!organizationId) return () => { active = false; };
    void loadChurchProfile(organizationId).then((profile) => {
      if (active) setChurchProfile(profile);
    }).catch((error) => console.error("Unable to load Church report details:", error));
    return () => { active = false; };
  }, [organizationId]);

  const [transactions, setTransactions] = useState<ChurchFinanceTransaction[]>([]);
  const [transfers, setTransfers] = useState<ChurchFinanceTransfer[]>([]);
  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [accounts, setAccounts] = useState<LookupItem[]>([]);
  const [categories, setCategories] = useState<LookupItem[]>([]);
  const [funds, setFunds] = useState<LookupItem[]>([]);
  const [baseCurrency, setBaseCurrency] = useState("GHS");

  const [startDate, setStartDate] = useState(firstDay);
  const [endDate, setEndDate] = useState(today);
  const [branchId, setBranchId] = useState("");
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    if (!organizationId || !supabase) {
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const [
        transactionRows,
        transferRows,
        branchResult,
        accountResult,
        categoryResult,
        fundResult,
        settingsResult,
      ] = await Promise.all([
        getChurchFinanceTransactions({
          organizationId,
          branchId: branchId || undefined,
          status: "posted",
          startDate,
          endDate,
        }),
        getChurchFinanceTransfers({
          organizationId,
          branchId: branchId || undefined,
          status: "posted",
          fromDate: startDate,
          toDate: endDate,
        }),
        supabase.rpc("get_church_finance_branches", {
          p_organization_id: organizationId,
        }),
        supabase
          .from("church_finance_accounts")
          .select("id, account_name")
          .eq("organization_id", organizationId),
        supabase
          .from("church_finance_categories")
          .select("id, category_name")
          .eq("organization_id", organizationId),
        supabase
          .from("church_finance_funds")
          .select("id, fund_name")
          .eq("organization_id", organizationId),
        supabase
          .from("church_finance_settings")
          .select("base_currency")
          .eq("organization_id", organizationId)
          .maybeSingle(),
      ]);

      if (branchResult.error) throw branchResult.error;
      if (accountResult.error) throw accountResult.error;
      if (categoryResult.error) throw categoryResult.error;
      if (fundResult.error) throw fundResult.error;
      if (settingsResult.error) throw settingsResult.error;

      setTransactions(transactionRows);
      setTransfers(transferRows);
      setBranches((branchResult.data ?? []) as ChurchBranch[]);

      setAccounts(
        (accountResult.data ?? []).map((item: any) => ({
          id: item.id,
          name: item.account_name,
        })),
      );

      setCategories(
        (categoryResult.data ?? []).map((item: any) => ({
          id: item.id,
          name: item.category_name,
        })),
      );

      setFunds(
        (fundResult.data ?? []).map((item: any) => ({
          id: item.id,
          name: item.fund_name,
        })),
      );

      const settings = settingsResult.data as FinanceSettings | null;
      setBaseCurrency(settings?.base_currency ?? "GHS");
    } catch (error) {
      console.error("Financial report loading error:", error);
      showToast?.(
        error instanceof Error
          ? error.message
          : "Unable to load financial reports.",
        "error",
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId, branchId, startDate, endDate, showToast]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const accountNames = useMemo(
    () => new Map(accounts.map((item) => [item.id, item.name])),
    [accounts],
  );

  const categoryNames = useMemo(
    () => new Map(categories.map((item) => [item.id, item.name])),
    [categories],
  );

  const fundNames = useMemo(
    () => new Map(funds.map((item) => [item.id, item.name])),
    [funds],
  );

  const totals = useMemo(() => {
    const income = transactions
      .filter((item) => item.transaction_type === "income")
      .reduce((sum, item) => sum + Number(item.base_amount), 0);

    const expenses = transactions
      .filter((item) => item.transaction_type === "expense")
      .reduce((sum, item) => sum + Number(item.base_amount), 0);

    return {
      income,
      expenses,
      balance: income - expenses,
    };
  }, [transactions]);

  const transferTotals = useMemo(() => {
    return transfers.reduce(
      (result, item) => ({
        transferredOut:
          result.transferredOut + Number(item.from_base_amount),
        transferredIn:
          result.transferredIn + Number(item.to_base_amount),
      }),
      { transferredOut: 0, transferredIn: 0 },
    );
  }, [transfers]);

  const currencyBreakdown = useMemo(() => {
    const result = new Map<string, { income: number; expenses: number }>();

    transactions.forEach((item) => {
      const current = result.get(item.currency_code) ?? {
        income: 0,
        expenses: 0,
      };

      if (item.transaction_type === "income") {
        current.income += Number(item.amount);
      } else {
        current.expenses += Number(item.amount);
      }

      result.set(item.currency_code, current);
    });

    return Array.from(result.entries()).map(([currency, values]) => ({
      currency,
      ...values,
      balance: values.income - values.expenses,
    }));
  }, [transactions]);

  const groupedTotals = useCallback((
    key: "category_id" | "fund_id",
    names: Map<string, string>,
  ): SummaryRow[] => {
    const result = new Map<string, { income: number; expenses: number }>();

    transactions.forEach((item) => {
      const id = item[key];
      const current = result.get(id) ?? { income: 0, expenses: 0 };

      if (item.transaction_type === "income") {
        current.income += Number(item.base_amount);
      } else {
        current.expenses += Number(item.base_amount);
      }

      result.set(id, current);
    });

    return Array.from(result.entries()).map(([id, values]) => ({
      name: names.get(id) ?? "Unspecified",
      ...values,
      balance: values.income - values.expenses,
    }));
  }, [transactions]);

  const accountMovements = useMemo(() => {
    const result = new Map<
      string,
      {
        income: number;
        expenses: number;
        transfersIn: number;
        transfersOut: number;
      }
    >();

    const getMovement = (accountId: string) => {
      if (!result.has(accountId)) {
        result.set(accountId, {
          income: 0,
          expenses: 0,
          transfersIn: 0,
          transfersOut: 0,
        });
      }

      return result.get(accountId)!;
    };

    transactions.forEach((item) => {
      const movement = getMovement(item.account_id);

      if (item.transaction_type === "income") {
        movement.income += Number(item.base_amount);
      } else {
        movement.expenses += Number(item.base_amount);
      }
    });

    transfers.forEach((item) => {
      const source = getMovement(item.from_account_id);
      const destination = getMovement(item.to_account_id);

      source.transfersOut += Number(item.from_base_amount);
      destination.transfersIn += Number(item.to_base_amount);
    });

    return accounts.map((account) => {
      const movement = getMovement(account.id);

      return {
        name: account.name,
        ...movement,
        balance:
          movement.income +
          movement.transfersIn -
          movement.expenses -
          movement.transfersOut,
      };
    });
  }, [accounts, transactions, transfers]);

  const categoryTotals = useMemo(
    () => groupedTotals("category_id", categoryNames),
    [groupedTotals, categoryNames],
  );

  const fundTotals = useMemo(
    () => groupedTotals("fund_id", fundNames),
    [groupedTotals, fundNames],
  );

  if (!organizationId) {
    return <p>A Church organization is required to view financial reports.</p>;
  }

  const renderSummary = (
    title: string,
    rows: SummaryRow[],
  ) => (
    <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <h3 className="mb-3 font-semibold text-gray-900">{title}</h3>

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="p-3 text-left">Name</th>
              <th className="p-3 text-right">Income</th>
              <th className="p-3 text-right">Expenses</th>
              <th className="p-3 text-right">Net</th>
            </tr>
          </thead>

          <tbody className="divide-y">
            {rows.map((row, index) => (
              <tr key={`${row.name}-${index}`}>
                <td className="p-3">{row.name}</td>
                <td className="p-3 text-right">
                  {money(row.income, baseCurrency)}
                </td>
                <td className="p-3 text-right">
                  {money(row.expenses, baseCurrency)}
                </td>
                <td className="p-3 text-right font-medium">
                  {money(row.balance, baseCurrency)}
                </td>
              </tr>
            ))}

            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="p-4 text-center text-gray-500">
                  No posted transactions in this period.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <div className="space-y-6">
      <div className="hidden items-center gap-4 border-b border-gray-300 pb-4 print:flex">
        {churchProfile?.logo_url && <img src={churchProfile.logo_url} alt="Church logo" className="h-16 w-16 object-contain" />}
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{churchProfile?.name || "Church"}</h1>
          <p className="text-sm text-gray-700">{[churchProfile?.address, churchProfile?.city, churchProfile?.region, churchProfile?.country].filter(Boolean).join(", ")}</p>
          <p className="text-sm text-gray-700">{[churchProfile?.phone, churchProfile?.email, churchProfile?.website].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">
            Financial Reports
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Posted income, expenses, account movements and transfers.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white print:hidden"
        >
          Print Report
        </button>
      </div>

      <section className="rounded-xl border border-gray-200 bg-white p-5 print:hidden">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm font-medium">
              Start date
            </label>
            <input
              type="date"
              value={startDate}
              max={endDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">
              End date
            </label>
            <input
              type="date"
              value={endDate}
              min={startDate}
              onChange={(event) => setEndDate(event.target.value)}
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Branch</label>
            <select
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              className="w-full rounded-lg border px-3 py-2"
            >
              <option value="">Whole church</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {loading ? (
        <p className="text-sm text-gray-500">
          Loading financial report...
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              { title: "Total Income", value: totals.income },
              { title: "Total Expenses", value: totals.expenses },
              { title: "Net Income / Expenditure", value: totals.balance },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-xl border bg-white p-5 shadow-sm"
              >
                <p className="text-sm text-gray-500">{item.title}</p>
                <p className="mt-2 text-2xl font-bold text-gray-900">
                  {money(item.value, baseCurrency)}
                </p>
              </div>
            ))}
          </div>

          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <h3 className="font-semibold">Original Currency Breakdown</h3>

            <div className="mt-3 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="p-3 text-left">Currency</th>
                    <th className="p-3 text-right">Income</th>
                    <th className="p-3 text-right">Expenses</th>
                    <th className="p-3 text-right">Net</th>
                  </tr>
                </thead>

                <tbody className="divide-y">
                  {currencyBreakdown.map((row) => (
                    <tr key={row.currency}>
                      <td className="p-3">{row.currency}</td>
                      <td className="p-3 text-right">
                        {money(row.income, row.currency)}
                      </td>
                      <td className="p-3 text-right">
                        {money(row.expenses, row.currency)}
                      </td>
                      <td className="p-3 text-right">
                        {money(row.balance, row.currency)}
                      </td>
                    </tr>
                  ))}

                  {currencyBreakdown.length === 0 && (
                    <tr>
                      <td colSpan={4} className="p-4 text-center text-gray-500">
                        No posted transactions.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <h3 className="font-semibold">Account Net Movement</h3>
            <p className="mt-1 text-sm text-gray-500">
              Movement during the selected period, including posted transfers.
              These are not lifetime or current balances.
            </p>

            <div className="mt-3 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="p-3 text-left">Account</th>
                    <th className="p-3 text-right">Income</th>
                    <th className="p-3 text-right">Expenses</th>
                    <th className="p-3 text-right">Transfers In</th>
                    <th className="p-3 text-right">Transfers Out</th>
                    <th className="p-3 text-right">Net Movement</th>
                  </tr>
                </thead>

                <tbody className="divide-y">
                  {accountMovements.map((row, index) => (
                    <tr key={`${row.name}-${index}`}>
                      <td className="p-3">{row.name}</td>
                      <td className="p-3 text-right">
                        {money(row.income, baseCurrency)}
                      </td>
                      <td className="p-3 text-right">
                        {money(row.expenses, baseCurrency)}
                      </td>
                      <td className="p-3 text-right">
                        {money(row.transfersIn, baseCurrency)}
                      </td>
                      <td className="p-3 text-right">
                        {money(row.transfersOut, baseCurrency)}
                      </td>
                      <td className="p-3 text-right font-semibold">
                        {money(row.balance, baseCurrency)}
                      </td>
                    </tr>
                  ))}

                  {accountMovements.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-4 text-center text-gray-500">
                        No accounts available.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <h3 className="font-semibold">Posted Transfer Summary</h3>
            <p className="mt-1 text-sm text-gray-500">
              Transfers are reported separately and are not counted as income
              or expenditure.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg bg-gray-50 p-4">
                <p className="text-sm text-gray-500">Total Transferred Out</p>
                <p className="mt-2 text-xl font-bold">
                  {money(transferTotals.transferredOut, baseCurrency)}
                </p>
              </div>

              <div className="rounded-lg bg-gray-50 p-4">
                <p className="text-sm text-gray-500">Total Transferred In</p>
                <p className="mt-2 text-xl font-bold">
                  {money(transferTotals.transferredIn, baseCurrency)}
                </p>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="p-3 text-left">Date</th>
                    <th className="p-3 text-left">Description</th>
                    <th className="p-3 text-left">From Account</th>
                    <th className="p-3 text-left">To Account</th>
                    <th className="p-3 text-right">Amount Out</th>
                    <th className="p-3 text-right">Amount In</th>
                    <th className="p-3 text-right">Exchange Rate</th>
                  </tr>
                </thead>

                <tbody className="divide-y">
                  {transfers.map((item) => (
                    <tr key={item.id}>
                      <td className="p-3">{item.transaction_date}</td>
                      <td className="p-3">
                        {item.description}
                        {item.reference_number && (
                          <span className="block text-xs text-gray-500">
                            Ref: {item.reference_number}
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        {accountNames.get(item.from_account_id) ?? "Account"}
                      </td>
                      <td className="p-3">
                        {accountNames.get(item.to_account_id) ?? "Account"}
                      </td>
                      <td className="p-3 text-right">
                        {money(Number(item.from_amount), item.from_currency_code)}
                        <span className="block text-xs text-gray-500">
                          {money(Number(item.from_base_amount), baseCurrency)}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {money(Number(item.to_amount), item.to_currency_code)}
                        <span className="block text-xs text-gray-500">
                          {money(Number(item.to_base_amount), baseCurrency)}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {Number(item.exchange_rate).toLocaleString(undefined, {
                          maximumFractionDigits: 8,
                        })}
                      </td>
                    </tr>
                  ))}

                  {transfers.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-4 text-center text-gray-500">
                        No posted transfers in this period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {renderSummary("Category Summary", categoryTotals)}
          {renderSummary("Fund Summary", fundTotals)}

          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <h3 className="font-semibold">Posted Transaction Details</h3>

            <div className="mt-3 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="p-3 text-left">Date</th>
                    <th className="p-3 text-left">Description</th>
                    <th className="p-3 text-left">Account</th>
                    <th className="p-3 text-left">Type</th>
                    <th className="p-3 text-right">Original Amount</th>
                    <th className="p-3 text-right">Base Amount</th>
                  </tr>
                </thead>

                <tbody className="divide-y">
                  {transactions.map((item) => (
                    <tr key={item.id}>
                      <td className="p-3">{item.transaction_date}</td>
                      <td className="p-3">{item.description}</td>
                      <td className="p-3">
                        {accountNames.get(item.account_id) ?? "Account"}
                      </td>
                      <td className="p-3 capitalize">
                        {item.transaction_type}
                      </td>
                      <td className="p-3 text-right">
                        {money(Number(item.amount), item.currency_code)}
                      </td>
                      <td className="p-3 text-right">
                        {money(Number(item.base_amount), baseCurrency)}
                      </td>
                    </tr>
                  ))}

                  {transactions.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-4 text-center text-gray-500">
                        No posted transactions in this period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
