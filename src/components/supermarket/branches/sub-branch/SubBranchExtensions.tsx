export default function SubBranchExtensions({ branchId }: { branchId: string }) {
  if (!branchId || branchId === "main") return null;
  // Keep Supermarket sub-branch-only features in this module.
  return null;
}
