/**
 * Granular AppStore selector hooks (P1-1 / performance P-04).
 *
 * React Context has no selector, so `useAppStore()` re-renders its consumer
 * whenever ANY AppStore field changes. The hooks below subscribe only to the
 * domain context they read (auth / watchlist / named lists / forum / profile
 * / poll — see `src/context/AppStore.tsx`), so e.g. a forum snapshot no
 * longer re-renders components that only need `currentUser`, and a watchlist
 * change no longer re-renders profile-only components.
 *
 * Migration recipe (for not-yet-migrated consumers):
 *   const { currentUser } = useAppStore();
 *     -> const currentUser = useCurrentUser();
 *   const { watchlist, addToWatchlist } = useAppStore();
 *     -> const watchlist = useWatchlist();
 *        const { addToWatchlist } = useWatchlistActions();
 *   const { currentUser, authLoading } = useAppStore();
 *     -> const { currentUser, authLoading } = useAuthState();
 *
 * Not migrated yet (owned by other agents): `src/components/Layout.tsx`
 * (watchlist + addToWatchlist + userProfile + currentUser + authLoading)
 * and `src/components/GlobalChat.tsx` (currentUser + userProfile +
 * watchlist) can migrate with the same recipe; `useAppStore()` keeps
 * working for them unchanged until then.
 */
export {
  useActivePoll,
  useAuthActions,
  useAuthLoading,
  useAuthState,
  useCurrentUser,
  useForumActions,
  useForumPosts,
  useForumState,
  useNamedListActions,
  useUpdateUserProfile,
  useUserNamedLists,
  useUserProfile,
  useWatchlist,
  useWatchlistActions,
} from '../context/AppStore';
