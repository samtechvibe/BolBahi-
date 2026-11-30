export type TxType = 'sale' | 'expense' | 'credit' | 'payment';

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  createdAt: string; // ISO date-time
}

export interface Transaction {
  id: string; // TXN-0001, TXN-0002 ... never re-used
  date: string; // ISO date-time
  type: TxType;
  amount: number; // rupees, always > 0
  customerId?: string; // only for 'credit' and 'payment'
  description: string;
  source: 'manual' | 'voice' | 'sample';
}

export interface AppData {
  customers: Customer[];
  transactions: Transaction[];
  seq: number; // last transaction number handed out
}

/** An entry that is NOT saved yet (from the form, or from a voice command). */
export interface TxDraft {
  type: TxType;
  amount: number;
  customerId?: string;
  customerName?: string; // creates a new customer when customerId is missing
  description?: string;
  source?: Transaction['source'];
  date?: string;
}

export type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

export type QueryKind = 'customer_balance' | 'total_udhaar' | 'sales_today' | 'expense_today';

/** What the voice parser understood. It is a proposal: nothing is saved until the user confirms. */
export interface ParsedCommand {
  transcript: string;
  intent: 'transaction' | 'query' | 'unknown';
  type?: TxType;
  amount?: number;
  customerId?: string; // matched existing customer
  customerName?: string; // that customer's name, or a NEW name that was heard
  isNewCustomer?: boolean;
  queryKind?: QueryKind;
  confidence: 'high' | 'medium' | 'low';
  issues: string[]; // problems that must be fixed (Edit details) before saving
  notes: string[]; // friendly hints that do not block saving
}
