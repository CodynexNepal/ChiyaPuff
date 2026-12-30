import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CustomModal } from '../components/CustomModal';
import { Controller, useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { BrandLogo } from '../components/BrandLogo';
import { Button, Card, Input } from '../components/UI';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';

const loginSchema = yup.object({
  email: yup.string().email('Enter a valid email').required('Email is required'),
  password: yup.string().required('Password is required'),
});

const registerSchema = yup.object({
  fullName: yup.string().min(2, 'Enter your full name').required('Full name is required'),
  email: yup.string().email('Enter a valid email').required('Email is required'),
  password: yup.string().min(8, 'Minimum 8 characters').required('Password is required'),
});

export function LoginScreen({ navigation }: { navigation: { navigate: (s: string) => void } }) {
  const login = useAuthStore((s) => s.login);
  const isLoading = useAuthStore((s) => s.isLoading);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (data: { email: string; password: string }) => {
    setErrorMsg(null);
    try {
      await login(data.email.trim(), data.password);
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { error?: { message?: string } } } })
        ?.response?.data?.error?.message;
      const netMsg = (err as { message?: string })?.message;
      setErrorMsg(apiMsg || netMsg || 'Unable to sign in. Please check your credentials.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.brandHeader}>
            <View style={[styles.logoHalo, SHADOWS.sm]}>
              <BrandLogo size={68} />
            </View>
            <Text style={styles.kicker}>WELCOME BACK</Text>
            <Text style={styles.brandTitle}>Chiya Puff</Text>
            <Text style={styles.tagline}>
              One cup. Two strangers. Endless possibilities.
            </Text>
          </View>

          <Card style={styles.formCard}>
            {errorMsg ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle-outline" size={16} color={COLORS.error} />
                <Text style={styles.bannerErrorText}>{errorMsg}</Text>
              </View>
            ) : null}

            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, value } }) => (
                <Input
                  label="Email address"
                  value={value}
                  onChangeText={onChange}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="you@example.com"
                  error={errors.email?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, value } }) => (
                <View style={styles.passwordGroup}>
                  <View style={styles.passwordLabelRow}>
                    <Text style={styles.inputLabel}>Password</Text>
                    <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')}>
                      <Text style={styles.forgotLink}>Forgot password?</Text>
                    </TouchableOpacity>
                  </View>
                  <View
                    style={[
                      styles.passwordWrap,
                      errors.password?.message ? { borderColor: COLORS.error } : null,
                    ]}
                  >
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      secureTextEntry={!showPassword}
                      placeholder="Enter your password"
                      placeholderTextColor={COLORS.textSecondary}
                      style={styles.passwordInput}
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword((v) => !v)}
                      hitSlop={8}
                      accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    >
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={19}
                        color={COLORS.textSecondary}
                      />
                    </TouchableOpacity>
                  </View>
                  {errors.password?.message ? (
                    <Text style={styles.errorText}>{errors.password.message}</Text>
                  ) : null}
                </View>
              )}
            />

            <Button
              title="Sign in"
              icon="arrow-forward"
              onPress={handleSubmit(onSubmit)}
              loading={isLoading}
              style={{ marginTop: 6, minHeight: 50 }}
            />
          </Card>

          <View style={styles.footerRow}>
            <Text style={styles.linkText}>New to Chiya Puff?</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('Register')}
              style={styles.createPill}
            >
              <Text style={styles.linkBold}>Create account</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function RegisterScreen({ navigation }: { navigation: { navigate: (s: string) => void } }) {
  const registerUser = useAuthStore((s) => s.register);
  const isLoading = useAuthStore((s) => s.isLoading);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data: { fullName: string; email: string; password: string }) => {
    setErrorMsg(null);
    try {
      await registerUser(data.fullName.trim(), data.email.trim(), data.password);
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { error?: { message?: string } } } })
        ?.response?.data?.error?.message;
      const netMsg = (err as { message?: string })?.message;
      setErrorMsg(apiMsg || netMsg || 'Registration failed. Please try again.');
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.brandHeader}>
          <BrandLogo size={56} />
          <Text style={styles.kicker}>GET STARTED</Text>
          <Text style={styles.brandTitle}>Join Chiya Puff</Text>
          <Text style={styles.tagline}>
            Meaningful offline conversations with builders, founders, and thinkers.
          </Text>
        </View>

        <Card style={styles.formCard}>
          {errorMsg ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={16} color={COLORS.error} />
              <Text style={styles.bannerErrorText}>{errorMsg}</Text>
            </View>
          ) : null}

          <Controller
            control={control}
            name="fullName"
            render={({ field: { onChange, value } }) => (
              <Input
                label="Full name"
                value={value}
                onChangeText={onChange}
                placeholder="Aarav Sharma"
                error={errors.fullName?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="email"
            render={({ field: { onChange, value } }) => (
              <Input
                label="Email address"
                value={value}
                onChangeText={onChange}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="you@example.com"
                error={errors.email?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="password"
            render={({ field: { onChange, value } }) => (
              <Input
                label="Password (8+ characters)"
                value={value}
                onChangeText={onChange}
                secureTextEntry
                placeholder="Create a strong password"
                error={errors.password?.message}
              />
            )}
          />

          <Button title="Create account" onPress={handleSubmit(onSubmit)} loading={isLoading} />
        </Card>

        <TouchableOpacity style={styles.centerLink} onPress={() => navigation.navigate('Login')}>
          <Text style={styles.linkText}>
            Already have an account? <Text style={styles.linkBold}>Sign in</Text>
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function ForgotPasswordScreen({ navigation }: { navigation: { goBack: () => void } }) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sentModal, setSentModal] = useState(false);

  const handleReset = async () => {
    if (!email.trim()) return;
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email: email.trim() });
      setSentModal(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, styles.scroll]}>
      <Text style={styles.brandTitle}>Reset password</Text>
      <Text style={[styles.tagline, { marginBottom: SPACING.lg, textAlign: 'left' }]}>
        Enter your account email and we will send a reset token.
      </Text>
      <Card>
        <Input
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="you@example.com"
        />
        <Button title="Send reset instructions" onPress={handleReset} loading={loading} />
      </Card>

      <CustomModal
        visible={sentModal}
        title="Check your email"
        message="If an account exists, password reset instructions have been sent."
        icon="mail-outline"
        confirmText="Done"
        cancelText={null}
        onConfirm={() => {
          setSentModal(false);
          navigation.goBack();
        }}
        onClose={() => {
          setSentModal(false);
          navigation.goBack();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: SPACING.lg },
  brandHeader: { marginBottom: 22, alignItems: 'center' },
  logoHalo: {
    padding: 6,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  kicker: {
    fontFamily: FONTS.sansBold,
    fontSize: 10,
    letterSpacing: 1.4,
    color: COLORS.accent,
    marginBottom: 4,
  },
  brandTitle: { ...TYPOGRAPHY.display, color: COLORS.dark, textAlign: 'center' },
  tagline: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 280,
  },
  formCard: { padding: 22, marginBottom: 0, borderRadius: RADIUS.xl },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.errorSoft,
    padding: 12,
    borderRadius: RADIUS.md,
    marginBottom: 14,
  },
  bannerErrorText: {
    flex: 1,
    color: COLORS.error,
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
  },
  passwordGroup: { marginBottom: 14 },
  passwordLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  inputLabel: { fontFamily: FONTS.sansSemiBold, fontSize: 13, color: COLORS.dark },
  forgotLink: { fontFamily: FONTS.sansSemiBold, fontSize: 12, color: COLORS.accent },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    paddingHorizontal: 14,
    gap: 8,
  },
  passwordInput: {
    flex: 1,
    fontFamily: FONTS.sansRegular,
    fontSize: 14.5,
    color: COLORS.dark,
  },
  errorText: {
    marginTop: 5,
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.error,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 22,
    gap: 8,
  },
  createPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  centerLink: { alignItems: 'center', marginTop: SPACING.lg },
  linkText: { fontFamily: FONTS.sansRegular, color: COLORS.textSecondary, fontSize: 14 },
  linkBold: { fontFamily: FONTS.sansBold, color: COLORS.primary, fontSize: 13.5 },
});
