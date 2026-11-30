import { useEffect, useRef, useState } from 'react';
import type { AppData, Customer, Result, Transaction, TxDraft } from './types';
import { addCustomer, applyDraft, editCustomer, editTransaction, removeCustomer, removeTransaction } from './lib/ledger';
import { loadData, resetData, saveData } from './lib/storage';

export type SaveResult = Result<{ data: AppData; tx: Transaction; newCustomer?: Customer }>;
export type Notify = (msg: string, tone?: 'ok' | 'err') => void;
type TxPatch = Parameters<typeof editTransaction>[2];

/**
 * The UI's single source of truth. It contains NO accounting rules: every change goes
 * through the ledger functions, and the result is saved to LocalStorage after each change.
 */
export function useBolBahi() {
  const [data, setData] = useState<AppData | null>(null); // null = still loading
  const [saveFailed, setSaveFailed] = useState(false);
  const latest = useRef<AppData | null>(null); // lets two quick actions build on each other

  useEffect(() => {
    const loaded = loadData();
    latest.current = loaded;
    setData(loaded);
  }, []);

  useEffect(() => {
    if (data) setSaveFailed(!saveData(data));
  }, [data]);

  const cur = () => latest.current as AppData;
  const commit = (next: AppData) => {
    latest.current = next;
    setData(next);
  };
  const run = <T extends { data: AppData }>(r: Result<T>): Result<T> => {
    if (r.ok) commit(r.data);
    return r;
  };

  const actions = {
    addTransaction: (draft: TxDraft): SaveResult => run(applyDraft(cur(), draft)),
    editTransaction: (id: string, patch: TxPatch) => run(editTransaction(cur(), id, patch)),
    removeTransaction: (id: string) => commit(removeTransaction(cur(), id)),
    addCustomer: (name: string, phone: string) => run(addCustomer(cur(), name, phone)),
    editCustomer: (id: string, name: string, phone: string) => run(editCustomer(cur(), id, name, phone)),
    removeCustomer: (id: string): number => {
      const r = removeCustomer(cur(), id);
      commit(r.data);
      return r.removedTransactions;
    },
    reset: () => commit(resetData()),
  };
  return { data, saveFailed, actions };
}
export type Actions = ReturnType<typeof useBolBahi>['actions'];

/** A small setting (voice language, spoken replies) remembered between visits. */
export function usePref<T extends string | boolean>(key: string, initial: T): [T, (v: T) => void] {
  const k = `bolbahi.pref.${key}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(k);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });
  const set = (v: T) => {
    setValue(v);
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* storage unavailable: the setting just lasts for this visit */
    }
  };
  return [value, set];
}
