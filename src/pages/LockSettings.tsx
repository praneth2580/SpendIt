import { useEffect, useState } from 'react';
import PageHeader from '../components/PageHeader';
import PinPad from '../components/PinPad';
import BottomSheet from '../components/BottomSheet';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import {
  canUseBiometric,
  checkPin,
  LOCK_AFTER_OPTIONS,
  setLockOptions,
  setPin,
  turnOffLock,
  useLockConfig,
} from '../lib/appLock';

const MAX_DIGITS = 6;
const MIN_DIGITS = 4;

type Step =
  | { kind: 'idle' }
  /** Changing or turning off: the current PIN first */
  | { kind: 'current'; then: 'change' | 'off' }
  | { kind: 'new' }
  | { kind: 'repeat'; first: string };

export default function LockSettings() {
  const config = useLockConfig();
  const [step, setStep] = useState<Step>({ kind: 'idle' });
  const [pin, setPinValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  useEffect(() => {
    void canUseBiometric().then(setBiometricAvailable);
  }, []);

  const go = (next: Step) => {
    setStep(next);
    setPinValue('');
    setError(null);
  };

  const length = step.kind === 'current' ? (config?.length ?? MAX_DIGITS) : MAX_DIGITS;

  const submit = async (value: string) => {
    if (step.kind === 'new') {
      if (value.length < MIN_DIGITS) return setError('Use at least 4 digits.');
      return go({ kind: 'repeat', first: value });
    }
    if (step.kind === 'repeat') {
      if (value !== step.first) {
        setPinValue('');
        return setError('The PINs don’t match. Try again.');
      }
      setBusy(true);
      try {
        await setPin(value);
      } finally {
        setBusy(false);
      }
      return go({ kind: 'idle' });
    }
    if (step.kind === 'current') {
      setBusy(true);
      const ok = await checkPin(value);
      setBusy(false);
      if (!ok) {
        setPinValue('');
        return setError('Wrong PIN');
      }
      if (step.then === 'off') {
        turnOffLock();
        return go({ kind: 'idle' });
      }
      return go({ kind: 'new' });
    }
  };

  const change = (value: string) => {
    setPinValue(value);
    setError(null);
    const done =
      step.kind === 'current'
        ? value.length === length
        : step.kind === 'repeat' && value.length === step.first.length;
    if (done) void submit(value);
  };

  const title =
    step.kind === 'current'
      ? 'Enter your PIN'
      : step.kind === 'new'
        ? config
          ? 'Choose a new PIN'
          : 'Choose a PIN'
        : 'Enter it again';

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="App lock" back={{ to: '/settings', label: 'Back to settings' }} />

      <Card className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="material-symbols-outlined text-[28px] text-brand">
            {config ? 'lock' : 'lock_open'}
          </span>
          <div className="min-w-0">
            <p className="text-fg text-[16px] font-semibold">PIN lock</p>
            <p className="text-muted text-[14px]">{config ? 'On' : 'Off'}</p>
          </div>
        </div>
        <p className="text-muted text-[14px]">
          Asks for a PIN when you open SpendIt, so someone else using your phone can’t see your
          money. Notifications and home screen widgets still show amounts.
        </p>
        {config ? (
          <div className="flex flex-col gap-2">
            <Button variant="secondary" onClick={() => go({ kind: 'current', then: 'change' })}>
              Change PIN
            </Button>
            <Button variant="secondary" onClick={() => go({ kind: 'current', then: 'off' })}>
              Turn off
            </Button>
          </div>
        ) : (
          <Button onClick={() => go({ kind: 'new' })}>
            <span aria-hidden="true" className="material-symbols-outlined text-[20px]">lock</span>
            Turn on
          </Button>
        )}
      </Card>

      {config ? (
        <Card className="flex flex-col gap-4">
          {biometricAvailable ? (
            <label className="flex items-center justify-between gap-4">
              <span>
                <span className="block text-fg text-[16px] font-medium">Unlock with fingerprint</span>
                <span className="block text-muted text-[14px]">Or face, if your phone has it</span>
              </span>
              <input
                type="checkbox"
                checked={Boolean(config.biometric)}
                onChange={(event) => setLockOptions({ biometric: event.target.checked })}
                className="h-5 w-5 shrink-0 accent-brand"
              />
            </label>
          ) : null}
          <label className="flex items-center justify-between gap-4">
            <span className="text-fg text-[16px] font-medium">Lock again</span>
            <select
              value={config.afterSeconds}
              onChange={(event) => setLockOptions({ afterSeconds: Number(event.target.value) })}
              className="input-field !w-48"
            >
              {LOCK_AFTER_OPTIONS.map((option) => (
                <option key={option.seconds} value={option.seconds}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </Card>
      ) : null}

      <p className="text-muted text-[14px] px-1 -mt-3">
        The PIN is kept only on this device. If you forget it, you can delete the data on this
        device and get it back from sync or a backup.
      </p>

      <BottomSheet open={step.kind !== 'idle'} title={title} onClose={() => go({ kind: 'idle' })}>
        <div className="flex flex-col items-center gap-4 px-4 pb-6">
          {step.kind === 'new' ? (
            <p className="text-muted text-[14px]">4 to 6 digits</p>
          ) : null}
          <PinPad
            value={pin}
            onChange={change}
            length={step.kind === 'repeat' ? step.first.length : length}
            error={error}
            disabled={busy}
            onSurface
          />
          {step.kind === 'new' ? (
            <Button fullWidth disabled={pin.length < MIN_DIGITS} onClick={() => void submit(pin)}>
              Continue
            </Button>
          ) : null}
        </div>
      </BottomSheet>
    </div>
  );
}
