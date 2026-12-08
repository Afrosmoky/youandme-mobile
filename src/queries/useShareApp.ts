import { useCallback } from 'react';
import { Alert, Share } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { claimShareReward } from '../api/share';
import { pl } from '../i18n/pl';
import { queryKeys } from './queryKeys';

// P5 share target: jaity.app/get sends each phone to its own store, and `s`
// tells the site which share brought the visitor (polecenie = recommending the
// app; a shared question uses pytanie, see ShareQuestionModal). The URL is
// embedded in the message rather than passed as Share's separate `url`:
// some iOS targets (e.g. Reminders) take only the message and drop `url`, and
// the app link is the whole point of the share. We accept losing the iOS
// rich-preview (irrelevant in MVP) to guarantee the link always travels.
const SHARE_URL = 'https://jaity.app/get?s=polecenie';

/**
 * Telling somebody about the app, and being thanked for it.
 *
 * Lifted out of ProfileScreen unchanged. It moved because 3D points the
 * deck-exhaustion funnel at this reward: when a couple runs out of cards,
 * "tell a friend" is a thing they can do that actually gives them more. Several
 * call sites means it stops being a screen's private function.
 *
 * Rating used to sit next to it with a reward of its own. That reward is gone
 * (store rules forbid paying for reviews) and rating now lives in the profile
 * only, as a plain link to the store page: src/config/store.ts.
 */
export function useShareApp() {
  const queryClient = useQueryClient();
  // Opens the native share sheet. Claims the reward only when the user actually
  // picks a target (sharedAction) — dismissing withdraws the gesture. The claim
  // is best-effort and idempotent server-side, so any failure stays silent (the
  // bonus is granted server-side; there is nothing local to correct).
  return useCallback(async () => {
    try {
      const result = await Share.share({
        message: `${pl.share.message} ${SHARE_URL}`,
      });
      if (result.action === Share.sharedAction) {
        await claimShareReward();
        // The balance moved server-side. Without this a couple standing on the
        // rewards screen is thanked and sees the same number: nothing else
        // refetches it on iOS, where the share sheet never leaves the app.
        queryClient.invalidateQueries({ queryKey: queryKeys.rewards });
        Alert.alert(pl.appTitle, pl.share.thanksToast);
      }
    } catch {
      // Share sheet failed to open, or the claim call failed — nothing to
      // recover here; the reward is idempotent and server-owned.
    }
  }, [queryClient]);
}
