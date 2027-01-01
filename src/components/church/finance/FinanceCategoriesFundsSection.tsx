
import React, { useCallback, useEffect, useState } from "react";
import { getSupabaseClient } from "../../../lib/supabaseClient";
import {
  getChurchBranches,
  type ChurchBranch,
} from "../services/churchMembers";

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

type Category = {
  id: string;
  organization_id: string;
  branch_id: string | null;
  category_type: "income" | "expense";
  category_name: string;
  description: string | null;
  is_active: boolean;
};

type Fund = {
  id: string;
  organization_id: string;
  branch_id: string | null;
  fund_name: string;
  fund_type: "general" | "designated";
  description: string | null;
  is_default: boolean;
  is_active: boolean;
};

type Tab = "income" | "expense" | "funds";

export default function FinanceCategoriesFundsSection({
  organizationId,
  showToast,
}: Props) {
  const [tab, setTab] = useState<Tab>("income");
  const [categories, setCategories] = useState<Category[]>([]);
  const [funds, setFunds] = useState<Fund[]>([]);
  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [editingFund, setEditingFund] = useState<Fund | null>(null);

  const [categoryName, setCategoryName] = useState("");
  const [categoryDescription, setCategoryDescription] = useState("");
  const [categoryBranch, setCategoryBranch] = useState("");

  const [fundName, setFundName] = useState("");
  const [fundDescription, setFundDescription] = useState("");
  const [fundBranch, setFundBranch] = useState("");
  const [fundType, setFundType] = useState<"general" | "designated">(
    "designated"
  );
  const [fundDefault, setFundDefault] = useState(false);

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
      const [categoryResult, fundResult, branchResult] = await Promise.all([
        getSupabaseClient()
          .from("church_finance_categories")
          .select("*")
          .eq("organization_id", organizationId)
          .order("category_name"),

        getSupabaseClient()
          .from("church_finance_funds")
          .select("*")
          .eq("organization_id", organizationId)
          .order("fund_name"),

        getChurchBranches(organizationId),
      ]);

      if (categoryResult.error) throw categoryResult.error;
      if (fundResult.error) throw fundResult.error;

      setCategories((categoryResult.data || []) as Category[]);
      setFunds((fundResult.data || []) as Fund[]);
      setBranches(branchResult || []);
    } catch (error) {
      console.error("Finance categories and funds load error:", error);
      notify(
        error instanceof Error
          ? error.message
          : "Unable to load finance categories and funds.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resetCategoryForm = () => {
    setEditingCategory(null);
    setCategoryName("");
    setCategoryDescription("");
    setCategoryBranch("");
  };

  const resetFundForm = () => {
    setEditingFund(null);
    setFundName("");
    setFundDescription("");
    setFundBranch("");
    setFundType("designated");
    setFundDefault(false);
  };

  const saveCategory = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!organizationId || !categoryName.trim()) {
      notify("Enter a category name.", "error");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        organization_id: organizationId,
        branch_id: categoryBranch || null,
        category_type: tab as "income" | "expense",
        category_name: categoryName.trim(),
        description: categoryDescription.trim() || null,
      };

      const query = editingCategory
        ? getSupabaseClient()
            .from("church_finance_categories")
            .update(payload)
            .eq("organization_id", organizationId)
            .eq("id", editingCategory.id)
        : getSupabaseClient().from("church_finance_categories").insert(payload);

      const { error } = await query;
      if (error) throw error;

      notify(editingCategory ? "Category updated." : "Category created.");
      resetCategoryForm();
      await loadData();
    } catch (error) {
      console.error("Finance category save error:", error);
      notify(
        error instanceof Error ? error.message : "Unable to save category.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const saveFund = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!organizationId || !fundName.trim()) {
      notify("Enter a fund name.", "error");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        organization_id: organizationId,
        branch_id: fundBranch || null,
        fund_name: fundName.trim(),
        fund_type: fundType,
        description: fundDescription.trim() || null,
        is_default: fundDefault,
      };

      const query = editingFund
        ? getSupabaseClient()
            .from("church_finance_funds")
            .update(payload)
            .eq("organization_id", organizationId)
            .eq("id", editingFund.id)
        : getSupabaseClient().from("church_finance_funds").insert(payload);

      const { error } = await query;
      if (error) throw error;

      notify(editingFund ? "Fund updated." : "Fund created.");
      resetFundForm();
      await loadData();
    } catch (error) {
      console.error("Finance fund save error:", error);
      notify(
        error instanceof Error ? error.message : "Unable to save fund.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleCategory = async (category: Category) => {
    try {
      const { error } = await getSupabaseClient()
        .from("church_finance_categories")
        .update({ is_active: !category.is_active })
        .eq("organization_id", category.organization_id)
        .eq("id", category.id);

      if (error) throw error;

      notify(
        category.is_active ? "Category deactivated." : "Category activated."
      );
      await loadData();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Unable to update category.",
        "error"
      );
    }
  };

  const toggleFund = async (fund: Fund) => {
    try {
      const { error } = await getSupabaseClient()
        .from("church_finance_funds")
        .update({ is_active: !fund.is_active })
        .eq("organization_id", fund.organization_id)
        .eq("id", fund.id);

      if (error) throw error;

      notify(fund.is_active ? "Fund deactivated." : "Fund activated.");
      await loadData();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Unable to update fund.",
        "error"
      );
    }
  };

  const editCategory = (category: Category) => {
    setEditingCategory(category);
    setCategoryName(category.category_name);
    setCategoryDescription(category.description || "");
    setCategoryBranch(category.branch_id || "");
  };

  const editFund = (fund: Fund) => {
    setEditingFund(fund);
    setFundName(fund.fund_name);
    setFundDescription(fund.description || "");
    setFundBranch(fund.branch_id || "");
    setFundType(fund.fund_type);
    setFundDefault(fund.is_default);
  };

  const branchName = (branchId: string | null) =>
    branchId
      ? branches.find((branch) => branch.id === branchId)?.name || "Branch"
      : "Whole church";

  if (!organizationId) {
    return <p>Please select an organization to manage finance settings.</p>;
  }

  if (loading) {
    return <p>Loading finance categories and funds...</p>;
  }

  const visibleCategories = categories.filter(
    (category) => category.category_type === tab
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Finance Categories and Funds</h2>
        <p className="text-sm text-gray-500">
          Organize income, expenditure and designated church funds.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          ["income", "Income Categories"],
          ["expense", "Expense Categories"],
          ["funds", "Funds"],
        ] as [Tab, string][]).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setTab(value);
              resetCategoryForm();
              resetFundForm();
            }}
            className={`rounded-lg border px-4 py-2 ${
              tab === value ? "bg-blue-600 text-white" : ""
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab !== "funds" ? (
        <>
          <form
            onSubmit={saveCategory}
            className="space-y-3 rounded-xl border p-4"
          >
            <h3 className="font-semibold">
              {editingCategory ? "Edit Category" : "Add Category"}
            </h3>

            <div className="grid gap-3 md:grid-cols-2">
              <input
                required
                value={categoryName}
                onChange={(event) => setCategoryName(event.target.value)}
                placeholder="Category name"
                className="rounded-lg border p-2"
              />

              <select
                value={categoryBranch}
                onChange={(event) => setCategoryBranch(event.target.value)}
                className="rounded-lg border p-2"
              >
                <option value="">Whole church</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>

              <textarea
                rows={2}
                value={categoryDescription}
                onChange={(event) =>
                  setCategoryDescription(event.target.value)
                }
                placeholder="Description (optional)"
                className="rounded-lg border p-2 md:col-span-2"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingCategory
                    ? "Update Category"
                    : "Add Category"}
              </button>

              {editingCategory && (
                <button
                  type="button"
                  onClick={resetCategoryForm}
                  className="rounded-lg border px-4 py-2"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="p-3">Category</th>
                  <th className="p-3">Branch Scope</th>
                  <th className="p-3">Description</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleCategories.map((category) => (
                  <tr key={category.id} className="border-t">
                    <td className="p-3 font-medium">
                      {category.category_name}
                    </td>
                    <td className="p-3">
                      {branchName(category.branch_id)}
                    </td>
                    <td className="p-3">{category.description || "—"}</td>
                    <td className="p-3">
                      {category.is_active ? "Active" : "Inactive"}
                    </td>
                    <td className="p-3">
                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={() => editCategory(category)}
                          className="text-blue-600"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleCategory(category)}
                          className="text-gray-600"
                        >
                          {category.is_active ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {visibleCategories.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-5 text-center text-gray-500">
                      No categories created yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <form
            onSubmit={saveFund}
            className="space-y-3 rounded-xl border p-4"
          >
            <h3 className="font-semibold">
              {editingFund ? "Edit Fund" : "Add Fund"}
            </h3>

            <div className="grid gap-3 md:grid-cols-2">
              <input
                required
                value={fundName}
                onChange={(event) => setFundName(event.target.value)}
                placeholder="Fund name"
                className="rounded-lg border p-2"
              />

              <select
                value={fundType}
                onChange={(event) =>
                  setFundType(event.target.value as "general" | "designated")
                }
                className="rounded-lg border p-2"
              >
                <option value="general">General</option>
                <option value="designated">Designated</option>
              </select>

              <select
                value={fundBranch}
                onChange={(event) => setFundBranch(event.target.value)}
                className="rounded-lg border p-2"
              >
                <option value="">Whole church</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>

              <label className="flex items-center gap-2 rounded-lg border p-2">
                <input
                  type="checkbox"
                  checked={fundDefault}
                  onChange={(event) => setFundDefault(event.target.checked)}
                />
                Default fund
              </label>

              <textarea
                rows={2}
                value={fundDescription}
                onChange={(event) => setFundDescription(event.target.value)}
                placeholder="Description (optional)"
                className="rounded-lg border p-2 md:col-span-2"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingFund
                    ? "Update Fund"
                    : "Add Fund"}
              </button>

              {editingFund && (
                <button
                  type="button"
                  onClick={resetFundForm}
                  className="rounded-lg border px-4 py-2"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="p-3">Fund</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Branch Scope</th>
                  <th className="p-3">Default</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {funds.map((fund) => (
                  <tr key={fund.id} className="border-t">
                    <td className="p-3 font-medium">{fund.fund_name}</td>
                    <td className="p-3">{fund.fund_type}</td>
                    <td className="p-3">{branchName(fund.branch_id)}</td>
                    <td className="p-3">{fund.is_default ? "Yes" : "No"}</td>
                    <td className="p-3">
                      {fund.is_active ? "Active" : "Inactive"}
                    </td>
                    <td className="p-3">
                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={() => editFund(fund)}
                          className="text-blue-600"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleFund(fund)}
                          className="text-gray-600"
                        >
                          {fund.is_active ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {funds.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-5 text-center text-gray-500">
                      No funds created yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
