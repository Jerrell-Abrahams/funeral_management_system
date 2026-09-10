// What to do with the staff flag when an auth event arrives.
//
// supabase-js re-dispatches onAuthStateChange every time the tab regains visibility -- it
// re-checks and often refreshes the token on focus, firing SIGNED_IN or TOKEN_REFRESHED for
// the user who was already signed in. Treating that like a new sign-in is expensive in a way
// that is invisible from inside AuthContext:
//
//   isStaff -> undefined
//   loading -> true                      (session is truthy, staff flag is not yet known)
//   ProtectedRoute renders <Layout loading />
//   Layout's content key flips to 'boot' and the outlet UNMOUNTS
//
// Every page's local state dies there. The pamphlet editor survives it because it autosaves
// to the database; the slideshow maker does not save anything by design, so switching to
// another window and back was emptying the photo list.
//
// Pulled out as a pure function so the "same user, leave it alone" branch has a test, which
// is the branch that costs someone an afternoon when it regresses.

/**
 * @param checkedUserId - the user the staff flag currently describes, or null
 * @param session - the session from onAuthStateChange / getSession
 * @returns 'clear' (no valid user, not staff), 'keep' (same user, flag still valid), or
 *          'recheck' with the user id to look up
 */
export function staffCheck(checkedUserId, session) {
  const userId = session?.user?.id;
  if (!userId) return { action: 'clear' };
  if (userId === checkedUserId) return { action: 'keep' };
  return { action: 'recheck', userId };
}
