import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDraft, customerStats, dashboardSummary, editTransaction, outstandingUdhaar, removeTransaction, lastNDays,
} from '../src/lib/ledger.ts';
import { answerQuery, confirmationText, draftFromCommand, parseCommand } from '../src/lib/parser.ts';
import { createSeed, loadData, saveData } from '../src/lib/storage.ts';
import type { AppData } from '../src/types';

const NOW = new Date(2026, 10, 28, 15, 0, 0);
const RAMESH = 'c-ramesh';
const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };

/** Mirrors the Voice screen: parse → show confirmation → save ONLY when the user confirms. */
function say(data: AppData, text: string, confirm: boolean) {
  const cmd = parseCommand(text, data.customers);
  const draft = draftFromCommand(cmd, 'voice');
  if (!confirm || !draft) return { data, cmd, draft, saved: false };
  const r = applyDraft(data, draft, NOW);
  assert.ok(r.ok, r.ok ? '' : r.error);
  return { data: r.ok ? r.data : data, cmd, draft, saved: true };
}

test('brief checklist: udhaar 250 → repay 100 → ₹150 left; sale 1500; expense 200; refresh; edit; delete', () => {
  let data = createSeed(NOW);
  assert.equal(customerStats(data, RAMESH).balance, 0);

  // 1-3: Add ₹250 udhaar for Ramesh, confirm, check balance
  const cmd = parseCommand('Ramesh ko 250 rupaye udhaar diye.', data.customers);
  assert.equal(confirmationText(cmd), 'Ramesh ke account mein ₹250 udhaar add kar doon?');
  const udhaar = say(data, 'Ramesh ko 250 rupaye udhaar diye.', true);
  data = udhaar.data;
  assert.equal(customerStats(data, RAMESH).balance, 250);
  assert.equal(answerQuery(data, parseCommand('Ramesh ka total udhaar batao.', data.customers)), 'Ramesh ka total udhaar ₹250 hai. Ab tak ₹950 wapas aa chuke hain.');

  // 4-5: ₹100 repayment → ₹150 remaining
  data = say(data, 'Ramesh ne 100 rupaye wapas diye.', true).data;
  assert.equal(customerStats(data, RAMESH).balance, 150);

  // 6-7: ₹1,500 sales, ₹200 expenses
  data = say(data, 'Aaj 1500 rupaye ki sale hui.', true).data;
  const expense = say(data, '200 rupaye ka saman kharida.', true);
  data = expense.data;
  const d = dashboardSummary(data, NOW);
  assert.deepEqual([d.sales, d.expenses, d.udhaarGiven, d.paymentsReceived, d.count], [1500, 200, 250, 100, 4]);
  assert.equal(d.outstanding, 150 + 500 + 1200);
  assert.equal(d.netCash, 1500 + 100 - 200);
  assert.equal(lastNDays(data, 7, NOW).at(-1)?.sales, 1500);

  // 8: refresh → data remains
  assert.equal(saveData(data), true);
  const afterRefresh = loadData();
  assert.equal(afterRefresh.transactions.length, data.transactions.length);
  assert.equal(customerStats(afterRefresh, RAMESH).balance, 150);

  // 9: edit and delete update every number
  const creditId = udhaar.draft && afterRefresh.transactions.find((t) => t.customerId === RAMESH && t.amount === 250)!.id;
  let edited = editTransaction(afterRefresh, creditId!, { type: 'credit', amount: 300, customerId: RAMESH });
  assert.ok(edited.ok);
  data = edited.ok ? edited.data : data;
  assert.equal(customerStats(data, RAMESH).balance, 200);
  const payId = data.transactions.find((t) => t.customerId === RAMESH && t.type === 'payment' && t.amount === 100)!.id;
  data = removeTransaction(data, payId);
  assert.equal(customerStats(data, RAMESH).balance, 300);
  assert.equal(outstandingUdhaar(data), 300 + 500 + 1200);
  data = removeTransaction(data, expense.data.transactions.at(-1)!.id);
  assert.equal(dashboardSummary(data, NOW).expenses, 0);
});

test('nothing is saved until the user confirms', () => {
  const data = createSeed(NOW);
  const before = JSON.stringify(data);
  for (const said of ['Ramesh ko 250 rupaye udhaar diye', 'Aaj 1500 rupaye ki sale hui', '200 rupaye ka saman kharida', 'रमेश ने 500 रुपये वापस दिए']) {
    const r = say(data, said, false); // user taps "Nahi, cancel"
    assert.equal(r.saved, false);
    assert.ok(r.draft, said); // there is something to confirm...
    assert.equal(JSON.stringify(r.data), before); // ...but the books are untouched
  }
  // questions and incomplete commands never even produce a draft
  assert.equal(draftFromCommand(parseCommand('Ramesh ka total udhaar batao', data.customers), 'voice'), null);
  assert.equal(draftFromCommand(parseCommand('Ramesh ko udhaar diye', data.customers), 'voice'), null);
  assert.equal(draftFromCommand(parseCommand('hello', data.customers), 'voice'), null);
});

test('Hindi-script flow gives the same books as the English one', () => {
  let a = createSeed(NOW);
  let b = createSeed(NOW);
  for (const t of ['रमेश को 250 रुपये उधार दिए', 'रमेश ने 100 रुपये वापस दिए', 'आज 1500 रुपये की सेल हुई', '200 रुपये का सामान खरीदा']) a = say(a, t, true).data;
  for (const t of ['Ramesh ko 250 rupaye udhaar diye', 'Ramesh ne 100 rupaye wapas diye', 'Aaj 1500 rupaye ki sale hui', '200 rupaye ka saman kharida']) b = say(b, t, true).data;
  const key = (x: AppData) => x.transactions.slice(-4).map((t) => [t.type, t.amount, t.customerId ?? null]);
  assert.deepEqual(key(a), key(b));
  assert.equal(customerStats(a, RAMESH).balance, 150);
});

test('demo data is realistic and internally consistent', () => {
  const data = createSeed(NOW);
  assert.deepEqual(data.customers.map((c) => c.name), ['Ramesh', 'Amit', 'Suresh']);
  assert.ok(data.transactions.length >= 40);
  assert.equal(new Set(data.transactions.map((t) => t.id)).size, data.transactions.length); // unique ids
  assert.deepEqual(data.transactions.map((t) => t.id), [...data.transactions.map((t) => t.id)].sort()); // time order = id order
  assert.ok(data.transactions.every((t) => new Date(t.date) < NOW), 'no future-dated demo entries');
  assert.equal(dashboardSummary(data, NOW).count, 0); // today starts empty
  assert.deepEqual(data.customers.map((c) => customerStats(data, c.id).balance), [0, 500, 1200]);
  assert.equal(customerStats(data, 'c-amit').paid, 300);
  assert.equal(outstandingUdhaar(data), 1700);
  const week = lastNDays(data, 7, NOW);
  assert.ok(week.slice(0, 6).every((day) => day.sales > 0), 'six days of history behind today');
  // survives a save/load round trip untouched
  saveData(data);
  assert.equal(loadData().transactions.length, data.transactions.length);
});
