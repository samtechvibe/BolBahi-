import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerQuery, confirmationText, EXAMPLE_COMMANDS, parseCommand, toLatin } from '../src/lib/parser.ts';
import { createSeed } from '../src/lib/storage.ts';

const NOW = new Date(2026, 10, 28, 15, 0, 0);
const data = createSeed(NOW); // customers: Ramesh (₹0 owed), Amit (₹500 owed), Suresh (₹1,200 owed)
const parse = (s: string) => parseCommand(s, data.customers);
const brief = (s: string) => {
  const c = parse(s);
  return [c.intent, c.type ?? c.queryKind, c.amount, c.customerId];
};

// [what the person says, [intent, type or query, amount, customer id]]
const cases: [string, unknown[]][] = [
  // the five commands from the brief
  ['Ramesh ko 250 rupaye udhaar diye.', ['transaction', 'credit', 250, 'c-ramesh']],
  ['Aaj 1500 rupaye ki sale hui.', ['transaction', 'sale', 1500, undefined]],
  ['200 rupaye ka saman kharida.', ['transaction', 'expense', 200, undefined]],
  ['Ramesh ne 500 rupaye wapas diye.', ['transaction', 'payment', 500, 'c-ramesh']],
  ['Ramesh ka total udhaar batao.', ['query', 'customer_balance', undefined, 'c-ramesh']],
  // the same five as a Hindi (hi-IN) recogniser writes them
  ['रमेश को 250 रुपये उधार दिए', ['transaction', 'credit', 250, 'c-ramesh']],
  ['आज 1500 रुपये की सेल हुई', ['transaction', 'sale', 1500, undefined]],
  ['200 रुपये का सामान खरीदा', ['transaction', 'expense', 200, undefined]],
  ['रमेश ने 500 रुपये वापस दिए', ['transaction', 'payment', 500, 'c-ramesh']],
  ['रमेश का टोटल उधार बताओ', ['query', 'customer_balance', undefined, 'c-ramesh']],
  // English
  ['Credit 250 rupees to Ramesh', ['transaction', 'credit', 250, 'c-ramesh']],
  ['Received 100 from Amit', ['transaction', 'payment', 100, 'c-amit']],
  ['Sold 500 rupees today', ['transaction', 'sale', 500, undefined]],
  ['Bought stock for 300 rupees', ['transaction', 'expense', 300, undefined]],
  ['How much does Suresh owe me', ['query', 'customer_balance', undefined, 'c-suresh']],
  // other queries, spelling variants and amounts
  ['Aaj ki sale batao', ['query', 'sales_today', undefined, undefined]],
  ['Ramesh ka udhaar', ['query', 'customer_balance', undefined, 'c-ramesh']],
  ['Total udhaar kitna hai', ['query', 'total_udhaar', undefined, undefined]],
  ['Rameesh ko 100 udhaar diye', ['transaction', 'credit', 100, 'c-ramesh']],
  ['Ramesh ko do sau pachas rupaye udhaar diye', ['transaction', 'credit', 250, 'c-ramesh']],
  ['paanch sau rupaye ki sale', ['transaction', 'sale', 500, undefined]],
  ['dedh hazaar rupaye kharcha', ['transaction', 'expense', 1500, undefined]],
  ['2 hazaar ki sale hui', ['transaction', 'sale', 2000, undefined]],
  ['1,500 rupaye ki sale', ['transaction', 'sale', 1500, undefined]],
  ['Ramesh ko pachas rupaye udhaar de do', ['transaction', 'credit', 50, 'c-ramesh']], // "do" is a verb here, not 2
  ['अमित ने 100 रुपये वापस दिए', ['transaction', 'payment', 100, 'c-amit']],
];
for (const [said, expected] of cases) test(`understands: ${said}`, () => assert.deepEqual(brief(said), expected));

test('Hindi script is transliterated', () => {
  assert.equal(toLatin('रमेश'), 'ramesh');
  assert.equal(toLatin('उधार'), 'udhaar');
  assert.equal(toLatin('१५००'), '1500');
});

test('unknown customer: proposes a NEW customer and says so', () => {
  const c = parse('Pappu ko 100 rupaye udhaar diye');
  assert.equal(c.type, 'credit');
  assert.equal(c.isNewCustomer, true);
  assert.equal(c.customerName, 'Pappu');
  assert.equal(c.issues.length, 0);
  assert.match(c.notes[0], /Naya customer "Pappu"/);
});

test('missing pieces block saving instead of guessing', () => {
  assert.ok(parse('Ramesh ko udhaar diye').issues.length > 0); // no amount
  assert.ok(parse('250 rupaye udhaar diye').issues.length > 0); // no customer
  assert.equal(parse('namaste kaise ho').intent, 'unknown');
  assert.equal(parse('').intent, 'unknown');
  assert.ok(parse('Ramesh ko 5000000 rupaye udhaar diye').issues.length > 0); // above the per-entry limit
});

test('no clear keyword: type is a guess, flagged for a second look', () => {
  const c = parse('Amit ne 100 diye');
  assert.equal(c.type, 'payment');
  assert.equal(c.confidence, 'low');
  assert.equal(c.issues.length, 0);
  assert.ok(c.notes.length > 0);
});

test('confirmation and answer sentences', () => {
  assert.equal(confirmationText(parse(EXAMPLE_COMMANDS[0])), 'Ramesh ke account mein ₹250 udhaar add kar doon?');
  assert.equal(confirmationText(parse(EXAMPLE_COMMANDS[0]), true), 'Ramesh ke account mein 250 rupaye udhaar add kar doon?');
  assert.equal(answerQuery(data, parse('Amit ka total udhaar batao')), 'Amit ka total udhaar ₹500 hai. Ab tak ₹300 wapas aa chuke hain.');
  assert.equal(answerQuery(data, parse('Ramesh ka total udhaar batao')), 'Ramesh ka koi udhaar baaki nahi hai.');
  assert.equal(answerQuery(data, parse('Total udhaar kitna hai')), 'Sabhi customers ka kul udhaar ₹1,700 hai.');
  assert.match(answerQuery(data, parse('Pappu ka total udhaar batao')), /Pappu.*nahi mila/);
});

test('the five sample commands from the brief all parse cleanly', () => {
  for (const s of EXAMPLE_COMMANDS) assert.equal(parse(s).issues.length, 0, s);
});
