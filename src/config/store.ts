import { Linking, Platform } from 'react-native';

// Where "Oceń aplikację" leads: the review page of the app's own store listing.
//
// A store page rather than the in-app review prompt (requestReview), because the
// prompt is rationed by the OS and meant for a natural moment in the journey, not
// a button: Apple and Google both say so, and when the quota is spent the prompt
// silently does not appear and the button looks broken. A store page always opens.
//
// Rating earns nothing, and nothing here may suggest it does: rewarding reviews
// breaks both App Store and Google Play rules (src/api/rating.guard.test.ts).
export const APP_STORE_REVIEW_URL =
  'https://apps.apple.com/app/id6800611534?action=write-review';
export const PLAY_STORE_MARKET_URL = 'market://details?id=com.youandmemobile';
export const PLAY_STORE_WEB_URL =
  'https://play.google.com/store/apps/details?id=com.youandmemobile';

/**
 * Opens the store page where the couple can rate the app.
 *
 * On Android `market://` opens the Play Store app directly; a device without it
 * (some emulators, de-Googled phones) rejects the scheme, and the web listing
 * takes over. Tried rather than asked about first: canOpenURL for `market://`
 * needs a <queries> entry in the manifest on Android 11+ and answers false
 * without one.
 */
export async function openStoreReview(os: string = Platform.OS): Promise<void> {
  try {
    if (os === 'ios') {
      await Linking.openURL(APP_STORE_REVIEW_URL);
      return;
    }
    try {
      await Linking.openURL(PLAY_STORE_MARKET_URL);
    } catch {
      await Linking.openURL(PLAY_STORE_WEB_URL);
    }
  } catch {
    // Nothing could open the store. Nothing was promised, nothing to undo.
  }
}
