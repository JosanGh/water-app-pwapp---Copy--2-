import React, { useState, useEffect, useMemo } from "react";
import { Plus, Pencil, Trash2, Check, X } from "lucide-react";
import {
  uid,
  todayISO,
  fmt,
  computeManagerAcceptedRolls,
  computeManagerAcceptedBags,
} from "../../lib/helpers";

export function WarehouseModule({
  data = {},
  mutate,
  session = {},
  showToast,
}) {
  const isOwner = session?.role === "owner" || session?.role === "admin";
  const [tab, setTab] = useState(isOwner ? "roll-intake" : "roll-accept");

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
        />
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
        const existing = (data?.rollTypes || []).find(
          (t) => t.id === selectedTypeId,
        );
        if (existing) {
          typeName = existing.name;
          weightPerRoll = Number(existing.standardWeightKg) || 0;
        }
      }

      mutate(
        (prev) => {
          const rollTypeExists = (prev?.rollTypes || []).some(
            (t) => t.id === typeId,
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
              i.rollTypeId === typeId &&
              i.date === todayISO() &&
              i.supplier === supplier,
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
                date: todayISO(),
                rollTypeId: typeId,
                supplier,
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
    const rType = (data?.rollTypes || []).find(
      (t) => t.id === editDraft.rollTypeId,
    );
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
    const rType = (data?.rollTypes || []).find((t) => t.id === row.rollTypeId);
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
        className="bg-white p-5 rounded-2xl border border-[#DDE3DA] space-y-3"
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
                const existing = (data?.rollTypes || []).find(
                  (t) => t.id === e.target.value,
                );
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
        <p className="font-bold text-[#0B3B45] mb-3">
          Owner Stock Ledger (Includes Suppliers)
        </p>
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
            {(data?.intake || []).map((r) => {
              const isEditing = editingId === r.id;
              const rollType = (data?.rollTypes || []).find(
                (t) => t.id === (isEditing ? editDraft.rollTypeId : r.rollTypeId),
              );
              const previewWeight = isEditing
                ? (Number(editDraft.qty) || 0) *
                  (rollType ? Number(rollType.standardWeightKg) || 0 : 0)
                : r.weightKg;

              return (
                <tr key={r.id} className="border-t">
                  <td className="p-2 font-mono">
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
                      r.date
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
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function IssueRollsTab({
  data = {},
  mutate,
  session = {},
  isOwner,
  showToast,
}) {
  const [rollTypeId, setRollTypeId] = useState(
    (data?.rollTypes || [])[0]?.id || "",
  );
  const [qty, setQty] = useState("");

  useEffect(() => {
    if ((data?.rollTypes || []).length > 0 && !rollTypeId) {
      setRollTypeId(data.rollTypes[0].id);
    }
  }, [data?.rollTypes, rollTypeId]);

  const handleIssue = (e) => {
    e.preventDefault();
    const parsedQty = Number(qty) || 0;
    if (parsedQty <= 0)
      return showToast("Enter a positive quantity of rolls!", "warn");

    const rType = (data?.rollTypes || []).find((t) => t.id === rollTypeId);
    if (!rType) return showToast("Select a valid roll type", "warn");

    const weightKg = parsedQty * (Number(rType.standardWeightKg) || 0);

    mutate(
      (prev) => ({
        ...prev,
        issuance: [
          {
            id: uid(),
            date: todayISO(),
            rollTypeId,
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
      }),
      "Issued Rolls to Manager",
      `${parsedQty} rolls issued to Manager`,
    );

    setQty("");
    showToast("Rolls Issued! Pending Manager Confirmation.");
  };

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] space-y-4 h-fit">
        <p className="font-bold text-[#0B3B45]">Issue Film Rolls to Manager</p>
        <form onSubmit={handleIssue} className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-gray-500">
              Select Roll Type
            </label>
            <select
              value={rollTypeId}
              onChange={(e) => setRollTypeId(e.target.value)}
              className="inp"
              required
            >
              {(data?.rollTypes || []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.standardWeightKg} kg/roll)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500">
              Number of Rolls to Issue (Roll Count)
            </label>
            <input
              type="number"
              min="1"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="5"
              className="inp"
              required
            />
          </div>
          <button type="submit" className="btn-primary w-full">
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

      <RollIssuanceTable
        data={data}
        mutate={mutate}
        session={session}
        isOwner={isOwner}
        showToast={showToast}
        allowAccept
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
  title = "Roll Custody Transfers",
}) {
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({
    date: "",
    rollTypeId: "",
    qty: "",
    physicalCount: "",
  });

  const handleAccept = (issuanceId, physicalRollsCountInput) => {
    const parsedCount = Number(physicalRollsCountInput) || 0;
    if (parsedCount <= 0)
      return showToast("Enter a valid physical roll count!", "warn");

    const issuanceRecord = (data?.issuance || []).find(
      (i) => i.id === issuanceId,
    );
    const rType = (data?.rollTypes || []).find(
      (t) => t.id === issuanceRecord?.rollTypeId,
    );
    const weightKgCalculated = rType
      ? parsedCount * (Number(rType.standardWeightKg) || 0)
      : Number(issuanceRecord?.weightKg) || 0;

    mutate(
      (prev) => {
        const nextIssuance = (prev?.issuance || []).map((item) =>
          item.id === issuanceId
            ? {
                ...item,
                status: "ACCEPTED",
                accepted: true,
                confirmedBy: session?.name || "Manager",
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
          title: "Manager Roll Count Acceptance",
          msg: `Manager ${session?.name || "Manager"} accepted ${parsedCount} rolls (${weightKgCalculated} kg) for transfer ID #${issuanceId.slice(0, 5)}`,
        };

        return {
          ...prev,
          issuance: nextIssuance,
          notifications: [notif, ...(prev?.notifications || [])],
        };
      },
      "Accepted Roll Stock",
      `Confirmed ${parsedCount} rolls`,
    );

    showToast("Roll Stock Accepted & Confirmation sent to Admin!");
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

    const rType = (data?.rollTypes || []).find(
      (t) => t.id === editDraft.rollTypeId,
    );
    const isAccepted = item.status === "ACCEPTED";
    const parsedPhysical = isAccepted
      ? Number(editDraft.physicalCount || parsedQty)
      : item.physicalCount;
    if (isAccepted && (!Number.isFinite(parsedPhysical) || parsedPhysical <= 0)) {
      return showToast("Accepted physical count must be positive!", "warn");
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
      <p className="font-bold text-[#0B3B45] mb-3">{title}</p>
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
          {(data?.issuance || []).map((item) => {
            const isEditing = editingId === item.id;
            const rType = (data?.rollTypes || []).find(
              (t) =>
                t.id ===
                (isEditing
                  ? editDraft.rollTypeId
                  : item.rollTypeId || item.itemId),
            );
            const statusLabel =
              item.status ||
              (item.distributionType
                ? `ISSUED (${item.distributionType.toUpperCase()})`
                : "RECORDED");

            return (
              <tr key={item.id} className="border-t">
                <td className="p-2 font-mono">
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
                    item.date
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
                    `${item.qty ?? item.rollsCount} rolls`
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
                      label="Rolls Received"
                      onAccept={(count) => handleAccept(item.id, count)}
                    />
                  ) : item.status === "PENDING" ? (
                    <span className="text-amber-700 font-mono">
                      Awaiting confirmation
                    </span>
                  ) : item.confirmedBy ? (
                    <span className="text-gray-600 font-mono">
                      Confirmed: <strong>{item.physicalCount} rolls</strong> by{" "}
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
          })}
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
      const existing = (data?.bagTypes || []).find(
        (t) => t.name.trim().toLowerCase() === typeName.trim().toLowerCase(),
      );
      if (existing) {
        bId = existing.id;
        nameToSave = existing.name;
      } else {
        bId = uid();
      }
    } else {
      const existing = (data?.bagTypes || []).find(
        (t) => t.id === selectedBagTypeId,
      );
      if (existing) nameToSave = existing.name;
    }

    mutate(
      (prev) => {
        const bagTypeExists = (prev?.bagTypes || []).some((t) => t.id === bId);
        const nextBagTypes = bagTypeExists
          ? prev.bagTypes
          : [
              ...(prev?.bagTypes || []),
              { id: bId, name: nameToSave.trim(), capacity: 30 },
            ];

        return {
          ...prev,
          bagTypes: nextBagTypes,
          bagIntake: [
            {
              id: uid(),
              date: todayISO(),
              bagTypeId: bId,
              supplier,
              qty: parsedQty,
            },
            ...(prev?.bagIntake || []),
          ],
        };
      },
      "Bag Intake Recorded",
      `${parsedQty} pcs ${nameToSave}`,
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

    mutate(
      (prev) => ({
        ...prev,
        bagIntake: (prev?.bagIntake || []).map((item) =>
          item.id === row.id
            ? {
                ...item,
                date: editDraft.date || item.date,
                bagTypeId: editDraft.bagTypeId || item.bagTypeId,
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
      (data?.bagTypes || []).find((t) => t.id === row.bagTypeId)?.name ||
      "Bags";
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
        className="bg-white p-5 rounded-2xl border border-[#DDE3DA] space-y-3"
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
            {(data?.bagTypes || []).map((t) => (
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
        <p className="font-bold text-[#0B3B45] mb-3">
          Owner Stock Ledger (Includes Suppliers)
        </p>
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
            {(data?.bagIntake || []).map((r) => {
              const isEditing = editingId === r.id;
              return (
                <tr key={r.id} className="border-t">
                  <td className="p-2 font-mono">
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
                      r.date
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
                        {(data?.bagTypes || []).map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      (data?.bagTypes || []).find((t) => t.id === r.bagTypeId)
                        ?.name || "Bags"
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
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function IssueBagsTab({
  data = {},
  mutate,
  session = {},
  isOwner,
  showToast,
}) {
  const [bagTypeId, setBagTypeId] = useState(
    (data?.bagTypes || [])[0]?.id || "",
  );
  const [qty, setQty] = useState("");

  useEffect(() => {
    if ((data?.bagTypes || []).length > 0 && !bagTypeId) {
      setBagTypeId(data.bagTypes[0].id);
    }
  }, [data?.bagTypes, bagTypeId]);

  const handleIssue = (e) => {
    e.preventDefault();
    const parsedQty = Number(qty) || 0;
    if (parsedQty <= 0) return showToast("Quantity must be positive!", "warn");

    mutate(
      (prev) => ({
        ...prev,
        bagIssuance: [
          {
            id: uid(),
            date: todayISO(),
            bagTypeId,
            qty: parsedQty,
            status: "PENDING",
            issuedBy: session?.name || "Admin",
            issuedByUserId: session?.id,
            confirmedBy: null,
            physicalCount: null,
          },
          ...(prev?.bagIssuance || []),
        ],
      }),
      "Issued Bags to Manager",
      `${parsedQty} pcs issued`,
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
            <label className="text-xs font-semibold text-gray-500">
              Select Bag Type
            </label>
            <select
              value={bagTypeId}
              onChange={(e) => setBagTypeId(e.target.value)}
              className="inp"
              required
            >
              {(data?.bagTypes || []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500">
              Quantity to Issue
            </label>
            <input
              type="number"
              min="1"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="200"
              className="inp"
              required
            />
          </div>
          <button type="submit" className="btn-primary w-full">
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
}) {
  const managerBags = useMemo(() => computeManagerAcceptedBags(data), [data]);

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

      <BagIssuanceTable
        data={data}
        mutate={mutate}
        session={session}
        isOwner={isOwner}
        showToast={showToast}
        allowAccept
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
  title = "Bag Issuance Transfers",
}) {
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({
    date: "",
    bagTypeId: "",
    qty: "",
    physicalCount: "",
  });

  const handleAccept = (issuanceId, physicalCountInput) => {
    const parsedCount = Number(physicalCountInput) || 0;
    if (parsedCount < 0) return showToast("Count cannot be negative!", "warn");

    mutate(
      (prev) => {
        const nextIssuance = (prev?.bagIssuance || []).map((item) =>
          item.id === issuanceId
            ? {
                ...item,
                status: "ACCEPTED",
                accepted: true,
                confirmedBy: session?.name || "Manager",
                physicalCount: parsedCount,
              }
            : item,
        );

        const notif = {
          id: uid(),
          ts: new Date().toLocaleTimeString(),
          read: false,
          title: "Manager Bag Acceptance",
          msg: `Manager ${session?.name || "Manager"} accepted bag transfer ID #${issuanceId.slice(0, 5)} with physical count: ${parsedCount}`,
        };

        return {
          ...prev,
          bagIssuance: nextIssuance,
          notifications: [notif, ...(prev?.notifications || [])],
        };
      },
      "Accepted Bag Stock",
      `Confirmed ${parsedCount} bags`,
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
    const parsedPhysical = isAccepted
      ? Number(editDraft.physicalCount || parsedQty)
      : item.physicalCount;
    if (isAccepted && (!Number.isFinite(parsedPhysical) || parsedPhysical < 0)) {
      return showToast("Accepted physical count cannot be negative!", "warn");
    }

    const bType = (data?.bagTypes || []).find(
      (t) => t.id === editDraft.bagTypeId,
    );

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
      <p className="font-bold text-[#0B3B45] mb-3">{title}</p>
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
          {(data?.bagIssuance || []).map((item) => {
            const isEditing = editingId === item.id;
            const bType = (data?.bagTypes || []).find(
              (t) =>
                t.id ===
                (isEditing
                  ? editDraft.bagTypeId
                  : item.bagTypeId || item.itemId),
            );
            const statusLabel =
              item.status ||
              (item.distributionType
                ? `ISSUED (${item.distributionType.toUpperCase()})`
                : "RECORDED");

            return (
              <tr key={item.id} className="border-t">
                <td className="p-2 font-mono">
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
                    item.date
                  )}
                </td>
                <td className="p-2 font-semibold">
                  {isEditing && (data?.bagTypes || []).length > 0 ? (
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
                      {(data?.bagTypes || []).map((t) => (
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
                    item.qty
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
                      onAccept={(count) => handleAccept(item.id, count)}
                    />
                  ) : item.status === "PENDING" ? (
                    <span className="text-amber-700 font-mono">
                      Awaiting confirmation
                    </span>
                  ) : item.confirmedBy ? (
                    <span className="text-gray-500 font-mono">
                      Confirmed: {item.physicalCount} pcs by {item.confirmedBy}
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
          })}
        </tbody>
      </table>
    </div>
  );
}

function AcceptForm({ session = {}, label = "Physical Count", onAccept }) {
  const isManager = session?.role === "manager" || session?.role === "owner";
  const [cnt, setCnt] = useState("");

  if (!isManager) return null;

  return (
    <div className="flex gap-1 items-center">
      <input
        type="number"
        min="1"
        value={cnt}
        onChange={(e) => setCnt(e.target.value)}
        placeholder={label}
        className="inp py-1 text-xs w-28"
        required
      />
      <button
        type="button"
        onClick={() => {
          if (Number(cnt) > 0) {
            onAccept(cnt);
            setCnt("");
          }
        }}
        className="btn-success text-xs py-1 px-2"
      >
        Accept
      </button>
    </div>
  );
}
