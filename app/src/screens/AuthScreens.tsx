import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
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

const REMEMBERED_EMAIL_KEY = 'chiya_guff_remembered_email';

const loginSchema = yup.object({
  email: yup.string().email('Enter a valid email').required('Email is required'),
  password: yup.string().required('Password is required'),
});

const registerSchema = yup.object({
  fullName: yup.string().min(2, 'Enter your full name').required('Full name is required'),
  email: yup.string().email('Enter a valid email').required('Email is required'),
  password: yup.string().min(8, 'Minimum 8 characters').required('Password is required'),
});

function getPasswordStrength(password: string): {
  score: number;
  label: string;
  color: string;
} {
  if (!password) return { score: 0, label: '', color: COLORS.border };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) return { score: 1, label: 'Weak', color: COLORS.error };
  if (score === 2) return { score: 2, label: 'Fair', color: COLORS.accent };
  if (score === 3) return { score: 3, label: 'Good', color: '#2E8B57' };
  return { score: 4, label: 'Strong', color: COLORS.success };
}

function PasswordStrengthMeter({ password }: { password: string }) {
  if (!password) return null;
  const { score, label, color } = getPasswordStrength(password);
  return (
    <View style={styles.strengthWrap}>
      <View style={styles.strengthBars}>
        {[1, 2, 3, 4].map((step) => (
          <View
            key={step}
            style={[
              styles.strengthBar,
              { backgroundColor: step <= score ? color : COLORS.border },
            ]}
          />
        ))}
      </View>
      <Text style={[styles.strengthLabel, { color }]}>{label}</Text>
    </View>
  );
}

export function LoginScreen({ navigation }: { navigation: { navigate: (s: string) => void } }) {
  const login = useAuthStore((s) => s.login);
  const isLoading = useAuthStore((s) => s.isLoading);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(true);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [verifyToken, setVerifyToken] = useState('');
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  useEffect(() => {
    let mounted = true;
    SecureStore.getItemAsync(REMEMBERED_EMAIL_KEY)
      .then((saved) => {
        if (mounted && saved) {
          setValue('email', saved);
          setRememberEmail(true);
        }
      })
      .catch(() => {
        // ignore storage read errors
      });
    return () => {
      mounted = false;
    };
  }, [setValue]);

  const onSubmit = async (data: { email: string; password: string }) => {
    setErrorMsg(null);
    const normalizedEmail = data.email.trim();
    try {
      if (rememberEmail) {
        await SecureStore.setItemAsync(REMEMBERED_EMAIL_KEY, normalizedEmail);
      } else {
        await SecureStore.deleteItemAsync(REMEMBERED_EMAIL_KEY);
      }
      await login(normalizedEmail, data.password);
    } catch (err: unknown) {
      const errObj = err as {
        response?: { data?: { error?: { message?: string } } };
      };
      const apiMsg = errObj?.response?.data?.error?.message;
      const isNetworkOrTimeout = !errObj?.response;
      setErrorMsg(
        apiMsg ||
          (isNetworkOrTimeout
            ? 'Unable to connect right now. Please check your internet connection and try again.'
            : 'Unable to sign in. Please check your email and password.'),
      );
    }
  };

  const handleVerifyEmail = async () => {
    const token = verifyToken.trim();
    if (!token) {
      setVerifyFeedback({ type: 'error', text: 'Enter the verification token from your email.' });
      return;
    }
    setVerifyLoading(true);
    setVerifyFeedback(null);
    try {
      await api.post('/auth/verify-email', { token });
      setVerifyFeedback({
        type: 'success',
        text: 'Email verified! You can now sign in to your account.',
      });
      setVerifyToken('');
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { error?: { message?: string } } } })
        ?.response?.data?.error?.message;
      setVerifyFeedback({
        type: 'error',
        text: apiMsg || 'Invalid or expired verification token.',
      });
    } finally {
      setVerifyLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.container} behavior="padding">
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets
        >
          <View style={styles.brandHeader}>
            <View style={[styles.logoHalo, SHADOWS.sm]}>
              <BrandLogo size={68} />
            </View>
            <Text style={styles.kicker}>WELCOME BACK</Text>
            <Text style={styles.brandTitle}>Cup of Tea</Text>
            <Text style={styles.tagline}>
              One cup. Real conversations.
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
                  onChangeText={(text) => {
                    if (errorMsg) setErrorMsg(null);
                    onChange(text);
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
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
                      ref={passwordRef}
                      value={value}
                      onChangeText={(text) => {
                        if (errorMsg) setErrorMsg(null);
                        onChange(text);
                      }}
                      secureTextEntry={!showPassword}
                      textContentType="password"
                      returnKeyType="go"
                      onSubmitEditing={() => {
                        void handleSubmit(onSubmit)();
                      }}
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

            <View style={styles.optionsRow}>
              <TouchableOpacity
                style={styles.rememberRow}
                onPress={() => setRememberEmail((prev) => !prev)}
                activeOpacity={0.75}
              >
                <View style={[styles.checkbox, rememberEmail && styles.checkboxChecked]}>
                  {rememberEmail ? (
                    <Ionicons name="checkmark" size={13} color={COLORS.surface} />
                  ) : null}
                </View>
                <Text style={styles.rememberText}>Remember email</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setVerifyFeedback(null);
                  setVerifyModalOpen(true);
                }}
              >
                <Text style={styles.verifyLink}>Verify email</Text>
              </TouchableOpacity>
            </View>

            <Button
              title="Sign in"
              icon="arrow-forward"
              onPress={handleSubmit(onSubmit)}
              loading={isLoading}
              style={{ marginTop: 10, minHeight: 50 }}
            />
          </Card>

          <View style={styles.footerRow}>
            <Text style={styles.linkText}>New to Cup of Tea?</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('Register')}
              style={styles.createPill}
            >
              <Text style={styles.linkBold}>Create account</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={verifyModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setVerifyModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconWrap}>
              <Ionicons name="shield-checkmark-outline" size={26} color={COLORS.primary} />
            </View>
            <Text style={styles.modalTitle}>Verify your email</Text>
            <Text style={styles.modalSubtitle}>
              Paste the verification token sent to your inbox to activate full account trust.
            </Text>
            <View style={{ width: '100%' }}>
              <Input
                label="Verification token"
                value={verifyToken}
                onChangeText={setVerifyToken}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="Paste token here"
              />
            </View>
            {verifyFeedback ? (
              <Text
                style={[
                  styles.feedbackText,
                  {
                    color:
                      verifyFeedback.type === 'success' ? COLORS.success : COLORS.error,
                  },
                ]}
              >
                {verifyFeedback.text}
              </Text>
            ) : null}
            <View style={styles.modalActions}>
              <Button
                title="Close"
                variant="outline"
                onPress={() => setVerifyModalOpen(false)}
                style={{ flex: 1 }}
              />
              <Button
                title="Verify"
                onPress={() => {
                  void handleVerifyEmail();
                }}
                loading={verifyLoading}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

export function RegisterScreen({ navigation }: { navigation: { navigate: (s: string) => void } }) {
  const registerUser = useAuthStore((s) => s.register);
  const isLoading = useAuthStore((s) => s.isLoading);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const emailRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const {
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
    },
  });

  const watchedPassword = watch('password');

  const onSubmit = async (data: { fullName: string; email: string; password: string }) => {
    setErrorMsg(null);
    try {
      await registerUser(data.fullName.trim(), data.email.trim(), data.password);
    } catch (err: unknown) {
      const errObj = err as {
        response?: { data?: { error?: { message?: string } } };
      };
      const apiMsg = errObj?.response?.data?.error?.message;
      const isNetworkOrTimeout = !errObj?.response;
      setErrorMsg(
        apiMsg ||
          (isNetworkOrTimeout
            ? 'Unable to connect right now. Please check your internet connection and try again.'
            : 'Registration failed. Please try again.'),
      );
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.container} behavior="padding">
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets
        >
          <View style={styles.brandHeader}>
            <BrandLogo size={56} />
            <Text style={styles.kicker}>GET STARTED</Text>
            <Text style={styles.brandTitle}>Join Cup of Tea</Text>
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
                  onChangeText={(text) => {
                    if (errorMsg) setErrorMsg(null);
                    onChange(text);
                  }}
                  returnKeyType="next"
                  onSubmitEditing={() => emailRef.current?.focus()}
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
                  ref={emailRef}
                  label="Email address"
                  value={value}
                  onChangeText={(text) => {
                    if (errorMsg) setErrorMsg(null);
                    onChange(text);
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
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
                  <Text style={[styles.inputLabel, { marginBottom: 6 }]}>
                    Password (8+ characters)
                  </Text>
                  <View
                    style={[
                      styles.passwordWrap,
                      errors.password?.message ? { borderColor: COLORS.error } : null,
                    ]}
                  >
                    <TextInput
                      ref={passwordRef}
                      value={value}
                      onChangeText={(text) => {
                        if (errorMsg) setErrorMsg(null);
                        onChange(text);
                      }}
                      secureTextEntry={!showPassword}
                      returnKeyType="go"
                      onSubmitEditing={() => {
                        void handleSubmit(onSubmit)();
                      }}
                      placeholder="Create a strong password"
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
                  <PasswordStrengthMeter password={watchedPassword} />
                  {errors.password?.message ? (
                    <Text style={styles.errorText}>{errors.password.message}</Text>
                  ) : null}
                </View>
              )}
            />

            <Button
              title="Create account"
              icon="sparkles-outline"
              onPress={handleSubmit(onSubmit)}
              loading={isLoading}
              style={{ marginTop: 4, minHeight: 50 }}
            />
          </Card>

          <TouchableOpacity style={styles.centerLink} onPress={() => navigation.navigate('Login')}>
            <Text style={styles.linkText}>
              Already have an account? <Text style={styles.linkBold}>Sign in</Text>
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function ForgotPasswordScreen({ navigation }: { navigation: { goBack: () => void } }) {
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneModal, setDoneModal] = useState(false);

  const handleRequestReset = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email: trimmedEmail });
      setStep('reset');
    } catch (err: unknown) {
      const errObj = err as { response?: { data?: { error?: { message?: string } } } };
      const apiMsg = errObj?.response?.data?.error?.message;
      setErrorMsg(
        apiMsg ||
          (!errObj?.response
            ? 'Unable to connect right now. Please check your internet connection.'
            : 'Could not send reset instructions. Please try again.'),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteReset = async () => {
    if (!token.trim()) {
      setErrorMsg('Enter the reset token from your email.');
      return;
    }
    if (newPassword.length < 8) {
      setErrorMsg('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setErrorMsg(null);
    setLoading(true);
    try {
      await api.post('/auth/reset-password', {
        token: token.trim(),
        newPassword,
        ...(email.trim() ? { email: email.trim() } : {}),
      });
      setDoneModal(true);
    } catch (err: unknown) {
      const errObj = err as { response?: { data?: { error?: { message?: string } } } };
      const apiMsg = errObj?.response?.data?.error?.message;
      setErrorMsg(apiMsg || 'Invalid or expired reset token.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.container} behavior="padding">
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets
        >
          <Text style={styles.kicker}>ACCOUNT RECOVERY</Text>
          <Text style={[styles.brandTitle, { textAlign: 'left' }]}>
            {step === 'request' ? 'Reset password' : 'Set new password'}
          </Text>
          <Text style={[styles.tagline, { marginBottom: SPACING.lg, textAlign: 'left' }]}>
            {step === 'request'
              ? 'Enter your account email and we will send you a password reset token.'
              : 'Paste the reset token from your email and choose a strong new password.'}
          </Text>

          <Card style={styles.formCard}>
            {errorMsg ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle-outline" size={16} color={COLORS.error} />
                <Text style={styles.bannerErrorText}>{errorMsg}</Text>
              </View>
            ) : null}

            {step === 'request' ? (
              <>
                <Input
                  label="Email address"
                  value={email}
                  onChangeText={(text) => {
                    if (errorMsg) setErrorMsg(null);
                    setEmail(text);
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  placeholder="you@example.com"
                />
                <Button
                  title="Send reset instructions"
                  icon="mail-outline"
                  onPress={handleRequestReset}
                  loading={loading}
                />
                <TouchableOpacity
                  style={[styles.centerLink, { marginTop: SPACING.md }]}
                  onPress={() => {
                    setErrorMsg(null);
                    setStep('reset');
                  }}
                >
                  <Text style={styles.forgotLink}>Already have a reset token?</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Input
                  label="Reset token"
                  value={token}
                  onChangeText={(text) => {
                    if (errorMsg) setErrorMsg(null);
                    setToken(text);
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="Paste reset token"
                />

                <View style={styles.passwordGroup}>
                  <Text style={[styles.inputLabel, { marginBottom: 6 }]}>New password</Text>
                  <View style={styles.passwordWrap}>
                    <TextInput
                      value={newPassword}
                      onChangeText={(text) => {
                        if (errorMsg) setErrorMsg(null);
                        setNewPassword(text);
                      }}
                      secureTextEntry={!showPassword}
                      placeholder="Minimum 8 characters"
                      placeholderTextColor={COLORS.textSecondary}
                      style={styles.passwordInput}
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword((v) => !v)}
                      hitSlop={8}
                    >
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={19}
                        color={COLORS.textSecondary}
                      />
                    </TouchableOpacity>
                  </View>
                  <PasswordStrengthMeter password={newPassword} />
                </View>

                <Input
                  label="Confirm new password"
                  value={confirmPassword}
                  onChangeText={(text) => {
                    if (errorMsg) setErrorMsg(null);
                    setConfirmPassword(text);
                  }}
                  secureTextEntry={!showPassword}
                  placeholder="Re-enter new password"
                />

                <Button
                  title="Update password"
                  icon="checkmark-circle-outline"
                  onPress={handleCompleteReset}
                  loading={loading}
                />

                <TouchableOpacity
                  style={[styles.centerLink, { marginTop: SPACING.md }]}
                  onPress={() => {
                    setErrorMsg(null);
                    setStep('request');
                  }}
                >
                  <Text style={styles.linkText}>Request a new token</Text>
                </TouchableOpacity>
              </>
            )}
          </Card>

          <CustomModal
            visible={doneModal}
            title="Password updated"
            message="Your password has been reset. You can now sign in with your new credentials."
            icon="checkmark-circle-outline"
            confirmText="Back to Sign in"
            cancelText={null}
            onConfirm={() => {
              setDoneModal(false);
              navigation.goBack();
            }}
            onClose={() => {
              setDoneModal(false);
              navigation.goBack();
            }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: SPACING.lg },
  brandHeader: { marginBottom: 20, alignItems: 'center' },
  logoHalo: {
    padding: 6,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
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
    maxWidth: 290,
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
  strengthWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 7,
  },
  strengthBars: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
  },
  strengthBar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  strengthLabel: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11,
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.4,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  rememberText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    color: COLORS.textSecondary,
  },
  verifyLink: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12.5,
    color: COLORS.primary,
  },
  errorText: {
    marginTop: 5,
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.error,
  },
  feedbackText: {
    marginTop: 6,
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    textAlign: 'center',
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.52)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.dark,
    textAlign: 'center',
  },
  modalSubtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 14,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 12,
  },
});
