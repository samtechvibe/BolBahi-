import { useEffect, useRef, useState } from 'react';
import { Check, Keyboard, Mic, MicOff, Pencil, Send, Volume2, VolumeX, X } from 'lucide-react';
import type { AppData, ParsedCommand, TxDraft } from '../types';
import { TX_LABEL, customerStats, formatINR } from '../lib/ledger';
import { EXAMPLE_COMMANDS, answerQuery, confirmationText, draftFromCommand, parseCommand } from '../lib/parser';
import { SAY, isSecure, speak, speechSupported, startListening, stopSpeaking } from '../lib/speech';
import type { SpeechLang } from '../lib/speech';
import { usePref } from '../store';
import type { Notify, SaveResult } from '../store';
import { Alert, Btn, Card, FIELD, ScreenTitle, Sheet, TYPE_META, cx } from './ui';
import { TxForm } from './TxForm';
import type { TxFormValues } from './TxForm';

interface Props {
  data: AppData;
  onSave: (draft: TxDraft) => SaveResult;
  notify: Notify;
  autoListen: boolean; // true when the person arrived by tapping the mic on Home
  onAutoListenDone: () => void;
}
type Heard = { text: string; via: 'mic' | 'typed' };

export default function Voice({ data, onSave, notify, autoListen, onAutoListenDone }: Props) {
  const [lang, setLang] = usePref<SpeechLang>('lang', 'hi-IN');
  const [speakOn, setSpeakOn] = usePref<boolean>('speak', true);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [heard, setHeard] = useState<Heard | null>(null);
  const [cmd, setCmd] = useState<ParsedCommand | null>(null); // proposed entry, NOT saved yet
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState('');
  const canListen = speechSupported() && isSecure();
  const [showManual, setShowManual] = useState(!canListen);

  const ctl = useRef<{ stop: () => void } | null>(null);
  const session = useRef(0); // ignores late events from an older listening session
  const live = useRef({ data, speakOn }); // newest values for callbacks created earlier
  live.current = { data, speakOn };

  const say = (text: string) => {
    if (live.current.speakOn) speak(text);
  };
  const clear = () => {
    setCmd(null);
    setAnswer(null);
    setError(null);
    setSaved(null);
    setHeard(null);
    setInterim('');
  };

  /** Turns what was said or typed into a proposal. Nothing is saved here. */
  function understand(text: string, via: Heard['via']) {
    const said = text.trim();
    if (!said) return setError('Pehle kuch boliye ya likhiye.');
    clear();
    setHeard({ text: said, via });
    const d = live.current.data;
    const parsed = parseCommand(said, d.customers);
    if (parsed.intent === 'query') {
      setAnswer(answerQuery(d, parsed));
      say(answerQuery(d, parsed, true));
    } else if (parsed.intent === 'transaction') {
      setCmd(parsed);
      say(parsed.issues[0] ?? confirmationText(parsed, true));
    } else {
      setError(SAY.notUnderstood);
      say(SAY.notUnderstood);
    }
  }

  function begin() {
    if (ctl.current) return;
    stopSpeaking(); // never let the mic hear BolBahi's own voice
    clear();
    const id = ++session.current;
    const alive = () => id === session.current;
    const c = startListening(lang, {
      onInterim: (t) => alive() && setInterim(t),
      onFinal: (t) => {
        if (!alive()) return;
        setInterim('');
        understand(t, 'mic');
      },
      onError: (msg, code, said) => {
        if (!alive()) return;
        setInterim('');
        setError(msg);
        if (said) setHeard({ text: said, via: 'mic' });
        if (code === 'unclear' || code === 'no-speech') say(SAY.unclear);
      },
      onEnd: () => {
        if (!alive()) return;
        ctl.current = null;
        setListening(false);
      },
    });
    if (c) {
      ctl.current = c;
      setListening(true);
    } else {
      ctl.current = null;
      setListening(false);
      setShowManual(true);
      setError((e) => e ?? 'Mic start nahi ho paya. Neeche type karke try kijiye.');
    }
  }
  const stop = () => ctl.current?.stop();

  useEffect(() => {
    if (autoListen) {
      onAutoListenDone();
      if (canListen) begin();
      else setShowManual(true);
    }
    return () => {
      session.current++;
      ctl.current?.stop();
      ctl.current = null;
      stopSpeaking();
    };
  }, []);

  /* ───────── confirm / cancel / edit ───────── */
  const via = heard?.via === 'mic' ? 'voice' : 'manual'; // typed text is never labelled as voice

  function done(r: Extract<SaveResult, { ok: true }>) {
    const who = r.data.customers.find((c) => c.id === r.tx.customerId)?.name;
    const owed = r.tx.customerId ? customerStats(r.data, r.tx.customerId).balance : null;
    const line = `${r.tx.id} · ${TX_LABEL[r.tx.type]} ${formatINR(r.tx.amount)}` + (who && owed !== null ? ` · ${who} ka baaki ${formatINR(owed)}` : '');
    clear();
    setEditing(false);
    setSaved(line);
    notify('Entry save ho gayi');
    say(SAY.saved);
  }

  function confirm() {
    const draft = cmd && draftFromCommand(cmd, via);
    if (!draft) return; // an incomplete command can never be saved
    const r = onSave(draft);
    if (r.ok) done(r);
    else {
      setError(r.error);
      say(r.error);
    }
  }

  function cancel() {
    clear();
    notify('Entry cancel kar di');
    say(SAY.cancelled);
  }

  function submitEdit(v: TxFormValues): string | null {
    const r = onSave({ ...v, description: v.description || cmd?.transcript, source: via });
    if (!r.ok) return r.error;
    done(r);
    return null;
  }

  const reason = !speechSupported()
    ? 'Is browser mein voice recognition nahi hai. Android par Chrome ya Edge use kijiye.'
    : 'Mic ke liye HTTPS (ya localhost) chahiye. https:// wala link kholiye.';
  const meta = cmd?.type ? TYPE_META[cmd.type] : null;

  return (
    <div className="space-y-4">
      <ScreenTitle title="Voice Assistant" sub="Hindi, Hinglish ya English mein boliye" />

      <div className="flex items-center justify-between gap-3">
        <div role="radiogroup" aria-label="Bolne ki bhasha" className="inline-flex rounded-full bg-slate-100 p-1">
          {([['hi-IN', 'हिन्दी'], ['en-IN', 'English']] as const).map(([v, label]) => (
            <button
              key={v}
              role="radio"
              aria-checked={lang === v}
              disabled={listening}
              onClick={() => setLang(v)}
              className={cx('min-h-11 rounded-full px-4 text-sm font-semibold transition', lang === v ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500')}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          aria-pressed={speakOn}
          onClick={() => {
            setSpeakOn(!speakOn);
            stopSpeaking();
          }}
          className={cx('flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold ring-1', speakOn ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-white text-slate-500 ring-slate-200')}
        >
          {speakOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          Awaaz {speakOn ? 'on' : 'off'}
        </button>
      </div>

      <Card className="flex flex-col items-center py-6">
        <div className="relative flex h-52 w-52 items-center justify-center">
          {listening &&
            [0, 0.55, 1.1].map((delay) => (
              <span key={delay} aria-hidden className="absolute inset-0 m-auto h-36 w-36 animate-ripple rounded-full bg-emerald-400/40" style={{ animationDelay: `${delay}s` }} />
            ))}
          <button
            onClick={listening ? stop : begin}
            disabled={!canListen}
            aria-pressed={listening}
            aria-label={listening ? 'Sunna band karein' : 'Bolna shuru karein'}
            className="relative z-10 grid h-36 w-36 place-items-center rounded-full bg-gradient-to-b from-emerald-400 to-emerald-700 text-white shadow-[0_18px_40px_-8px_rgba(5,150,105,.7)] ring-4 ring-white transition active:scale-95 disabled:from-slate-300 disabled:to-slate-400 disabled:shadow-none"
          >
            {canListen ? <Mic className="h-14 w-14" /> : <MicOff className="h-14 w-14" />}
          </button>
        </div>
        <p className="text-center text-base font-semibold text-slate-800">{listening ? SAY.listening : canListen ? 'Mic dabayein aur boliye' : 'Mic abhi available nahi'}</p>
        <p className="mt-1 max-w-xs text-center text-xs text-slate-500">
          {listening ? 'Rokne ke liye mic dobara dabayein.' : canListen ? 'Jaise: “Ramesh ko 250 rupaye udhaar diye”' : reason}
        </p>
        <p className="mt-3 text-center text-[11px] text-slate-400">Accuracy browser, accent aur shor par depend karti hai.</p>
      </Card>

      <div aria-live="polite" className="space-y-4">
        {(interim || heard) && (
          <Card>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Suna gaya</p>
              {heard && (
                <span className={cx('rounded-full px-2.5 py-1 text-[11px] font-semibold', heard.via === 'mic' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600')}>
                  {heard.via === 'mic' ? 'Mic se suna' : 'Type kiya hua (simulated, mic nahi)'}
                </span>
              )}
            </div>
            <p className={cx('mt-1 text-lg font-medium', interim && !heard ? 'text-slate-400' : 'text-slate-900')}>“{heard?.text ?? interim}”</p>
          </Card>
        )}

        {cmd && (
          <Card className="animate-rise border-emerald-200 ring-1 ring-emerald-100">
            <div className="flex items-center gap-3">
              {meta && (
                <span className={cx('grid h-12 w-12 place-items-center rounded-2xl', meta.tile)}>
                  <meta.Icon className="h-6 w-6" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Confirm karein</p>
                <p className="text-2xl font-extrabold tabular-nums text-slate-900">{cmd.amount !== undefined ? formatINR(cmd.amount) : '₹ ?'}</p>
              </div>
              {cmd.type && <span className={cx('rounded-full px-3 py-1 text-xs font-bold', meta?.tile)}>{TX_LABEL[cmd.type]}</span>}
            </div>
            <p className="mt-3 text-base font-medium text-slate-800">{cmd.issues.length > 0 ? 'Entry adhoori hai. Edit details se poora karein.' : confirmationText(cmd)}</p>
            <div className="mt-3 space-y-2">
              {cmd.issues.map((m) => (
                <Alert key={m}>{m}</Alert>
              ))}
              {cmd.notes.map((m) => (
                <Alert key={m} tone="warn">
                  {m}
                </Alert>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Btn className="col-span-2" onClick={confirm} disabled={cmd.issues.length > 0}>
                <Check className="h-5 w-5" /> Haan, confirm
              </Btn>
              <Btn tone="ghost" onClick={cancel}>
                <X className="h-4 w-4" /> Nahi, cancel
              </Btn>
              <Btn tone="soft" onClick={() => setEditing(true)}>
                <Pencil className="h-4 w-4" /> Edit details
              </Btn>
            </div>
            <p className="mt-3 text-center text-[11px] text-slate-400">“Haan, confirm” dabane se pehle kuch save nahi hota.</p>
          </Card>
        )}

        {answer && (
          <Card className="animate-rise border-sky-100">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Jawab</p>
            <p className="mt-1 text-lg font-semibold text-slate-900">{answer}</p>
            <p className="mt-2 text-xs text-slate-400">Ye sirf jaankari hai, koi entry save nahi hui.</p>
          </Card>
        )}

        {error && (
          <div className="space-y-2">
            <Alert>{error}</Alert>
            <div className="grid grid-cols-2 gap-2">
              {canListen && (
                <Btn tone="soft" onClick={begin}>
                  <Mic className="h-4 w-4" /> Dobara boliye
                </Btn>
              )}
              <Btn tone="ghost" className={canListen ? '' : 'col-span-2'} onClick={() => setEditing(true)}>
                <Pencil className="h-4 w-4" /> Khud likhein
              </Btn>
            </div>
          </div>
        )}

        {saved && (
          <div role="status" className="animate-rise flex items-start gap-3 rounded-3xl bg-emerald-600 p-4 text-white shadow-lg shadow-emerald-900/20">
            <Check className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-bold">Entry save ho gayi</p>
              <p className="text-sm text-emerald-50">{saved}</p>
              <p className="mt-1 text-xs text-emerald-100">Dashboard aur balances update ho gaye.</p>
            </div>
          </div>
        )}
      </div>

      <Card>
        <button onClick={() => setShowManual(!showManual)} aria-expanded={showManual} className="flex w-full items-center gap-3 text-left">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
            <Keyboard className="h-5 w-5" />
          </span>
          <span className="flex-1">
            <span className="block text-sm font-semibold text-slate-900">{canListen ? 'Type karke try karein' : 'Simulated voice mode'}</span>
            <span className="block text-xs text-slate-500">{canListen ? 'Mic na chale to yahan se bhi entry ho sakti hai' : 'Typed text, microphone ki awaaz nahi'}</span>
          </span>
        </button>
        {showManual && (
          <div className="mt-3 space-y-3">
            {!canListen && (
              <Alert tone="warn">
                {reason} Neeche example dabayein ya khud type karein. Ye simulated mode hai: BolBahi aapki awaaz nahi sun raha.
              </Alert>
            )}
            <div className="flex flex-wrap gap-2">
              {EXAMPLE_COMMANDS.map((ex) => (
                <button key={ex} onClick={() => understand(ex, 'typed')} className="rounded-full bg-emerald-50 px-3 py-2 text-left text-xs font-medium text-emerald-800 ring-1 ring-emerald-100 transition active:scale-95">
                  {ex}
                </button>
              ))}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                understand(typed, 'typed');
                setTyped('');
              }}
            >
              <input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Command type karein" placeholder="Jaise: Amit ko 100 rupaye udhaar diye" className={cx(FIELD, 'min-w-0 flex-1 text-sm')} />
              <Btn type="submit" aria-label="Samjhao">
                <Send className="h-4 w-4" />
              </Btn>
            </form>
          </div>
        )}
      </Card>

      {editing && (
        <Sheet title={cmd ? 'Details edit karein' : 'Entry likhein'} onClose={() => setEditing(false)}>
          <TxForm
            customers={data.customers}
            submitLabel="Save karein"
            initial={cmd ? { type: cmd.type, amount: cmd.amount, customerId: cmd.customerId, customerName: cmd.isNewCustomer ? cmd.customerName : undefined, description: cmd.transcript } : {}}
            onSubmit={submitEdit}
            onCancel={() => setEditing(false)}
          />
        </Sheet>
      )}
    </div>
  );
}
