/**
 * BolBahi voice brain.
 * Turns "Ramesh ko 250 rupaye udhaar diye" (Hindi script, Hinglish or English) into a
 * structured command. Rule-based, runs offline, needs no AI API.
 * It only PROPOSES an entry. Nothing is saved until the user taps confirm.
 */
import type { AppData, Customer, ParsedCommand, QueryKind, TxDraft, TxType } from '../types';
import { checkAmount, customerStats, dashboardSummary, formatINR, outstandingUdhaar } from './ledger.ts';

export const EXAMPLE_COMMANDS = [
  'Ramesh ko 250 rupaye udhaar diye',
  'Aaj 1500 rupaye ki sale hui',
  '200 rupaye ka saman kharida',
  'Ramesh ne 500 rupaye wapas diye',
  'Ramesh ka total udhaar batao',
];

/* ───────── 1. Hindi script → rough Latin, so spoken Hindi and typed Hinglish are matched the same way ───────── */
const CONS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'ny',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'l', 'व': 'v',
  'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
};
const VOWEL: Record<string, string> = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o',
};
const MATRA: Record<string, string> = {
  '\u093e': 'aa', '\u093f': 'i', '\u0940': 'ee', '\u0941': 'u', '\u0942': 'oo', '\u0943': 'ri',
  '\u0947': 'e', '\u0948': 'ai', '\u094b': 'o', '\u094c': 'au', '\u0949': 'o',
};
const SIGN: Record<string, string> = { '\u0902': 'n', '\u0901': 'n', '\u0903': 'h', '\u0964': ' ' };
const DIGITS = '०१२३४५६७८९';
const isDev = (ch?: string) => !!ch && ch >= '\u0900' && ch <= '\u097f' && ch !== '\u0964';

export function toLatin(input: string): string {
  const s = input.normalize('NFC');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const digit = DIGITS.indexOf(ch);
    if (digit >= 0) out += digit;
    else if (CONS[ch]) {
      out += CONS[ch];
      let j = i + 1;
      if (s[j] === '\u093c') j++; // nukta
      const next = s[j];
      if (next === '\u094d') i = j; // virama: letters join, no vowel
      else if (next && MATRA[next]) {
        out += MATRA[next];
        i = j;
      } else {
        i = j - 1;
        if (isDev(next)) out += 'a'; // inherent "a" - dropped at the end of a word
      }
    } else if (VOWEL[ch]) out += VOWEL[ch];
    else if (SIGN[ch] !== undefined) out += SIGN[ch];
    else if (ch !== '\u093c' && ch !== '\u094d') out += ch;
  }
  return out;
}

/** Lower-case, strip punctuation, merge spelling variants: udhaar / udhar / उधार all become "udhar". */
export function norm(s: string): string {
  return toLatin(s)
    .toLowerCase()
    .replace(/(\d),(?=\d)/g, '$1') // 1,500 → 1500
    .replace(/\.(?!\d)/g, ' ')
    .replace(/[^a-z0-9.\s]/g, ' ')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/w/g, 'v')
    .replace(/([a-z])\1+/g, '$1') // aa → a, ll → l
    .replace(/\s+/g, ' ')
    .trim();
}

/* ───────── 2. Keywords. "x*" means "starts with x". Everything is passed through norm(). ───────── */
const stems = (words: string[]) => words.map((w) => (w.endsWith('*') ? norm(w.slice(0, -1)) + '*' : norm(w)));
const hit = (token: string, stem: string) => (stem.endsWith('*') ? token.startsWith(stem.slice(0, -1)) : token === stem);

const PAY = stems(['vapas*', 'vapis*', 'lauta*', 'chuk*', 'jama', 'jamakar', 'paid', 'repaid', 'repay*', 'return*', 'received', 'mile', 'mila', 'mili', 'payment', 'pement*', 'bhugtan*', 'settle*']);
const CREDIT = stems(['udhar*', 'credit*', 'kredit*', 'khata', 'khate', 'baki*', 'lend', 'lent', 'loan*', 'borrow*']);
const SALE = stems(['sale*', 'sel*', 'sell*', 'bik*', 'bech*', 'sold', 'kamai', 'income', 'revenue']);
const EXPENSE = stems(['kharid*', 'kharch*', 'expense*', 'purchase*', 'bought', 'buy*', 'kiraya', 'rent', 'bijli', 'bijali*', 'salary', 'tankha*', 'tanakhv*', 'tankhv*']);
const QUERY = stems(['bata*', 'dikha*', 'kitn*', 'kitan*', 'balance', 'bailens*', 'total', 'kul', 'show', 'tell', 'check', 'how', 'what', 'status', 'hisab', 'kya']);
const ACTION = stems(['diya', 'diye', 'die', 'dia', 'de', 'dena', 'dedo', 'liya', 'liye', 'lie', 'likh*', 'add', 'jod*', 'kiya', 'kiye', 'kie']);
const GOODS = stems(['saman', 'maal', 'rashan', 'stock']);
const TOOK = stems(['liya', 'liye', 'laya', 'laye', 'lie', 'li']);
const HONORIFIC = new Set(['ji', 'bhai', 'bhaiya', 'didi', 'sahab', 'saheb', 'uncle', 'aunty', 'madam', 'sir', 'shri'].map(norm));
const STOP = new Set(
  ['aaj', 'kal', 'abhi', 'total', 'kul', 'sab', 'sabhi', 'ye', 'yeh', 'vo', 'vah', 'is', 'us', 'ek', 'ab', 'mera', 'meri', 'mere', 'aap', 'kuch', 'koi', 'hai', 'hain', 'tha', 'thi', 'the', 'ho', 'hua', 'hui', 'hue', 'dukan', 'saman', 'maal', 'customer', 'grahak', 'ka', 'ki', 'ke', 'ko', 'ne', 'se', 'mein', 'par', 'pe', 'liye', 'diye', 'diya', 'de', 'do', 'le', 'lo', 'kar', 'kiya', 'aur', 'bhi', 'nahi', 'to', 'from', 'of', 'for', 'a', 'an', 'and', 'in', 'on', 'my', 'paise', 'paisa', 'today', 'me', 'much', 'does', 'owe'].map(norm),
);
const isKeyword = (w: string) => [PAY, CREDIT, SALE, EXPENSE, QUERY].some((list) => list.some((s) => hit(w, s)));

/* ───────── 3. Amounts: digits ("250", "1,500", "2 hazaar") or simple number words ("do sau pachas") ───────── */
const pairs = (o: Record<string, number>) => new Map<string, number>(Object.entries(o).map(([k, v]) => [norm(k), v]));
const NUM = pairs({
  ek: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, four: 4, panch: 5, five: 5, chhe: 6, chhah: 6, six: 6,
  saat: 7, seven: 7, aath: 8, eight: 8, nau: 9, nine: 9, das: 10, ten: 10, gyarah: 11, barah: 12, terah: 13,
  chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20, tees: 30, chalis: 40,
  pachas: 50, sattar: 70, assi: 80, nabbe: 90, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90, dedh: 1.5, dhai: 2.5,
});
const MULT = pairs({ sau: 100, hundred: 100, hazaar: 1000, hajar: 1000, thousand: 1000, lakh: 100000, lac: 100000 });
const isCur = (w?: string) => !!w && (w.startsWith('rup') || w === 'rs' || w === 'inr');

export function extractAmount(t: string[]): number | null {
  const found: { value: number; nearCurrency: boolean }[] = [];
  t.forEach((w, i) => {
    const m = /^(\d+(?:\.\d+)?)(k|rs)?$/.exec(w);
    if (!m) return;
    let value = Number(m[1]) * (m[2] === 'k' ? 1000 : 1);
    let last = i;
    const mult = MULT.get(t[i + 1]);
    if (mult) {
      value *= mult;
      last = i + 1;
    }
    found.push({ value, nearCurrency: m[2] === 'rs' || isCur(t[i - 1]) || isCur(t[last + 1]) });
  });
  if (found.length) return Math.round((found.find((f) => f.nearCurrency) ?? found[0]).value * 100) / 100;

  // number words: only trusted when the run has a tens/hundred/thousand word or is followed by "rupaye",
  // so the Hindi verb "do" (give) in "de do" is never read as the number 2
  for (let i = 0; i < t.length; i++) {
    let j = i;
    let total = 0;
    let cur = 0;
    let strong = false;
    for (; j < t.length; j++) {
      const n = NUM.get(t[j]);
      const m = MULT.get(t[j]);
      if (n !== undefined) {
        cur += n;
        if (n >= 11 || !Number.isInteger(n)) strong = true;
      } else if (m !== undefined) {
        strong = true;
        if (m === 100) cur = (cur || 1) * 100;
        else {
          total += (cur || 1) * m;
          cur = 0;
        }
      } else break;
    }
    if (j === i) continue;
    const value = total + cur;
    if (value > 0 && (strong || isCur(t[j]))) return Math.round(value * 100) / 100;
    i = j;
  }
  return null;
}

/* ───────── 4. Customer names: match "रमेश", "Ramesh", "Rameesh" to the same customer ───────── */
/** Sound-alike key: ramesh / rameesh / रमेश → "rms". */
const skeleton = (word: string): string => {
  const w = norm(word).replace(/[^a-z]/g, '').replace(/([bcdgjkpstz])h/g, '$1').replace(/y/g, 'i');
  return (w[0] ?? '') + w.slice(1).replace(/[aeiou]/g, '');
};

function lev(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}
const near = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && lev(a, b) <= 1);

function matchCustomer(t: string[], customers: Customer[]) {
  const keys = t.map(skeleton);
  let best: { customer: Customer; idx: number[] } | undefined;
  let ambiguous = false;
  for (const customer of customers) {
    const idx: number[] = [];
    for (const part of customer.name.split(/\s+/)) {
      const k = skeleton(part);
      if (k.length < 2) continue;
      const i = keys.findIndex((x, n) => !idx.includes(n) && /^[a-z]/.test(t[n]) && near(x, k));
      if (i >= 0) idx.push(i);
    }
    if (!idx.length) continue;
    if (!best || idx.length > best.idx.length) {
      best = { customer, idx };
      ambiguous = false;
    } else if (idx.length === best.idx.length) ambiguous = true;
  }
  return { customer: best?.customer, idx: best?.idx ?? [], ambiguous };
}

const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
const isNameLike = (w: string) =>
  /^[a-z]{2,}$/.test(w) && !STOP.has(w) && !HONORIFIC.has(w) && !isKeyword(w) && !NUM.has(w) && !MULT.has(w) && !isCur(w);

/** A name that is not in the customer list: the word before ko/ne/ka/ki/ke/se, or after "to"/"from". */
function guessName(t: string[], raws: string[]): { name: string; idx: number } | undefined {
  for (let i = 0; i < t.length; i++) {
    let j = -1;
    if (['ko', 'ne', 'ka', 'ki', 'ke', 'se'].includes(t[i]) && i > 0) j = i - 1;
    else if (['to', 'from'].includes(t[i]) && i + 1 < t.length) j = i + 1;
    while (j > 0 && HONORIFIC.has(t[j])) j--; // "Pappu ji ko" → Pappu
    if (j >= 0 && isNameLike(t[j])) return { name: title(raws[j]), idx: j };
  }
  return undefined;
}

function tokenize(text: string): { t: string[]; raws: string[] } {
  const t: string[] = [];
  const raws: string[] = [];
  for (const piece of toLatin(text).split(/[^A-Za-z0-9.,]+/)) {
    const n = norm(piece);
    if (!n || n.includes(' ')) continue;
    t.push(n);
    raws.push(piece.replace(/[^A-Za-z0-9]/g, ''));
  }
  return { t, raws };
}

/* ───────── 5. Putting it together ───────── */
const AMBIGUOUS = 'Is naam ke kai customer hain - sahi customer chuniye.';

export function parseCommand(transcript: string, customers: Customer[]): ParsedCommand {
  const text = transcript.trim();
  const { t, raws } = tokenize(text);
  const cust = matchCustomer(t, customers);
  const guess = cust.customer ? undefined : guessName(t, raws);
  const used = new Set<number>(cust.idx); // words already explained as a name are not re-read as keywords
  if (guess) used.add(guess.idx);
  const has = (list: string[]) => t.some((w, i) => !used.has(i) && list.some((s) => hit(w, s)));
  const customerName = cust.customer?.name ?? guess?.name;
  const amount = extractAmount(t);

  // A question ("Ramesh ka total udhaar batao") has no amount and never creates an entry
  // ("Ramesh ka udhaar" is a question, but "Ramesh ko udhaar diye" is an entry that forgot the amount)
  if (amount === null && (has(QUERY) || (has(CREDIT) && !!customerName && !has(ACTION)))) {
    let queryKind: QueryKind | undefined;
    if (cust.customer) queryKind = 'customer_balance';
    else if (has(SALE)) queryKind = 'sales_today';
    else if (has(EXPENSE)) queryKind = 'expense_today';
    else if (guess) queryKind = 'customer_balance';
    else if (has(CREDIT) || t.includes('total') || t.includes('kul')) queryKind = 'total_udhaar';
    if (queryKind) {
      const about = queryKind === 'customer_balance';
      return {
        transcript: text,
        intent: 'query',
        queryKind,
        customerId: about ? cust.customer?.id : undefined,
        customerName: about ? customerName : undefined,
        isNewCustomer: about && !cust.customer,
        confidence: about && cust.ambiguous ? 'medium' : 'high',
        issues: [],
        notes: about && cust.ambiguous ? [AMBIGUOUS] : [],
      };
    }
  }

  const hasCustomer = !!customerName;
  let type: TxType | undefined;
  let guessed = false;
  if (hasCustomer && has(PAY)) type = 'payment';
  else if (has(CREDIT)) type = 'credit';
  else if (has(SALE)) type = 'sale';
  else if (has(EXPENSE)) type = 'expense';
  else if (has(GOODS) && has(TOOK)) {
    // "200 ka saman liya" = stock bought; "Ramesh ne 200 ka saman liya" = Ramesh took goods on credit
    if (cust.customer) [type, guessed] = ['credit', true];
    else type = 'expense';
  } else if (hasCustomer && t.includes('ne')) [type, guessed] = ['payment', true]; // "Amit ne 100 diye"
  else if (hasCustomer && t.includes('ko')) [type, guessed] = ['credit', true]; // "Amit ko 100 diye"

  if (!type) {
    return {
      transcript: text,
      intent: 'unknown',
      amount: amount ?? undefined,
      confidence: 'low',
      issues: ['Samajh nahi aaya. Jaise boliye: "Ramesh ko 250 rupaye udhaar diye".'],
      notes: [],
    };
  }

  const needsCustomer = type === 'credit' || type === 'payment';
  const issues: string[] = [];
  const notes: string[] = [];
  const amountError = amount === null ? 'Rakam samajh nahi aayi - rakam likhiye ya dobara boliye.' : checkAmount(amount);
  if (amountError) issues.push(amountError);
  if (needsCustomer && !hasCustomer) issues.push('Customer ka naam samajh nahi aaya - customer chuniye.');
  if (needsCustomer && cust.ambiguous) issues.push(AMBIGUOUS);
  if (guessed) notes.push('Lenden ka type andaaze se chuna gaya hai - confirm se pehle check kijiye.');
  if (needsCustomer && !cust.customer && guess) notes.push(`Naya customer "${guess.name}" banega.`);

  return {
    transcript: text,
    intent: 'transaction',
    type,
    amount: amount ?? undefined,
    customerId: needsCustomer ? cust.customer?.id : undefined,
    customerName: needsCustomer ? customerName : undefined,
    isNewCustomer: needsCustomer && !cust.customer && !!guess,
    confidence: issues.length ? 'low' : guessed ? 'low' : notes.length ? 'medium' : 'high',
    issues,
    notes,
  };
}

/** The entry the user is asked to confirm. Null while the command is incomplete or is only a question. */
export function draftFromCommand(cmd: ParsedCommand, via: 'voice' | 'manual'): TxDraft | null {
  if (cmd.intent !== 'transaction' || !cmd.type || cmd.amount === undefined || cmd.issues.length > 0) return null;
  return {
    type: cmd.type,
    amount: cmd.amount,
    customerId: cmd.customerId,
    customerName: cmd.isNewCustomer ? cmd.customerName : undefined,
    description: cmd.transcript,
    source: via,
  };
}

/* ───────── 6. What BolBahi says back. spoken=true writes "250 rupaye" so text-to-speech sounds natural ───────── */
const money = (n: number, spoken: boolean) => (spoken ? `${Math.round(n * 100) / 100} rupaye` : formatINR(n));

export function confirmationText(cmd: ParsedCommand, spoken = false): string {
  const who = cmd.customerName ?? 'customer';
  const amt = money(cmd.amount ?? 0, spoken);
  switch (cmd.type) {
    case 'credit': return `${who} ke account mein ${amt} udhaar add kar doon?`;
    case 'payment': return `${who} se ${amt} wapas mile - jama kar doon?`;
    case 'sale': return `Aaj ki ${amt} ki sale add kar doon?`;
    case 'expense': return `${amt} ka kharcha likh doon?`;
    default: return 'Ye entry samajh nahi aayi. Details edit kijiye.';
  }
}

export function answerQuery(data: AppData, cmd: ParsedCommand, spoken = false, now = new Date()): string {
  const m = (n: number) => money(n, spoken);
  switch (cmd.queryKind) {
    case 'customer_balance': {
      const c = data.customers.find((x) => x.id === cmd.customerId);
      if (!c) return `"${cmd.customerName ?? ''}" naam ka customer nahi mila.`;
      const s = customerStats(data, c.id);
      if (s.balance > 0) return `${c.name} ka total udhaar ${m(s.balance)} hai.` + (s.paid > 0 ? ` Ab tak ${m(s.paid)} wapas aa chuke hain.` : '');
      if (s.balance < 0) return `${c.name} ne ${m(-s.balance)} advance diya hua hai.`;
      return `${c.name} ka koi udhaar baaki nahi hai.`;
    }
    case 'total_udhaar': return `Sabhi customers ka kul udhaar ${m(outstandingUdhaar(data))} hai.`;
    case 'sales_today': return `Aaj ki sale ${m(dashboardSummary(data, now).sales)} hai.`;
    case 'expense_today': return `Aaj ka kharcha ${m(dashboardSummary(data, now).expenses)} hai.`;
    default: return 'Ye sawaal samajh nahi aaya.';
  }
}
