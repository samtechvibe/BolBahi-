/**
 * LocalStorage persistence + sample data.
 * PROTOTYPE ONLY: LocalStorage is plain text inside this browser. It is not
 * encrypted, not backed up and not shared across devices. A real product
 * needs a server database, login and encryption.
 */
import type { AppData, Customer, Transaction, TxType } from '../types';
import { TX_TYPES, txId } from './ledger.ts';

const KEY = 'bolbahi.data.v1';

/**
 * Fresh demo data: 3 customers and two weeks of believable kirana-shop history.
 * "Today" is left empty on purpose, so the dashboard starts at zero and every new
 * entry is easy to follow. Ramesh starts at ₹0 (a regular who always pays back),
 * Amit owes ₹500 (₹800 udhaar, ₹300 paid) and Suresh owes ₹1,200.
 */
export function createSeed(now = new Date()): AppData {
  const at = (daysAgo: number, hour: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  const created = at(30, 9);
  const customers: Customer[] = [
    { id: 'c-ramesh', name: 'Ramesh', phone: '9876500001', createdAt: created },
    { id: 'c-amit', name: 'Amit', phone: '9876500002', createdAt: created },
    { id: 'c-suresh', name: 'Suresh', phone: '9876500003', createdAt: created },
  ];

  // [days ago, hour, type, amount, customer, description]
  const rows: [number, number, TxType, number, string | undefined, string][] = [];
  const morning = [1420, 1650, 1380, 1790, 1560, 2100, 1250, 1480, 1710, 1340, 1920, 1530, 1680];
  const evening = [2310, 2580, 1960, 2840, 2470, 3320, 1890, 2250, 2690, 2120, 3050, 2380, 2760];
  morning.forEach((amount, i) => {
    rows.push([13 - i, 10, 'sale', amount, undefined, 'Subah ki bikri: doodh, bread, chai']);
    rows.push([13 - i, 19, 'sale', evening[i], undefined, 'Shaam ki bikri: rashan, snacks']);
  });
  rows.push(
    [12, 14, 'expense', 3850, undefined, 'Atta, chawal aur dal ka stock'],
    [11, 12, 'credit', 650, 'c-ramesh', 'Ramesh ko rashan udhaar (atta, tel, cheeni)'],
    [10, 12, 'credit', 800, 'c-amit', 'Amit ko mahine ka rashan udhaar'],
    [10, 15, 'expense', 1260, undefined, 'Tel aur cheeni ka stock'],
    [9, 11, 'expense', 6000, undefined, 'Dukaan ka kiraya'],
    [9, 16, 'credit', 700, 'c-suresh', 'Suresh ko saman udhaar (tel, namak, chai)'],
    [8, 17, 'expense', 1840, undefined, 'Bijli ka bill'],
    [7, 18, 'payment', 650, 'c-ramesh', 'Ramesh ne poora udhaar chuka diya'],
    [6, 16, 'expense', 2750, undefined, 'Biscuit, Maggi aur namkeen ka stock'],
    [5, 15, 'credit', 500, 'c-suresh', 'Suresh ko doodh aur bread udhaar'],
    [5, 18, 'expense', 3000, undefined, 'Helper ki salary (hafta)'],
    [4, 13, 'credit', 300, 'c-ramesh', 'Ramesh ko doodh aur bread udhaar'],
    [4, 17, 'payment', 300, 'c-amit', 'Amit ne wapas diye'],
    [3, 14, 'expense', 1480, undefined, 'Doodh aur dahi ka hisaab'],
    [2, 12, 'expense', 950, undefined, 'Packing bags aur transport'],
    [2, 19, 'payment', 300, 'c-ramesh', 'Ramesh ne wapas diye'],
    [1, 16, 'expense', 420, undefined, 'Chai-nashta aur chhote kharche'],
  );
  rows.sort((a, b) => b[0] - a[0] || a[1] - b[1]); // oldest first, so TXN numbers run in time order

  const transactions: Transaction[] = rows.map(([daysAgo, hour, type, amount, customerId, description], i) => ({
    id: txId(i + 1),
    date: at(daysAgo, hour),
    type,
    amount,
    customerId,
    description,
    source: 'sample',
  }));
  return { customers, transactions, seq: transactions.length };
}

/* ───────────── load / save / reset ───────────── */
const isCustomer = (c: any): c is Customer =>
  !!c && typeof c.id === 'string' && typeof c.name === 'string' && c.name.trim().length > 0;

const isTransaction = (t: any): t is Transaction =>
  !!t &&
  typeof t.id === 'string' &&
  TX_TYPES.includes(t.type) &&
  typeof t.amount === 'number' &&
  Number.isFinite(t.amount) &&
  t.amount > 0 &&
  typeof t.date === 'string' &&
  !Number.isNaN(Date.parse(t.date)) &&
  typeof t.description === 'string';

export function loadData(): AppData {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
    if (!raw) return createSeed(); // first visit
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.customers) || !Array.isArray(parsed?.transactions)) throw new Error('bad shape');
    const customers: Customer[] = parsed.customers.filter(isCustomer);
    const ids = new Set(customers.map((c) => c.id));
    const transactions: Transaction[] = parsed.transactions
      .filter(isTransaction)
      .filter((t: Transaction) => (t.type === 'credit' || t.type === 'payment' ? !!t.customerId && ids.has(t.customerId) : true));
    const highest = Math.max(0, ...transactions.map((t) => Number(t.id.replace(/\D/g, '')) || 0));
    return { customers, transactions, seq: Math.max(Number(parsed.seq) || 0, highest) };
  } catch {
    try {
      if (raw) localStorage.setItem(`${KEY}.backup`, raw); // keep the unreadable data, never silently destroy it
    } catch {
      /* storage unavailable */
    }
    return createSeed();
  }
}

/** Returns false when the browser refuses to save (private mode, storage full) so the UI can warn. */
export function saveData(data: AppData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function resetData(): AppData {
  const fresh = createSeed();
  saveData(fresh);
  return fresh;
}
