import { useMemo, useState } from 'react';
import { Plus, Receipt, Trash2 } from 'lucide-react';
import type { AppData, Transaction, TxType } from '../types';
import { TX_LABEL, TX_TYPES, formatINR, newestFirst, summaryByType } from '../lib/ledger';
import type { Actions, Notify } from '../store';
import { Alert, Btn, Card, Empty, ScreenTitle, Sheet, TxRow, cx } from './ui';
import { TxForm } from './TxForm';

type Filter = 'all' | TxType;
type SheetState = null | { mode: 'add' } | { mode: 'edit' | 'delete'; tx: Transaction };
const PAGE = 30;

export default function Transactions({ data, actions, notify }: { data: AppData; actions: Actions; notify: Notify }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [limit, setLimit] = useState(PAGE);
  const [sheet, setSheet] = useState<SheetState>(null);
  const close = () => setSheet(null);
  const counts = useMemo(() => summaryByType(data), [data]);
  const rows = useMemo(() => data.transactions.filter((t) => filter === 'all' || t.type === filter).sort(newestFirst), [data, filter]);
  const names = new Map(data.customers.map((c) => [c.id, c.name]));
  const countOf = (f: Filter) => (f === 'all' ? data.transactions.length : counts.find((c) => c.type === f)?.count ?? 0);

  return (
    <div className="space-y-4">
      <ScreenTitle
        title="Transactions"
        sub={`${data.transactions.length} lenden`}
        action={
          <Btn className="min-h-11" onClick={() => setSheet({ mode: 'add' })}>
            <Plus className="h-4 w-4" /> Nayi entry
          </Btn>
        }
      />

      <div role="group" aria-label="Lenden filter" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {(['all', ...TX_TYPES] as Filter[]).map((f) => (
          <button
            key={f}
            aria-pressed={filter === f}
            onClick={() => {
              setFilter(f);
              setLimit(PAGE);
            }}
            className={cx('min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ring-1 transition', filter === f ? 'bg-emerald-600 text-white ring-emerald-600' : 'bg-white text-slate-600 ring-slate-200')}
          >
            {f === 'all' ? 'Sabhi' : TX_LABEL[f]} <span className="opacity-70">{countOf(f)}</span>
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <Empty Icon={Receipt} title={filter === 'all' ? 'Abhi koi lenden nahi' : `Koi ${TX_LABEL[filter as TxType]} entry nahi`} text="Nayi entry jodiye ya Voice se bol kar likhwaiye.">
          <Btn onClick={() => setSheet({ mode: 'add' })}>
            <Plus className="h-4 w-4" /> Nayi entry
          </Btn>
        </Empty>
      ) : (
        <Card className="!py-1">
          <ul className="divide-y divide-slate-100">
            {rows.slice(0, limit).map((t) => (
              <TxRow key={t.id} tx={t} who={t.customerId ? names.get(t.customerId) : undefined} onEdit={() => setSheet({ mode: 'edit', tx: t })} onDelete={() => setSheet({ mode: 'delete', tx: t })} />
            ))}
          </ul>
        </Card>
      )}
      {rows.length > limit && (
        <Btn tone="ghost" className="w-full" onClick={() => setLimit(limit + PAGE)}>
          Aur dikhayein ({rows.length - limit})
        </Btn>
      )}

      {sheet?.mode === 'add' && (
        <Sheet title="Nayi entry" onClose={close}>
          <TxForm
            customers={data.customers}
            submitLabel="Save karein"
            onCancel={close}
            onSubmit={(v) => {
              const r = actions.addTransaction({ ...v, source: 'manual' });
              if (!r.ok) return r.error;
              notify('Entry save ho gayi');
              close();
              return null;
            }}
          />
        </Sheet>
      )}

      {sheet?.mode === 'edit' && (
        <Sheet title={`${sheet.tx.id} edit karein`} onClose={close}>
          <TxForm
            customers={data.customers}
            showDate
            submitLabel="Update karein"
            initial={{ type: sheet.tx.type, amount: sheet.tx.amount, customerId: sheet.tx.customerId, description: sheet.tx.description, date: sheet.tx.date }}
            onCancel={close}
            onSubmit={(v) => {
              const r = actions.editTransaction(sheet.tx.id, { type: v.type, amount: v.amount, customerId: v.customerId, description: v.description, date: v.date });
              if (!r.ok) return r.error;
              notify('Entry update ho gayi, balances dobara gine gaye');
              close();
              return null;
            }}
          />
        </Sheet>
      )}

      {sheet?.mode === 'delete' && (
        <Sheet title="Ye entry delete karein?" onClose={close}>
          <Alert tone="warn">
            {sheet.tx.id} · {TX_LABEL[sheet.tx.type]} {formatINR(sheet.tx.amount)}
            {sheet.tx.customerId ? ` · ${names.get(sheet.tx.customerId) ?? ''}` : ''}. Delete karne par dashboard aur customer balance turant dobara gine jayenge.
          </Alert>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Btn tone="ghost" onClick={close}>
              Nahi, rehne do
            </Btn>
            <Btn
              tone="danger"
              onClick={() => {
                actions.removeTransaction(sheet.tx.id);
                notify('Entry delete ho gayi');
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
