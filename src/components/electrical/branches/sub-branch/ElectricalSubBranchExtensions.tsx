import type { ElectricalBranchExtensionProps } from "../types";

/**
 * Runtime extension point for features that belong only to Electrical Shop
 * sub-branches. Keep parent/Main-only UI out of this module. The dashboard
 * lazy-loads and mounts it only while a non-main branch is selected.
 */
export default function ElectricalSubBranchExtensions({ branchId }: ElectricalBranchExtensionProps) {
  if (!branchId || branchId === "main") return null;

  // Add sub-branch-only feature components here or import them from this
  // directory. Their runtime errors are contained by the dashboard boundary.
  return null;
}
