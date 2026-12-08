import React, { useMemo } from 'react';
import {
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { OutlineButton } from './OutlineButton';
import { useShareApp } from '../queries/useShareApp';
import { useRewards } from '../queries/useRewards';
import { useDeck } from '../queries/useDeck';
import { EarnGain, earnOffer } from '../domain/rewards';
import type { RootStackParamList } from '../navigation/types';
import { Theme, useTheme } from '../theme';
import { pl } from '../i18n/pl';

type Props = {
  // The action is `${testID}-share`, so a call site keeps whatever ids its
  // tests already use. What it gives is `${testID}-share-gain`; the way to the
  // deck `${testID}-unlock`.
  testID: string;
  // Positions the block. The gap above it belongs to whatever it sits under.
  style?: StyleProp<ViewStyle>;
  // Off where the screen already points at the deck itself (the exhaustion
  // panel's own "Odblokujcie więcej"), so the same way in is not offered twice.
  unlockLink?: boolean;
};

/**
 * The way a couple earns more cards, in the one shape it has everywhere.
 *
 * Four screens offer it: the profile, the deck-exhaustion funnel, the rewards
 * screen and the game summary. It was the same button with the same label
 * calling the same handler in each — which is how one of them ends up drifting
 * into being "a different way to do the same thing" the first time it is
 * touched.
 *
 * The hook lives inside rather than being passed in, because there is no
 * version of this where a caller wants different behaviour: sharing claims its
 * reward when a target is picked, idempotent server-side.
 *
 * Rating the app is deliberately NOT here, not even without a number: next to
 * "+5 kart" it would read as paid for, and rewarding reviews breaks both store
 * rules. It lives in the profile alone (src/config/store.ts).
 *
 * Under the button, what it gives ("+5 kart"), or that it was taken; under it,
 * the way from here to the deck where the cards are actually unlocked. Earning
 * without that way was the gap: a couple gained the right to five cards on the
 * summary and, playing again, met none of them, because a card only opens on
 * the deck screen.
 *
 * All of it needs the balance AND the closed deck. Until both have arrived — or
 * if either fails — the buttons stand alone: no "+0", no link with an empty
 * count, never a stand-in number.
 */
export function EarnCreditsActions({ testID, style, unlockLink = true }: Props) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const shareApp = useShareApp();
  const { data: rewards } = useRewards();
  const { data: deck } = useDeck();

  const offer = rewards && deck ? earnOffer(rewards, deck) : null;

  const gainLine = (gain: EarnGain | undefined, id: string) => {
    if (!gain || gain.kind === 'none') {
      return null;
    }
    return (
      <Text testID={id} style={styles.gain}>
        {gain.kind === 'claimed' ? pl.earn.claimed : pl.earn.gain(gain.count)}
      </Text>
    );
  };

  return (
    <View style={style}>
      <OutlineButton
        testID={`${testID}-share`}
        title={pl.earn.shareApp}
        onPress={shareApp}
      />
      {gainLine(offer?.share, `${testID}-share-gain`)}

      {/* navigate with `pop`: back to the deck where one is already on the
          stack (the rewards screen sits on top of it), pushed on top where
          there is none. Not popTo — with no deck on the stack popTo REPLACES the
          current screen, so "back" from the deck skipped the summary and landed
          on the stale setup screen under it. Pinned against the real router in
          the test. */}
      {unlockLink && offer && offer.unlockable > 0 && (
        <TouchableOpacity
          testID={`${testID}-unlock`}
          onPress={() => navigation.navigate('Deck', undefined, { pop: true })}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.unlock}>
          <Text style={styles.unlockText}>
            {pl.earn.unlockLink(offer.unlockable)}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const createStyles = (theme: Theme) => {
  const { colors, typography, spacing } = theme;
  return StyleSheet.create({
    gain: {
      fontFamily: typography.family.body,
      fontSize: typography.size.bodySm,
      color: colors.gold.primary,
      textAlign: 'center',
      marginTop: spacing.xs,
    },
    unlock: {
      marginTop: spacing.lg,
      alignSelf: 'center',
    },
    unlockText: {
      fontFamily: typography.family.body,
      fontSize: typography.size.body,
      color: colors.gold.primary,
    },
  });
};
