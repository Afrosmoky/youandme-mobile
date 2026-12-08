import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { UpdateMeInput } from '../api/profile';
import { useAuth } from '../auth/AuthContext';
import { useVerificationStatus } from '../queries/useVerificationStatus';
import { useUpdateMe } from '../queries/useUpdateMe';
import { useChangePassword } from '../queries/useChangePassword';
import { useResendVerification } from '../queries/useResendVerification';
import { useDeleteAccount } from '../queries/useDeleteAccount';
import { AppleSheetCancelledError } from '../auth/accountDeletion';
import { ScreenTitle } from '../components/ScreenTitle';
import { PasswordInput } from '../components/PasswordInput';
import { ScreenContainer } from '../components/ScreenContainer';
import { TextField } from '../components/TextField';
import { Banner } from '../components/Banner';
import { ErrorState } from '../components/ErrorState';
import { SectionLabel } from '../components/SectionLabel';
import { GoldButton } from '../components/GoldButton';
import { EarnCreditsActions } from '../components/EarnCreditsActions';
import { OutlineButton } from '../components/OutlineButton';
import { openStoreReview } from '../config/store';
import { savePartnerName } from '../storage/partnerName';
import axios from 'axios';
import { parseApiError, FieldErrors } from '../api/errors';
import { validateNickname } from '../domain/validation';
import { Theme, useTheme } from '../theme';
import { pl } from '../i18n/pl';

type Props = NativeStackScreenProps<RootStackParamList, 'Profile'>;

// P2 keeps the timezone picker to the two values the backend seeds; the full
// list lands in stage IV.
const TIMEZONES = ['Europe/Warsaw', 'UTC'];
const DEFAULT_TIMEZONE = 'Europe/Warsaw';

export function ProfileScreen({ navigation }: Props) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  // P3: user + couple come from the auth context (hydrated at startup by
  // BootstrapScreen, refreshed after login). The screen only fetches the
  // verification status itself.
  const { user, couple, logout, setUser, setCouple } = useAuth();
  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [timezone, setTimezone] = useState(user?.timezone ?? DEFAULT_TIMEZONE);
  const [partnerName, setPartnerName] = useState(
    couple?.partnerNameLocal ?? '',
  );

  // Server reads/writes go through TanStack; the form fields above stay local
  // client state.
  const {
    data: verification,
    error: verificationError,
    isLoading,
    isError,
    isFetching,
    refetch: refetchVerification,
  } = useVerificationStatus();
  const { mutate: save, isPending: saving } = useUpdateMe();
  const { mutate: resend, isPending: resending } = useResendVerification();
  const { mutate: changePasswordMutate, isPending: changingPassword } =
    useChangePassword();

  // Change-password form is fully independent of the profile form above.
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordFieldErrors, setPasswordFieldErrors] = useState<FieldErrors>(
    {},
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerStyle: { backgroundColor: theme.colors.bg.base },
      headerTintColor: theme.colors.gold.primary,
      headerShadowVisible: false,
      headerTitleAlign: 'center',
      // eslint-disable-next-line react/no-unstable-nested-components
      headerTitle: () => (
        <ScreenTitle>{pl.profile.title}</ScreenTitle>
      ),
    });
  }, [navigation, styles, theme]);

  // Re-seed the editable fields whenever the cached user/couple change (initial
  // hydration, or after a successful save pushes fresh values back).
  useEffect(() => {
    if (user) {
      setNickname(user.nickname);
      setTimezone(user.timezone ?? DEFAULT_TIMEZONE);
    }
    setPartnerName(couple?.partnerNameLocal ?? '');
  }, [user, couple]);

  const clearFieldError = (field: string) => {
    setFieldErrors(prev => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const onNicknameChange = (value: string) => {
    setNickname(value);
    clearFieldError('nickname');
    const result = validateNickname(value);
    setNicknameError(result.valid ? null : result.error ?? null);
  };

  const onPartnerNameChange = (value: string) => {
    setPartnerName(value);
    clearFieldError('partner_name_local');
  };

  const baseTimezone = user?.timezone ?? DEFAULT_TIMEZONE;
  const basePartnerName = couple?.partnerNameLocal ?? '';
  const dirty =
    user != null &&
    (nickname !== user.nickname ||
      timezone !== baseTimezone ||
      partnerName !== basePartnerName);
  const nicknameValid = validateNickname(nickname).valid;
  const canSave = dirty && nicknameValid && !saving;

  const onSave = () => {
    if (!user) {
      return;
    }
    const payload: UpdateMeInput = {};
    if (nickname !== user.nickname) {
      payload.nickname = nickname;
    }
    if (timezone !== baseTimezone) {
      payload.timezone = timezone;
    }
    if (partnerName !== basePartnerName) {
      // Empty input clears the partner name back to null.
      payload.partner_name_local = partnerName.trim() || null;
    }
    setFieldErrors({});
    save(payload, {
      onSuccess: ({ user: updatedUser, couple: updatedCouple }) => {
        setUser(updatedUser);
        setCouple(updatedCouple);
        // The game setup screen prefers the name typed into the last game over
        // this field, so editing it here has to reach that copy too — otherwise
        // saving a new partner name would look like it had done nothing the next
        // time a game starts. Only when the field was actually part of the save,
        // and best-effort: a failing store must not turn a saved profile into an
        // error on screen, and the next dealt game writes the name again anyway.
        if (payload.partner_name_local !== undefined) {
          savePartnerName(updatedCouple.partnerNameLocal ?? '').catch(() => {});
        }
        Alert.alert(pl.appTitle, pl.profile.savedToast);
      },
      onError: err => {
        const parsed = parseApiError(err, pl.profile.saveError);
        setFieldErrors(parsed.fields);
        // No field detail (network, 500): fall back to the banner alert.
        if (Object.keys(parsed.fields).length === 0) {
          Alert.alert(pl.appTitle, parsed.topLevel);
        }
      },
    });
  };

  const onResend = () => {
    resend(undefined, {
      onSuccess: () => {
        Alert.alert(pl.appTitle, pl.profile.verificationSentToast);
      },
      onError: () => {
        Alert.alert(pl.appTitle, pl.profile.saveError);
      },
    });
  };

  // Front-side mismatch check; only flagged once the user has typed a
  // confirmation, so the field is not red while still empty.
  const confirmError =
    confirmPassword.length > 0 && newPassword !== confirmPassword
      ? pl.profile.passwordsDoNotMatch
      : null;
  const canChangePassword =
    currentPassword.length > 0 &&
    newPassword.length > 0 &&
    confirmPassword.length > 0 &&
    newPassword === confirmPassword &&
    !changingPassword;

  const onChangePassword = () => {
    setPasswordError(null);
    setPasswordFieldErrors({});
    changePasswordMutate(
      { currentPassword, newPassword },
      {
        onSuccess: () => {
          Alert.alert(pl.appTitle, pl.profile.passwordChanged);
          setCurrentPassword('');
          setNewPassword('');
          setConfirmPassword('');
        },
        onError: err => {
          const parsed = parseApiError(err, pl.profile.passwordChangeError);
          setPasswordError(parsed.topLevel);
          setPasswordFieldErrors(parsed.fields);
        },
      },
    );
  };

  const deleteAccount = useDeleteAccount();

  // What to say when the account is still there. 401 is not here: the hook
  // ends the session for it. 409 carries the server's own reason and 429 the
  // usual one; everything else (network, 5xx, an Apple failure) gets one
  // sentence that says nothing changed.
  const deleteAccountErrorMessage = (err: unknown): string | null => {
    if (err instanceof AppleSheetCancelledError) {
      return pl.profile.deleteAccountAppleCancelled;
    }
    if (axios.isAxiosError(err)) {
      const status = err.response?.status;
      if (status === 401) {
        return null;
      }
      if (status === 409 || status === 429) {
        return parseApiError(err, pl.profile.deleteAccountError).topLevel;
      }
    }
    return pl.profile.deleteAccountError;
  };

  const onDeleteAccount = () => {
    Alert.alert(
      pl.profile.deleteAccountTitle,
      pl.profile.deleteAccountMessage,
      [
        { text: pl.profile.deleteAccountCancel, style: 'cancel' },
        {
          text: pl.profile.deleteAccountConfirm,
          style: 'destructive',
          onPress: () =>
            deleteAccount.mutate(undefined, {
              onError: err => {
                const message = deleteAccountErrorMessage(err);
                if (message) {
                  Alert.alert(pl.appTitle, message);
                }
              },
            }),
        },
      ],
    );
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={theme.colors.gold.primary} />
      </View>
    );
  }

  return (
    <ScreenContainer testID="profile-screen">
      {/*
        Scoped to the slot the failed query actually feeds. The profile itself
        comes from the auth context, not from the network, so the form, the
        password change and — the reason this matters — logging out all keep
        working when only the verification status could not be fetched. A
        whole-screen ErrorState here would take the exit door away on exactly
        the flaky connection that produced the error.
      */}
      {isError && (
        <ErrorState
          testID="profile-verification-error"
          message={parseApiError(verificationError, pl.profile.loadError).topLevel}
          onRetry={() => refetchVerification()}
          retrying={isFetching}
          style={styles.banner}
        />
      )}

      {verification && !verification.verified && (
        <Banner
          variant="warning"
          title={pl.profile.verifyBadge}
          action={pl.profile.resendVerification}
          onAction={onResend}
          actionLoading={resending}
          actionTestID="profile-resend-verification"
          style={styles.banner}
        />
      )}

      <TextField
        label={pl.profile.email}
        value={user?.email ?? ''}
        editable={false}
      />

      <TextField
        label={pl.profile.nickname}
        testID="profile-nickname"
        value={nickname}
        onChangeText={onNicknameChange}
        error={nicknameError ?? fieldErrors.nickname}
        autoCapitalize="none"
      />

      <TextField
        label={pl.profile.partnerName}
        testID="profile-partner-name"
        value={partnerName}
        onChangeText={onPartnerNameChange}
        error={fieldErrors.partner_name_local}
        hint={pl.profile.partnerNameHint}
      />

      <SectionLabel style={styles.tzLabel}>
        {pl.profile.timezone}
      </SectionLabel>
      <View style={styles.tzRow}>
        {TIMEZONES.map(tz => {
          const active = tz === timezone;
          return (
            <TouchableOpacity
              key={tz}
              testID={`profile-tz-${tz}`}
              style={[styles.tzOption, active && styles.tzOptionActive]}
              onPress={() => setTimezone(tz)}>
              <Text style={active ? styles.tzTextActive : styles.tzText}>
                {tz}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TextField
        label={pl.profile.locale}
        value={user?.locale ?? 'pl'}
        editable={false}
      />

      <GoldButton
        testID="profile-save"
        title={pl.profile.save}
        onPress={onSave}
        disabled={!canSave}
        loading={saving}
        style={styles.saveButton}
      />

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          {pl.profile.changePasswordTitle}
        </Text>

        {passwordError && (
          <Text testID="profile-password-error" style={styles.passwordError}>
            {passwordError}
          </Text>
        )}

        <PasswordInput
          value={currentPassword}
          onChangeText={setCurrentPassword}
          placeholder={pl.profile.currentPassword}
          testID="profile-current-password"
          error={passwordFieldErrors.current_password}
          autoComplete="password"
        />
        <PasswordInput
          value={newPassword}
          onChangeText={setNewPassword}
          placeholder={pl.profile.newPassword}
          testID="profile-new-password"
          error={passwordFieldErrors.new_password}
          autoComplete="new-password"
        />
        <PasswordInput
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder={pl.profile.confirmPassword}
          testID="profile-confirm-password"
          error={confirmError ?? undefined}
          autoComplete="new-password"
        />

        <GoldButton
          testID="profile-change-password-submit"
          title={pl.profile.changePasswordButton}
          onPress={onChangePassword}
          disabled={!canChangePassword}
          loading={changingPassword}
          style={styles.changePasswordButton}
        />
      </View>

      <EarnCreditsActions testID="profile" style={styles.shareButton} />

      {/* Rating stands apart from the earning block above on purpose: next to
          "+5 kart" it would read as paid for, and rewarding reviews breaks the
          rules of both stores. Opens the store page, never a reward. */}
      <OutlineButton
        testID="profile-rate"
        title={pl.profile.rateApp}
        onPress={() => openStoreReview()}
        style={styles.rateButton}
      />

      <TouchableOpacity
        testID="profile-logout"
        style={styles.logout}
        onPress={logout}>
        <Text style={styles.logoutText}>{pl.profile.logout}</Text>
      </TouchableOpacity>

      {/* Right under "Wyloguj", in plain sight: Apple wants deletion easy to
          find. Burgundy like the other destructive link in the app (removing
          a memory), and a text link rather than a button, so it never reads
          as the screen's main action. */}
      <TouchableOpacity
        testID="profile-delete-account"
        style={styles.deleteAccount}
        onPress={onDeleteAccount}
        disabled={deleteAccount.isPending}>
        {deleteAccount.isPending ? (
          <ActivityIndicator color={theme.colors.burgundy.accent} />
        ) : (
          <Text style={styles.deleteAccountText}>
            {pl.profile.deleteAccount}
          </Text>
        )}
      </TouchableOpacity>
    </ScreenContainer>
  );
}

const createStyles = (theme: Theme) => {
  const { colors, typography, spacing, radius } = theme;
  return StyleSheet.create({
    centered: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors.bg.base,
    },
    banner: {
      marginBottom: spacing.xl,
    },
    tzLabel: {
      marginBottom: spacing.sm,
    },
    tzRow: {
      flexDirection: 'row',
      marginBottom: spacing.lg,
    },
    tzOption: {
      borderWidth: 1,
      borderColor: colors.border.subtle,
      borderRadius: radius.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      marginRight: spacing.sm,
    },
    tzOptionActive: {
      backgroundColor: colors.bg.goldTint,
      borderColor: colors.gold.borderStrong,
    },
    tzText: {
      fontFamily: typography.family.body,
      fontSize: typography.size.bodySm,
      color: colors.text.secondary,
    },
    tzTextActive: {
      fontFamily: typography.family.body,
      fontSize: typography.size.bodySm,
      color: colors.gold.primary,
    },
    saveButton: {
      marginTop: spacing.xs,
    },
    section: {
      marginTop: spacing.xxl,
      paddingTop: spacing.xl,
      borderTopWidth: 1,
      borderTopColor: colors.border.subtle,
    },
    sectionTitle: {
      fontFamily: typography.family.heading,
      fontSize: typography.size.h3,
      color: colors.text.primary,
      marginBottom: spacing.lg,
    },
    passwordError: {
      fontFamily: typography.family.body,
      fontSize: typography.size.bodySm,
      color: colors.burgundy.accent,
      marginBottom: spacing.md,
    },
    changePasswordButton: {
      marginTop: spacing.xs,
    },
    shareButton: {
      marginTop: spacing.xl,
    },
    rateButton: {
      marginTop: spacing.xl,
    },
    logout: {
      marginTop: spacing.lg,
      alignItems: 'center',
      paddingVertical: spacing.md,
    },
    logoutText: {
      fontFamily: typography.family.body,
      fontSize: typography.size.body,
      color: colors.text.muted,
    },
    deleteAccount: {
      alignItems: 'center',
      paddingVertical: spacing.md,
    },
    deleteAccountText: {
      fontFamily: typography.family.body,
      fontSize: typography.size.bodySm,
      color: colors.burgundy.accent,
    },
  });
};
