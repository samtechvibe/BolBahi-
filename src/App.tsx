import { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Check, Home as HomeIcon, Mic, Receipt, RotateCcw, Settings, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useBolBahi } from './store';
import { Alert, Btn, Sheet, Skeleton, cx } from './components/ui';
import type { Tab } from './components/ui';
import Home from './components/Home';
import Voice from './components/Voice';
import Customers from './components/Customers';
import Transactions from './components/Transactions';
import Reports from './components/Reports';

const TABS: { id: Tab; label: string; Icon: LucideIcon }[] = [
  { id: 'home', label: 'Home', Icon: HomeIcon },
  { id: 'customers', label: 'Customers', Icon: Users },
  { id: 'voice', label: 'Bolo', Icon: Mic },
  { id: 'transactions', label: 'Entries', Icon: Receipt },
  { id: 'reports', label: 'Reports', Icon: BarChart3 },
];

export default function App() {
  const { data, saveFailed, actions } = useBolBahi();
  const [tab, setTab] = useState<Tab>('home');
  const tabNow = useRef(tab);
  tabNow.current = tab;
  // Android's Back button walks back through the tabs instead of leaving the app
  const go = useCallback((next: Tab) => {
    if (tabNow.current === next) return;
    window.history.pushState({ tab: next }, '');
    setTab(next);
  }, []);
  useEffect(() => {
    const onPop = (e: PopStateEvent) => setTab((e.state?.tab as Tab | undefined) ?? 'home');
    window.history.replaceState({ tab: tabNow.current }, ''); // after a refresh the history entry must match the screen
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const [autoListen, setAutoListen] = useState(false);
  const [panel, setPanel] = useState<null | 'settings' | 'reset'>(null);
  const [toast, setToast] = useState<{ id: number; msg: string; tone: 'ok' | 'err' } | null>(null);

  const notify = useCallback((msg: string, tone: 'ok' | 'err' = 'ok') => setToast({ id: Date.now(), msg, tone }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    window.scrollTo({ top: 0 }); // block body on purpose: modern Chrome returns a Promise, which React would treat as a cleanup function
  }, [tab]);

  const startVoice = () => {
    setAutoListen(true); // Voice screen opens the mic as soon as it appears
    go('voice');
  };

  return (
    <div className="min-h-dvh bg-slate-100">
      <div className="mx-auto flex min-h-dvh max-w-2xl flex-col bg-slate-50 shadow-sm">
        <header className="sticky top-0 z-20 border-b border-slate-100 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur">
          <div className="flex h-14 items-center justify-between px-4">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-800 text-lg font-extrabold text-white shadow-sm">₹</span>
              <div className="leading-tight">
                <p className="text-base font-extrabold tracking-tight text-slate-900">BolBahi</p>
                <p className="text-[11px] text-slate-500">Ab Hisaab Likho Nahi, Bolkar Karo.</p>
              </div>
            </div>
            <button aria-label="Settings aur data" onClick={() => setPanel('settings')} className="grid h-11 w-11 place-items-center rounded-full text-slate-600 hover:bg-slate-100">
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 pb-32 pt-4">
          {saveFailed && (
            <div className="mb-4">
              <Alert tone="warn">Browser data save nahi kar pa raha (private mode ya storage full ho sakta hai). Entries sirf is visit tak rahengi.</Alert>
            </div>
          )}
          {!data ? (
            <div role="status" aria-live="polite" className="space-y-3">
              <p className="sr-only">Hisaab khul raha hai…</p>
              <Skeleton className="h-52" />
              <div className="grid grid-cols-2 gap-3">
                <Skeleton className="h-32" />
                <Skeleton className="h-32" />
                <Skeleton className="h-32" />
                <Skeleton className="h-32" />
              </div>
            </div>
          ) : (
            <>
              {tab === 'home' && <Home data={data} goto={go} onMic={startVoice} />}
              {tab === 'voice' && <Voice data={data} onSave={actions.addTransaction} notify={notify} autoListen={autoListen} onAutoListenDone={() => setAutoListen(false)} />}
              {tab === 'customers' && <Customers data={data} actions={actions} notify={notify} />}
              {tab === 'transactions' && <Transactions data={data} actions={actions} notify={notify} />}
              {tab === 'reports' && <Reports data={data} />}
            </>
          )}
        </main>

        <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-2xl border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
          <ul className="grid grid-cols-5 items-end">
            {TABS.map(({ id, label, Icon }) => {
              const on = tab === id;
              return (
                <li key={id}>
                  <button
                    onClick={() => go(id)}
                    aria-current={on ? 'page' : undefined}
                    className="flex min-h-16 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition active:scale-95"
                  >
                    {id === 'voice' ? (
                      <span className={cx('-mt-7 grid h-14 w-14 place-items-center rounded-full bg-gradient-to-b from-emerald-400 to-emerald-700 text-white shadow-lg shadow-emerald-700/40 ring-4 ring-white', on && 'ring-emerald-100')}>
                        <Icon className="h-6 w-6" />
                      </span>
                    ) : (
                      <Icon className={cx('h-6 w-6', on ? 'text-emerald-600' : 'text-slate-400')} />
                    )}
                    <span className={on ? 'text-emerald-700' : 'text-slate-500'}>{label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {toast && (
          <div role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center px-4">
            <div key={toast.id} className={cx('animate-rise flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold text-white shadow-lg', toast.tone === 'ok' ? 'bg-slate-900' : 'bg-rose-600')}>
              <Check className="h-4 w-4 text-emerald-300" /> {toast.msg}
            </div>
          </div>
        )}

        {panel === 'settings' && (
          <Sheet title="Settings aur data" onClose={() => setPanel(null)}>
            <Alert tone="info">
              Prototype note: aapka data sirf is browser ke LocalStorage mein save hota hai. Ye demo ke liye hai. Cloud backup, login ya encryption nahi hai, isliye asli dukaan ka sensitive hisaab yahan na rakhein.
            </Alert>
            <Btn tone="ghost" className="mt-4 w-full" onClick={() => setPanel('reset')}>
              <RotateCcw className="h-4 w-4" /> Sample data reset karein
            </Btn>
            <p className="mt-4 text-center text-xs text-slate-400">BolBahi · Ab Hisaab Likho Nahi, Bolkar Karo.</p>
          </Sheet>
        )}
        {panel === 'reset' && (
          <Sheet title="Sample data wapas laayein?" onClose={() => setPanel(null)}>
            <Alert tone="warn">Aapki saari entries aur customers hat jayenge. Ramesh, Amit aur Suresh ka sample data wapas aa jayega. Ye wapas nahi hoga.</Alert>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Btn tone="ghost" onClick={() => setPanel(null)}>
                Nahi, rehne do
              </Btn>
              <Btn
                tone="danger"
                onClick={() => {
                  actions.reset();
                  setPanel(null);
                  go('home');
                  notify('Sample data wapas aa gaya');
                }}
              >
                Haan, reset karein
              </Btn>
            </div>
          </Sheet>
        )}
      </div>
    </div>
  );
}
