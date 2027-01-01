export function compareValues(a, b, direction = "asc") {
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
  return String(a).localeCompare(String(b), undefined, {
    numeric: true,
    sensitivity: "base",
  }) * factor;
}

export function nextSortConfig(prev, key, defaultDirection = "desc") {
  if (prev?.key === key) {
    return { key, direction: prev.direction === "desc" ? "asc" : "desc" };
  }
  return { key, direction: defaultDirection };
}

export function sortRows(rows = [], sortConfig, getSortValue, getTieBreaker) {
  const list = Array.isArray(rows) ? [...rows] : [];
  if (!sortConfig?.key) return list;
  const direction = sortConfig.direction === "asc" ? "asc" : "desc";
  const resolveValue = typeof getSortValue === "function"
    ? (row) => getSortValue(row, sortConfig.key)
    : (row) => row?.[sortConfig.key];
  list.sort((a, b) => {
    const primary = compareValues(resolveValue(a), resolveValue(b), direction);
    if (primary !== 0) return primary;
    if (typeof getTieBreaker === "function") {
      return compareValues(getTieBreaker(a), getTieBreaker(b), direction);
    }
    return compareValues(
      a?.recordUpdatedAt || a?.timestamp || a?.id || "",
      b?.recordUpdatedAt || b?.timestamp || b?.id || "",
      direction,
    );
  });
  return list;
}
