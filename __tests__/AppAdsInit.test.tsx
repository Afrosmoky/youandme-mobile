import mobileAds from 'react-native-google-mobile-ads';
import { AD_REWARD_ENABLED } from '../src/config/features';

// The navigator is beside the point here and pulls in native-stack, which jest
// is not set up to transform; nothing in this test renders.
jest.mock('../src/navigation/RootNavigator', () => ({
  RootNavigator: () => null,
  linking: {},
}));

// Ads are off and the store listings say so: loading App must not start the ad
// SDK. App.tsx initializes it at module scope, so importing the module is the
// whole of what is being tested — nothing needs to render.
describe('AdMob at app start', () => {
  test('is not initialized while ads are switched off', () => {
    expect(AD_REWARD_ENABLED).toBe(false);

    jest.isolateModules(() => {
      require('../App');
    });

    expect(mobileAds).not.toHaveBeenCalled();
  });
});
