
import { getSupabaseClient } from "../../../lib/supabaseClient";

// ------------------------------------------------------
// Types
// ------------------------------------------------------

export type ChurchFinanceTransactionType = "income" | "expense";

export type ChurchFinanceTransactionStatus =
  | "draft"
  | "posted"
  | "voided";

export type ChurchFinanceExchangeRateSource =
  | "manual"
  | "automatic"
  | "reference";

export interface ChurchFinanceTransaction {
  id: string;
  organization_id: string;
  branch_id: string | null;
  transaction_type: ChurchFinanceTransactionType;
  account_id: string;
  category_id: string;
  fund_id: string;
  transaction_date: string;
  amount: number;
  currency_code: string;
  exchange_rate: number;
  exchange_rate_source: ChurchFinanceExchangeRateSource;
  base_currency_code: string;
  base_amount: number;
  status: ChurchFinanceTransactionStatus;
  reference_number: string | null;
  description: string;
  notes: string | null;
  correction_of_id: string | null;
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

export interface ChurchFinanceDraftInput {
  organizationId: string;
  branchId: string | null;
  transactionType: ChurchFinanceTransactionType;
  accountId: string;
  categoryId: string;
  fundId: string;
  transactionDate: string;
  amount: number;
  currencyCode: string;
  exchangeRate: number;
  exchangeRateSource: ChurchFinanceExchangeRateSource;
  referenceNumber?: string | null;
  description: string;
  notes?: string | null;
}

export interface ChurchFinancePostedEditInput
  extends Omit<ChurchFinanceDraftInput, "organizationId" | "branchId"> {
  transactionId: string;
  reason: string;
}

export interface ChurchFinanceTransactionFilters {
  organizationId: string;
  branchId?: string | null;
  transactionType?: ChurchFinanceTransactionType;
  status?: ChurchFinanceTransactionStatus;
  startDate?: string;
  endDate?: string;
  accountId?: string;
  categoryId?: string;
  fundId?: string;
}

export interface ChurchFinanceRequestKey {
  requestId: string;
}

export function getChurchFinanceRequestId(
  tracker: { current: ChurchFinanceRequestKey | null },
): string {
  if (!tracker.current) {
    const requestId = globalThis.crypto?.randomUUID?.();
    if (!requestId) {
      throw new Error("Secure random IDs are unavailable for this finance operation.");
    }
    tracker.current = { requestId };
  }
  return tracker.current.requestId;
}

// ------------------------------------------------------
// Helpers
// ------------------------------------------------------

function throwIfError(error: { message: string } | null): void {
  if (error) {
    throw new Error(error.message);
  }
}

function normalizeDraftInput(input: ChurchFinanceDraftInput) {
  return {
    p_organization_id: input.organizationId,
    p_branch_id: input.branchId,
    p_transaction_type: input.transactionType,
    p_account_id: input.accountId,
    p_category_id: input.categoryId,
    p_fund_id: input.fundId,
    p_transaction_date: input.transactionDate,
    p_amount: input.amount,
    p_currency_code: input.currencyCode,
    p_exchange_rate: input.exchangeRate,
    p_exchange_rate_source: input.exchangeRateSource,
    p_reference_number: input.referenceNumber?.trim() || null,
    p_description: input.description.trim(),
    p_notes: input.notes?.trim() || null,
  };
}

// ------------------------------------------------------
// Read transactions
// ------------------------------------------------------

export async function getChurchFinanceTransactions(
  filters: ChurchFinanceTransactionFilters
): Promise<ChurchFinanceTransaction[]> {
  let query = getSupabaseClient()
    .from("church_finance_transactions")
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

  if (filters.transactionType) {
    query = query.eq("transaction_type", filters.transactionType);
  }

  if (filters.status) {
    query = query.eq("status", filters.status);
  }

  if (filters.startDate) {
    query = query.gte("transaction_date", filters.startDate);
  }

  if (filters.endDate) {
    query = query.lte("transaction_date", filters.endDate);
  }

  if (filters.accountId) {
    query = query.eq("account_id", filters.accountId);
  }

  if (filters.categoryId) {
    query = query.eq("category_id", filters.categoryId);
  }

  if (filters.fundId) {
    query = query.eq("fund_id", filters.fundId);
  }

  const { data, error } = await query;

  throwIfError(error);

  return (data ?? []) as ChurchFinanceTransaction[];
}

export async function getChurchFinanceTransaction(
  organizationId: string,
  transactionId: string
): Promise<ChurchFinanceTransaction | null> {
  const { data, error } = await getSupabaseClient()
    .from("church_finance_transactions")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("id", transactionId)
    .maybeSingle();

  throwIfError(error);

  return (data ?? null) as ChurchFinanceTransaction | null;
}

// ------------------------------------------------------
// Create draft
// ------------------------------------------------------

export async function createChurchFinanceDraft(
  input: ChurchFinanceDraftInput,
  requestId: string,
): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc(
    "church_finance_create_draft",
    { ...normalizeDraftInput(input), p_request_id: requestId }
  );

  throwIfError(error);

  if (!data) {
    throw new Error("The finance draft could not be created.");
  }

  return data as string;
}

// ------------------------------------------------------
// Edit draft
// ------------------------------------------------------

export async function editChurchFinanceDraft(
  transactionId: string,
  input: ChurchFinanceDraftInput
): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc(
    "church_finance_edit_draft",
    {
      p_transaction_id: transactionId,
      p_branch_id: input.branchId,
      p_transaction_type: input.transactionType,
      p_account_id: input.accountId,
      p_category_id: input.categoryId,
      p_fund_id: input.fundId,
      p_transaction_date: input.transactionDate,
      p_amount: input.amount,
      p_currency_code: input.currencyCode,
      p_exchange_rate: input.exchangeRate,
      p_exchange_rate_source: input.exchangeRateSource,
      p_reference_number: input.referenceNumber?.trim() || null,
      p_description: input.description.trim(),
      p_notes: input.notes?.trim() || null,
    }
  );

  throwIfError(error);

  if (!data) {
    throw new Error("The finance draft could not be updated.");
  }

  return data as string;
}

// ------------------------------------------------------
// Post transaction
// ------------------------------------------------------

export async function postChurchFinanceTransaction(
  transactionId: string
): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc(
    "church_finance_post_transaction",
    {
      p_transaction_id: transactionId,
    }
  );

  throwIfError(error);

  if (!data) {
    throw new Error("The transaction could not be posted.");
  }

  return data as string;
}

// ------------------------------------------------------
// Edit posted transaction
// ------------------------------------------------------

export async function editChurchFinancePostedTransaction(
  input: ChurchFinancePostedEditInput
): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc(
    "church_finance_edit_posted_transaction",
    {
      p_transaction_id: input.transactionId,
      p_transaction_type: input.transactionType,
      p_account_id: input.accountId,
      p_category_id: input.categoryId,
      p_fund_id: input.fundId,
      p_transaction_date: input.transactionDate,
      p_amount: input.amount,
      p_currency_code: input.currencyCode,
      p_exchange_rate: input.exchangeRate,
      p_exchange_rate_source: input.exchangeRateSource,
      p_reference_number: input.referenceNumber?.trim() || null,
      p_description: input.description.trim(),
      p_notes: input.notes?.trim() || null,
      p_reason: input.reason.trim(),
    }
  );

  throwIfError(error);

  if (!data) {
    throw new Error("The posted transaction could not be updated.");
  }

  return data as string;
}

// ------------------------------------------------------
// Void posted transaction
// ------------------------------------------------------

export async function voidChurchFinanceTransaction(
  transactionId: string,
  reason: string
): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc(
    "church_finance_void_transaction",
    {
      p_transaction_id: transactionId,
      p_reason: reason.trim(),
    }
  );

  throwIfError(error);

  if (!data) {
    throw new Error("The transaction could not be voided.");
  }

  return data as string;
}

// ------------------------------------------------------
// Create linked correction draft
// ------------------------------------------------------

export async function createChurchFinanceCorrection(
  originalTransactionId: string,
  input: ChurchFinanceDraftInput
): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc(
    "church_finance_create_correction",
    {
      p_correction_of_id: originalTransactionId,
      ...normalizeDraftInput(input),
    }
  );

  throwIfError(error);

  if (!data) {
    throw new Error("The correction draft could not be created.");
  }

  return data as string;
}
