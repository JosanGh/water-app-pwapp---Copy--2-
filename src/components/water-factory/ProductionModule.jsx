import { useState, useEffect, useMemo } from "react";
import {
  AlertTriangle,
  PlusCircle,
  Plus,
  X,
  Calendar,
  Archive,
  Check,
  ArrowLeftRight,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
} from "lucide-react";
import { IssuanceModal } from "./IssuanceModal";
import {
  uid,
  todayISO,
  fmt,
  computeManagerAcceptedRolls,
  computeManagerAcceptedBags,
  getUserBagTypes,
} from "../../lib/helpers";

const EMPTY_LIST = Object.freeze([]);

function compareValues(a, b, direction = "asc") {
  const factor = direction === "asc" ? 1 : -1;

  const aEmpty = a === null || a === undefined || a === "";
  const bEmpty = b === null || b === undefined || b === "";
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;

  if (typeof a === "number" && typeof b === "number") {
    if (!Number.isFinite(a) && !Number.isFinite(b)) return 0;
    if (!Number.isFinite(a)) return 1;
    if (!Number.isFinite(b)) return -1;
    return (a - b) * factor;
  }

  return (
    String(a).localeCompare(String(b), undefined, {
      numeric: true,
      sensitivity: "base",
    }) * factor
  );
}

function SortableHeader({
  label,
  sortKey,
  sortConfig,
  onSort,
  align = "left",
}) {
  const active = sortConfig.key === sortKey;
  const Icon = !active
    ? ArrowUpDown
    : sortConfig.direction === "asc"
      ? ArrowUp
      : ArrowDown;

  return (
    <th
      className={`p-2 select-none ${align === "right" ? "text-right" : "text-left"}`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 font-semibold hover:text-[#1C8C9E] transition ${
          align === "right" ? "flex-row-reverse" : ""
        } ${active ? "text-[#0B3B45]" : "text-gray-700"}`}
        aria-label={`Sort by ${label} (${active ? sortConfig.direction : "unsorted"})`}
      >
        <span>{label}</span>
        <Icon size={12} className={active ? "text-[#1C8C9E]" : "opacity-50"} />
      </button>
    </th>
  );
}

export function ProductionModule({
  data = {},
  mutate,
  session = {},
  showToast,
}) {
  const isAdmin = session?.role === "admin" || session?.role === "owner";

  const managerRolls = useMemo(() => computeManagerAcceptedRolls(data), [data]);
  const managerBags = useMemo(() => computeManagerAcceptedBags(data), [data]);

  const machinesList = useMemo(() => data?.machines || [], [data?.machines]);
  const rollTypesList = useMemo(() => data?.rollTypes || EMPTY_LIST, [data?.rollTypes]);

  const [operatorName, setOperatorName] = useState("");
  const [machineUnit, setMachineUnit] = useState(machinesList[0] || "");
  const [newMachineName, setNewMachineName] = useState("");
  const [isAddingMachine, setIsAddingMachine] = useState(false);

  const [rollTypeId, setRollTypeId] = useState(rollTypesList[0]?.id || "");
  const [rollsUsedCount, setRollsUsedCount] = useState("1");
  const [weightUsed, setWeightUsed] = useState("");
  const [bagsUsedQty, setBagsUsedQty] = useState("");
  const [actualBags, setActualBags] = useState("");
  const [leakage, setLeakage] = useState("0");
  const [freeBags, setFreeBags] = useState("0");

  // State for Previous Production Balance
  const [openingDate, setOpeningDate] = useState(todayISO());
  const [openingGrossBags, setOpeningGrossBags] = useState("");
  const [openingLeakage, setOpeningLeakage] = useState("0");
  const [openingFreeBags, setOpeningFreeBags] = useState("0");
  const [openingNotes, setOpeningNotes] = useState("");

  // Production logs table sort state (default: newest date first)
  const [logSort, setLogSort] = useState({ key: "date", direction: "desc" });

  const handleLogSort = (key) => {
    setLogSort((prev) => ({
      key,
      direction:
        prev.key === key && prev.direction === "desc" ? "asc" : "desc",
    }));
  };

  const sortedProductionRuns = useMemo(() => {
    const rows = [...(data?.productionRuns || [])];
    const getSortValue = (r, key) => {
      switch (key) {
        case "date":
          return r.date || "";
        case "operator":
          return r.operatorName || r.recordedBy || "";
        case "machine":
          return r.machineUnit || "Main Machine";
        case "rolls":
          return r.isInitialBalance ? -1 : Number(r.rollsUsedCount || 0);
        case "bagsUsed":
          return r.isInitialBalance ? -1 : Number(r.bagsUsedQty ?? -1);
        case "actualBags":
          return Number(r.actualBags || 0);
        case "leakageBags":
          return Number(r.leakageBags || 0);
        case "freeBags":
          return Number(r.freeBags || 0);
        case "netAvailableBags":
          return Number(r.netAvailableBags || 0);
        default:
          return r[key];
      }
    };

    rows.sort((a, b) => {
      const primary = compareValues(
        getSortValue(a, logSort.key),
        getSortValue(b, logSort.key),
        logSort.direction,
      );
      if (primary !== 0) return primary;
      return compareValues(
        a.recordUpdatedAt || a.id || "",
        b.recordUpdatedAt || b.id || "",
        logSort.direction,
      );
    });
    return rows;
  }, [data?.productionRuns, logSort]);

  useEffect(() => {
    if (
      rollTypesList.length > 0 &&
      (!rollTypeId ||
        !rollTypesList.some((t) => String(t.id) === String(rollTypeId)))
    ) {
      setRollTypeId(rollTypesList[0].id);
    }
  }, [rollTypesList, rollTypeId]);

  useEffect(() => {
    if (
      machinesList.length > 0 &&
      (!machineUnit || !machinesList.includes(machineUnit))
    ) {
      setMachineUnit(machinesList[0]);
    }
  }, [machinesList, machineUnit]);

  const selectedType = rollTypesList.find(
    (t) => String(t.id) === String(rollTypeId),
  );
  const autoWeight =
    Number(rollsUsedCount || 0) * (Number(selectedType?.standardWeightKg) || 25);

  const canProduce =
    Number(managerRolls?.rollsCount || 0) > 0 &&
    Number(managerBags?.remainingBags || 0) > 0;

  const handleRegisterMachine = (e) => {
    e.preventDefault();
    const formattedName = newMachineName.trim();
    if (!formattedName) {
      showToast("Please enter a valid machine unit name!", "warn");
      return;
    }

    if (machinesList.includes(formattedName)) {
      showToast("This machine is already registered!", "warn");
      return;
    }

    const nowIso = new Date().toISOString();
    mutate(
      (prev) => ({
        ...prev,
        machines: [...(prev?.machines || []), formattedName],
        machineRecordMetadata: {
          ...(prev?.machineRecordMetadata || {}),
          [formattedName]: {
            id: formattedName,
            createdByUserId: session?.id ?? null,
            recordUpdatedAt: nowIso,
          },
        },
      }),
      "Registered Machine Unit",
      `Added new production unit: ${formattedName}`,
    );

    setMachineUnit(formattedName);
    setNewMachineName("");
    setIsAddingMachine(false);
    showToast(`Machine "${formattedName}" registered successfully!`);
  };

  const handleRunProduction = (e) => {
    e.preventDefault();
    if (!canProduce) {
      showToast(
        "PRODUCTION BLOCKED: Rolls or Packing Bags not available in manager floor inventory!",
        "warn",
      );
      return;
    }

    const cleanOperator = operatorName.trim();
    if (!cleanOperator) {
      showToast("Please specify the Machine Operator Name!", "warn");
      return;
    }

    if (!machineUnit) {
      showToast("Register or select a Production Machine Unit first!", "warn");
      return;
    }

    if (!rollTypeId) {
      showToast("Select a Film Roll Type first!", "warn");
      return;
    }

    const rollCountNum = Number(rollsUsedCount);
    const weightUsedNum = weightUsed !== "" ? Number(weightUsed) : autoWeight;
    const bagsUsedNum = Number(bagsUsedQty);
    const actualBagsNum = Number(actualBags);
    const leakageNum = Number(leakage || 0);
    const freeNum = Number(freeBags || 0);

    if (
      !Number.isInteger(rollCountNum) ||
      !Number.isInteger(bagsUsedNum) ||
      !Number.isInteger(actualBagsNum) ||
      !Number.isInteger(leakageNum) ||
      !Number.isInteger(freeNum) ||
      !Number.isFinite(weightUsedNum) ||
      rollCountNum <= 0 ||
      weightUsedNum <= 0 ||
      actualBagsNum <= 0 ||
      bagsUsedNum <= 0 ||
      leakageNum < 0 ||
      freeNum < 0
    ) {
      showToast("Please enter positive whole-number operational figures!", "warn");
      return;
    }

    if (leakageNum + freeNum > actualBagsNum) {
      showToast(
        "Leakages plus Free Bags cannot exceed Gross Produced Bags!",
        "warn",
      );
      return;
    }

    if (rollCountNum > managerRolls.rollsCount) {
      showToast(
        `Cannot use more rolls than available (${managerRolls.rollsCount} rolls)`,
        "warn",
      );
      return;
    }

    if (bagsUsedNum > managerBags.remainingBags) {
      showToast(
        `Cannot use more packing bags than available (${managerBags.remainingBags} pcs)`,
        "warn",
      );
      return;
    }

    const netProduced = actualBagsNum - leakageNum - freeNum;
    const recorderName = session?.name || session?.userName || "Operator";
    const recorderId = session?.id ?? null;
    const nowIso = new Date().toISOString();
    const runDate = todayISO();

    mutate(
      (prev) => ({
        ...prev,
        productionRuns: [
          {
            id: uid(),
            date: runDate,
            operatorName: cleanOperator,
            machineUnit,
            rollTypeId,
            rollsUsedCount: rollCountNum,
            weightUsedKg: weightUsedNum,
            bagsUsedQty: bagsUsedNum,
            actualBags: actualBagsNum,
            leakageBags: leakageNum,
            freeBags: freeNum,
            netAvailableBags: netProduced,
            recordedBy: recorderName,
            recordedByUserId: recorderId,
            isInitialBalance: false,
            recordUpdatedAt: nowIso,
          },
          ...(prev?.productionRuns || []),
        ],
        bagUsage: [
          {
            id: uid(),
            date: runDate,
            qty: bagsUsedNum,
            reason: `Production Run - ${machineUnit} (${cleanOperator})`,
            usedBy: recorderName,
            recordedByUserId: recorderId,
            recordUpdatedAt: nowIso,
          },
          ...(prev?.bagUsage || []),
        ],
      }),
      "Recorded Production Run",
      `${netProduced} sellable sachet bags produced by ${cleanOperator}`,
    );

    setOperatorName("");
    setWeightUsed("");
    setActualBags("");
    setLeakage("0");
    setFreeBags("0");
    setBagsUsedQty("");
    showToast("Production Machine Run Logged Successfully!");
  };

  const handleRecordOpeningBalance = (e) => {
    e.preventDefault();

    const grossNum = Number(openingGrossBags);
    const leakageNum = Number(openingLeakage || 0);
    const freeNum = Number(openingFreeBags || 0);

    if (
      !Number.isInteger(grossNum) ||
      !Number.isInteger(leakageNum) ||
      !Number.isInteger(freeNum) ||
      grossNum <= 0 ||
      leakageNum < 0 ||
      freeNum < 0
    ) {
      showToast("Please enter valid whole-number opening stock counts!", "warn");
      return;
    }

    if (leakageNum + freeNum > grossNum) {
      showToast(
        "Initial Leakage plus Free Bags cannot exceed Gross Produced Bags!",
        "warn",
      );
      return;
    }

    const netProduced = grossNum - leakageNum - freeNum;
    const recorderName = session?.name || session?.userName || "Operator";
    const nowIso = new Date().toISOString();

    mutate(
      (prev) => ({
        ...prev,
        productionRuns: [
          {
            id: uid(),
            date: openingDate || todayISO(),
            operatorName: "Initial Inventory Entry",
            machineUnit: "Historical Opening Stock",
            rollTypeId: "",
            rollsUsedCount: 0,
            weightUsedKg: 0,
            bagsUsedQty: 0,
            actualBags: grossNum,
            leakageBags: leakageNum,
            freeBags: freeNum,
            netAvailableBags: netProduced,
            recordedBy: recorderName,
            recordedByUserId: session?.id ?? null,
            isInitialBalance: true,
            recordUpdatedAt: nowIso,
            notes:
              openingNotes.trim() ||
              "Initial stock balance recorded prior to software usage",
          },
          ...(prev?.productionRuns || []),
        ],
      }),
      "Recorded Opening Balance",
      `Logged ${netProduced} bags as initial stock balance.`,
    );

    setOpeningGrossBags("");
    setOpeningLeakage("0");
    setOpeningFreeBags("0");
    setOpeningNotes("");
    showToast("Initial Production Balance Logged Successfully!");
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="font-display font-800 text-2xl text-[#0B3B45]">
          Production Floor Execution
        </p>
        <p className="text-sm text-[#5B6B68]">
          Record water cutting machine operators, rolls used (count & weight),
          packing bags, burst leakages, free bags, pre-system stock balances,
          and peer-group material handoffs.
        </p>
      </div>

      {!isAdmin && (
        <div className="space-y-5">
          <div className="grid lg:grid-cols-3 gap-5">
            {/* Main Production Logging Form */}
            <div className="lg:col-span-2">
              {!canProduce ? (
                <div className="bg-[#FBEAE5] border border-[#EFC3B7] p-5 rounded-2xl flex items-center gap-3 text-[#C4472F]">
                  <AlertTriangle size={24} className="shrink-0" />
                  <div>
                    <p className="font-bold text-sm">PRODUCTION RUN BLOCKED</p>
                    <p className="text-xs">
                      0 accepted Film Rolls or 0 accepted Packing Bags in Manager
                      floor stock. Accept pending transfers first.
                    </p>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleRunProduction}
                  className="bg-[#FFFFFF] p-5 rounded-2xl border border-[#DDE3DA] space-y-4"
                >
                  <p className="font-bold text-[#0B3B45] text-base border-b pb-2">
                    Log Machine & Operator Production Run
                  </p>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-gray-500">
                        Water Cutting Machine Operator Name *
                      </label>
                      <input
                        value={operatorName}
                        onChange={(e) => setOperatorName(e.target.value)}
                        placeholder="e.g. Emmanuel Addo"
                        className="inp"
                        required
                      />
                    </div>
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-xs font-semibold text-gray-500">
                          Production Machine Unit
                        </label>
                        <button
                          type="button"
                          onClick={() => setIsAddingMachine(!isAddingMachine)}
                          className="text-[11px] font-bold text-[#1C8C9E] hover:underline flex items-center gap-0.5"
                        >
                          {isAddingMachine ? <X size={12} /> : <Plus size={12} />}
                          {isAddingMachine ? "Cancel" : "Add Machine"}
                        </button>
                      </div>

                      {isAddingMachine ? (
                        <div className="flex gap-1">
                          <input
                            value={newMachineName}
                            onChange={(e) => setNewMachineName(e.target.value)}
                            placeholder="e.g. Machine 4 - High Speed"
                            className="inp text-xs"
                          />
                          <button
                            type="button"
                            onClick={handleRegisterMachine}
                            className="bg-[#0B3B45] text-white px-3 py-1 rounded-xl text-xs font-bold hover:bg-[#1C8C9E] transition"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <select
                          value={machineUnit}
                          onChange={(e) => setMachineUnit(e.target.value)}
                          className="inp"
                          required
                        >
                          {machinesList.length === 0 && (
                            <option value="">Register a machine first</option>
                          )}
                          {machinesList.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-gray-500">
                        Film Roll Type
                      </label>
                      <select
                        value={rollTypeId}
                        onChange={(e) => setRollTypeId(e.target.value)}
                        className="inp"
                        required
                      >
                        {rollTypesList.length === 0 && (
                          <option value="">No roll types configured</option>
                        )}
                        {rollTypesList.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-500">
                        Rolls Used (Roll Count) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        max={managerRolls.rollsCount}
                        value={rollsUsedCount}
                        onChange={(e) => setRollsUsedCount(e.target.value)}
                        placeholder="1"
                        className="inp"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-500">
                        Total Roll Weight (kg)
                      </label>
                      <input
                        type="number"
                        min="0.1"
                        step="0.1"
                        value={weightUsed}
                        onChange={(e) => setWeightUsed(e.target.value)}
                        placeholder={`${autoWeight} kg (auto)`}
                        className="inp"
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-gray-500">
                        Packing Bags Used (pcs) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        max={managerBags.remainingBags}
                        value={bagsUsedQty}
                        onChange={(e) => setBagsUsedQty(e.target.value)}
                        placeholder="e.g. 30"
                        className="inp"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-500">
                        Gross Sachet Water Bags Produced *
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={actualBags}
                        onChange={(e) => setActualBags(e.target.value)}
                        placeholder="e.g. 900"
                        className="inp"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3 bg-[#F7F8F5] p-3 rounded-xl border border-[#EDEFEA]">
                    <div>
                      <label className="text-xs font-semibold text-red-700">
                        Burst / Leakage Bags
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={leakage}
                        onChange={(e) => setLeakage(e.target.value)}
                        className="inp"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-amber-700">
                        Free / Promo / Sample Bags
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={freeBags}
                        onChange={(e) => setFreeBags(e.target.value)}
                        className="inp"
                        required
                      />
                    </div>
                  </div>

                  <button type="submit" className="btn-primary w-full py-2.5">
                    Record Production Run & Update Stock
                  </button>
                </form>
              )}
            </div>

            {/* Previous / Opening Production Stock Balance Entry Section */}
            <div className="bg-[#FFFFFF] p-5 rounded-2xl border border-[#DDE3DA] space-y-4 h-fit">
              <div className="flex items-center gap-2 border-b pb-2">
                <Archive size={18} className="text-[#1C8C9E]" />
                <p className="font-bold text-[#0B3B45] text-base">
                  Enter Pre-System Stock Balance
                </p>
              </div>
              <p className="text-xs text-[#5B6B68]">
                Log existing water bags produced prior to adopting this software
                to establish accurate inventory baselines.
              </p>

              <form onSubmit={handleRecordOpeningBalance} className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-gray-500">
                    As-of Date
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      value={openingDate}
                      onChange={(e) => setOpeningDate(e.target.value)}
                      className="inp text-xs pr-8"
                      required
                    />
                    <Calendar
                      size={14}
                      className="absolute right-2.5 top-3 text-gray-400 pointer-events-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-500">
                    Gross Produced Bags Balance *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={openingGrossBags}
                    onChange={(e) => setOpeningGrossBags(e.target.value)}
                    placeholder="e.g. 1500"
                    className="inp text-xs"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-red-700">
                      Initial Leakage
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={openingLeakage}
                      onChange={(e) => setOpeningLeakage(e.target.value)}
                      className="inp text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-amber-700">
                      Initial Free Bags
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={openingFreeBags}
                      onChange={(e) => setOpeningFreeBags(e.target.value)}
                      className="inp text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-500">
                    Notes / Remarks
                  </label>
                  <input
                    type="text"
                    value={openingNotes}
                    onChange={(e) => setOpeningNotes(e.target.value)}
                    placeholder="e.g. Stock count before app setup"
                    className="inp text-xs"
                  />
                </div>

                <div className="bg-[#F7F8F5] p-2.5 rounded-xl border border-[#EDEFEA] flex justify-between items-center text-xs">
                  <span className="text-gray-500 font-medium">
                    Net Stock to Add:
                  </span>
                  <span className="font-bold text-[#0B3B45] font-mono text-sm">
                    {Math.max(
                      0,
                      Number(openingGrossBags || 0) -
                        Number(openingLeakage || 0) -
                        Number(openingFreeBags || 0),
                    )}{" "}
                    bags
                  </span>
                </div>

                <button
                  type="submit"
                  className="w-full bg-[#0B3B45] text-white font-bold py-2 px-3 rounded-xl text-xs hover:bg-[#1C8C9E] transition"
                >
                  Save Initial Balance Entry
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Manager Accountability Portal + Peer Handoff Approvals */}
      <ManagerPortal
        data={data}
        mutate={mutate}
        showToast={showToast}
        session={session}
      />

      {/* Production Logs Table visible to all roles including Admin */}
      <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <p className="font-bold text-[#0B3B45]">
            Comprehensive Production Logs
          </p>
          <span className="text-[11px] text-[#5B6B68]">
            Sorted by {logSort.key} ({logSort.direction === "asc" ? "ascending" : "descending"})
          </span>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#F7F8F5] text-left">
              <SortableHeader
                label="Date"
                sortKey="date"
                sortConfig={logSort}
                onSort={handleLogSort}
              />
              <SortableHeader
                label="Operator / Type"
                sortKey="operator"
                sortConfig={logSort}
                onSort={handleLogSort}
              />
              <SortableHeader
                label="Machine Unit"
                sortKey="machine"
                sortConfig={logSort}
                onSort={handleLogSort}
              />
              <SortableHeader
                label="Rolls (Count & Weight)"
                sortKey="rolls"
                sortConfig={logSort}
                onSort={handleLogSort}
                align="right"
              />
              <SortableHeader
                label="Bags Used"
                sortKey="bagsUsed"
                sortConfig={logSort}
                onSort={handleLogSort}
                align="right"
              />
              <SortableHeader
                label="Gross Bags"
                sortKey="actualBags"
                sortConfig={logSort}
                onSort={handleLogSort}
                align="right"
              />
              <SortableHeader
                label="Leakages"
                sortKey="leakageBags"
                sortConfig={logSort}
                onSort={handleLogSort}
                align="right"
              />
              <SortableHeader
                label="Free Bags"
                sortKey="freeBags"
                sortConfig={logSort}
                onSort={handleLogSort}
                align="right"
              />
              <SortableHeader
                label="Net Available Bags"
                sortKey="netAvailableBags"
                sortConfig={logSort}
                onSort={handleLogSort}
                align="right"
              />
            </tr>
          </thead>
          <tbody>
            {sortedProductionRuns.length === 0 ? (
              <tr className="border-t">
                <td colSpan={9} className="p-4 text-center text-gray-500">
                  No production runs recorded yet.
                </td>
              </tr>
            ) : (
              sortedProductionRuns.map((r) => (
                <tr
                  key={r.id}
                  className={`border-t ${r.isInitialBalance ? "bg-amber-50/40" : ""}`}
                >
                  <td className="p-2 font-mono">{r.date}</td>
                  <td className="p-2 font-semibold text-[#0B3B45]">
                    {r.operatorName || r.recordedBy}
                    {r.isInitialBalance && (
                      <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-100 text-amber-800">
                        Opening Balance
                      </span>
                    )}
                  </td>
                  <td className="p-2 text-gray-600">
                    {r.machineUnit || "Main Machine"}
                  </td>
                  <td className="p-2 text-right font-mono font-bold">
                    {r.isInitialBalance
                      ? "N/A"
                      : `${r.rollsUsedCount || 0} rolls (${r.weightUsedKg} kg)`}
                  </td>
                  <td className="p-2 text-right font-mono">
                    {r.isInitialBalance
                      ? "N/A"
                      : `${r.bagsUsedQty ?? "N/A"} pcs`}
                  </td>
                  <td className="p-2 text-right font-mono">{r.actualBags}</td>
                  <td className="p-2 text-right font-mono text-red-600 font-bold">
                    {r.leakageBags || 0}
                  </td>
                  <td className="p-2 text-right font-mono text-amber-600 font-bold">
                    {r.freeBags || 0}
                  </td>
                  <td className="p-2 text-right font-mono font-bold text-green-700">
                    {r.netAvailableBags}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ManagerPortal({ data = {}, mutate, showToast, session = {} }) {
  const isOwner = session?.role === "owner" || session?.role === "admin";
  const [isIssuanceModalOpen, setIsIssuanceModalOpen] = useState(false);
  const [showHandoffForm, setShowHandoffForm] = useState(false);
  const [handoffSort, setHandoffSort] = useState({
    key: "date",
    direction: "desc",
  });

  const rollTypes = data?.rollTypes || EMPTY_LIST;
  const bagTypes = useMemo(() => getUserBagTypes(data), [data]);
  const managerRolls = useMemo(() => computeManagerAcceptedRolls(data), [data]);
  const managerBags = useMemo(() => computeManagerAcceptedBags(data), [data]);

  const [itemType, setItemType] = useState("ROLL");
  const [selectedTypeId, setSelectedTypeId] = useState(rollTypes[0]?.id || "");
  const [disposition, setDisposition] = useState("SOLD_TO_GROUP");
  const [qty, setQty] = useState("");
  const [recipientGroup, setRecipientGroup] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [paymentStatus, setPaymentStatus] = useState("PAID_CASH");
  const [notes, setNotes] = useState("");

  const dispositions = data?.materialDispositions || EMPTY_LIST;

  const handleHandoffSort = (key) => {
    setHandoffSort((prev) => ({
      key,
      direction:
        prev.key === key && prev.direction === "desc" ? "asc" : "desc",
    }));
  };

  const sortedDispositions = useMemo(() => {
    const rows = [...dispositions];
    const getSortValue = (row, key) => {
      switch (key) {
        case "date":
          return row.date || "";
        case "material":
          return `${row.itemName || ""} ${row.itemType || ""}`;
        case "qty":
          return Number(row.qty || 0);
        case "disposition":
          return row.disposition === "SOLD_TO_GROUP" ? "Sold" : "Free";
        case "recipient":
          return row.recipientGroup || "";
        case "amount":
          return row.disposition === "SOLD_TO_GROUP"
            ? Number(row.totalAmount || 0)
            : -1;
        case "status":
          return row.status || "";
        default:
          return row[key];
      }
    };

    rows.sort((a, b) => {
      const primary = compareValues(
        getSortValue(a, handoffSort.key),
        getSortValue(b, handoffSort.key),
        handoffSort.direction,
      );
      if (primary !== 0) return primary;
      return compareValues(
        a.recordUpdatedAt || a.id || "",
        b.recordUpdatedAt || b.id || "",
        handoffSort.direction,
      );
    });
    return rows;
  }, [dispositions, handoffSort]);

  useEffect(() => {
    const options = itemType === "ROLL" ? rollTypes : bagTypes;
    if (
      options.length > 0 &&
      !options.some((t) => String(t.id) === String(selectedTypeId))
    ) {
      setSelectedTypeId(options[0].id);
    } else if (options.length === 0 && selectedTypeId) {
      setSelectedTypeId("");
    }
  }, [itemType, rollTypes, bagTypes, selectedTypeId]);

  const maxAvailable =
    itemType === "ROLL"
      ? Number(managerRolls?.rollsCount || 0)
      : Number(managerBags?.remainingBags || 0);

  const handleRecordHandoff = (e) => {
    e.preventDefault();
    const parsedQty = Number(qty);
    if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
      return showToast("Enter a positive whole-number quantity!", "warn");
    }
    if (parsedQty > maxAvailable) {
      return showToast(
        `Cannot hand off more than current floor balance (${maxAvailable}).`,
        "warn",
      );
    }

    const cleanRecipient = recipientGroup.trim();
    if (!cleanRecipient) {
      return showToast("Enter the receiving working group or name!", "warn");
    }

    const options = itemType === "ROLL" ? rollTypes : bagTypes;
    const chosen = options.find((t) => String(t.id) === String(selectedTypeId));
    if (!chosen) {
      return showToast("Select a valid roll or bag type!", "warn");
    }

    const isSold = disposition === "SOLD_TO_GROUP";
    const parsedPrice = isSold ? Number(unitPrice) : 0;
    if (isSold && (!Number.isFinite(parsedPrice) || parsedPrice <= 0)) {
      return showToast("Enter a valid unit price for a peer sale!", "warn");
    }

    const nowIso = new Date().toISOString();
    const recorderName = session?.name || session?.userName || "Manager";
    const totalAmount = isSold ? parsedQty * parsedPrice : 0;

    const record = {
      id: uid(),
      date: todayISO(),
      itemType,
      rollTypeId: itemType === "ROLL" ? chosen.id : null,
      bagTypeId: itemType === "BAG" ? chosen.id : null,
      itemName: chosen.name,
      qty: parsedQty,
      weightKg:
        itemType === "ROLL"
          ? parsedQty * (Number(chosen.standardWeightKg) || 0)
          : null,
      disposition,
      recipientGroup: cleanRecipient,
      unitPrice: isSold ? parsedPrice : 0,
      totalAmount,
      paymentMethod: isSold ? paymentMethod : "NONE",
      paymentStatus: isSold ? paymentStatus : "WAIVED",
      notes: notes.trim(),
      status: "PENDING_APPROVAL",
      recordedBy: recorderName,
      recordedByUserId: session?.id ?? null,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: "",
      recordUpdatedAt: nowIso,
    };

    const notif = {
      id: uid(),
      ts: new Date().toLocaleTimeString(),
      read: false,
      title: "Peer Material Handoff Awaiting Approval",
      msg: `${recorderName} logged ${parsedQty} ${itemType === "ROLL" ? "rolls" : "bags"} (${chosen.name}) as ${isSold ? "SOLD" : "FREE"} to ${cleanRecipient}.`,
    };

    mutate(
      (prev) => ({
        ...prev,
        materialDispositions: [record, ...(prev?.materialDispositions || [])],
        notifications: [notif, ...(prev?.notifications || [])],
      }),
      "Logged Peer Material Handoff",
      `${parsedQty} ${chosen.name} (${isSold ? "Sold" : "Free"}) pending owner approval`,
    );

    setQty("");
    setRecipientGroup("");
    setUnitPrice("");
    setNotes("");
    setShowHandoffForm(false);
    showToast("Peer handoff logged. Pending Owner approval.");
  };

  const handleReviewHandoff = (handoffId, nextStatus) => {
    if (!isOwner) return;
    const target = dispositions.find((d) => d.id === handoffId);
    if (!target) return;

    const reviewerName = session?.name || session?.userName || "Owner";
    const nowIso = new Date().toISOString();
    const reviewNote =
      nextStatus === "REJECTED"
        ? window.prompt("Optional reason for rejecting this handoff:") || ""
        : "";

    const notif = {
      id: uid(),
      ts: new Date().toLocaleTimeString(),
      read: false,
      title: `Peer Handoff ${nextStatus === "APPROVED" ? "Approved" : "Rejected"}`,
      msg: `${reviewerName} ${nextStatus === "APPROVED" ? "approved" : "rejected"} ${target.qty} ${target.itemName} to ${target.recipientGroup}.`,
    };

    mutate(
      (prev) => ({
        ...prev,
        materialDispositions: (prev?.materialDispositions || []).map((row) =>
          row.id === handoffId
            ? {
                ...row,
                status: nextStatus,
                reviewedBy: reviewerName,
                reviewedAt: nowIso,
                reviewNote: reviewNote.trim(),
                recordUpdatedAt: nowIso,
              }
            : row,
        ),
        notifications: [notif, ...(prev?.notifications || [])],
      }),
      `${nextStatus === "APPROVED" ? "Approved" : "Rejected"} Peer Handoff`,
      `${target.qty} ${target.itemName} (${target.recipientGroup})`,
    );

    showToast(
      nextStatus === "APPROVED"
        ? "Peer handoff approved."
        : "Peer handoff rejected; stock returned to floor balance.",
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3 bg-white p-4 rounded-xl shadow-sm border border-[#DDE3DA]">
        <div>
          <h2 className="font-bold text-[#0B3B45] text-lg">
            Manager Accountability Portal
          </h2>
          <p className="text-xs text-[#5B6B68]">
            Manage inventory issuance, peer-group roll/bag handoffs, and owner
            approvals.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!isOwner && (
            <button
              type="button"
              onClick={() => setShowHandoffForm((v) => !v)}
              className="px-3.5 py-2 rounded-xl border border-[#0B3B45] text-[#0B3B45] text-xs font-bold flex items-center gap-1.5 hover:bg-[#F7F8F5]"
            >
              <ArrowLeftRight size={15} />
              {showHandoffForm ? "Close Handoff Form" : "Log Peer Handoff"}
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsIssuanceModalOpen(true)}
            className="btn-primary flex items-center gap-2 px-4 py-2 text-sm"
          >
            <PlusCircle size={16} /> Issue Rolls / Bags
          </button>
        </div>
      </div>

      {!isOwner && showHandoffForm && (
        <form
          onSubmit={handleRecordHandoff}
          className="bg-white p-5 rounded-2xl border border-[#DDE3DA] space-y-3"
        >
          <p className="font-bold text-[#0B3B45] text-sm">
            Record Peer-Group Roll / Bag Handoff (Requires Owner Approval)
          </p>
          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label className="text-xs font-semibold text-gray-500">
                Material
              </label>
              <select
                value={itemType}
                onChange={(e) => setItemType(e.target.value)}
                className="inp text-xs"
              >
                <option value="ROLL">Film Rolls</option>
                <option value="BAG">Packing Bags</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-500">
                Type
              </label>
              <select
                value={selectedTypeId}
                onChange={(e) => setSelectedTypeId(e.target.value)}
                className="inp text-xs"
              >
                {(itemType === "ROLL" ? rollTypes : bagTypes).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-500">
                Disposition
              </label>
              <select
                value={disposition}
                onChange={(e) => setDisposition(e.target.value)}
                className="inp text-xs"
              >
                <option value="SOLD_TO_GROUP">Sold to Working Group</option>
                <option value="FREE_TO_GROUP">Free / Inter-Group</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-500">
                Qty (Max {fmt(maxAvailable, 0)})
              </label>
              <input
                type="number"
                min="1"
                step="1"
                max={maxAvailable > 0 ? maxAvailable : undefined}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="inp text-xs"
                required
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-gray-500">
                Working Group / Recipient *
              </label>
              <input
                value={recipientGroup}
                onChange={(e) => setRecipientGroup(e.target.value)}
                placeholder="e.g. Shift B / Neighbor Factory"
                className="inp text-xs"
                required
              />
            </div>
            {disposition === "SOLD_TO_GROUP" && (
              <>
                <div>
                  <label className="text-xs font-semibold text-gray-500">
                    Unit Price (GHS) *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    className="inp text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500">
                    Payment Status
                  </label>
                  <select
                    value={paymentStatus}
                    onChange={(e) => {
                      setPaymentStatus(e.target.value);
                      setPaymentMethod(
                        e.target.value === "PAID_MOMO"
                          ? "MOMO"
                          : e.target.value === "PAID_CASH"
                            ? "CASH"
                            : "CREDIT",
                      );
                    }}
                    className="inp text-xs"
                  >
                    <option value="PAID_CASH">Paid (Cash)</option>
                    <option value="PAID_MOMO">Paid (MoMo)</option>
                    <option value="UNCOLLECTED">Credit / Uncollected</option>
                  </select>
                </div>
              </>
            )}
          </div>

          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Reason / reference note"
            className="inp text-xs"
          />

          <button type="submit" className="btn-primary px-4 py-2 text-xs">
            Submit Handoff for Owner Approval
          </button>
        </form>
      )}

      <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <p className="font-bold text-[#0B3B45] text-sm">
            Peer-Group Material Handoffs & Approvals
          </p>
          <span className="text-[11px] text-[#5B6B68]">
            Sorted by {handoffSort.key} ({handoffSort.direction === "asc" ? "ascending" : "descending"})
          </span>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#F7F8F5] text-left">
              <SortableHeader
                label="Date"
                sortKey="date"
                sortConfig={handoffSort}
                onSort={handleHandoffSort}
              />
              <SortableHeader
                label="Material"
                sortKey="material"
                sortConfig={handoffSort}
                onSort={handleHandoffSort}
              />
              <SortableHeader
                label="Qty"
                sortKey="qty"
                sortConfig={handoffSort}
                onSort={handleHandoffSort}
                align="right"
              />
              <SortableHeader
                label="Disposition"
                sortKey="disposition"
                sortConfig={handoffSort}
                onSort={handleHandoffSort}
              />
              <SortableHeader
                label="Recipient"
                sortKey="recipient"
                sortConfig={handoffSort}
                onSort={handleHandoffSort}
              />
              <SortableHeader
                label="Amount"
                sortKey="amount"
                sortConfig={handoffSort}
                onSort={handleHandoffSort}
                align="right"
              />
              <SortableHeader
                label="Status"
                sortKey="status"
                sortConfig={handoffSort}
                onSort={handleHandoffSort}
              />
              {isOwner && <th className="p-2 text-right">Approval</th>}
            </tr>
          </thead>
          <tbody>
            {sortedDispositions.length === 0 ? (
              <tr className="border-t">
                <td
                  colSpan={isOwner ? 8 : 7}
                  className="p-4 text-center text-gray-500"
                >
                  No peer-group handoffs recorded yet.
                </td>
              </tr>
            ) : (
              sortedDispositions.map((row) => (
                <tr key={row.id} className="border-t">
                  <td className="p-2 font-mono">{row.date}</td>
                  <td className="p-2 font-semibold">
                    {row.itemName} ({row.itemType})
                  </td>
                  <td className="p-2 text-right font-mono">{row.qty}</td>
                  <td className="p-2">
                    {row.disposition === "SOLD_TO_GROUP" ? "Sold" : "Free"}
                  </td>
                  <td className="p-2">{row.recipientGroup}</td>
                  <td className="p-2 text-right font-mono">
                    {row.disposition === "SOLD_TO_GROUP"
                      ? fmt(row.totalAmount)
                      : "—"}
                  </td>
                  <td className="p-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        row.status === "APPROVED"
                          ? "bg-green-100 text-green-800"
                          : row.status === "REJECTED"
                            ? "bg-red-100 text-red-800"
                            : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                  {isOwner && (
                    <td className="p-2 text-right whitespace-nowrap">
                      {row.status === "PENDING_APPROVAL" ? (
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              handleReviewHandoff(row.id, "APPROVED")
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-100 text-emerald-800 font-bold hover:bg-emerald-200"
                          >
                            <Check size={12} /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleReviewHandoff(row.id, "REJECTED")
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-100 text-red-800 font-bold hover:bg-red-200"
                          >
                            <X size={12} /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-gray-500">
                          {row.reviewedBy || "Reviewed"}
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <IssuanceModal
        isOpen={isIssuanceModalOpen}
        onClose={() => setIsIssuanceModalOpen(false)}
        data={data}
        mutate={mutate}
        showToast={showToast}
        session={session}
      />
    </div>
  );
}
