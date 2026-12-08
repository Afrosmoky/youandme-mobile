import { Linking } from 'react-native';
import {
  APP_STORE_REVIEW_URL,
  PLAY_STORE_MARKET_URL,
  PLAY_STORE_WEB_URL,
  openStoreReview,
} from './store';

// The exact pages "Oceń aplikację" opens. Pinned literally rather than against
// the constants alone, so a typo in an App Store id or a package name fails here
// instead of in a store nobody tests on.
describe('openStoreReview', () => {
  let openURL: jest.SpyInstance;

  beforeEach(() => {
    openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  });

  afterEach(() => openURL.mockRestore());

  test('the URLs are the app’s own store pages', () => {
    expect(APP_STORE_REVIEW_URL).toBe(
      'https://apps.apple.com/app/id6800611534?action=write-review',
    );
    expect(PLAY_STORE_MARKET_URL).toBe(
      'market://details?id=com.youandmemobile',
    );
    expect(PLAY_STORE_WEB_URL).toBe(
      'https://play.google.com/store/apps/details?id=com.youandmemobile',
    );
  });

  test('on iOS it opens the App Store review page', async () => {
    await openStoreReview('ios');

    expect(openURL).toHaveBeenCalledTimes(1);
    expect(openURL).toHaveBeenCalledWith(APP_STORE_REVIEW_URL);
  });

  test('on Android it opens the Play Store app', async () => {
    await openStoreReview('android');

    expect(openURL).toHaveBeenCalledTimes(1);
    expect(openURL).toHaveBeenCalledWith(PLAY_STORE_MARKET_URL);
  });

  // No Play Store app (an emulator, a de-Googled phone): market:// is refused.
  test('on Android without the Play Store it falls back to the web listing', async () => {
    openURL.mockRejectedValueOnce(new Error('No Activity found'));

    await openStoreReview('android');

    expect(openURL).toHaveBeenNthCalledWith(1, PLAY_STORE_MARKET_URL);
    expect(openURL).toHaveBeenNthCalledWith(2, PLAY_STORE_WEB_URL);
  });

  test('if nothing can open the store, it fails quietly', async () => {
    openURL.mockRejectedValue(new Error('nothing'));

    await expect(openStoreReview('android')).resolves.toBeUndefined();
    await expect(openStoreReview('ios')).resolves.toBeUndefined();
  });
});
