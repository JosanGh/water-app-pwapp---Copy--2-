export default function MainBranchExtensions({ branchId }: { branchId: string }) {
  if (branchId !== "main") return null;
  // Keep Pharmacy Main-only features in this module.
  return null;
}
