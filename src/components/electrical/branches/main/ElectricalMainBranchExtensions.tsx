import type { ElectricalBranchExtensionProps } from "../types";

/** Runtime extension point for Main-only Electrical Shop features. */
export default function ElectricalMainBranchExtensions({ branchId }: ElectricalBranchExtensionProps) {
  if (branchId !== "main") return null;

  // Add Main-only feature components here or import them from this directory.
  return null;
}
