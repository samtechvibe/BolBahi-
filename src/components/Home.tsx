import { useMemo } from 'react';
import { HandCoins, Mic, Receipt, TrendingDown, TrendingUp } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AppData } from '../types';
import { dashboardSummary, formatINR, recentTransactions } from '../lib/ledger';
import { Card, Empty, HERO_BG, TxRow, cx } from './ui';
import type { Tab } from './ui';

function Stat({ label, value, Icon, tone, onClick }: { label: string; value: string; Icon: LucideIcon; tone: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="rounded-3xl border border-slate-100 bg-white p-4 text-left shadow-sm transition active:scale-[.98]">
      <span className={cx('grid h-10 w-10 place-items-center rounded-xl', tone)}>
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-3 text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-0.5 text-2xl font-extrabold tabular-nums tracking-tight text-slate-900">{value}</p>
    </button>
  );
}

export default function Home({ data, goto, onMic }: { data: AppData; goto: (t: Tab) => void; onMic: () => void }) {
  const s = useMemo(() => dashboardSummary(data), [data]);
  const recent = useMemo(() => recentTransactions(data, 6), [data]);
  const names = new Map(data.customers.map((c) => [c.id, c.name]));
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-[32px] p-5 text-white shadow-xl shadow-emerald-900/20" style={HERO_BG}>
        <p className="text-sm font-medium text-emerald-100">Namaste · {today}</p>
        <h1 className="mt-1 text-[26px] font-extrabold leading-tight tracking-tight">
          Ab Hisaab Likho Nahi,
          <br />
          Bolkar Karo.
        </h1>
        <div className="mt-5 flex items-center gap-4">
          <span className="relative grid h-28 w-28 shrink-0 place-items-center">
            <span aria-hidden className="absolute inset-0 m-auto h-24 w-24 animate-ripple rounded-full bg-white/30" />
            <button
              onClick={onMic}
              aria-label="Voice assistant kholein aur bolna shuru karein"
              className="relative grid h-24 w-24 place-items-center rounded-full bg-white text-emerald-700 shadow-lg transition active:scale-95"
            >
              <Mic className="h-11 w-11" />
            </button>
          </span>
          <div>
            <p className="text-lg font-bold">Mic dabayein</p>
            <p className="text-sm leading-snug text-emerald-100">aur boliye: “Ramesh ko 250 rupaye udhaar diye”</p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Aaj ki sale" value={formatINR(s.sales)} Icon={TrendingUp} tone="bg-emerald-50 text-emerald-700" onClick={() => goto('transactions')} />
        <Stat label="Aaj ka kharcha" value={formatINR(s.expenses)} Icon={TrendingDown} tone="bg-rose-50 text-rose-700" onClick={() => goto('transactions')} />
        <Stat label="Total udhaar baaki" value={formatINR(s.outstanding)} Icon={HandCoins} tone="bg-amber-50 text-amber-700" onClick={() => goto('customers')} />
        <Stat label="Aaj ke lenden" value={String(s.count)} Icon={Receipt} tone="bg-slate-100 text-slate-700" onClick={() => goto('transactions')} />
      </div>

      <Card className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">Aaj ka net cash</p>
          <p className="text-xs text-slate-400">sale + mile hue payment − kharcha</p>
        </div>
        <p className={cx('text-xl font-extrabold tabular-nums', s.netCash < 0 ? 'text-rose-600' : 'text-emerald-700')}>{formatINR(s.netCash)}</p>
      </Card>

      <Card>
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Recent activity</h2>
          {recent.length > 0 && (
            <button onClick={() => goto('transactions')} className="min-h-11 px-1 text-sm font-semibold text-emerald-700">
              Sab dekhein
            </button>
          )}
        </div>
        {recent.length === 0 ? (
          <Empty Icon={Mic} title="Abhi koi lenden nahi" text="Mic dabakar boliye ya Entries mein se nayi entry jodiye." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {recent.map((t) => (
              <TxRow key={t.id} tx={t} who={t.customerId ? names.get(t.customerId) : undefined} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
