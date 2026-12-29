export default function MainBranchExtensions({ branchId }: { branchId: string }) {
  if (branchId !== "main") return null;
  // Keep Supermarket Main-only features in this module.
  return null;
}
