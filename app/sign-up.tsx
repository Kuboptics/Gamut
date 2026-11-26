import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { AuthScaffold } from '../components/AuthScaffold';
import { GlassSurface } from '../components/GlassSurface';
import { PressableOpacity } from '../components/PressableOpacity';
import { PrimaryButton } from '../components/PrimaryButton';
import { TextField } from '../components/TextField';
import { PRIVACY_POLICY_URL } from '../constants/links';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { describeAuthError, isValidEmail } from '../lib/authErrors';
import { ensureProfile } from '../lib/friends';
import { randomDisplayName } from '../lib/randomName';

const MIN_PASSWORD_LENGTH = 6;
const MAX_DISPLAY_NAME_LENGTH = 40;

// Creates an account, for friends and the roll call. The game itself never
// requires this.
export default function SignUpScreen() {
  const router = useRouter();
  const { signUp } = useAuth();
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // True once sign-up succeeded but Supabase didn't hand back a session,
  // meaning the project has "Confirm email" turned on and the account
  // needs the emailed link clicked before it can sign in.
  const [needsEmailConfirmation, setNeedsEmailConfirmation] = useState(false);

  async function handleSubmit() {
    if (isSubmitting) return; // ignore extra taps while a request is already in flight
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }

    setError(null);
    setIsSubmitting(true);
    const trimmedEmail = email.trim();
    const { error: signUpError, needsEmailConfirmation: pendingConfirmation, userId } = await signUp(
      trimmedEmail,
      password
    );

    if (signUpError) {
      setIsSubmitting(false);
      setError(describeAuthError(signUpError));
      return;
    }

    if (pendingConfirmation) {
      setIsSubmitting(false);
      setNeedsEmailConfirmation(true);
      return;
    }

    // A session came back immediately (email confirmation is off), so the
    // person is already signed in and there's a real request context to
    // write a profile with. If confirmation had been required instead,
    // there'd be no session yet to do this; Settings and Friends fall back
    // to the same default the next time they're opened, signed in.
    if (userId) {
      await ensureProfile(userId, displayName.trim() || randomDisplayName()).catch(() => {
        // Non-fatal: the account still exists; a name can be set later in
        // Settings, or the next Friends-screen visit will pick a default.
      });
    }

    setIsSubmitting(false);
    router.back();
  }

  // Just fills the field, never submits. Passing the current value in
  // means pressing it twice in a row always changes something.
  function handleRandomName() {
    setDisplayName(randomDisplayName(displayName));
  }

  // A failed link open isn't worth interrupting the user over: this just
  // logs and quietly does nothing. Mirrors the handler in Settings.
  async function handleOpenPrivacyPolicy() {
    try {
      await Linking.openURL(PRIVACY_POLICY_URL);
    } catch (err) {
      console.warn('[sign-up] failed to open privacy policy link', err);
    }
  }

  if (needsEmailConfirmation) {
    return (
      <AuthScaffold title="Check your email" subtitle={`We sent a link to ${email.trim()}.`}>
        <GlassSurface radius={24} style={styles.confirmCard}>
          <View style={styles.confirmIcon}>
            <Ionicons name="mail-outline" size={26} color={colors.textPrimary} />
          </View>
          <Text style={styles.confirmText}>Open the link to confirm your account, then come back and sign in.</Text>
        </GlassSurface>
        <PrimaryButton label="Go to sign in" onPress={() => router.replace('/sign-in')} variant="glass" />
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold title="Create your account" subtitle="Add friends and compare rounds. The game never needs one.">
      <GlassSurface radius={24} style={styles.card}>
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="At least 6 characters"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="password-new"
          textContentType="newPassword"
        />
        <TextField
          label="Display name (optional)"
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="Player"
          maxLength={MAX_DISPLAY_NAME_LENGTH}
          autoComplete="name"
          textContentType="name"
          accessory={
            <PressableOpacity onPress={handleRandomName} accessibilityLabel="Random name" hitSlop={6}>
              <GlassSurface radius={14} style={styles.randomChip}>
                <Ionicons name="shuffle" size={14} color={colors.textPrimary} />
                <Text style={styles.randomChipLabel}>Random</Text>
              </GlassSurface>
            </PressableOpacity>
          }
        />
        {error && <Text style={styles.error}>{error}</Text>}
      </GlassSurface>

      <PrimaryButton
        label={isSubmitting ? 'Creating account…' : 'Create account'}
        onPress={handleSubmit}
        variant="glass"
        style={isSubmitting ? styles.buttonBusy : undefined}
      />

      <Text style={styles.agreement}>
        By creating an account, you agree not to post objectionable content or abusive behavior, and to our{' '}
        <Text style={styles.privacyLink} onPress={handleOpenPrivacyPolicy} accessibilityRole="link">
          privacy policy
        </Text>
        .
      </Text>

      <PressableOpacity style={styles.switchLink} onPress={() => router.replace('/sign-in')} hitSlop={8}>
        <Text style={styles.switchText}>
          Already have an account? <Text style={styles.switchAction}>Sign in</Text>
        </Text>
      </PressableOpacity>
    </AuthScaffold>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      padding: spacing.xl,
      gap: spacing.lg,
    },
    randomChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      height: 28,
    },
    randomChipLabel: {
      ...fonts.primaryMedium,
      fontSize: 13,
      color: colors.textPrimary,
    },
    error: {
      ...fonts.primary,
      fontSize: 14,
      lineHeight: 20,
      color: colors.signal,
    },
    buttonBusy: {
      opacity: 0.6,
    },
    agreement: {
      ...fonts.primary,
      fontSize: 12,
      lineHeight: 18,
      color: colors.textMuted,
      textAlign: 'center',
      paddingHorizontal: spacing.md,
    },
    privacyLink: {
      color: colors.textPrimary,
      textDecorationLine: 'underline',
    },
    switchLink: {
      alignSelf: 'center',
      paddingVertical: spacing.xs,
    },
    switchText: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.textMuted,
    },
    switchAction: {
      ...fonts.primaryMedium,
      color: colors.textPrimary,
    },
    confirmCard: {
      padding: spacing.xl,
      gap: spacing.lg,
      alignItems: 'center',
    },
    confirmIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.textPrimary + '14',
    },
    confirmText: {
      ...fonts.primary,
      fontSize: 15,
      lineHeight: 21,
      color: colors.textMuted,
      textAlign: 'center',
    },
  });
