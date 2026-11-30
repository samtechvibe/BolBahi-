import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand } from '../src/lib/parser.ts';
import { createSeed } from '../src/lib/storage.ts';

const data = createSeed(new Date(2026, 10, 28, 15));
const R = 'c-ramesh', A = 'c-amit', S = 'c-suresh';
const parse = (s: string) => parseCommand(s, data.customers);

// [language, what is said, intent, type or query, amount, matched customer]
type Row = [string, string, string, string, number | undefined, string | undefined];
const corpus: Row[] = [
  // ── Hindi script: what a hi-IN recogniser returns ──
  ['hi', 'रमेश को 250 रुपए उधार दिए', 'transaction', 'credit', 250, R],
  ['hi', 'रमेश को ढाई सौ रुपये उधार दिए', 'transaction', 'credit', 250, R],
  ['hi', 'रमेश जी को 300 रुपये उधार दे दो', 'transaction', 'credit', 300, R],
  ['hi', 'आज दो हज़ार रुपये की बिक्री हुई', 'transaction', 'sale', 2000, undefined],
  ['hi', 'आज पंद्रह सौ रुपये की सेल हुई', 'transaction', 'sale', 1500, undefined],
  ['hi', 'आज 2500 की बिक्री', 'transaction', 'sale', 2500, undefined],
  ['hi', 'सुरेश ने पांच सौ रुपये वापस किए', 'transaction', 'payment', 500, S],
  ['hi', 'अमित से सौ रुपये मिले', 'transaction', 'payment', 100, A],
  ['hi', 'रमेश का उधार जमा कर लो 100', 'transaction', 'payment', 100, R],
  ['hi', 'पेमेंट मिला अमित से 400', 'transaction', 'payment', 400, A],
  ['hi', 'दुकान का किराया 5000 दिया', 'transaction', 'expense', 5000, undefined],
  ['hi', 'बिजली का बिल 800 भरा', 'transaction', 'expense', 800, undefined],
  ['hi', 'चाय पत्ती का सामान 120 रुपये का खरीदा', 'transaction', 'expense', 120, undefined],
  ['hi', 'तीन सौ रुपये का खर्चा हुआ', 'transaction', 'expense', 300, undefined],
  ['hi', 'सुरेश को 500 रुपये का सामान दिया', 'transaction', 'credit', 500, S],
  ['hi', 'अमित का कितना उधार बाकी है', 'query', 'customer_balance', undefined, A],
  ['hi', 'आज की सेल कितनी हुई', 'query', 'sales_today', undefined, undefined],
  ['hi', 'कुल उधार कितना है', 'query', 'total_udhaar', undefined, undefined],
  // ── Hinglish ──
  ['hinglish', 'ramesh ko 250 ka udhar likh do', 'transaction', 'credit', 250, R],
  ['hinglish', 'ramesh ke khate mein 250 jod do', 'transaction', 'credit', 250, R],
  ['hinglish', 'ramesh ko do sau pachas rupaye udhaar diye', 'transaction', 'credit', 250, R],
  ['hinglish', 'ramesh ko sau rupaye udhaar', 'transaction', 'credit', 100, R],
  ['hinglish', 'ramesh ko dedh sau rupaye udhaar', 'transaction', 'credit', 150, R],
  ['hinglish', 'ramesh udhar 250', 'transaction', 'credit', 250, R],
  ['hinglish', 'Suresh ko 500 udhar', 'transaction', 'credit', 500, S],
  ['hinglish', 'Amit ne 100 rupaye chuka diye', 'transaction', 'payment', 100, A],
  ['hinglish', 'Amit ne apna udhaar chuka diya 200', 'transaction', 'payment', 200, A],
  ['hinglish', 'amit ne paanch sau wapas kiye', 'transaction', 'payment', 500, A],
  ['hinglish', 'amit payment 100', 'transaction', 'payment', 100, A],
  ['hinglish', 'aaj ki bikri 2500 rupaye hui', 'transaction', 'sale', 2500, undefined],
  ['hinglish', 'aaj ki sale 3 hazaar rupaye', 'transaction', 'sale', 3000, undefined],
  ['hinglish', 'aaj ki sale dhai hazaar rupaye', 'transaction', 'sale', 2500, undefined],
  ['hinglish', 'do hazaar paanch sau rupaye ki sale hui', 'transaction', 'sale', 2500, undefined],
  ['hinglish', '1500 ki sale', 'transaction', 'sale', 1500, undefined],
  ['hinglish', 'sale 1500', 'transaction', 'sale', 1500, undefined],
  ['hinglish', 'kharcha 200', 'transaction', 'expense', 200, undefined],
  ['hinglish', 'dukaan ka kiraya 6000 diya', 'transaction', 'expense', 6000, undefined],
  ['hinglish', 'bijli ka bill 1800 bhara', 'transaction', 'expense', 1800, undefined],
  ['hinglish', 'chai patti ka saman 120 rupaye ka liya', 'transaction', 'expense', 120, undefined],
  ['hinglish', 'suresh ka kitna udhar baaki hai', 'query', 'customer_balance', undefined, S],
  ['hinglish', 'kul udhaar kitna hai', 'query', 'total_udhaar', undefined, undefined],
  ['hinglish', 'aaj kharcha kitna hua', 'query', 'expense_today', undefined, undefined],
  ['hinglish', 'aaj ki sale kitni hui', 'query', 'sales_today', undefined, undefined],
  ['hinglish', 'Ramesh ka udhaar', 'query', 'customer_balance', undefined, R],
  // ── English ──
  ['en', 'Credit 250 rupees to Ramesh', 'transaction', 'credit', 250, R],
  ['en', 'Give Ramesh 250 rupees on credit', 'transaction', 'credit', 250, R],
  ['en', 'Add 500 rupees to Suresh credit', 'transaction', 'credit', 500, S],
  ['en', 'Received 100 rupees from Amit', 'transaction', 'payment', 100, A],
  ['en', 'Amit paid 300 rupees', 'transaction', 'payment', 300, A],
  ['en', 'Ramesh returned 150 rupees', 'transaction', 'payment', 150, R],
  ['en', 'Sold 500 rupees today', 'transaction', 'sale', 500, undefined],
  ['en', 'Today sale 1500 rupees', 'transaction', 'sale', 1500, undefined],
  ['en', 'Sales of 2 thousand rupees', 'transaction', 'sale', 2000, undefined],
  ['en', 'Bought stock for 300 rupees', 'transaction', 'expense', 300, undefined],
  ['en', 'Expense 150 rupees for tea', 'transaction', 'expense', 150, undefined],
  ['en', 'Paid 6000 rupees for rent', 'transaction', 'expense', 6000, undefined],
  ['en', 'How much does Suresh owe', 'query', 'customer_balance', undefined, S],
  ["en", "What is Ramesh's balance", 'query', 'customer_balance', undefined, R],
  ['en', 'Show total udhaar', 'query', 'total_udhaar', undefined, undefined],
  ["en", "How much is today's sale", 'query', 'sales_today', undefined, undefined],
  ['en', 'Total credit', 'query', 'total_udhaar', undefined, undefined],
];

for (const [lang, said, intent, kind, amount, customerId] of corpus) {
  test(`${lang}: ${said}`, () => {
    const c = parse(said);
    assert.deepEqual([c.intent, c.type ?? c.queryKind, c.amount, c.customerId], [intent, kind, amount, customerId]);
    if (intent === 'transaction') assert.deepEqual(c.issues, [], 'a clear command must have no blocking issues');
  });
}

test('new customers are proposed, with or without an honorific', () => {
  for (const said of ['Pappu ko 100 rupaye udhaar diye', 'Pappu ji ko 100 rupaye udhaar diye', 'पप्पू को 100 रुपये उधार दिए']) {
    const c = parse(said);
    assert.equal(c.type, 'credit', said);
    assert.equal(c.isNewCustomer, true, said);
    assert.equal(c.customerId, undefined, said);
    assert.match(c.customerName ?? '', /^Pap/, said);
    assert.equal(c.issues.length, 0, said);
  }
});

test('unclear or incomplete speech is flagged, never guessed into a clean entry', () => {
  assert.equal(parse('hello').intent, 'unknown');
  assert.equal(parse('Ramesh').intent, 'unknown');
  assert.equal(parse('250').intent, 'unknown');
  assert.equal(parse('   ').intent, 'unknown');
  for (const said of ['sale', '0 rupaye ki sale', 'Ramesh ko 1000000000 udhaar', 'Ramesh ko udhaar diye', '250 rupaye udhaar diye']) {
    const c = parse(said);
    assert.equal(c.intent, 'transaction', said);
    assert.ok(c.issues.length > 0, `${said} should be blocked until edited`);
  }
});

test('"ne/ko" without a keyword is a low-confidence guess with a warning', () => {
  for (const [said, type] of [['Amit ne 100 diye', 'payment'], ['Amit ko 100 diye', 'credit'], ['Ramesh ne 200 ka saman liya', 'credit']]) {
    const c = parse(said);
    assert.equal(c.type, type, said);
    assert.equal(c.confidence, 'low', said);
    assert.ok(c.notes.length > 0, said);
  }
});

test('parsing is pure: it never changes the books', () => {
  const before = JSON.stringify(data);
  for (const [, said] of corpus) parse(said);
  assert.equal(JSON.stringify(data), before);
});
