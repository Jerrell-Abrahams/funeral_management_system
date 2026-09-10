import { useEffect, useState } from 'react';

// The three-branch rule -- loading, error, content -- costs a page three pieces of state
// and a retry callback, and that cost is why the reference console skipped the error
// branch on every screen: `setRows(data || [])` quietly turns a failed fetch into an empty
// list. On a screen that says "No services yet" to a funeral director who has eleven,
// that is not a cosmetic bug. This is the smallest thing that makes the branch free.
//
// A failed reload keeps whatever is already on screen rather than blanking it, so pages
// render ErrorState only when there is nothing to show instead.
//
// ponytail: no cache, no dedupe, no refetch-on-focus, no mutation story. The day two
// screens need to share one result is the day for TanStack Query, not a bigger version
// of this.
export function useQuery(run, deps = []) {
  const [state, setState] = useState({ data: null, error: null });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    // `alive` covers both unmount and a fast second navigation: without it a slow first
    // response lands after the quick second one and overwrites it with stale rows.
    let alive = true;
    run()
      .then(({ data, error }) => {
        if (alive) setState((s) => ({ data: error ? s.data : (data ?? []), error: error || null }));
      })
      // supabase-js resolves its errors rather than throwing, but a torn-down fetch, a
      // parse failure or a throw inside the caller's arrow all reject. Without this the
      // state never moves off null and the page sits on its skeleton forever -- the exact
      // silent-failure this hook exists to prevent.
      .catch((error) => {
        if (alive) setState((s) => ({ data: s.data, error }));
      });
    return () => {
      alive = false;
    };
    // `run` is a new closure every render, so it cannot be a dependency -- the caller's
    // deps array is what actually decides when this refires.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  return {
    ...state,
    loading: state.data === null && !state.error,
    reload: () => setNonce((n) => n + 1),
  };
}
