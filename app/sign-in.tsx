import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { AuthScaffold } from '../components/AuthScaffold';
import { GlassSurface } from '../components/GlassSurface';
import { PressableOpacity } from '../components/PressableOpacity';
import { PrimaryButton } from '../components/PrimaryButton';
import { TextField } from '../components/TextField';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useThemedStyles } from '../context/ThemeContext';
import { describeAuthError, isValidEmail } from '../lib/authErrors';

// Signs into an existing account, for friends and the roll call. The game
// itself never requires this.
export default function SignInScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const styles = useThemedStyles(makeStyles);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit() {
    if (isSubmitting) return; // ignore extra taps while a request is already in flight
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length === 0) {
      setError('Enter your password.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    const { error: signInError } = await signIn(email.trim(), password);
    setIsSubmitting(false);

    if (signInError) {
      setError(describeAuthError(signInError));
      return;
    }

    router.back();
  }

  return (
    <AuthScaffold title="Welcome back" subtitle="Sign in to see your friends and their rounds.">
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
          onSubmitEditing={handleSubmit}
          placeholder="Your password"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="password"
          textContentType="password"
        />
        {error && <Text style={styles.error}>{error}</Text>}
      </GlassSurface>

      <PrimaryButton
        label={isSubmitting ? 'Signing in…' : 'Sign in'}
        onPress={handleSubmit}
        variant="glass"
        style={isSubmitting ? styles.buttonBusy : undefined}
      />

      <PressableOpacity style={styles.switchLink} onPress={() => router.replace('/sign-up')} hitSlop={8}>
        <Text style={styles.switchText}>
          New here? <Text style={styles.switchAction}>Create account</Text>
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
    error: {
      ...fonts.primary,
      fontSize: 14,
      lineHeight: 20,
      color: colors.signal,
    },
    buttonBusy: {
      opacity: 0.6,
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
  });
