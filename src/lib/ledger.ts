/**
 * BolBahi accounting engine - pure functions, no React, no browser APIs.
 *
 * Rules (also listed in README):
 *  - sale     : money earned from selling goods (cash in)
 *  - expense  : money spent by the shop (cash out)
 *  - credit   : udhaar GIVEN to a customer  -> customer's balance goes UP
 *  - payment  : money RECEIVED from a customer -> customer's balance goes DOWN
 *  - Balances are never stored. They are always recomputed from the
 *    transaction list, so edits and deletes can never leave them stale.
 */
import type { AppData, Customer, Result, Transaction, TxDraft, TxType } from '../types';

export const MAX_AMOUNT = 1_000_000; // Rs 10 lakh per entry: stops typos and mis-heard numbers
export const TX_TYPES: TxType[] = ['sale', 'expense', 'credit', 'payment'];
export const TX_LABEL: Record<TxType, string> = {
  sale: 'Sale',
  expense: 'Expense',
  credit: 'Udhaar',
  payment: 'Payment',
};

/* ───────────── money: integer paise inside, so 0.1 + 0.2 bugs cannot happen ───────────── */
const paise = (n: number) => Math.round(n * 100);

export const sumAmounts = (list: { amount: number }[]): number =>
  list.reduce((sum, t) => sum + paise(t.amount), 0) / 100;

export function formatINR(n: number): string {
  const v = Math.round(n * 100) / 100;
  const digits = Number.isInteger(v) ? 0 : 2;
  const body = Math.abs(v).toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${v < 0 ? '-' : ''}₹${body}`;
}

/** "1,500" · "₹250.50" · "250 rupaye" → number. Anything else → null. */
export function parseAmountInput(raw: string): number | null {
  const s = raw
    .toLowerCase()
    .replace(/[₹,\s]/g, '')
    .replace(/^(rs|inr)\.?/, '')
    .replace(/(rupaye|rupees|rupee|rs)$/, '');
  return /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : null;
}

export function checkAmount(amount: unknown): string | null {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return 'Rakam sahi number mein likhiye.';
  if (amount <= 0) return 'Rakam 0 se zyada honi chahiye.';
  if (amount > MAX_AMOUNT) return `Ek entry ${formatINR(MAX_AMOUNT)} se zyada nahi ho sakti.`;
  if (paise(amount) / 100 !== amount) return 'Rakam mein sirf 2 decimal tak chalega.';
  return null;
}

/* ───────────── ids, names, dates ───────────── */
export const txId = (n: number) => `TXN-${String(n).padStart(4, '0')}`;
const newCustomerId = () => `c-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const tidyName = (s: string) => s.trim().replace(/\s+/g, ' ');
const sameName = (a: string, b: string) => tidyName(a).toLowerCase() === tidyName(b).toLowerCase();

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const keyOf = (iso: string) => dayKey(new Date(iso));
export const newestFirst = (a: Transaction, b: Transaction) =>
  b.date.localeCompare(a.date) || b.id.localeCompare(a.id);

/* ───────────── customers ───────────── */
function checkName(data: AppData, name: string, ignoreId?: string): string | null {
  if (name.length < 2) return 'Customer ka naam likhiye (kam se kam 2 akshar).';
  if (name.length > 40) return 'Naam bahut lamba hai (max 40 akshar).';
  if (data.customers.some((c) => c.id !== ignoreId && sameName(c.name, name)))
    return `"${name}" naam ka customer pehle se hai.`;
  return null;
}

function checkPhone(phone: string): string | null {
  const p = phone.trim();
  return !p || /^[+\d][\d\s-]{6,15}$/.test(p) ? null : 'Phone number sahi nahi hai.';
}

export function addCustomer(
  data: AppData,
  name: string,
  phone = '',
  now = new Date(),
): Result<{ data: AppData; customer: Customer }> {
  const n = tidyName(name);
  const err = checkName(data, n) ?? checkPhone(phone);
  if (err) return { ok: false, error: err };
  const customer: Customer = {
    id: newCustomerId(),
    name: n,
    phone: phone.trim() || undefined,
    createdAt: now.toISOString(),
  };
  return { ok: true, data: { ...data, customers: [...data.customers, customer] }, customer };
}

export function editCustomer(data: AppData, id: string, name: string, phone = ''): Result<{ data: AppData }> {
  if (!data.customers.some((c) => c.id === id)) return { ok: false, error: 'Customer nahi mila.' };
  const n = tidyName(name);
  const err = checkName(data, n, id) ?? checkPhone(phone);
  if (err) return { ok: false, error: err };
  const customers = data.customers.map((c) => (c.id === id ? { ...c, name: n, phone: phone.trim() || undefined } : c));
  return { ok: true, data: { ...data, customers } };
}

/** Deleting a customer also deletes their udhaar/payment entries, so no orphan records remain. */
export function removeCustomer(data: AppData, id: string): { data: AppData; removedTransactions: number } {
  const removedTransactions = data.transactions.filter((t) => t.customerId === id).length;
  return {
    removedTransactions,
    data: {
      ...data,
      customers: data.customers.filter((c) => c.id !== id),
      transactions: data.transactions.filter((t) => t.customerId !== id),
    },
  };
}

/* ───────────── transactions ───────────── */
/** Save a confirmed draft. Creates the customer first when a new name is given (voice flow). */
export function applyDraft(
  data: AppData,
  draft: TxDraft,
  now = new Date(),
): Result<{ data: AppData; tx: Transaction; newCustomer?: Customer }> {
  if (!TX_TYPES.includes(draft.type)) return { ok: false, error: 'Lenden ka type galat hai.' };
  const amountError = checkAmount(draft.amount);
  if (amountError) return { ok: false, error: amountError };

  let next = data;
  let customerId: string | undefined;
  let newCustomer: Customer | undefined;

  if (draft.type === 'credit' || draft.type === 'payment') {
    customerId = data.customers.find((c) => c.id === draft.customerId)?.id;
    if (!customerId) {
      const name = tidyName(draft.customerName ?? '');
      if (!name) return { ok: false, error: 'Customer chuniye ya naam likhiye.' };
      const existing = data.customers.find((c) => sameName(c.name, name));
      if (existing) customerId = existing.id;
      else {
        const created = addCustomer(data, name, '', now);
        if (!created.ok) return created;
        next = created.data;
        newCustomer = created.customer;
        customerId = created.customer.id;
      }
    }
  }

  const seq = next.seq + 1;
  const tx: Transaction = {
    id: txId(seq),
    date: draft.date ?? now.toISOString(),
    type: draft.type,
    amount: draft.amount,
    customerId,
    description: draft.description?.trim() || TX_LABEL[draft.type],
    source: draft.source ?? 'manual',
  };
  return { ok: true, data: { ...next, seq, transactions: [...next.transactions, tx] }, tx, newCustomer };
}

export function editTransaction(
  data: AppData,
  id: string,
  patch: { type: TxType; amount: number; customerId?: string; description?: string; date?: string },
): Result<{ data: AppData; tx: Transaction }> {
  const old = data.transactions.find((t) => t.id === id);
  if (!old) return { ok: false, error: 'Lenden nahi mila.' };
  if (!TX_TYPES.includes(patch.type)) return { ok: false, error: 'Lenden ka type galat hai.' };
  const amountError = checkAmount(patch.amount);
  if (amountError) return { ok: false, error: amountError };
  const needsCustomer = patch.type === 'credit' || patch.type === 'payment';
  if (needsCustomer && !data.customers.some((c) => c.id === patch.customerId))
    return { ok: false, error: 'Is lenden ke liye customer chuniye.' };
  const when = new Date(patch.date ?? old.date);
  if (Number.isNaN(when.getTime())) return { ok: false, error: 'Tareekh sahi nahi hai.' };

  const tx: Transaction = {
    ...old,
    type: patch.type,
    amount: patch.amount,
    customerId: needsCustomer ? patch.customerId : undefined,
    description: patch.description?.trim() || TX_LABEL[patch.type],
    date: when.toISOString(),
  };
  return { ok: true, data: { ...data, transactions: data.transactions.map((t) => (t.id === id ? tx : t)) }, tx };
}

export const removeTransaction = (data: AppData, id: string): AppData => ({
  ...data,
  transactions: data.transactions.filter((t) => t.id !== id),
});

/* ───────────── balances & summaries (always derived from transactions) ───────────── */
export function customerStats(data: AppData, customerId: string) {
  const history = data.transactions.filter((t) => t.customerId === customerId).sort(newestFirst);
  const credit = sumAmounts(history.filter((t) => t.type === 'credit'));
  const paid = sumAmounts(history.filter((t) => t.type === 'payment'));
  // balance > 0: customer owes the shop · balance < 0: customer paid in advance
  return { credit, paid, balance: (paise(credit) - paise(paid)) / 100, history };
}

/** Total udhaar still to collect. Advances (negative balances) are not netted against other customers. */
export function outstandingUdhaar(data: AppData): number {
  return data.customers.reduce((sum, c) => sum + Math.max(0, paise(customerStats(data, c.id).balance)), 0) / 100;
}

export function dashboardSummary(data: AppData, now = new Date()) {
  const today = dayKey(now);
  const todays = data.transactions.filter((t) => keyOf(t.date) === today);
  const total = (type: TxType) => sumAmounts(todays.filter((t) => t.type === type));
  const sales = total('sale');
  const expenses = total('expense');
  const paymentsReceived = total('payment');
  return {
    sales,
    expenses,
    udhaarGiven: total('credit'),
    paymentsReceived,
    count: todays.length,
    outstanding: outstandingUdhaar(data),
    netCash: (paise(sales) + paise(paymentsReceived) - paise(expenses)) / 100, // udhaar given is not cash
  };
}

/** Oldest → newest, ending today. Feeds the weekly chart. */
export function lastNDays(data: AppData, days = 7, now = new Date()) {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (days - 1 - i));
    const key = dayKey(d);
    const list = data.transactions.filter((t) => keyOf(t.date) === key);
    const total = (type: TxType) => sumAmounts(list.filter((t) => t.type === type));
    return {
      key,
      label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
      sales: total('sale'),
      expenses: total('expense'),
      count: list.length,
    };
  });
}

export const summaryByType = (data: AppData) =>
  TX_TYPES.map((type) => {
    const list = data.transactions.filter((t) => t.type === type);
    return { type, count: list.length, total: sumAmounts(list) };
  });

export const recentTransactions = (data: AppData, n = 6): Transaction[] =>
  [...data.transactions].sort(newestFirst).slice(0, n);
