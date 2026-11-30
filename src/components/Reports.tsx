import { useMemo } from 'react';
import { BarChart3 } from 'lucide-react';
import type { AppData } from '../types';
import { TX_LABEL, customerStats, dashboardSummary, formatINR, lastNDays, summaryByType, sumAmounts } from '../lib/ledger';
import { Card, Empty, ScreenTitle, TYPE_META, cx } from './ui';

export default function Reports({ data }: { data: AppData }) {
  const today = useMemo(() => dashboardSummary(data), [data]);
  const days = useMemo(() => lastNDays(data, 7), [data]);
  const byType = useMemo(() => summaryByType(data), [data]);
  const owing = useMemo(
    () =>
      data.customers
        .map((c) => ({ c, bal: customerStats(data, c.id).balance }))
        .filter((x) => x.bal > 0)
        .sort((a, b) => b.bal - a.bal),
    [data],
  );
  const weekSales = sumAmounts(days.map((d) => ({ amount: d.sales })));
  const weekExpenses = sumAmounts(days.map((d) => ({ amount: d.expenses })));
  const peak = Math.max(1, ...days.flatMap((d) => [d.sales, d.expenses]));
  const bar = (v: number) => (v > 0 ? `${Math.max(3, (v / peak) * 100)}%` : '0%');

  if (data.transactions.length === 0)
    return (
      <>
        <ScreenTitle title="Reports" sub="Daily aur weekly hisaab" />
        <Empty Icon={BarChart3} title="Report ke liye data nahi" text="Kuch entries karte hi yahan sale, kharcha aur udhaar ke reports dikhenge." />
      </>
    );

  return (
    <div className="space-y-4">
      <ScreenTitle title="Reports" sub="Daily aur weekly hisaab" />

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <p className="text-xs font-medium text-slate-500">Aaj ki sale</p>
          <p className="text-xl font-extrabold tabular-nums text-emerald-700">{formatINR(today.sales)}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500">Aaj ka kharcha</p>
          <p className="text-xl font-extrabold tabular-nums text-rose-700">{formatINR(today.expenses)}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500">Aaj diya udhaar</p>
          <p className="text-xl font-extrabold tabular-nums text-amber-700">{formatINR(today.udhaarGiven)}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500">Aaj mila payment</p>
          <p className="text-xl font-extrabold tabular-nums text-sky-700">{formatINR(today.paymentsReceived)}</p>
        </Card>
      </div>

      <Card>
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-bold text-slate-900">Pichhle 7 din</h2>
          <p className="text-xs text-slate-500">
            Sale <b className="text-emerald-700">{formatINR(weekSales)}</b> · Kharcha <b className="text-rose-700">{formatINR(weekExpenses)}</b>
          </p>
        </div>
        <div role="img" aria-label={`Pichhle 7 din ka sale aur kharcha chart. Hafte ki sale ${formatINR(weekSales)}, kharcha ${formatINR(weekExpenses)}.`} className="mt-4 flex h-40 items-end gap-2">
          {days.map((d) => (
            <div key={d.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <div className="flex h-full w-full items-end justify-center gap-1">
                <div className="w-3 rounded-t-md bg-emerald-500" style={{ height: bar(d.sales) }} />
                <div className="w-3 rounded-t-md bg-rose-400" style={{ height: bar(d.expenses) }} />
              </div>
              <span className="text-[11px] font-medium text-slate-500">{d.label}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500" />Sale</span>
          <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-rose-400" />Kharcha</span>
        </div>
        <table className="mt-3 w-full text-sm">
          <caption className="sr-only">Din ke hisaab se sale aur kharcha</caption>
          <thead>
            <tr className="text-left text-xs text-slate-400">
              <th className="py-1 font-medium">Din</th>
              <th className="py-1 text-right font-medium">Sale</th>
              <th className="py-1 text-right font-medium">Kharcha</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {[...days].reverse().map((d, i) => (
              <tr key={d.key}>
                <td className="py-2 text-slate-700">{i === 0 ? 'Aaj' : d.label}</td>
                <td className="py-2 text-right font-semibold text-emerald-700">{formatINR(d.sales)}</td>
                <td className="py-2 text-right font-semibold text-rose-700">{formatINR(d.expenses)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card>
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-bold text-slate-900">Outstanding udhaar</h2>
          <p className="text-lg font-extrabold tabular-nums text-amber-700">{formatINR(today.outstanding)}</p>
        </div>
        {owing.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800">Kisi ka udhaar baaki nahi hai.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {owing.map(({ c, bal }) => (
              <li key={c.id}>
                <div className="flex justify-between text-sm">
                  <span className="font-semibold text-slate-800">{c.name}</span>
                  <span className="font-bold tabular-nums text-amber-700">{formatINR(bal)}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-amber-100">
                  <div className="h-full rounded-full bg-amber-500" style={{ width: `${(bal / owing[0].bal) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="text-base font-bold text-slate-900">Transaction summary</h2>
        <ul className="mt-2 divide-y divide-slate-100">
          {byType.map(({ type, count, total }) => {
            const m = TYPE_META[type];
            return (
              <li key={type} className="flex items-center gap-3 py-3">
                <span className={cx('grid h-10 w-10 place-items-center rounded-xl', m.tile)}>
                  <m.Icon className="h-5 w-5" />
                </span>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-slate-800">{TX_LABEL[type]}</p>
                  <p className="text-xs text-slate-500">{count} lenden</p>
                </div>
                <p className={cx('font-bold tabular-nums', m.text)}>{formatINR(total)}</p>
              </li>
            );
          })}
        </ul>
        <p className="mt-1 text-xs text-slate-400">Kul {data.transactions.length} lenden · udhaar aur payment ko sale/kharcha mein nahi ginte.</p>
      </Card>
    </div>
  );
}
