import React, { useState, useEffect, useMemo } from "react";
import { Plus, ArrowUp, ArrowDown, Pencil, Trash2, Check, X, Lock, Unlock } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import {
  uid,
  todayISO,
  fmt,
  computeManagerAcceptedRolls,
  computeManagerAcceptedBags,
  getUserBagTypes,
} from "../../lib/helpers";

export function WarehouseModule({
  data = {},
  mutate,
  session = {},
  showToast,
  organizationId: organizationIdProp,
  productId: productIdProp,
}) {
  const isOwner = session?.role === "owner" || session?.role === "admin";
  const [tab, setTab] = useState(isOwner ? "roll-intake" : "roll-accept");

  const mutateRef = React.useRef(mutate);
  mutateRef.current = mutate;

  const organizationId =
    organizationIdProp ||
    session?.organizationId ||
    session?.organization_id ||
    session?.orgId ||
    session?.org_id ||
    session?.organization?.id ||
    session?.workspaceId ||
    data?.organizationId ||
    data?.organization_id ||
    data?.meta?.organizationId ||
    null;

  const productId =
    productIdProp ||
    session?.productId ||
    session?.product_id ||
    data?.productId ||
    data?.product_id ||
    "water";

  const [acceptanceEnabled, setAcceptanceEnabled] = useState(
    Boolean(data?.settings?.warehouseAcceptanceEnabled),
  );
  const [savingAcceptance, setSavingAcceptance] = useState(false);

  useEffect(() => {
    setAcceptanceEnabled(Boolean(data?.settings?.warehouseAcceptanceEnabled));
  }, [organizationId, data?.settings?.warehouseAcceptanceEnabled]);

  useEffect(() => {
    if (!supabase || !organizationId) return;
    let active = true;

    const syncOwnerSettingsFlag = (enabled, reasonTitle, reasonMsg) => {
      if (!isOwner) return;
      mutateRef.current?.(
        (prev) => {
          if (Boolean(prev?.settings?.warehouseAcceptanceEnabled) === enabled) {
            return prev;
          }
          return {
            ...prev,
            settings: {
              ...(prev?.settings || {}),
              warehouseAcceptanceEnabled: enabled,
            },
          };
        },
        reasonTitle,
        reasonMsg,
      );
    };

    async function loadAcceptanceFlag() {
      const { data: row, error } = await supabase
        .from("warehouse_settings")
        .select("warehouse_acceptance_enabled")
        .eq("organization_id", organizationId)
        .eq("product_id", productId)
        .maybeSingle();

      if (!active || error || !row) return;
      const enabled = Boolean(row.warehouse_acceptance_enabled);
      setAcceptanceEnabled(enabled);
      syncOwnerSettingsFlag(
        enabled,
        "Synced Stock Acceptance",
        `Loaded warehouse acceptance status: ${enabled ? "enabled" : "disabled"}`,
      );
    }

    loadAcceptanceFlag();

    const channel = supabase
      .channel(`warehouse-acceptance-sync:${organizationId}:${productId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "warehouse_settings",
          filter: `organization_id=eq.${organizationId}`,
        },
        (payload) => {
          if (payload?.new?.product_id && payload.new.product_id !== productId) {
            return;
          }
          const next = Boolean(payload?.new?.warehouse_acceptance_enabled);
          setAcceptanceEnabled(next);
          syncOwnerSettingsFlag(
            next,
            "Synced Stock Acceptance",
            `Updated warehouse acceptance status: ${next ? "enabled" : "disabled"}`,
          );
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [organizationId, productId, isOwner]);

  const toggleAcceptance = async () => {
    if (!isOwner || savingAcceptance) return;
    if (!supabase) {
      showToast("Database client is not available.", "warn");
      return;
    }
    if (!organizationId) {
      showToast("Missing workspace ID; cannot save acceptance setting.", "warn");
      return;
    }

    const next = !acceptanceEnabled;
    setSavingAcceptance(true);

    const { error } = await supabase
      .from("warehouse_settings")
      .upsert(
        {
          id: `${organizationId}:${productId}`,
          organization_id: organizationId,
          product_id: productId,
          warehouse_acceptance_enabled: next,
          updated_by: session?.name || "Owner",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "organization_id,product_id" },
      );

    setSavingAcceptance(false);

    if (error) {
      console.error("warehouse_settings upsert failed:", error);
      showToast(`Failed to update acceptance setting: ${error.message}`, "warn");
      return;
    }

    setAcceptanceEnabled(next);
    mutateRef.current?.(
      (prev) => ({
        ...prev,
        settings: {
          ...(prev?.settings || {}),
          warehouseAcceptanceEnabled: next,
        },
      }),
      next ? "Enabled Stock Acceptance" : "Disabled Stock Acceptance",
      `Owner ${next ? "enabled" : "disabled"} warehouse acceptance`,
    );

    showToast(
      next
        ? "Warehouse stock acceptance enabled."
        : "Warehouse stock acceptance disabled.",
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="font-display font-800 text-2xl text-[#0B3B45]">
          Warehouse, Film Rolls & Packing Custody
        </p>
        <p className="text-sm text-[#5B6B68]">
          Manage raw rolls, packing bags, transfers, and manager stock
          acceptances in a unified workspace.
        </p>
      </div>

      <div className="flex gap-1 bg-white rounded-xl border border-[#DDE3DA] p-1 w-fit overflow-x-auto">
        {isOwner && (
          <button
            onClick={() => setTab("roll-intake")}
            className={`px-3 py-1.5 rounded-lg text-sm ${tab === "roll-intake" ? "bg-[#0B3B45] text-white font-bold" : "text-gray-600"}`}
          >
            Owner Roll Intake
          </button>
        )}
        {isOwner && (
          <button
            onClick={() => setTab("roll-issue")}
            className={`px-3 py-1.5 rounded-lg text-sm ${tab === "roll-issue" ? "bg-[#0B3B45] text-white font-bold" : "text-gray-600"}`}
          >
            Issue Rolls
          </button>
        )}
        <button
          onClick={() => setTab("roll-accept")}
          className={`px-3 py-1.5 rounded-lg text-sm ${tab === "roll-accept" ? "bg-[#0B3B45] text-white font-bold" : "text-gray-600"}`}
        >
          Manager Roll Acceptance
        </button>

        <span className="border-r border-gray-300 mx-1"></span>

        {isOwner && (
          <button
            onClick={() => setTab("bag-intake")}
            className={`px-3 py-1.5 rounded-lg text-sm ${tab === "bag-intake" ? "bg-[#0B3B45] text-white font-bold" : "text-gray-600"}`}
          >
            Owner Bag Intake
          </button>
        )}
        {isOwner && (
          <button
            onClick={() => setTab("bag-issue")}
            className={`px-3 py-1.5 rounded-lg text-sm ${tab === "bag-issue" ? "bg-[#0B3B45] text-white font-bold" : "text-gray-600"}`}
          >
            Issue Bags
          </button>
        )}
        <button
          onClick={() => setTab("bag-accept")}
          className={`px-3 py-1.5 rounded-lg text-sm ${tab === "bag-accept" ? "bg-[#0B3B45] text-white font-bold" : "text-gray-600"}`}
        >
          Manager Bag Acceptance
        </button>
      </div>

      {tab === "roll-intake" && isOwner && (
        <OwnerRollIntakeTab
          data={data}
          mutate={mutate}
          isOwner={isOwner}
          showToast={showToast}
        />
      )}
      {tab === "roll-issue" && isOwner && (
        <IssueRollsTab
          data={data}
          mutate={mutate}
          session={session}
          isOwner={isOwner}
          showToast={showToast}
        />
      )}
      {tab === "roll-accept" && (
        <ManagerRollAcceptanceTab
          data={data}
          mutate={mutate}
          session={session}
          isOwner={isOwner}
          showToast={showToast}
          acceptanceEnabled={acceptanceEnabled}
          onToggleAcceptance={toggleAcceptance}
          savingAcceptance={savingAcceptance}
        />
      )}

      {tab === "bag-intake" && isOwner && (
        <OwnerBagIntakeTab
          data={data}
          mutate={mutate}
          isOwner={isOwner}
          showToast={showToast}
        />
      )}
      {tab === "bag-issue" && isOwner && (
        <IssueBagsTab
          data={data}
          mutate={mutate}
          session={session}
          isOwner={isOwner}
          showToast={showToast}
        />
      )}
      {tab === "bag-accept" && (
        <ManagerBagAcceptanceTab
          data={data}
          mutate={mutate}
          session={session}
          isOwner={isOwner}
          showToast={showToast}
          acceptanceEnabled={acceptanceEnabled}
          onToggleAcceptance={toggleAcceptance}
          savingAcceptance={savingAcceptance}
        />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  SHARED SORTING HELPERS                                                */
/* ---------------------------------------------------------------------- */
function toTimestamp(value) {
  if (!value) return 0;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function sortLedgerRows(rows = [], order = "desc") {
  const today = todayISO();
  const dir = order === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (order === "desc") {
      const aIsToday = a?.date === today;
      const bIsToday = b?.date === today;
      if (aIsToday !== bIsToday) return aIsToday ? -1 : 1;
    }

    const dateDiff = toTimestamp(a?.date) - toTimestamp(b?.date);
    if (dateDiff !== 0) return dateDiff * dir;

    const updatedDiff =
      toTimestamp(a?.recordUpdatedAt || a?.createdAt) -
      toTimestamp(b?.recordUpdatedAt || b?.createdAt);
    if (updatedDiff !== 0) return updatedDiff * dir;

    return String(a?.id || "").localeCompare(String(b?.id || "")) * dir;
  });
}

function SortOrderButton({ sortOrder, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#DDE3DA] bg-[#F7F8F5] text-xs font-semibold text-[#0B3B45] hover:bg-[#EDEFEA] transition-colors"
    >
      {sortOrder === "desc" ? (
        <>
          <ArrowDown size={13} /> Newest First (Desc)
        </>
      ) : (
        <>
          <ArrowUp size={13} /> Oldest First (Asc)
        </>
      )}
    </button>
  );
}

function AcceptanceControlBar({
  acceptanceEnabled,
  isOwner,
  onToggleAcceptance,
  disabled = false,
}) {
  return (
    <div
      className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
        acceptanceEnabled
          ? "bg-emerald-50/70 border-emerald-200"
          : "bg-amber-50/70 border-amber-200"
      }`}
    >
      <div className="flex items-center gap-2.5 text-xs">
        {acceptanceEnabled ? (
          <Unlock size={16} className="text-emerald-700 shrink-0" />
        ) : (
          <Lock size={16} className="text-amber-700 shrink-0" />
        )}
        <div>
          <p className="font-bold text-[#0B3B45]">
            Stock Acceptance:{" "}
            <span
              className={
                acceptanceEnabled ? "text-emerald-700" : "text-amber-800"
              }
            >
              {acceptanceEnabled ? "Enabled" : "Disabled"}
            </span>
          </p>
          <p className="text-[#5B6B68]">
            {acceptanceEnabled
              ? isOwner
                ? "Warning: Accepting as Owner bypasses independent Manager custody verification."
                : "Enter physical count received (cannot exceed issued quantity)."
              : isOwner
                ? "Acceptance buttons are disabled. Click Enable Acceptance to allow stock confirmation."
                : "Acceptance is currently disabled. Ask the Business Owner to enable it."}
          </p>
        </div>
      </div>

      {isOwner && (
        <button
          type="button"
          disabled={disabled}
          onClick={onToggleAcceptance}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
            acceptanceEnabled
              ? "bg-white border border-amber-300 text-amber-800 hover:bg-amber-100"
              : "bg-[#0B3B45] text-white hover:bg-[#134e5b]"
          } disabled:opacity-50`}
        >
          {acceptanceEnabled ? (
            <>
              <Lock size={13} /> Disable Acceptance
            </>
          ) : (
            <>
              <Unlock size={13} /> Enable Acceptance
            </>
          )}
        </button>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  ROLL SUB-COMPONENTS                                                   */
/* ---------------------------------------------------------------------- */
function OwnerRollIntakeTab({ data = {}, mutate, isOwner, showToast }) {
  const [selectedTypeId, setSelectedTypeId] = useState("new");
  const [rollTypeName, setRollTypeName] = useState("");
  const [kgPerRoll, setKgPerRoll] = useState("");
  const [supplier, setSupplier] = useState("");
  const [qty, setQty] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [sortOrder, setSortOrder] = useState("desc");
  const today = todayISO();

  const rollTypeById = useMemo(
    () => new Map((data?.rollTypes || []).map((t) => [String(t.id), t])),
    [data?.rollTypes],
  );

  const sortedIntake = useMemo(
    () => sortLedgerRows(data?.intake || [], sortOrder),
    [data?.intake, sortOrder],
  );

  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({
    date: "",
    rollTypeId: "",
    supplier: "",
    qty: "",
  });

  const handleCreateTypeAndIntake = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const parsedQty = Number(qty) || 0;
    if (parsedQty <= 0) return showToast("Quantity must be positive!", "warn");

    const intakeDate = todayISO();

    setIsSubmitting(true);
    try {
      let typeId = selectedTypeId;
      let typeName = rollTypeName;
      let weightPerRoll = Number(kgPerRoll) || 0;

      if (selectedTypeId === "new") {
        if (!rollTypeName.trim() || weightPerRoll <= 0) {
          showToast(
            "Provide a valid Roll Type Name and Weight per roll!",
            "warn",
          );
          return;
        }
        const existing = (data?.rollTypes || []).find(
          (t) =>
            t.name.trim().toLowerCase() === rollTypeName.trim().toLowerCase() &&
            Number(t.standardWeightKg) === weightPerRoll,
        );
        if (existing) {
          typeId = existing.id;
          typeName = existing.name;
          weightPerRoll = Number(existing.standardWeightKg) || 0;
        } else {
          typeId = uid();
        }
      } else {
        const existing = rollTypeById.get(String(selectedTypeId));
        if (existing) {
          typeName = existing.name;
          weightPerRoll = Number(existing.standardWeightKg) || 0;
        }
      }

      const cleanSupplier = supplier.trim();

      mutate(
        (prev) => {
          const rollTypeExists = (prev?.rollTypes || []).some(
            (t) => String(t.id) === String(typeId),
          );
          const nextRollTypes = rollTypeExists
            ? prev.rollTypes
            : [
                ...(prev?.rollTypes || []),
                {
                  id: typeId,
                  name: typeName.trim(),
                  standardWeightKg: weightPerRoll,
                  yieldValue: 900,
                },
              ];

          const existingIntakeIndex = (prev?.intake || []).findIndex(
            (i) =>
              String(i.rollTypeId) === String(typeId) &&
              i.date === intakeDate &&
              (i.supplier || "").trim() === cleanSupplier,
          );

          let nextIntake;
          if (existingIntakeIndex !== -1) {
            nextIntake = [...(prev.intake || [])];
            const target = nextIntake[existingIntakeIndex];

            const updatedQty = target.qty + parsedQty;
            nextIntake[existingIntakeIndex] = {
              ...target,
              qty: updatedQty,
              weightKg: updatedQty * weightPerRoll,
            };
          } else {
            nextIntake = [
              {
                id: uid(),
                date: intakeDate,
                rollTypeId: typeId,
                supplier: cleanSupplier,
                qty: parsedQty,
                weightKg: parsedQty * weightPerRoll,
              },
              ...(prev?.intake || []),
            ];
          }

          return {
            ...prev,
            rollTypes: nextRollTypes,
            intake: nextIntake,
          };
        },
        "Recorded Roll Intake",
        `${parsedQty} rolls added to ${typeName}`,
      );

      setRollTypeName("");
      setKgPerRoll("");
      setSupplier("");
      setQty("");
      setSelectedTypeId("new");
      showToast("Roll Intake Recorded!");
    } finally {
      setIsSubmitting(false);
    }
  };

  const startEditIntake = (row) => {
    setEditingId(row.id);
    setEditDraft({
      date: row.date || todayISO(),
      rollTypeId: row.rollTypeId || "",
      supplier: row.supplier || "",
      qty: String(row.qty ?? ""),
    });
  };

  const saveEditIntake = (row) => {
    const parsedQty = Number(editDraft.qty);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      return showToast("Quantity must be positive!", "warn");
    }
    const rType = rollTypeById.get(String(editDraft.rollTypeId));
    const unitWeight = rType
      ? Number(rType.standardWeightKg) || 0
      : Number(row.qty) > 0
        ? Number(row.weightKg || 0) / Number(row.qty)
        : 0;
    const nextWeightKg = parsedQty * unitWeight;

    mutate(
      (prev) => ({
        ...prev,
        intake: (prev?.intake || []).map((item) =>
          item.id === row.id
            ? {
                ...item,
                date: editDraft.date || item.date,
                rollTypeId: editDraft.rollTypeId || item.rollTypeId,
                supplier: editDraft.supplier.trim(),
                qty: parsedQty,
                weightKg: nextWeightKg,
              }
            : item,
        ),
      }),
      "Edited Roll Intake",
      `Updated intake #${row.id.slice(0, 6)} to ${parsedQty} rolls (${nextWeightKg} kg)`,
    );

    setEditingId(null);
    showToast("Roll intake entry updated!");
  };

  const deleteIntake = (row) => {
    const rType = rollTypeById.get(String(row.rollTypeId));
    const label = rType ? rType.name : "Film";
    if (
      !window.confirm(
        `Delete roll intake entry (${row.qty} rolls of ${label} on ${row.date})?`,
      )
    ) {
      return;
    }

    mutate(
      (prev) => ({
        ...prev,
        intake: (prev?.intake || []).filter((item) => item.id !== row.id),
      }),
      "Deleted Roll Intake",
      `Removed ${row.qty} rolls (${label}) from ${row.date}`,
    );

    if (editingId === row.id) setEditingId(null);
    showToast("Roll intake entry deleted.");
  };

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <form
        onSubmit={handleCreateTypeAndIntake}
        className="bg-white p-5 rounded-2xl border border-[#DDE3DA] space-y-3 h-fit"
      >
        <p className="font-bold text-[#0B3B45]">Owner Raw Roll Intake</p>

        <div>
          <label className="text-xs font-semibold text-gray-500">
            Roll Category
          </label>
          <select
            value={selectedTypeId}
            onChange={(e) => {
              setSelectedTypeId(e.target.value);
              if (e.target.value !== "new") {
                const existing = rollTypeById.get(String(e.target.value));
                if (existing) setKgPerRoll(String(existing.standardWeightKg));
              }
            }}
            className="inp"
          >
            <option value="new">+ Create New Roll Type</option>
            {(data?.rollTypes || []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.standardWeightKg} kg/roll)
              </option>
            ))}
          </select>
        </div>

        {selectedTypeId === "new" && (
          <div>
            <label className="text-xs font-semibold text-gray-500">
              New Roll Type Name
            </label>
            <input
              value={rollTypeName}
              onChange={(e) => setRollTypeName(e.target.value)}
              placeholder="e.g. Standard 25kg Film"
              className="inp"
              required={selectedTypeId === "new"}
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-xs font-semibold text-gray-500">
              Weight per Roll (kg)
            </label>
            <input
              type="number"
              min="0.1"
              step="0.1"
              value={kgPerRoll}
              onChange={(e) => setKgPerRoll(e.target.value)}
              placeholder="25"
              className="inp"
              disabled={selectedTypeId !== "new"}
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500">
              Quantity Rolls (Roll Count)
            </label>
            <input
              type="number"
              min="1"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="10"
              className="inp"
              required
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-gray-500">
            Supplier Name (Hidden from Manager)
          </label>
          <input
            value={supplier}
            onChange={(e) => setSupplier(e.target.value)}
            placeholder="e.g. Polytank Ghana"
            className="inp"
          />
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="btn-primary w-full disabled:opacity-50"
        >
          <Plus size={15} /> {isSubmitting ? "Saving..." : "Save Intake"}
        </button>
      </form>

      <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <p className="font-bold text-[#0B3B45]">
            Owner Stock Ledger (Includes Suppliers)
          </p>
          <SortOrderButton
            sortOrder={sortOrder}
            onToggle={() =>
              setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))
            }
          />
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#F7F8F5] text-left">
              <th className="p-2">Date</th>
              <th className="p-2">Roll Type</th>
              <th className="p-2">Supplier</th>
              <th className="p-2 text-right">Roll Count</th>
              <th className="p-2 text-right">Weight (kg)</th>
              {isOwner && <th className="p-2 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {sortedIntake.length === 0 ? (
              <tr className="border-t">
                <td
                  colSpan={isOwner ? 6 : 5}
                  className="p-4 text-center text-gray-500"
                >
                  No roll intake entries recorded yet.
                </td>
              </tr>
            ) : (
              sortedIntake.map((r) => {
                const isEditing = editingId === r.id;
                const rollType = rollTypeById.get(
                  String(isEditing ? editDraft.rollTypeId : r.rollTypeId),
                );
                const fallbackUnitWeight =
                  Number(r.qty) > 0 ? Number(r.weightKg || 0) / Number(r.qty) : 0;
                const previewWeight = isEditing
                  ? (Number(editDraft.qty) || 0) *
                    (rollType
                      ? Number(rollType.standardWeightKg) || 0
                      : fallbackUnitWeight)
                  : r.weightKg;

                return (
                  <tr
                    key={r.id}
                    className={`border-t ${r.date === today ? "bg-teal-50/40" : ""}`}
                  >
                    <td className="p-2 font-mono whitespace-nowrap">
                      {isEditing ? (
                        <input
                          type="date"
                          value={editDraft.date}
                          onChange={(e) =>
                            setEditDraft((d) => ({ ...d, date: e.target.value }))
                          }
                          className="inp py-1 text-xs w-32"
                        />
                      ) : (
                        <>
                          {r.date}
                          {r.date === today && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-sans font-bold">
                              Today
                            </span>
                          )}
                        </>
                      )}
                    </td>
                    <td className="p-2 font-semibold">
                      {isEditing ? (
                        <select
                          value={editDraft.rollTypeId}
                          onChange={(e) =>
                            setEditDraft((d) => ({
                              ...d,
                              rollTypeId: e.target.value,
                            }))
                          }
                          className="inp py-1 text-xs min-w-32"
                        >
                          {(data?.rollTypes || []).map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({t.standardWeightKg} kg)
                            </option>
                          ))}
                        </select>
                      ) : rollType ? (
                        `${rollType.name} (${rollType.standardWeightKg} kg/roll)`
                      ) : (
                        "Film"
                      )}
                    </td>
                    <td className="p-2 text-blue-800 font-semibold">
                      {isEditing ? (
                        <input
                          value={editDraft.supplier}
                          onChange={(e) =>
                            setEditDraft((d) => ({
                              ...d,
                              supplier: e.target.value,
                            }))
                          }
                          placeholder="Supplier"
                          className="inp py-1 text-xs w-28"
                        />
                      ) : (
                        r.supplier || "N/A"
                      )}
                    </td>
                    <td className="p-2 text-right font-mono font-bold">
                      {isEditing ? (
                        <input
                          type="number"
                          min="1"
                          value={editDraft.qty}
                          onChange={(e) =>
                            setEditDraft((d) => ({ ...d, qty: e.target.value }))
                          }
                          className="inp py-1 text-xs w-20 text-right"
                        />
                      ) : (
                        `${r.qty} rolls`
                      )}
                    </td>
                    <td className="p-2 text-right font-mono">
                      {previewWeight} kg
                    </td>
                    {isOwner && (
                      <td className="p-2 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => saveEditIntake(r)}
                              title="Save changes"
                              className="p-1.5 rounded bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                            >
                              <Check size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              title="Cancel edit"
                              className="p-1.5 rounded bg-gray-100 text-gray-600 hover:bg-gray-200"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => startEditIntake(r)}
                              title="Edit entry"
                              className="p-1.5 rounded bg-gray-100 text-[#0B3B45] hover:bg-gray-200"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteIntake(r)}
                              title="Delete entry"
                              className="p-1.5 rounded bg-red-50 text-[#C4472F] hover:bg-red-100"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function computeOwnerRollBalances(data = {}) {
  const intakeByType = new Map();
  const issuedByType = new Map();

  for (const row of data?.intake || []) {
    const rawId = row?.rollTypeId;
    if (!rawId) continue;
    const id = String(rawId);
    intakeByType.set(id, (intakeByType.get(id) || 0) + (Number(row.qty) || 0));
  }

  for (const row of data?.issuance || []) {
    if (row?.status === "REJECTED" || row?.status === "CANCELLED") continue;
    const rawId = row?.rollTypeId || row?.itemId;
    if (!rawId) continue;
    const id = String(rawId);
    const issuedQty = Number(row.qty ?? row.rollsCount ?? 0);
    issuedByType.set(id, (issuedByType.get(id) || 0) + issuedQty);
  }

  const allIds = new Set([...intakeByType.keys(), ...issuedByType.keys()]);
  const availableByType = new Map();
  for (const id of allIds) {
    availableByType.set(
      id,
      (intakeByType.get(id) || 0) - (issuedByType.get(id) || 0),
    );
  }

  return { intakeByType, issuedByType, availableByType };
}

function IssueRollsTab({
  data = {},
  mutate,
  session = {},
  isOwner,
  showToast,
}) {
  const rollTypes = data?.rollTypes || [];
  const [rollTypeId, setRollTypeId] = useState(rollTypes[0]?.id || "");
  const [qty, setQty] = useState("");

  const { availableByType } = useMemo(
    () => computeOwnerRollBalances(data),
    [data?.intake, data?.issuance],
  );

  useEffect(() => {
    if (
      rollTypes.length > 0 &&
      !rollTypes.some((t) => String(t.id) === String(rollTypeId))
    ) {
      setRollTypeId(rollTypes[0].id);
    } else if (rollTypes.length === 0 && rollTypeId) {
      setRollTypeId("");
    }
  }, [rollTypes, rollTypeId]);

  const selectedAvailable = rollTypeId
    ? availableByType.get(String(rollTypeId)) ?? 0
    : 0;

  const handleIssue = (e) => {
    e.preventDefault();
    const rType = rollTypes.find((t) => String(t.id) === String(rollTypeId));
    if (!rType) return showToast("Create or select a roll type first!", "warn");

    const parsedQty = Number(qty);
    if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
      return showToast("Enter a positive whole number of rolls!", "warn");
    }

    if (parsedQty > selectedAvailable) {
      return showToast(
        `Only ${selectedAvailable} ${rType.name} rolls available in owner stock.`,
        "warn",
      );
    }

    const weightKg = parsedQty * (Number(rType.standardWeightKg) || 0);
    let committed = false;

    mutate(
      (prev) => {
        const prevType = (prev?.rollTypes || []).find(
          (t) => String(t.id) === String(rollTypeId),
        );
        if (!prevType) return prev;

        const { availableByType: prevAvailable } = computeOwnerRollBalances(prev);
        const currentAvailable = prevAvailable.get(String(rollTypeId)) ?? 0;
        if (parsedQty > currentAvailable) return prev;

        committed = true;
        return {
          ...prev,
          issuance: [
            {
              id: uid(),
              date: todayISO(),
              rollTypeId: prevType.id,
              qty: parsedQty,
              rollsCount: parsedQty,
              weightKg,
              status: "PENDING",
              issuedBy: session?.name || "Admin",
              issuedByUserId: session?.id,
              confirmedBy: null,
              physicalCount: null,
            },
            ...(prev?.issuance || []),
          ],
        };
      },
      "Issued Rolls to Manager",
      `${parsedQty} rolls issued to Manager`,
    );

    if (!committed) {
      return showToast(
        "Roll stock changed before saving — issuance was cancelled.",
        "warn",
      );
    }

    setQty("");
    showToast("Rolls Issued! Pending Manager Confirmation.");
  };

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] space-y-4 h-fit">
        <p className="font-bold text-[#0B3B45]">Issue Film Rolls to Manager</p>
        <form onSubmit={handleIssue} className="space-y-3">
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-gray-500">
                Select Roll Type
              </label>
              {rollTypeId && (
                <span className="text-xs font-mono text-[#0B3B45]">
                  Available: {fmt(selectedAvailable, 0)} rolls
                </span>
              )}
            </div>
            <select
              value={rollTypeId}
              onChange={(e) => setRollTypeId(e.target.value)}
              className="inp"
              required
            >
              {rollTypes.length === 0 ? (
                <option value="">
                  No roll types found — add one in Owner Roll Intake first
                </option>
              ) : (
                rollTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.standardWeightKg} kg/roll ·{" "}
                    {fmt(availableByType.get(String(t.id)) ?? 0, 0)} available)
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
          <label className="text-xs font-semibold text-gray-500">
              Number of Rolls to Issue (Roll Count)
            </label>
            <input
              type="number"
              min="1"
              step="1"
              max={selectedAvailable > 0 ? selectedAvailable : undefined}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="5"
              className="inp"
              disabled={!rollTypeId || selectedAvailable <= 0}
              required
            />
          </div>
          <button
            type="submit"
            disabled={!rollTypeId || selectedAvailable <= 0}
            className="btn-primary w-full disabled:opacity-50"
          >
            Transfer Rolls to Production Floor
          </button>
        </form>
      </div>

      <RollIssuanceTable
        data={data}
        mutate={mutate}
        session={session}
        isOwner={isOwner}
        showToast={showToast}
        allowAccept={false}
        title="Roll Issuance Log"
      />
    </div>
  );
}

function ManagerRollAcceptanceTab({
  data = {},
  mutate,
  session = {},
  isOwner,
  showToast,
  acceptanceEnabled,
  onToggleAcceptance,
  savingAcceptance = false,
}) {
  const managerAccepted = useMemo(
    () => computeManagerAcceptedRolls(data),
    [data],
  );

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-xl border border-[#DDE3DA] flex justify-between items-center">
        <div>
          <p className="font-bold text-sm text-[#0B3B45]">
            Manager Accepted Rolls Balance
          </p>
          <p className="text-xs text-gray-500">
            Recorded as physical number of rolls received.
          </p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-mono font-bold text-[#1C8C9E]">
            {fmt(managerAccepted?.rollsCount, 0)} rolls
          </p>
          <p className="text-xs text-gray-500 font-mono">
            Weight equivalent: {fmt(managerAccepted?.weightKg)} kg
          </p>
        </div>
      </div>

      <AcceptanceControlBar
        acceptanceEnabled={acceptanceEnabled}
        isOwner={isOwner}
        onToggleAcceptance={onToggleAcceptance}
        disabled={savingAcceptance}
      />

      <RollIssuanceTable
        data={data}
        mutate={mutate}
        session={session}
        isOwner={isOwner}
        showToast={showToast}
        allowAccept
        acceptanceEnabled={acceptanceEnabled}
        title="Roll Custody Transfers & Number of Rolls Acceptance"
      />
    </div>
  );
}

function RollIssuanceTable({
  data = {},
  mutate,
  session = {},
  isOwner,
  showToast,
  allowAccept = true,
  acceptanceEnabled = false,
  title = "Roll Custody Transfers",
}) {
  const [sortOrder, setSortOrder] = useState("desc");
  const today = todayISO();

  const rollTypeById = useMemo(
    () => new Map((data?.rollTypes || []).map((t) => [String(t.id), t])),
    [data?.rollTypes],
  );

  const sortedIssuance = useMemo(
    () => sortLedgerRows(data?.issuance || [], sortOrder),
    [data?.issuance, sortOrder],
  );

  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({
    date: "",
    rollTypeId: "",
    qty: "",
    physicalCount: "",
  });

  const handleAccept = (issuanceId, physicalRollsCountInput) => {
    if (!acceptanceEnabled) {
      return showToast(
        "Stock acceptance is disabled. Only the Owner can enable it.",
        "warn",
      );
    }

    const issuanceRecord = (data?.issuance || []).find(
      (i) => i.id === issuanceId,
    );
    if (!issuanceRecord) {
      return showToast("Issuance record not found.", "warn");
    }

    const issuedQty = Number(
      issuanceRecord.qty ?? issuanceRecord.rollsCount ?? 0,
    );
    const parsedCount = Number(physicalRollsCountInput) || 0;

    if (parsedCount <= 0) {
      return showToast("Enter a valid physical roll count!", "warn");
    }
    if (issuedQty > 0 && parsedCount > issuedQty) {
      return showToast(
        `Accepted count (${parsedCount} rolls) cannot exceed issued quantity (${issuedQty} rolls)!`,
        "warn",
      );
    }

    if (isOwner) {
      const confirmed = window.confirm(
        `Warning: You are signed in as the Business Owner. Accepting ${parsedCount} rolls in your own capacity bypasses independent Manager custody verification.\n\nDo you want to continue?`,
      );
      if (!confirmed) return;
    }

    const rType = rollTypeById.get(String(issuanceRecord?.rollTypeId));
    const weightKgCalculated = rType
      ? parsedCount * (Number(rType.standardWeightKg) || 0)
      : Number(issuanceRecord?.weightKg) || 0;
    const acceptorName = isOwner
      ? `${session?.name || "Owner"} (Owner)`
      : session?.name || "Manager";

    mutate(
      (prev) => {
        const nextIssuance = (prev?.issuance || []).map((item) =>
          item.id === issuanceId
            ? {
                ...item,
                status: "ACCEPTED",
                accepted: true,
                confirmedBy: acceptorName,
                physicalCount: parsedCount,
                rollsCount: parsedCount,
                weightKg: weightKgCalculated,
              }
            : item,
        );

        const notif = {
          id: uid(),
          ts: new Date().toLocaleTimeString(),
          read: false,
          title: isOwner
            ? "Owner Roll Count Acceptance Override"
            : "Manager Roll Count Acceptance",
          msg: `${acceptorName} accepted ${parsedCount} rolls (${weightKgCalculated} kg) for transfer ID #${issuanceId.slice(0, 5)}`,
        };

        return {
          ...prev,
          issuance: nextIssuance,
          notifications: [notif, ...(prev?.notifications || [])],
        };
      },
      isOwner ? "Accepted Roll Stock (Owner Capacity)" : "Accepted Roll Stock",
      `Confirmed ${parsedCount} rolls (${acceptorName})`,
    );

    showToast("Roll Stock Accepted!");
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setEditDraft({
      date: item.date || todayISO(),
      rollTypeId: item.rollTypeId || item.itemId || "",
      qty: String(item.qty ?? item.rollsCount ?? ""),
      physicalCount:
        item.physicalCount != null ? String(item.physicalCount) : "",
    });
  };

  const saveEdit = (item) => {
    const parsedQty = Number(editDraft.qty);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      return showToast("Quantity must be positive!", "warn");
    }

    const rType = rollTypeById.get(String(editDraft.rollTypeId));
    const isAccepted = item.status === "ACCEPTED";
    const parsedPhysical = isAccepted
      ? Number(editDraft.physicalCount || parsedQty)
      : item.physicalCount;
    if (isAccepted && (!Number.isFinite(parsedPhysical) || parsedPhysical <= 0)) {
      return showToast("Accepted physical count must be positive!", "warn");
    }
    if (isAccepted && parsedPhysical > parsedQty) {
      return showToast(
        `Accepted physical count (${parsedPhysical}) cannot exceed issued quantity (${parsedQty})!`,
        "warn",
      );
    }

    const countForWeight = isAccepted ? parsedPhysical : parsedQty;
    const unitWeight = rType
      ? Number(rType.standardWeightKg) || 0
      : Number(item.qty || item.rollsCount) > 0
        ? Number(item.weightKg || 0) / Number(item.qty || item.rollsCount)
        : 0;
    const weightKgCalculated = countForWeight * unitWeight;

    mutate(
      (prev) => ({
        ...prev,
        issuance: (prev?.issuance || []).map((entry) =>
          entry.id === item.id
            ? {
                ...entry,
                date: editDraft.date || entry.date,
                rollTypeId: editDraft.rollTypeId || entry.rollTypeId,
                itemName: rType ? rType.name : entry.itemName,
                qty: parsedQty,
                rollsCount: isAccepted ? parsedPhysical : parsedQty,
                physicalCount: isAccepted ? parsedPhysical : entry.physicalCount,
                weightKg: weightKgCalculated,
              }
            : entry,
        ),
      }),
      "Edited Roll Issuance",
      `Updated roll issuance #${item.id.slice(0, 6)} to ${parsedQty} rolls`,
    );

    setEditingId(null);
    showToast("Roll issuance entry updated!");
  };

  const deleteEntry = (item) => {
    const qtyLabel = item.qty ?? item.rollsCount ?? 0;
    const extraNote =
      item.status === "ACCEPTED"
        ? " This transfer was already accepted and will reduce manager floor roll balance."
        : "";
    if (
      !window.confirm(
        `Delete roll issuance entry (${qtyLabel} rolls on ${item.date})?${extraNote}`,
      )
    ) {
      return;
    }

    mutate(
      (prev) => ({
        ...prev,
        issuance: (prev?.issuance || []).filter((entry) => entry.id !== item.id),
      }),
      "Deleted Roll Issuance",
      `Removed roll issuance #${item.id.slice(0, 6)} (${qtyLabel} rolls on ${item.date})`,
    );

    if (editingId === item.id) setEditingId(null);
    showToast("Roll issuance entry deleted.");
  };

  return (
    <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <p className="font-bold text-[#0B3B45]">{title}</p>
        <SortOrderButton
          sortOrder={sortOrder}
          onToggle={() =>
            setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))
          }
        />
      </div>
      <table className="w-full text-xs">
        <thead>
          <tr className="bg-[#F7F8F5] text-left">
            <th className="p-2">Date</th>
            <th className="p-2">Roll Type</th>
            <th className="p-2 text-right">Issued Rolls</th>
            <th className="p-2 text-right">Estimated Weight</th>
            <th className="p-2">Status</th>
            <th className="p-2">Physical Rolls / Details</th>
            {isOwner && <th className="p-2 text-right">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {sortedIssuance.length === 0 ? (
            <tr className="border-t">
              <td
                colSpan={isOwner ? 7 : 6}
                className="p-4 text-center text-gray-500"
              >
                No roll issuance records yet.
              </td>
            </tr>
          ) : (
            sortedIssuance.map((item) => {
              const isEditing = editingId === item.id;
              const issuedQty = Number(item.qty ?? item.rollsCount ?? 0);
              const rType = rollTypeById.get(
                String(
                  isEditing
                    ? editDraft.rollTypeId
                    : item.rollTypeId || item.itemId,
                ),
              );
              const statusLabel =
                item.status ||
                (item.distributionType
                  ? `ISSUED (${item.distributionType.toUpperCase()})`
                  : "RECORDED");

              return (
                <tr
                  key={item.id}
                  className={`border-t ${item.date === today ? "bg-teal-50/40" : ""}`}
                >
                  <td className="p-2 font-mono whitespace-nowrap">
                    {isEditing ? (
                      <input
                        type="date"
                        value={editDraft.date}
                        onChange={(e) =>
                          setEditDraft((d) => ({ ...d, date: e.target.value }))
                        }
                        className="inp py-1 text-xs w-32"
                      />
                    ) : (
                      <>
                        {item.date}
                        {item.date === today && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-sans font-bold">
                            Today
                          </span>
                        )}
                      </>
                    )}
                  </td>
                  <td className="p-2 font-semibold">
                    {isEditing && (data?.rollTypes || []).length > 0 ? (
                      <select
                        value={editDraft.rollTypeId}
                        onChange={(e) =>
                          setEditDraft((d) => ({
                            ...d,
                            rollTypeId: e.target.value,
                          }))
                        }
                        className="inp py-1 text-xs min-w-28"
                      >
                        {(data?.rollTypes || []).map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.standardWeightKg} kg)
                          </option>
                        ))}
                      </select>
                    ) : rType ? (
                      `${rType.name} (${rType.standardWeightKg} kg/roll)`
                    ) : (
                      item.itemName || "Roll"
                    )}
                  </td>
                  <td className="p-2 text-right font-mono font-bold">
                    {isEditing ? (
                      <input
                        type="number"
                        min="1"
                        value={editDraft.qty}
                        onChange={(e) =>
                          setEditDraft((d) => ({ ...d, qty: e.target.value }))
                        }
                        className="inp py-1 text-xs w-20 text-right"
                      />
                    ) : (
                      `${issuedQty} rolls`
                    )}
                  </td>
                  <td className="p-2 text-right font-mono">
                    {item.weightKg != null ? `${item.weightKg} kg` : "—"}
                  </td>
                  <td className="p-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        item.status === "ACCEPTED"
                          ? "bg-green-100 text-green-800"
                          : item.status === "PENDING"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </td>
                  <td className="p-2">
                    {isEditing && item.status === "ACCEPTED" ? (
                      <input
                        type="number"
                        min="1"
                        max={Number(editDraft.qty) || undefined}
                        value={editDraft.physicalCount}
                        onChange={(e) =>
                          setEditDraft((d) => ({
                            ...d,
                            physicalCount: e.target.value,
                          }))
                        }
                        placeholder="Physical rolls"
                        className="inp py-1 text-xs w-24"
                      />
                    ) : item.status === "PENDING" && allowAccept ? (
                      <AcceptForm
                        session={session}
                        isOwner={isOwner}
                        maxQty={issuedQty}
                        acceptanceEnabled={acceptanceEnabled}
                        label="Rolls Received"
                        onAccept={(count) => handleAccept(item.id, count)}
                      />
                    ) : item.status === "PENDING" ? (
                      <span className="text-amber-700 font-mono">
                        Awaiting confirmation
                      </span>
                    ) : item.confirmedBy ? (
                      <span className="text-gray-600 font-mono">
                        Confirmed: <strong>{item.physicalCount} rolls</strong>{" "}
                        by {item.confirmedBy}
                      </span>
                    ) : (
                      <span className="text-gray-600">
                        {item.recipient || "—"}
                      </span>
                    )}
                  </td>
                  {isOwner && (
                    <td className="p-2 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={() => saveEdit(item)}
                            title="Save changes"
                            className="p-1.5 rounded bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                          >
                            <Check size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            title="Cancel edit"
                            className="p-1.5 rounded bg-gray-100 text-gray-600 hover:bg-gray-200"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            title="Edit entry"
                            className="p-1.5 rounded bg-gray-100 text-[#0B3B45] hover:bg-gray-200"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteEntry(item)}
                            title="Delete entry"
                            className="p-1.5 rounded bg-red-50 text-[#C4472F] hover:bg-red-100"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  PACKING BAG SUB-COMPONENTS                                            */
/* ---------------------------------------------------------------------- */
function OwnerBagIntakeTab({ data = {}, mutate, isOwner, showToast }) {
  const [selectedBagTypeId, setSelectedBagTypeId] = useState("new");
  const [typeName, setTypeName] = useState("");
  const [supplier, setSupplier] = useState("");
  const [qty, setQty] = useState("");

  const [sortOrder, setSortOrder] = useState("desc");
  const today = todayISO();

  const bagTypes = useMemo(
    () => getUserBagTypes(data),
    [data?.bagTypes, data?.bagIntake, data?.bagIssuance],
  );

  const bagTypeById = useMemo(
    () => new Map(bagTypes.map((t) => [String(t.id), t])),
    [bagTypes],
  );

  const sortedBagIntake = useMemo(
    () => sortLedgerRows(data?.bagIntake || [], sortOrder),
    [data?.bagIntake, sortOrder],
  );

  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({
    date: "",
    bagTypeId: "",
    supplier: "",
    qty: "",
  });

  const handleIntake = (e) => {
    e.preventDefault();
    const parsedQty = Number(qty) || 0;
    if (parsedQty <= 0) return showToast("Quantity must be positive!", "warn");

    let bId = selectedBagTypeId;
    let nameToSave = typeName;

    if (selectedBagTypeId === "new") {
      if (!typeName.trim()) return showToast("Enter a Bag Type Name!", "warn");
      const existing = bagTypes.find(
        (t) => t.name.trim().toLowerCase() === typeName.trim().toLowerCase(),
      );
      if (existing) {
        bId = existing.id;
        nameToSave = existing.name;
      } else {
        bId = uid();
      }
    } else {
      const existing = bagTypeById.get(String(selectedBagTypeId));
      if (existing) nameToSave = existing.name;
    }

    const cleanName = nameToSave.trim();
    const cleanSupplier = supplier.trim();

    mutate(
      (prev) => {
        const bagTypeExists = (prev?.bagTypes || []).some(
          (t) => String(t.id) === String(bId),
        );
        const nextBagTypes = bagTypeExists
          ? prev.bagTypes
          : [
              ...(prev?.bagTypes || []),
              { id: bId, name: cleanName, capacity: 30 },
            ];

        return {
          ...prev,
          bagTypes: nextBagTypes,
          bagIntake: [
            {
              id: uid(),
              date: todayISO(),
              bagTypeId: bId,
              bagTypeName: cleanName,
              supplier: cleanSupplier,
              qty: parsedQty,
            },
            ...(prev?.bagIntake || []),
          ],
        };
      },
      "Bag Intake Recorded",
      `${parsedQty} pcs ${cleanName}`,
    );

    setTypeName("");
    setSupplier("");
    setQty("");
    setSelectedBagTypeId("new");
    showToast("Bag Intake Recorded!");
  };

  const startEditBagIntake = (row) => {
    setEditingId(row.id);
    setEditDraft({
      date: row.date || todayISO(),
      bagTypeId: row.bagTypeId || "",
      supplier: row.supplier || "",
      qty: String(row.qty ?? ""),
    });
  };

  const saveEditBagIntake = (row) => {
    const parsedQty = Number(editDraft.qty);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      return showToast("Quantity must be positive!", "warn");
    }

    const bType = bagTypeById.get(String(editDraft.bagTypeId));

    mutate(
      (prev) => ({
        ...prev,
        bagIntake: (prev?.bagIntake || []).map((item) =>
          item.id === row.id
            ? {
                ...item,
                date: editDraft.date || item.date,
                bagTypeId: editDraft.bagTypeId || item.bagTypeId,
                bagTypeName: bType?.name || item.bagTypeName,
                supplier: editDraft.supplier.trim(),
                qty: parsedQty,
              }
            : item,
        ),
      }),
      "Edited Bag Intake",
      `Updated bag intake #${row.id.slice(0, 6)} to ${parsedQty} pcs`,
    );

    setEditingId(null);
    showToast("Bag intake entry updated!");
  };

  const deleteBagIntake = (row) => {
    const bagName =
      bagTypeById.get(String(row.bagTypeId))?.name || row.bagTypeName || "Bags";
    const { availableByType } = computeOwnerBagBalances(data);
    const available = availableByType.get(String(row.bagTypeId)) ?? 0;
    const rowQty = Number(row.qty) || 0;

    if (available - rowQty < 0) {
      return showToast(
        `Cannot delete: ${rowQty - available} pcs from this bag type are already issued.`,
        "warn",
      );
    }

    if (
      !window.confirm(
        `Delete bag intake entry (${row.qty} pcs of ${bagName} on ${row.date})?`,
      )
    ) {
      return;
    }

    mutate(
      (prev) => ({
        ...prev,
        bagIntake: (prev?.bagIntake || []).filter((item) => item.id !== row.id),
      }),
      "Deleted Bag Intake",
      `Removed ${row.qty} pcs (${bagName}) from ${row.date}`,
    );

    if (editingId === row.id) setEditingId(null);
    showToast("Bag intake entry deleted.");
  };

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <form
        onSubmit={handleIntake}
        className="bg-white p-5 rounded-2xl border border-[#DDE3DA] space-y-3 h-fit"
      >
        <p className="font-bold text-[#0B3B45]">Owner Packing Bags Intake</p>

        <div>
          <label className="text-xs font-semibold text-gray-500">
            Bag Category
          </label>
          <select
            value={selectedBagTypeId}
            onChange={(e) => setSelectedBagTypeId(e.target.value)}
            className="inp"
          >
            <option value="new">+ Create New Bag Type</option>
            {bagTypes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        {selectedBagTypeId === "new" && (
          <div>
            <label className="text-xs font-semibold text-gray-500">
              New Bag Type / Name
            </label>
            <input
              value={typeName}
              onChange={(e) => setTypeName(e.target.value)}
              placeholder="e.g. 30-Sachet Outer Bag"
              className="inp"
              required={selectedBagTypeId === "new"}
            />
          </div>
        )}

        <div>
          <label className="text-xs font-semibold text-gray-500">
            Quantity (Bags/Bundles)
          </label>
          <input
            type="number"
            min="1"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder="500"
            className="inp"
            required
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-gray-500">
            Supplier (Hidden from Manager)
          </label>
          <input
            value={supplier}
            onChange={(e) => setSupplier(e.target.value)}
            placeholder="e.g. Ghana Pack Ltd"
            className="inp"
          />
        </div>
        <button type="submit" className="btn-primary w-full">
          Save Bag Intake
        </button>
      </form>

      <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <p className="font-bold text-[#0B3B45]">
            Owner Stock Ledger (Includes Suppliers)
          </p>
          <SortOrderButton
            sortOrder={sortOrder}
            onToggle={() =>
              setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))
            }
          />
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#F7F8F5] text-left">
              <th className="p-2">Date</th>
              <th className="p-2">Bag Type</th>
              <th className="p-2">Supplier</th>
              <th className="p-2 text-right">Qty</th>
              {isOwner && <th className="p-2 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {sortedBagIntake.length === 0 ? (
              <tr className="border-t">
                <td
                  colSpan={isOwner ? 5 : 4}
                  className="p-4 text-center text-gray-500"
                >
                  No bag intake entries recorded yet.
                </td>
              </tr>
            ) : (
              sortedBagIntake.map((r) => {
                const isEditing = editingId === r.id;
                const bagName =
                  bagTypeById.get(String(r.bagTypeId))?.name ||
                  r.bagTypeName ||
                  "Bags";

                return (
                  <tr
                    key={r.id}
                    className={`border-t ${r.date === today ? "bg-teal-50/40" : ""}`}
                  >
                    <td className="p-2 font-mono whitespace-nowrap">
                      {isEditing ? (
                        <input
                          type="date"
                          value={editDraft.date}
                          onChange={(e) =>
                            setEditDraft((d) => ({ ...d, date: e.target.value }))
                          }
                          className="inp py-1 text-xs w-32"
                        />
                      ) : (
                        <>
                          {r.date}
                          {r.date === today && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-sans font-bold">
                              Today
                            </span>
                          )}
                        </>
                      )}
                    </td>
                    <td className="p-2 font-semibold">
                      {isEditing ? (
                        <select
                          value={editDraft.bagTypeId}
                          onChange={(e) =>
                            setEditDraft((d) => ({
                              ...d,
                              bagTypeId: e.target.value,
                            }))
                          }
                          className="inp py-1 text-xs min-w-28"
                        >
                          {bagTypes.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        bagName
                      )}
                    </td>
                    <td className="p-2 text-blue-800 font-semibold">
                      {isEditing ? (
                        <input
                          value={editDraft.supplier}
                          onChange={(e) =>
                            setEditDraft((d) => ({
                              ...d,
                              supplier: e.target.value,
                            }))
                          }
                          placeholder="Supplier"
                          className="inp py-1 text-xs w-28"
                        />
                      ) : (
                        r.supplier || "N/A"
                      )}
                    </td>
                    <td className="p-2 text-right font-mono">
                      {isEditing ? (
                        <input
                          type="number"
                          min="1"
                          value={editDraft.qty}
                          onChange={(e) =>
                            setEditDraft((d) => ({ ...d, qty: e.target.value }))
                          }
                          className="inp py-1 text-xs w-20 text-right"
                        />
                      ) : (
                        r.qty
                      )}
                    </td>
                    {isOwner && (
                      <td className="p-2 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => saveEditBagIntake(r)}
                              title="Save changes"
                              className="p-1.5 rounded bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                            >
                              <Check size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              title="Cancel edit"
                              className="p-1.5 rounded bg-gray-100 text-gray-600 hover:bg-gray-200"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => startEditBagIntake(r)}
                              title="Edit entry"
                              className="p-1.5 rounded bg-gray-100 text-[#0B3B45] hover:bg-gray-200"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteBagIntake(r)}
                              title="Delete entry"
                              className="p-1.5 rounded bg-red-50 text-[#C4472F] hover:bg-red-100"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function computeOwnerBagBalances(data = {}) {
  const intakeByType = new Map();
  const issuedByType = new Map();

  for (const row of data?.bagIntake || []) {
    const rawId = row?.bagTypeId;
    if (!rawId) continue;
    const id = String(rawId);
    intakeByType.set(id, (intakeByType.get(id) || 0) + (Number(row.qty) || 0));
  }

  for (const row of data?.bagIssuance || []) {
    if (row?.status === "REJECTED" || row?.status === "CANCELLED") continue;
    const rawId = row?.bagTypeId || row?.itemId;
    if (!rawId) continue;
    const id = String(rawId);
    issuedByType.set(id, (issuedByType.get(id) || 0) + (Number(row.qty) || 0));
  }

  const allIds = new Set([...intakeByType.keys(), ...issuedByType.keys()]);
  const availableByType = new Map();
  for (const id of allIds) {
    availableByType.set(
      id,
      (intakeByType.get(id) || 0) - (issuedByType.get(id) || 0),
    );
  }

  return { intakeByType, issuedByType, availableByType };
}

function IssueBagsTab({
  data = {},
  mutate,
  session = {},
  isOwner,
  showToast,
}) {
  const bagTypes = useMemo(
    () => getUserBagTypes(data),
    [data?.bagTypes, data?.bagIntake, data?.bagIssuance],
  );

  const [bagTypeId, setBagTypeId] = useState(() => bagTypes[0]?.id || "");
  const [qty, setQty] = useState("");

  const { availableByType } = useMemo(
    () => computeOwnerBagBalances(data),
    [data?.bagIntake, data?.bagIssuance],
  );

  useEffect(() => {
    if (
      bagTypes.length > 0 &&
      !bagTypes.some((t) => String(t.id) === String(bagTypeId))
    ) {
      setBagTypeId(bagTypes[0].id);
    } else if (bagTypes.length === 0 && bagTypeId) {
      setBagTypeId("");
    }
  }, [bagTypes, bagTypeId]);

  const selectedAvailable = bagTypeId
    ? availableByType.get(String(bagTypeId)) ?? 0
    : 0;

  const handleIssue = (e) => {
    e.preventDefault();
    const bType = bagTypes.find((t) => String(t.id) === String(bagTypeId));
    if (!bType) return showToast("Create or select a bag type first!", "warn");

    const parsedQty = Number(qty);
    if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
      return showToast("Quantity must be a positive whole number!", "warn");
    }

    if (parsedQty > selectedAvailable) {
      return showToast(
        `Only ${selectedAvailable} ${bType.name} available in owner stock.`,
        "warn",
      );
    }

    mutate(
      (prev) => {
        const prevBagTypes = getUserBagTypes(prev);
        const prevType = prevBagTypes.find(
          (t) => String(t.id) === String(bagTypeId),
        );
        if (!prevType) return prev;

        const { availableByType: prevAvailable } = computeOwnerBagBalances(prev);
        const currentAvailable = prevAvailable.get(String(bagTypeId)) ?? 0;
        if (parsedQty > currentAvailable) return prev;

        return {
          ...prev,
          bagIssuance: [
            {
              id: uid(),
              date: todayISO(),
              bagTypeId: prevType.id,
              itemName: prevType.name,
              qty: parsedQty,
              status: "PENDING",
              issuedBy: session?.name || "Admin",
              issuedByUserId: session?.id ?? null,
              confirmedBy: null,
              physicalCount: null,
            },
            ...(prev?.bagIssuance || []),
          ],
        };
      },
      "Issued Bags to Manager",
      `${parsedQty} pcs ${bType.name} issued`,
    );

    setQty("");
    showToast("Packing Bags Issued to Manager!");
  };

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] space-y-4 h-fit">
        <p className="font-bold text-[#0B3B45]">
          Issue Packing Bags to Manager
        </p>
        <form onSubmit={handleIssue} className="space-y-3">
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-gray-500">
                Select Bag Type
              </label>
              {bagTypeId && (
                <span className="text-xs font-mono text-[#0B3B45]">
                  Available: {fmt(selectedAvailable, 0)} pcs
                </span>
              )}
            </div>
            <select
              value={bagTypeId}
              onChange={(e) => setBagTypeId(e.target.value)}
              className="inp"
              required
            >
              {bagTypes.length === 0 ? (
                <option value="">
                  No bag types found — add one in Owner Bag Intake first
                </option>
              ) : (
                bagTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} (
                    {fmt(availableByType.get(String(t.id)) ?? 0, 0)} available)
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500">
              Quantity to Issue
            </label>
            <input
              type="number"
              min="1"
              step="1"
              max={selectedAvailable > 0 ? selectedAvailable : undefined}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="200"
              className="inp"
              disabled={!bagTypeId || selectedAvailable <= 0}
              required
            />
          </div>
          <button
            type="submit"
            className="btn-primary w-full disabled:opacity-50"
            disabled={!bagTypeId || selectedAvailable <= 0}
          >
            Transfer Bags to Manager
          </button>
        </form>
      </div>

      <BagIssuanceTable
        data={data}
        mutate={mutate}
        session={session}
        isOwner={isOwner}
        showToast={showToast}
        allowAccept={false}
        title="Bag Issuance Log"
      />
    </div>
  );
}

function ManagerBagAcceptanceTab({
  data = {},
  mutate,
  session = {},
  isOwner,
  showToast,
  acceptanceEnabled,
  onToggleAcceptance,
  savingAcceptance = false,
}) {
  const managerBags = useMemo(() => {
    return computeManagerAcceptedBags(data);
  }, [data]);

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl border border-[#DDE3DA] flex justify-between items-center bg-white">
        <div>
          <p className="font-bold text-sm text-[#0B3B45]">
            Manager Accepted Packing Bags Balance
          </p>
          <p className="text-xs text-gray-500">Required to run production.</p>
        </div>
        <p className="text-2xl font-mono font-bold text-[#E8A23D]">
          {fmt(managerBags?.remainingBags, 0)} pcs
        </p>
      </div>

      <AcceptanceControlBar
        acceptanceEnabled={acceptanceEnabled}
        isOwner={isOwner}
        onToggleAcceptance={onToggleAcceptance}
        disabled={savingAcceptance}
      />

      <BagIssuanceTable
        data={data}
        mutate={mutate}
        session={session}
        isOwner={isOwner}
        showToast={showToast}
        allowAccept
        acceptanceEnabled={acceptanceEnabled}
        title="Bag Issuance Transfers"
      />
    </div>
  );
}

function BagIssuanceTable({
  data = {},
  mutate,
  session = {},
  isOwner,
  showToast,
  allowAccept = true,
  acceptanceEnabled = false,
  title = "Bag Issuance Transfers",
}) {
  const [sortOrder, setSortOrder] = useState("desc");
  const today = todayISO();

  const bagTypes = useMemo(
    () => getUserBagTypes(data),
    [data?.bagTypes, data?.bagIntake, data?.bagIssuance],
  );

  const bagTypeById = useMemo(
    () => new Map(bagTypes.map((t) => [String(t.id), t])),
    [bagTypes],
  );

  const sortedBagIssuance = useMemo(
    () => sortLedgerRows(data?.bagIssuance || [], sortOrder),
    [data?.bagIssuance, sortOrder],
  );

  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({
    date: "",
    bagTypeId: "",
    qty: "",
    physicalCount: "",
  });

  const handleAccept = (issuanceId, physicalCountInput) => {
    if (!acceptanceEnabled) {
      return showToast(
        "Stock acceptance is disabled. Only the Owner can enable it.",
        "warn",
      );
    }

    const issuanceRecord = (data?.bagIssuance || []).find(
      (i) => i.id === issuanceId,
    );
    if (!issuanceRecord) {
      return showToast("Issuance record not found.", "warn");
    }

    const issuedQty = Number(issuanceRecord.qty ?? 0);
    const parsedCount = Number(physicalCountInput) || 0;

    if (parsedCount <= 0) {
      return showToast("Enter a positive physical bag count!", "warn");
    }
    if (issuedQty > 0 && parsedCount > issuedQty) {
      return showToast(
        `Accepted count (${parsedCount} pcs) cannot exceed issued quantity (${issuedQty} pcs)!`,
        "warn",
      );
    }

    if (isOwner) {
      const confirmed = window.confirm(
        `Warning: You are signed in as the Business Owner. Accepting ${parsedCount} packing bags in your own capacity bypasses independent Manager custody verification.\n\nDo you want to continue?`,
      );
      if (!confirmed) return;
    }

    const acceptorName = isOwner
      ? `${session?.name || "Owner"} (Owner)`
      : session?.name || "Manager";

    mutate(
      (prev) => {
        const nextIssuance = (prev?.bagIssuance || []).map((item) =>
          item.id === issuanceId
            ? {
                ...item,
                status: "ACCEPTED",
                accepted: true,
                confirmedBy: acceptorName,
                physicalCount: parsedCount,
              }
            : item,
        );

        const notif = {
          id: uid(),
          ts: new Date().toLocaleTimeString(),
          read: false,
          title: isOwner
            ? "Owner Bag Acceptance Override"
            : "Manager Bag Acceptance",
          msg: `${acceptorName} accepted bag transfer ID #${issuanceId.slice(0, 5)} with physical count: ${parsedCount}`,
        };

        return {
          ...prev,
          bagIssuance: nextIssuance,
          notifications: [notif, ...(prev?.notifications || [])],
        };
      },
      isOwner ? "Accepted Bag Stock (Owner Capacity)" : "Accepted Bag Stock",
      `Confirmed ${parsedCount} bags (${acceptorName})`,
    );

    showToast("Packing Bags Accepted!");
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setEditDraft({
      date: item.date || todayISO(),
      bagTypeId: item.bagTypeId || item.itemId || "",
      qty: String(item.qty ?? ""),
      physicalCount:
        item.physicalCount != null ? String(item.physicalCount) : "",
    });
  };

  const saveEdit = (item) => {
    const parsedQty = Number(editDraft.qty);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      return showToast("Quantity must be positive!", "warn");
    }

    const isAccepted = item.status === "ACCEPTED";
    const rawPhysical =
      editDraft.physicalCount === "" ? parsedQty : Number(editDraft.physicalCount);
    const parsedPhysical = isAccepted ? rawPhysical : item.physicalCount;
    if (isAccepted && (!Number.isFinite(parsedPhysical) || parsedPhysical < 0)) {
      return showToast("Accepted physical count cannot be negative!", "warn");
    }
    if (isAccepted && parsedPhysical > parsedQty) {
      return showToast(
        `Accepted physical count (${parsedPhysical}) cannot exceed issued quantity (${parsedQty})!`,
        "warn",
      );
    }

    const bType = bagTypeById.get(String(editDraft.bagTypeId));

    mutate(
      (prev) => ({
        ...prev,
        bagIssuance: (prev?.bagIssuance || []).map((entry) =>
          entry.id === item.id
            ? {
                ...entry,
                date: editDraft.date || entry.date,
                bagTypeId: editDraft.bagTypeId || entry.bagTypeId,
                itemName: bType ? bType.name : entry.itemName,
                qty: parsedQty,
                physicalCount: isAccepted ? parsedPhysical : entry.physicalCount,
              }
            : entry,
        ),
      }),
      "Edited Bag Issuance",
      `Updated bag issuance #${item.id.slice(0, 6)} to ${parsedQty} pcs`,
    );

    setEditingId(null);
    showToast("Bag issuance entry updated!");
  };

  const deleteEntry = (item) => {
    const extraNote =
      item.status === "ACCEPTED"
        ? " This transfer was already accepted and will reduce manager packing bag balance."
        : "";
    if (
      !window.confirm(
        `Delete bag issuance entry (${item.qty} pcs on ${item.date})?${extraNote}`,
      )
    ) {
      return;
    }

    mutate(
      (prev) => ({
        ...prev,
        bagIssuance: (prev?.bagIssuance || []).filter(
          (entry) => entry.id !== item.id,
        ),
      }),
      "Deleted Bag Issuance",
      `Removed bag issuance #${item.id.slice(0, 6)} (${item.qty} pcs on ${item.date})`,
    );

    if (editingId === item.id) setEditingId(null);
    showToast("Bag issuance entry deleted.");
  };

  return (
    <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <p className="font-bold text-[#0B3B45]">{title}</p>
        <SortOrderButton
          sortOrder={sortOrder}
          onToggle={() =>
            setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))
          }
        />
      </div>
      <table className="w-full text-xs">
        <thead>
          <tr className="bg-[#F7F8F5] text-left">
            <th className="p-2">Date</th>
            <th className="p-2">Bag Type</th>
            <th className="p-2 text-right">Qty</th>
            <th className="p-2">Status</th>
            <th className="p-2">Physical Count / Details</th>
            {isOwner && <th className="p-2 text-right">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {sortedBagIssuance.length === 0 ? (
            <tr className="border-t">
              <td
                colSpan={isOwner ? 6 : 5}
                className="p-4 text-center text-gray-500"
              >
                No bag issuance records yet.
              </td>
            </tr>
          ) : (
            sortedBagIssuance.map((item) => {
              const isEditing = editingId === item.id;
              const issuedQty = Number(item.qty ?? 0);
              const bType = bagTypeById.get(
                String(
                  isEditing ? editDraft.bagTypeId : item.bagTypeId || item.itemId,
                ),
              );
              const statusLabel =
                item.status ||
                (item.distributionType
                  ? `ISSUED (${item.distributionType.toUpperCase()})`
                  : "RECORDED");

              return (
                <tr
                  key={item.id}
                  className={`border-t ${item.date === today ? "bg-teal-50/40" : ""}`}
                >
                  <td className="p-2 font-mono whitespace-nowrap">
                    {isEditing ? (
                      <input
                        type="date"
                        value={editDraft.date}
                        onChange={(e) =>
                          setEditDraft((d) => ({ ...d, date: e.target.value }))
                        }
                        className="inp py-1 text-xs w-32"
                      />
                    ) : (
                      <>
                        {item.date}
                        {item.date === today && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-sans font-bold">
                            Today
                          </span>
                        )}
                      </>
                    )}
                  </td>
                  <td className="p-2 font-semibold">
                    {isEditing && bagTypes.length > 0 ? (
                      <select
                        value={editDraft.bagTypeId}
                        onChange={(e) =>
                          setEditDraft((d) => ({
                            ...d,
                            bagTypeId: e.target.value,
                          }))
                        }
                        className="inp py-1 text-xs min-w-28"
                      >
                        {bagTypes.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      bType?.name || item.itemName || "Bags"
                    )}
                  </td>
                  <td className="p-2 text-right font-mono">
                    {isEditing ? (
                      <input
                        type="number"
                        min="1"
                        value={editDraft.qty}
                        onChange={(e) =>
                          setEditDraft((d) => ({ ...d, qty: e.target.value }))
                        }
                        className="inp py-1 text-xs w-20 text-right"
                      />
                    ) : (
                      issuedQty
                    )}
                  </td>
                  <td className="p-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        item.status === "ACCEPTED"
                          ? "bg-green-100 text-green-800"
                          : item.status === "PENDING"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </td>
                  <td className="p-2">
                    {isEditing && item.status === "ACCEPTED" ? (
                      <input
                        type="number"
                        min="0"
                        max={Number(editDraft.qty) || undefined}
                        value={editDraft.physicalCount}
                        onChange={(e) =>
                          setEditDraft((d) => ({
                            ...d,
                            physicalCount: e.target.value,
                          }))
                        }
                        placeholder="Physical pcs"
                        className="inp py-1 text-xs w-24"
                      />
                    ) : item.status === "PENDING" && allowAccept ? (
                      <AcceptForm
                        session={session}
                        isOwner={isOwner}
                        maxQty={issuedQty}
                        acceptanceEnabled={acceptanceEnabled}
                        onAccept={(count) => handleAccept(item.id, count)}
                      />
                    ) : item.status === "PENDING" ? (
                      <span className="text-amber-700 font-mono">
                        Awaiting confirmation
                      </span>
                    ) : item.confirmedBy ? (
                      <span className="text-gray-500 font-mono">
                        Confirmed: {item.physicalCount} pcs by{" "}
                        {item.confirmedBy}
                      </span>
                    ) : (
                      <span className="text-gray-600">
                        {item.recipient || "—"}
                      </span>
                    )}
                  </td>
                  {isOwner && (
                    <td className="p-2 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={() => saveEdit(item)}
                            title="Save changes"
                            className="p-1.5 rounded bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                          >
                            <Check size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            title="Cancel edit"
                            className="p-1.5 rounded bg-gray-100 text-gray-600 hover:bg-gray-200"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            title="Edit entry"
                            className="p-1.5 rounded bg-gray-100 text-[#0B3B45] hover:bg-gray-200"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteEntry(item)}
                            title="Delete entry"
                            className="p-1.5 rounded bg-red-50 text-[#C4472F] hover:bg-red-100"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

function AcceptForm({
  session = {},
  label = "Physical Count",
  maxQty,
  acceptanceEnabled = true,
  onAccept,
}) {
  const isManager = session?.role === "manager" || session?.role === "owner";
  const [cnt, setCnt] = useState("");

  if (!isManager) return null;

  const parsed = Number(cnt);
  const exceedsMax = maxQty != null && maxQty > 0 && parsed > maxQty;
  const canSubmit =
    acceptanceEnabled && Number.isInteger(parsed) && parsed > 0 && !exceedsMax;

  return (
    <div className="flex gap-1.5 items-center min-w-0 w-full">
      <input
        type="number"
        min="1"
        step="1"
        inputMode="numeric"
        max={maxQty > 0 ? maxQty : undefined}
        value={cnt}
        onChange={(e) => setCnt(e.target.value)}
        placeholder={label}
        disabled={!acceptanceEnabled}
        aria-label={label}
        className="inp py-1.5 px-2 text-xs font-mono tabular-nums text-[#0B3B45] bg-white min-w-[5.5rem] w-28 flex-1 disabled:opacity-50"
        required
      />
      <button
        type="button"
        disabled={!canSubmit}
        onClick={() => {
          if (!canSubmit) return;
          onAccept(parsed);
          setCnt("");
        }}
        className="btn-success text-xs py-1.5 px-2.5 shrink-0 disabled:opacity-50"
      >
        Accept
      </button>
    </div>
  );
}
