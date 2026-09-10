import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../supabaseClient';
import { staffCheck } from './staffCheck';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = still resolving
  const [isStaff, setIsStaff] = useState(undefined); // undefined = not checked yet

  // The user the staff flag currently describes. A ref, not state: it is read and written
  // from inside the auth callback, which subscribes once and must not re-subscribe.
  const checkedUser = useRef(null);

  // This project's auth.users is shared with another application, so a valid session only
  // proves someone signed into *something* here. Membership of funeral.staff is what says
  // they work at the parlour. RLS enforces the same rule server-side -- a non-staff user
  // who skipped this check would still read nothing -- so this exists to show them an
  // honest screen rather than an app full of empty tables.
  async function loadStaffFlag(userId) {
    const { data, error } = await supabase
      .from('staff')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      // Forget that this user was checked, so the next auth event tries again. Before the
      // flag was cached, a dropped connection at boot healed itself the moment anything
      // re-fired this; keeping that is the difference between a blip and a staff member
      // stuck on "not on the staff list" until they think to reload.
      checkedUser.current = null;
      setIsStaff(false);
      return;
    }
    setIsStaff(!!data);
  }

  useEffect(() => {
    const apply = (session) => {
      setSession(session);
      const next = staffCheck(checkedUser.current, session);

      // Already looked this user up. Crucially this does NOT touch isStaff: a tab regaining
      // focus makes supabase-js re-fire this callback, and blanking the flag would flip
      // `loading` true, which unmounts the entire routed tree. See staffCheck.js.
      if (next.action === 'keep') return;

      if (next.action === 'clear') {
        checkedUser.current = null;
        setIsStaff(false);
        return;
      }

      checkedUser.current = next.userId;
      // Back to undefined before the lookup, not left on the previous user's answer.
      // Without this, signing back in after a log out has session truthy and isStaff still
      // false for one render, `loading` computes false, and a real staff member is shown
      // the "not on the staff list" screen until the query lands.
      setIsStaff(undefined);
      // Deferred off the callback. supabase-js holds its auth lock while dispatching
      // onAuthStateChange, and a query issued from inside re-enters getSession and can
      // deadlock on INITIAL_SESSION or TOKEN_REFRESHED -- which would leave `loading` true
      // forever and the app parked on the boot skeleton with no error and no retry.
      setTimeout(() => loadStaffFlag(next.userId), 0);
    };

    supabase.auth.getSession().then(({ data: { session } }) => apply(session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => apply(session));

    return () => listener.subscription.unsubscribe();
  }, []);

  const value = {
    session,
    isStaff,
    // Both halves, or every staff member sees "not authorised" for a beat: the session
    // resolves a round-trip before the staff lookup does, and a false default is
    // indistinguishable from a real denial until that query lands.
    loading: session === undefined || (!!session && isStaff === undefined),
    login: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    logout: () => supabase.auth.signOut(),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
