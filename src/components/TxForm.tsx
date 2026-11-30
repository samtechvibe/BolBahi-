import { useState } from 'react';
import type { Customer, TxType } from '../types';
import { TX_LABEL, TX_TYPES, parseAmountInput } from '../lib/ledger';
import { Alert, Btn, FIELD, Field, TYPE_META, cx } from './ui';

export interface TxFormValues {
  type: TxType;
  amount: number;
  customerId?: string;
  customerName?: string; // set when "Naya customer" is chosen
  description: string;
  date?: string;
}

interface Props {
  customers: Customer[];
  initial?: { type?: TxType; amount?: number; customerId?: string; customerName?: string; description?: string; date?: string };
  types?: TxType[]; // which types can be picked (customer screen only allows udhaar / payment)
  submitLabel: string;
  showDate?: boolean;
  /** Return an error message to keep the form open, or null once the entry is saved. */
  onSubmit: (v: TxFormValues) => string | null;
  onCancel: () => void;
}

const NEW = '__new';
const localInput = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export function TxForm({ customers, initial = {}, types = TX_TYPES, submitLabel, showDate = false, onSubmit, onCancel }: Props) {
  const [type, setType] = useState<TxType>(initial.type ?? types[0]);
  const [amount, setAmount] = useState(initial.amount ? String(initial.amount) : '');
  const [cust, setCust] = useState(initial.customerId ?? (initial.customerName ? NEW : ''));
  const [newName, setNewName] = useState(initial.customerName ?? '');
  const [desc, setDesc] = useState(initial.description ?? '');
  const [date, setDate] = useState(initial.date ? localInput(initial.date) : '');
  const [error, setError] = useState('');
  const needsCustomer = type === 'credit' || type === 'payment';

  function submit() {
    const value = parseAmountInput(amount);
    if (value === null) return setError('Rakam sahi likhiye, jaise 250 ya 1,500.');
    const err = onSubmit({
      type,
      amount: value,
      description: desc,
      date: showDate && date ? date : undefined,
      customerId: needsCustomer && cust && cust !== NEW ? cust : undefined,
      customerName: needsCustomer && cust === NEW ? newName : undefined,
    });
    setError(err ?? '');
  }

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div role="radiogroup" aria-label="Lenden ka type" className="grid grid-cols-2 gap-2">
        {types.map((t) => {
          const m = TYPE_META[t];
          const on = type === t;
          return (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setType(t)}
              className={cx(
                'flex min-h-12 items-center justify-center gap-2 rounded-2xl text-sm font-semibold ring-1 transition',
                on ? `${m.tile} ring-current` : 'bg-white text-slate-500 ring-slate-200',
              )}
            >
              <m.Icon className="h-4 w-4" />
              {TX_LABEL[t]}
            </button>
          );
        })}
      </div>

      <Field label="Rakam (₹)">
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">₹</span>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            autoComplete="off"
            placeholder="250"
            aria-invalid={!!error}
            className={cx(FIELD, 'pl-9 text-lg font-semibold tabular-nums')}
          />
        </div>
      </Field>

      {needsCustomer && (
        <>
          <Field label="Customer">
            <select value={cust} onChange={(e) => setCust(e.target.value)} className={FIELD}>
              <option value="">Customer chuniye</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value={NEW}>+ Naya customer</option>
            </select>
          </Field>
          {cust === NEW && (
            <Field label="Naye customer ka naam">
              <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={40} placeholder="Jaise: Pappu" className={FIELD} />
            </Field>
          )}
        </>
      )}

      <Field label="Note (optional)">
        <input value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={120} placeholder="Jaise: rashan, doodh, kiraya" className={FIELD} />
      </Field>

      {showDate && (
        <Field label="Tareekh aur samay">
          <input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} className={FIELD} />
        </Field>
      )}

      {error && <Alert>{error}</Alert>}
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="ghost" onClick={onCancel}>
          Cancel
        </Btn>
        <Btn type="submit">{submitLabel}</Btn>
      </div>
    </form>
  );
}
