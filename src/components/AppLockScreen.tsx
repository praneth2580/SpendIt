import { useEffect, useRef, useState } from 'react';
import {
  checkPin,
  turnOffLock,
  unlock,
  unlockWithBiometric,
  useLockConfig,
  useLocked,
} from '../lib/appLock';
import { unlinkSyncFile } from '../lib/cloudSync';
import { clearAppData } from '../store/appSlice';
import { useAppDispatch } from '../store/hooks';
import Logo from './Logo';
import PinPad from './PinPad';
import Button from './ui/Button';

/** Wrong PINs allowed before waiting */
const TRIES = 5;
const WAIT_MS = 30_000;

/** Covers the app until the PIN or a fingerprint is given. The app stays loaded underneath. */
export default function AppLockScreen() {
  const locked = useLocked();
  const config = useLockConfig();
  if (!locked || !config) return null;
  return <LockScreen length={config.length} biometric={Boolean(config.biometric)} />;
}

function LockScreen({ length, biometric }: { length: number; biometric: boolean }) {
  const dispatch = useAppDispatch();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [waitUntil, setWaitUntil] = useState(0);
  const [forgot, setForgot] = useState(false);
  const [clearing, setClearing] = useState(false);
  const wrong = useRef(0);
  const asked = useRef(false);

  useEffect(() => {
    // Asks for the fingerprint once, as the lock screen appears.
    if (biometric && !asked.current) {
      asked.current = true;
      void unlockWithBiometric();
    }
  }, [biometric]);

  useEffect(() => {
    if (!waitUntil) return;
    const timer = window.setTimeout(() => {
      setWaitUntil(0);
      setError(null);
    }, waitUntil - Date.now());
    return () => window.clearTimeout(timer);
  }, [waitUntil]);

  const enter = async (next: string) => {
    setPin(next);
    setError(null);
    if (next.length < length) return;
    setChecking(true);
    const ok = await checkPin(next);
    setChecking(false);
    if (ok) {
      unlock();
      return;
    }
    setPin('');
    wrong.current += 1;
    if (wrong.current >= TRIES) {
      wrong.current = 0;
      setWaitUntil(Date.now() + WAIT_MS);
      setError('Too many tries. Wait 30 seconds.');
    } else {
      setError('Wrong PIN');
    }
  };

  const startOver = async () => {
    setClearing(true);
    try {
      await unlinkSyncFile();
      await dispatch(clearAppData()).unwrap();
      turnOffLock();
    } finally {
      setClearing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="SpendIt is locked"
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center gap-8 overflow-y-auto bg-app px-6 py-[max(1.5rem,var(--safe-top))]"
    >
      <div className="flex flex-col items-center gap-3">
        <Logo size="md" />
        <h1 className="text-h2 font-semibold text-fg">Enter your PIN</h1>
      </div>
      <PinPad
        value={pin}
        onChange={(next) => void enter(next)}
        length={length}
        error={error}
        disabled={checking || waitUntil > 0}
        extraKey={
          biometric
            ? { icon: 'fingerprint', label: 'Use fingerprint', onPress: () => void unlockWithBiometric() }
            : undefined
        }
      />
      {forgot ? (
        // Here, not in a dialog: dialogs open below this screen.
        <div className="w-full max-w-xs rounded-2xl bg-surface p-4">
          <p className="text-[16px] font-semibold text-fg">Start over?</p>
          <p className="mt-1 text-[14px] text-muted">
            Without the PIN, the only way in is to delete everything on this device and turn the
            lock off. Then join your sync file again, or restore a backup from Documents/SpendIt,
            to get your data back.
          </p>
          <div className="mt-4 flex gap-2">
            <Button variant="secondary" fullWidth disabled={clearing} onClick={() => setForgot(false)}>
              Try again
            </Button>
            <Button variant="danger" fullWidth disabled={clearing} onClick={() => void startOver()}>
              {clearing ? 'Deleting…' : 'Delete all'}
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setForgot(true)}
          className="py-2 text-[15px] font-semibold text-brand"
        >
          Forgot PIN?
        </button>
      )}
    </div>
  );
}
