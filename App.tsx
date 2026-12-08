/**
 * Ja i Ty — mobile client (slice 1).
 *
 * @format
 */

import React, { useEffect } from 'react';
import { AppState, StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClientProvider, focusManager } from '@tanstack/react-query';
import mobileAds from 'react-native-google-mobile-ads';
import BootSplash from 'react-native-bootsplash';
import notifee, { EventType } from '@notifee/react-native';
import { getMessaging, onMessage } from '@react-native-firebase/messaging';
import { AuthProvider } from './src/auth/AuthContext';
import { RootNavigator, linking } from './src/navigation/RootNavigator';
import { navigationRef } from './src/navigation/navigationRef';
import {
  handlePushMessage,
  handlePushPress,
} from './src/notifications/pushHandler';
import { queryClient } from './src/queries/queryClient';
import { ToastProvider } from './src/components/Toast';
import { ThemeProvider, darkTheme } from './src/theme';
import { navigationTheme } from './src/navigation/navigationTheme';
import { AD_REWARD_ENABLED } from './src/config/features';

// RN has no window-focus event; drive TanStack's focus signal from AppState so
// focus-refetch queries (the daily card) refresh when returning from background.
focusManager.setEventListener(handleFocus => {
  const sub = AppState.addEventListener('change', state =>
    handleFocus(state === 'active'),
  );
  return () => sub.remove();
});

// AdMob has to be initialized once before any ad loads. Done at module scope
// rather than in an effect so it is not tied to a render, and fire-and-forget
// because nothing in P6 waits on the adapter statuses (no mediation).
//
// Only when ads are on. With AD_REWARD_ENABLED off no ad can load, the store
// listings declare no ads, and the AD_ID permission is stripped from the
// Android manifest — starting the SDK would be talking to an ad network for
// nothing. On Android the SDK's own MobileAdsInitProvider still starts natively
// before JS; that one stays, as it costs no requests and keeps turning ads on a
// one-line change here.
if (AD_REWARD_ENABLED) {
  mobileAds()
    .initialize()
    .catch(() => {
      // Ads simply stay unavailable; the rest of the app does not depend on them.
    });
}

function App() {
  // P9 push wiring, foreground half. The background half is registered in
  // index.js, because it has to exist before the app is even rendered.
  useEffect(() => {
    // A data message arriving while the couple is looking at the app: notifee
    // draws it here too, since FCM shows nothing by itself.
    const unsubscribeMessages = onMessage(getMessaging(), handlePushMessage);
    // A press while the app is open or merely backgrounded.
    const unsubscribeEvents = notifee.onForegroundEvent(({ type, detail }) => {
      if (type === EventType.PRESS) {
        handlePushPress(detail.notification?.data);
      }
    });
    // A press that STARTED the app: the event is long gone by the time any
    // listener exists, so notifee holds it until it is asked for.
    notifee.getInitialNotification().then(initial => {
      if (initial) {
        handlePushPress(initial.notification.data);
      }
    });
    return () => {
      unsubscribeMessages();
      unsubscribeEvents();
    };
  }, []);

  // P11a is dark-only; ThemeProvider owns scheme resolution (see its comment),
  // so the status bar is light-content to sit on the dark theme background.
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          {/* Over the navigator, under the theme: the toast is drawn on top of
              whatever screen is showing, and every screen can reach it. Inside
              QueryClientProvider because the one thing that raises it — a
              question's heart — invalidates a query in the same breath. */}
          <ToastProvider>
            <AuthProvider>
              <NavigationContainer
                ref={navigationRef}
                linking={linking}
                // darkTheme directly: App renders the ThemeProvider, so it cannot
                // read it, and dark is the only theme the provider ever returns.
                theme={navigationTheme(darkTheme)}
                // P11: the splash goes away here, and only here. `onReady` fires
                // once a navigator is actually mounted — which cannot happen
                // while AuthContext is still reading the token from the keychain,
                // because RootNavigator returns a bare spinner instead of a stack
                // until then. So this covers both branches: the couple sees the
                // splash until either AuthScreen or Bootstrap is on screen.
                //
                // Deliberately NOT in BootstrapScreen: that one only exists in
                // the authenticated stack, so a logged-out user would sit under
                // the splash forever.
                onReady={() => {
                  BootSplash.hide({ fade: true });
                }}>
                <RootNavigator />
              </NavigationContainer>
            </AuthProvider>
          </ToastProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

export default App;
