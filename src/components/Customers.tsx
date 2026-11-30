import { useState } from 'react';
import { HandCoins, Pencil, Phone, Plus, Trash2, Users, Wallet } from 'lucide-react';
import type { AppData, Customer, TxType } from '../types';
import { customerStats, formatINR, outstandingUdhaar } from '../lib/ledger';
import type { Actions, Notify } from '../store';
import { Alert, Btn, Card, Empty, FIELD, Field, ScreenTitle, Sheet, TxRow, cx } from './ui';
import { TxForm } from './TxForm';

type SheetState =
  | null
  | { view: 'add' }
  | { view: 'detail' | 'edit' | 'delete'; id: string }
  | { view: 'tx'; id: string; type: TxType };

const tone = (n: number) => (n > 0 ? 'text-amber-600' : n < 0 ? 'text-sky-600' : 'text-emerald-600');
const status = (n: number) => (n > 0 ? 'baaki' : n < 0 ? 'advance' : 'clear');

function CustomerForm({ initial, submitLabel, onSubmit, onCancel }: { initial?: Customer; submitLabel: string; onSubmit: (name: string, phone: string) => string | null; onCancel: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [error, setError] = useState('');
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(onSubmit(name, phone) ?? '');
      }}
    >
      <Field label="Naam">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" placeholder="Jaise: Ramesh" className={FIELD} />
      </Field>
      <Field label="Phone (optional)">
        <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="off" placeholder="98765 00001" className={FIELD} />
      </Field>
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

export default function Customers({ data, actions, notify }: { data: AppData; actions: Actions; notify: Notify }) {
  const [sheet, setSheet] = useState<SheetState>(null);
  const close = () => setSheet(null);
  const open = (view: 'detail' | 'edit' | 'delete', id: string) => setSheet({ view, id });
  const current = sheet && 'id' in sheet ? data.customers.find((c) => c.id === sheet.id) : undefined;
  const stats = current ? customerStats(data, current.id) : null;

  return (
    <div className="space-y-4">
      <ScreenTitle
        title="Customers"
        sub={`${data.customers.length} customers · udhaar baaki ${formatINR(outstandingUdhaar(data))}`}
        action={
          <Btn onClick={() => setSheet({ view: 'add' })} className="min-h-11">
            <Plus className="h-4 w-4" /> Naya
          </Btn>
        }
      />

      {data.customers.length === 0 ? (
        <Empty Icon={Users} title="Abhi koi customer nahi" text="Pehla customer jodiye, phir uska udhaar aur payment yahin track hoga.">
          <Btn onClick={() => setSheet({ view: 'add' })}>
            <Plus className="h-4 w-4" /> Customer jodein
          </Btn>
        </Empty>
      ) : (
        <ul className="space-y-3">
          {data.customers.map((c) => {
            const s = customerStats(data, c.id);
            return (
              <li key={c.id}>
                <button onClick={() => open('detail', c.id)} className="flex w-full items-center gap-3 rounded-3xl border border-slate-100 bg-white p-4 text-left shadow-sm transition active:scale-[.99]">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-800 text-lg font-bold text-white">{c.name.charAt(0).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-slate-900">{c.name}</span>
                    <span className="block text-xs text-slate-500">
                      Udhaar {formatINR(s.credit)} · Mila {formatINR(s.paid)}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className={cx('block text-lg font-extrabold tabular-nums', tone(s.balance))}>{formatINR(Math.abs(s.balance))}</span>
                    <span className="block text-[11px] text-slate-400">{status(s.balance)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {sheet?.view === 'add' && (
        <Sheet title="Naya customer" onClose={close}>
          <CustomerForm
            submitLabel="Jodein"
            onCancel={close}
            onSubmit={(name, phone) => {
              const r = actions.addCustomer(name, phone);
              if (!r.ok) return r.error;
              notify(`${r.customer.name} jud gaye`);
              close();
              return null;
            }}
          />
        </Sheet>
      )}

      {current && stats && sheet?.view === 'detail' && (
        <Sheet title={current.name} onClose={close}>
          {current.phone && (
            <a href={`tel:${current.phone}`} className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-emerald-700">
              <Phone className="h-4 w-4" /> {current.phone}
            </a>
          )}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-amber-50 p-3">
              <p className="text-[11px] font-medium text-amber-800">Total udhaar</p>
              <p className="font-extrabold tabular-nums text-amber-700">{formatINR(stats.credit)}</p>
            </div>
            <div className="rounded-2xl bg-sky-50 p-3">
              <p className="text-[11px] font-medium text-sky-800">Amount paid</p>
              <p className="font-extrabold tabular-nums text-sky-700">{formatINR(stats.paid)}</p>
            </div>
            <div className="rounded-2xl bg-emerald-50 p-3">
              <p className="text-[11px] font-medium text-emerald-800">{stats.balance < 0 ? 'Advance' : 'Remaining'}</p>
              <p className="font-extrabold tabular-nums text-emerald-700">{formatINR(Math.abs(stats.balance))}</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Btn tone="soft" onClick={() => setSheet({ view: 'tx', id: current.id, type: 'credit' })}>
              <HandCoins className="h-4 w-4" /> Udhaar add
            </Btn>
            <Btn tone="soft" onClick={() => setSheet({ view: 'tx', id: current.id, type: 'payment' })}>
              <Wallet className="h-4 w-4" /> Payment lo
            </Btn>
            <Btn tone="ghost" onClick={() => open('edit', current.id)}>
              <Pencil className="h-4 w-4" /> Edit
            </Btn>
            <Btn tone="ghost" className="text-rose-600" onClick={() => open('delete', current.id)}>
              <Trash2 className="h-4 w-4" /> Delete
            </Btn>
          </div>
          <h3 className="mb-1 mt-5 text-sm font-bold text-slate-900">Transaction history</h3>
          {stats.history.length === 0 ? (
            <p className="rounded-2xl bg-slate-50 p-4 text-center text-sm text-slate-500">Abhi koi lenden nahi. Upar se udhaar ya payment jodiye.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {stats.history.map((t) => (
                <TxRow key={t.id} tx={t} />
              ))}
            </ul>
          )}
        </Sheet>
      )}

      {current && sheet?.view === 'tx' && (
        <Sheet title={sheet.type === 'credit' ? `${current.name} ko udhaar` : `${current.name} se payment`} onClose={() => open('detail', current.id)}>
          <TxForm
            customers={data.customers}
            types={['credit', 'payment']}
            initial={{ type: sheet.type, customerId: current.id }}
            submitLabel="Save karein"
            onCancel={() => open('detail', current.id)}
            onSubmit={(v) => {
              const r = actions.addTransaction({ ...v, source: 'manual' });
              if (!r.ok) return r.error;
              notify('Entry save ho gayi');
              open('detail', current.id);
              return null;
            }}
          />
        </Sheet>
      )}

      {current && sheet?.view === 'edit' && (
        <Sheet title="Customer edit karein" onClose={() => open('detail', current.id)}>
          <CustomerForm
            initial={current}
            submitLabel="Save karein"
            onCancel={() => open('detail', current.id)}
            onSubmit={(name, phone) => {
              const r = actions.editCustomer(current.id, name, phone);
              if (!r.ok) return r.error;
              notify('Customer update ho gaya');
              open('detail', current.id);
              return null;
            }}
          />
        </Sheet>
      )}

      {current && stats && sheet?.view === 'delete' && (
        <Sheet title={`${current.name} ko delete karein?`} onClose={() => open('detail', current.id)}>
          <Alert tone="warn">
            {stats.history.length > 0 ? `Iske ${stats.history.length} lenden bhi hat jayenge aur balance ${formatINR(stats.balance)} ghat kar hisaab se nikal jayega.` : 'Is customer ka koi lenden nahi hai.'} Ye wapas nahi hoga.
          </Alert>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Btn tone="ghost" onClick={() => open('detail', current.id)}>
              Nahi, rehne do
            </Btn>
            <Btn
              tone="danger"
              onClick={() => {
                const n = actions.removeCustomer(current.id);
                notify(n > 0 ? `${current.name} aur ${n} lenden delete hue` : `${current.name} delete hua`);
                close();
              }}
            >
              <Trash2 className="h-4 w-4" /> Haan, delete
            </Btn>
          </div>
        </Sheet>
      )}
    </div>
  );
}
