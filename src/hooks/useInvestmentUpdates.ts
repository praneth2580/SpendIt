import { useEffect } from 'react';
import { recordInstalments } from '../lib/investments';
import { canFetchNav, getSchemes, withLatestNav } from '../lib/nav';
import { saveInvestments } from '../store/appSlice';
import { store } from '../store';
import { useAppDispatch, useAppSelector } from '../store/hooks';

/** Fetches new NAVs for the funds held. Quiet: failures just leave the old NAV. */
export async function refreshNavs(force = false): Promise<void> {
  const funds = store.getState().app.investments.filter((i) => i.kind === 'mutual_fund' && i.schemeCode);
  if (funds.length === 0 || !canFetchNav()) return;
  const { schemes } = await getSchemes(force);
  const changed = withLatestNav(store.getState().app.investments, schemes);
  if (changed.length > 0) await store.dispatch(saveInvestments(changed)).unwrap();
}

/** Keeps NAVs current, and turns recorded SIP and other monthly instalments into lots. */
export function useInvestmentUpdates() {
  const dispatch = useAppDispatch();
  const { hydrated, investments, transactions } = useAppSelector((s) => s.app);

  useEffect(() => {
    if (!hydrated) return;
    const quietly = () => void refreshNavs().catch((error) => console.warn('[nav] refresh failed', error));
    quietly();
    const listener = import('@capacitor/app').then(({ App }) =>
      App.addListener('appStateChange', ({ isActive }) => {
        if (isActive) quietly();
      }),
    );
    return () => void listener.then((handle) => handle.remove());
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const changed = investments.flatMap((investment) => {
      const next = recordInstalments(investment, transactions);
      return next === investment ? [] : [next];
    });
    if (changed.length > 0) void dispatch(saveInvestments(changed));
  }, [dispatch, hydrated, investments, transactions]);
}
