import { Component, useEffect, useRef } from 'react';
import type { ButtonHTMLAttributes, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, HandCoins, Mic, Pencil, Trash2, TrendingDown, TrendingUp, Wallet, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Transaction, TxType } from '../types';
import { TX_LABEL, formatINR } from '../lib/ledger';
import { resetData } from '../lib/storage';

export type Tab = 'home' | 'customers' | 'voice' | 'transactions' | 'reports';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/** Emerald hero with faint ruled lines, a nod to the paper bahi-khata. */
export const HERO_BG = {
  backgroundImage:
    'repeating-linear-gradient(0deg, rgba(255,255,255,.07) 0 1px, transparent 1px 26px), linear-gradient(140deg, #059669 0%, #047857 45%, #064e3b 100%)',
};

export const FIELD =
  'min-h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';

/** Colour + icon per transaction type. Sale green, expense red, udhaar amber, payment blue. */
export const TYPE_META: Record<TxType, { Icon: LucideIcon; text: string; tile: string }> = {
  sale: { Icon: TrendingUp, text: 'text-emerald-700', tile: 'bg-emerald-50 text-emerald-700' },
  expense: { Icon: TrendingDown, text: 'text-rose-700', tile: 'bg-rose-50 text-rose-700' },
  credit: { Icon: HandCoins, text: 'text-amber-700', tile: 'bg-amber-50 text-amber-700' },
  payment: { Icon: Wallet, text: 'text-sky-700', tile: 'bg-sky-50 text-sky-700' },
};

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

export const Card = ({ className, children }: { className?: string; children: ReactNode }) => (
  <section
    className={cx(
      'rounded-3xl border border-slate-100 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,.04),0_8px_24px_-12px_rgba(15,23,42,.12)]',
      className,
    )}
  >
    {children}
  </section>
);

const TONES = {
  primary: 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700 disabled:bg-slate-300',
  soft: 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 disabled:opacity-50',
  ghost: 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-50',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50',
};

export function Btn({ tone = 'primary', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof TONES }) {
  return (
    <button
      type="button"
      {...p}
      className={cx(
        'inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold transition active:scale-[.98] disabled:cursor-not-allowed',
        TONES[tone],
        className,
      )}
    />
  );
}

export const IconBtn = ({ label, danger, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; danger?: boolean }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    {...p}
    className={cx(
      'grid h-11 w-11 shrink-0 place-items-center rounded-full transition active:scale-95',
      danger ? 'text-rose-600 hover:bg-rose-50' : 'text-slate-500 hover:bg-slate-100',
    )}
  />
);

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block">
    <span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</span>
    {children}
  </label>
);

/** Bottom sheet on phones, centred dialog on larger screens. Closes on Esc and on backdrop tap. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    box.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = before;
    };
  }, []);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] md:items-center"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="animate-rise max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl outline-none md:rounded-[28px]"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button aria-label="Band karein" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full bg-slate-100 text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const Empty = ({ Icon, title, text, children }: { Icon: LucideIcon; title: string; text: string; children?: ReactNode }) => (
  <div className="flex flex-col items-center rounded-3xl border border-dashed border-emerald-200 bg-emerald-50/40 px-6 py-10 text-center">
    <span className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-white text-emerald-600 shadow-sm">
      <Icon className="h-7 w-7" />
    </span>
    <p className="font-semibold text-slate-800">{title}</p>
    <p className="mt-1 max-w-xs text-sm text-slate-500">{text}</p>
    {children && <div className="mt-4">{children}</div>}
  </div>
);

export const Alert = ({ tone = 'error', children }: { tone?: 'error' | 'warn' | 'info'; children: ReactNode }) => (
  <div
    role={tone === 'error' ? 'alert' : 'status'}
    className={cx(
      'flex gap-2 rounded-2xl p-3 text-sm',
      tone === 'error' && 'bg-rose-50 text-rose-800',
      tone === 'warn' && 'bg-amber-50 text-amber-900',
      tone === 'info' && 'bg-emerald-50 text-emerald-900',
    )}
  >
    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
    <div className="min-w-0">{children}</div>
  </div>
);

export const Skeleton = ({ className }: { className?: string }) => (
  <div className={cx('animate-pulse rounded-3xl bg-slate-200/70', className)} />
);

export const ScreenTitle = ({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) => (
  <div className="mb-4 flex items-start justify-between gap-3">
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{title}</h1>
      {sub && <p className="mt-0.5 text-sm text-slate-500">{sub}</p>}
    </div>
    {action}
  </div>
);

export function TxRow({ tx, who, onEdit, onDelete }: { tx: Transaction; who?: string; onEdit?: () => void; onDelete?: () => void }) {
  const m = TYPE_META[tx.type];
  const sign = tx.type === 'sale' || tx.type === 'payment' ? '+' : tx.type === 'expense' ? '-' : '';
  return (
    <li className="flex items-center gap-3 py-3">
      <span className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-2xl', m.tile)}>
        <m.Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-800">{who ? `${TX_LABEL[tx.type]} · ${who}` : TX_LABEL[tx.type]}</p>
        <p className="truncate text-xs text-slate-500">{tx.description}</p>
        <p className="flex items-center gap-1 text-[11px] text-slate-400">
          {tx.id} · {fmtDate(tx.date)}
          {tx.source === 'voice' && <Mic className="h-3 w-3" aria-label="Voice se bani" />}
        </p>
      </div>
      <p className={cx('text-right text-base font-bold tabular-nums', m.text)}>
        {sign}
        {formatINR(tx.amount)}
      </p>
      {onEdit && (
        <div className="-mr-2 flex shrink-0">
          <IconBtn label={`${tx.id} edit karein`} onClick={onEdit}>
            <Pencil className="h-5 w-5" />
          </IconBtn>
          {onDelete && (
            <IconBtn label={`${tx.id} delete karein`} danger onClick={onDelete}>
              <Trash2 className="h-5 w-5" />
            </IconBtn>
          )}
        </div>
      )}
    </li>
  );
}

/** Last line of defence: shows a friendly screen instead of a blank page if something crashes. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('BolBahi crashed:', error, info.componentStack);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <span className="grid h-16 w-16 place-items-center rounded-3xl bg-rose-50 text-rose-600">
          <AlertTriangle className="h-8 w-8" />
        </span>
        <h1 className="text-xl font-bold text-slate-900">Kuch galat ho gaya</h1>
        <p className="text-sm text-slate-500">{this.state.error.message}</p>
        <Btn className="w-full" onClick={() => location.reload()}>
          Dobara load karein
        </Btn>
        <Btn
          tone="ghost"
          className="w-full"
          onClick={() => {
            resetData();
            location.reload();
          }}
        >
          Sample data reset karke shuru karein
        </Btn>
      </div>
    );
  }
}
