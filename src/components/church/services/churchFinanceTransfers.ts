
import { getSupabaseClient } from "../../../lib/supabaseClient";

export type ChurchFinanceTransferStatus = "draft" | "posted" | "voided";

export interface ChurchFinanceTransfer {
  id: string;
  organization_id: string;
  branch_id: string | null;
  from_account_id: string;
  to_account_id: string;
  from_currency_code: string;
  to_currency_code: string;
  from_amount: number;
  to_amount: number;
  exchange_rate: number;
  base_currency_code: string;
  from_base_rate: number;
  to_base_rate: number;
  from_base_amount: number;
  to_base_amount: number;
  transaction_date: string;
  reference_number: string | null;
  description: string;
  status: ChurchFinanceTransferStatus;
  created_by: string;
  updated_by: string | null;
  posted_by: string | null;
  posted_at: string | null;
  voided_by: string | null;
  voided_at: string | null;
  void_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChurchFinanceTransferAudit {
  id: string;
  organization_id: string;
  transfer_id: string;
  action_type: "draft_edit" | "posted" | "voided";
  before_values: Record<string, unknown> | null;
  after_values: Record<string, unknown> | null;
  reason: string | null;
  edited_by: string;
  edited_at: string;
}

export interface ChurchFinanceTransferFilters {
  organizationId: string;
  branchId?: string | null;
  fromDate?: string;
  toDate?: string;
  status?: ChurchFinanceTransferStatus | "all";
  accountId?: string;
}

export interface ChurchFinanceTransferInput {
  organizationId: string;
  branchId: string | null;
  fromAccountId: string;
  toAccountId: string;
  fromAmount: number;
  toAmount: number;
  exchangeRate: number;
  fromBaseRate: number;
  toBaseRate: number;
  transactionDate: string;
  referenceNumber?: string | null;
  description: string;
}

function throwIfError(error: { message: string } | null) {
  if (error) {
    throw new Error(error.message);
  }
}

export async function getChurchFinanceTransfers(
  filters: ChurchFinanceTransferFilters
): Promise<ChurchFinanceTransfer[]> {
  let query = getSupabaseClient()
    .from("church_finance_transfers")
    .select("*")
    .eq("organization_id", filters.organizationId)
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (filters.branchId !== undefined) {
    if (filters.branchId === null) {
      query = query.is("branch_id", null);
    } else {
      query = query.eq("branch_id", filters.branchId);
    }
  }

  if (filters.fromDate) {
    query = query.gte("transaction_date", filters.fromDate);
  }

  if (filters.toDate) {
    query = query.lte("transaction_date", filters.toDate);
  }

  if (filters.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  if (filters.accountId) {
    query = query.or(
      `from_account_id.eq.${filters.accountId},to_account_id.eq.${filters.accountId}`
    );
  }

  const { data, error } = await query;

  throwIfError(error);
  return (data ?? []) as ChurchFinanceTransfer[];
}

export async function getChurchFinanceTransfer(
  organizationId: string,
  transferId: string
): Promise<ChurchFinanceTransfer> {
  const { data, error } = await getSupabaseClient()
    .from("church_finance_transfers")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("id", transferId)
    .single();

  throwIfError(error);

  return data as ChurchFinanceTransfer;
}

export async function getChurchFinanceTransferAudit(
  organizationId: string,
  transferId: string
): Promise<ChurchFinanceTransferAudit[]> {
  const { data, error } = await getSupabaseClient()
    .from("church_finance_transfer_audit")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("transfer_id", transferId)
    .order("edited_at", { ascending: false });

  throwIfError(error);

  return (data ?? []) as ChurchFinanceTransferAudit[];
}

function transferRpcInput(input: ChurchFinanceTransferInput) {
  return {
    p_organization_id: input.organizationId,
    p_branch_id: input.branchId,
    p_from_account_id: input.fromAccountId,
    p_to_account_id: input.toAccountId,
    p_from_amount: input.fromAmount,
    p_to_amount: input.toAmount,
    p_exchange_rate: input.exchangeRate,
    p_from_base_rate: input.fromBaseRate,
    p_to_base_rate: input.toBaseRate,
    p_transaction_date: input.transactionDate,
    p_reference_number: input.referenceNumber ?? null,
    p_description: input.description.trim(),
  };
}

export async function createChurchFinanceTransferDraft(
  input: ChurchFinanceTransferInput,
  requestId: string,
): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc(
    "church_finance_create_transfer_draft",
    { ...transferRpcInput(input), p_request_id: requestId }
  );

  throwIfError(error);
  return data as string;
}

export async function editChurchFinanceTransferDraft(
  transferId: string,
  input: ChurchFinanceTransferInput
): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc(
    "church_finance_edit_transfer_draft",
    {
      p_transfer_id: transferId,
      ...transferRpcInput(input),
    }
  );

  throwIfError(error);
  return data as string;
}

export async function postChurchFinanceTransfer(
  transferId: string
): Promise<void> {
  const { error } = await getSupabaseClient().rpc(
    "church_finance_post_transfer",
    { p_transfer_id: transferId }
  );

  throwIfError(error);
}

export async function voidChurchFinanceTransfer(
  transferId: string,
  reason: string
): Promise<void> {
  const cleanReason = reason.trim();

  if (!cleanReason) {
    throw new Error("A reason is required to void a transfer.");
  }

  const { error } = await getSupabaseClient().rpc(
    "church_finance_void_transfer",
    {
      p_transfer_id: transferId,
      p_reason: cleanReason,
    }
  );

  throwIfError(error);
}
