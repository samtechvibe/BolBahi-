import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addCustomer, applyDraft, checkAmount, customerStats, dashboardSummary, editTransaction,
  formatINR, lastNDays, outstandingUdhaar, parseAmountInput, removeCustomer, removeTransaction,
} from '../src/lib/ledger.ts';
import { createSeed, loadData, saveData } from '../src/lib/storage.ts';

const NOW = new Date(2026, 10, 28, 15, 0, 0); // 28 Nov 2026, 3 pm local time
const must = (r: any) => { if (!r.ok) throw new Error(r.error); return r; };
const RAMESH = 'c-ramesh';

test('udhaar 250, then payment 100, leaves Ramesh owing 150', () => {
  let data = createSeed(NOW);
  const base = customerStats(data, RAMESH);
  assert.equal(base.balance, 0); // Ramesh starts clear
  data = must(applyDraft(data, { type: 'credit', amount: 250, customerId: RAMESH }, NOW)).data;
  assert.equal(customerStats(data, RAMESH).balance, 250);
  data = must(applyDraft(data, { type: 'payment', amount: 100, customerId: RAMESH }, NOW)).data;
  const s = customerStats(data, RAMESH);
  assert.deepEqual([s.credit - base.credit, s.paid - base.paid, s.balance], [250, 100, 150]);
});

test('dashboard: sale 1500 + expense 200 + udhaar + payment', () => {
  let data = createSeed(NOW);
  for (const d of [
    { type: 'credit', amount: 250, customerId: RAMESH },
    { type: 'payment', amount: 100, customerId: RAMESH },
    { type: 'sale', amount: 1500 },
    { type: 'expense', amount: 200 },
  ] as const) data = must(applyDraft(data, d, NOW)).data;
  const s = dashboardSummary(data, NOW);
  assert.equal(s.sales, 1500);
  assert.equal(s.expenses, 200);
  assert.equal(s.count, 4);
  assert.equal(s.outstanding, 1850); // Ramesh 150 + Amit 500 + Suresh 1200
  assert.equal(s.netCash, 1400); // 1500 sales + 100 received - 200 expenses (udhaar is not cash)
  assert.equal(lastNDays(data, 7, NOW).at(-1)?.sales, 1500);
  assert.equal(lastNDays(data, 7, NOW).length, 7);
});

test('edit and delete recalculate balances', () => {
  let data = createSeed(NOW);
  const credit = must(applyDraft(data, { type: 'credit', amount: 250, customerId: RAMESH }, NOW));
  const pay = must(applyDraft(credit.data, { type: 'payment', amount: 100, customerId: RAMESH }, NOW));
  data = must(editTransaction(pay.data, credit.tx.id, { type: 'credit', amount: 300, customerId: RAMESH })).data;
  assert.equal(customerStats(data, RAMESH).balance, 200);
  data = removeTransaction(data, pay.tx.id);
  assert.equal(customerStats(data, RAMESH).balance, 300);
  const owned = data.transactions.filter((t) => t.customerId === RAMESH).length; // demo history + the new credit
  const gone = removeCustomer(data, RAMESH);
  assert.ok(owned > 1);
  assert.equal(gone.removedTransactions, owned);
  assert.equal(outstandingUdhaar(gone.data), 1700);
});

test('invalid input is rejected', () => {
  for (const bad of [0, -5, NaN, Infinity, 1_000_001, 0.1 + 0.2]) assert.ok(checkAmount(bad), String(bad));
  assert.equal(checkAmount(250.5), null);
  const data = createSeed(NOW);
  assert.equal(applyDraft(data, { type: 'credit', amount: 100 }, NOW).ok, false); // no customer
  assert.equal(applyDraft(data, { type: 'sale', amount: 0 }, NOW).ok, false);
  assert.equal(addCustomer(data, ' ramesh ').ok, false); // duplicate, case-insensitive
  assert.equal(addCustomer(data, 'A').ok, false);
});

test('new customer is created by a confirmed voice draft', () => {
  const r = must(applyDraft(createSeed(NOW), { type: 'credit', amount: 100, customerName: 'Pappu' }, NOW));
  assert.equal(r.newCustomer.name, 'Pappu');
  assert.equal(customerStats(r.data, r.newCustomer.id).balance, 100);
});

test('amount parsing and rupee formatting', () => {
  assert.equal(parseAmountInput('1,500'), 1500);
  assert.equal(parseAmountInput('₹250.50'), 250.5);
  assert.equal(parseAmountInput('250 rupaye'), 250);
  for (const bad of ['', 'abc', '-5', '1e3', '12.345']) assert.equal(parseAmountInput(bad), null);
  assert.equal(formatINR(1500), '₹1,500');
  assert.equal(formatINR(150000), '₹1,50,000');
  assert.equal(formatINR(250.5), '₹250.50');
});

test('data survives a refresh; corrupt storage falls back safely', () => {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  const data = must(applyDraft(createSeed(NOW), { type: 'sale', amount: 1500 }, NOW)).data;
  assert.equal(saveData(data), true);
  assert.deepEqual(loadData(), JSON.parse(JSON.stringify(data))); // "refresh": what comes back is exactly what was saved
  store.set('bolbahi.data.v1', '{broken');
  assert.equal(loadData().customers.length, 3);
  assert.equal(store.get('bolbahi.data.v1.backup'), '{broken');
});
