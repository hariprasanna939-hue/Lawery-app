import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
} from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, ShieldCheck, AlertCircle, UserPlus, LogIn } from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/store/AuthContext';
import { colors, spacing, typography, radii, shadows } from '@/theme';

const authFormSchema = z
  .object({
    isSignUp: z.boolean(),
    fullName: z.string().optional(),
    firmName: z.string().optional(),
    email: z.string().email('Please enter a valid email address'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
  })
  .superRefine((data, ctx) => {
    if (data.isSignUp) {
      if (!data.fullName || data.fullName.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['fullName'],
          message: 'Full name is required (min 2 characters)',
        });
      }
      if (!data.firmName || data.firmName.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['firmName'],
          message: 'Firm or Chambers name is required',
        });
      }
    }
  });

type AuthFormData = z.infer<typeof authFormSchema>;

export default function LoginScreen() {
  const { loginWithEmail, register, loginWithGoogle, error: authError, clearError } = useAuth();
  const [isSignUp, setIsSignUp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<AuthFormData>({
    resolver: zodResolver(authFormSchema),
    defaultValues: {
      isSignUp: false,
      fullName: '',
      firmName: '',
      email: '',
      password: '',
    },
  });

  const toggleMode = (signUp: boolean) => {
    setIsSignUp(signUp);
    setValue('isSignUp', signUp);
    clearError();
  };

  const onSubmit = async (data: AuthFormData) => {
    setIsSubmitting(true);
    clearError();
    try {
      if (isSignUp) {
        await register(data.email, data.password, data.fullName, data.firmName);
      } else {
        await loginWithEmail(data.email, data.password);
      }
    } catch {
      // Handled by context error state
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsSubmitting(true);
    clearError();
    try {
      await loginWithGoogle();
    } catch {
      // Handled by context error state
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScreenContainer scrollable contentContainerStyle={styles.scrollContent}>
      {/* Brand Header */}
      <View style={styles.brandBar}>
        <View style={styles.logoRow}>
          <View style={styles.logoBadge}>
            <Image
              source={require('../../assets/images/favicon.png')}
              style={styles.logo}
              resizeMode="contain"
            />
          </View>
          <View>
            <Text style={styles.brandTitle}>AdvocateCaseHub</Text>
            <Text style={styles.brandTagline}>Legal Practice Workspace</Text>
          </View>
        </View>
        <View style={styles.brandLinks}>
          <TouchableOpacity
            style={styles.navPill}
            onPress={() => Alert.alert('Support', 'Contact support at support@advocatecasehub.com')}
          >
            <Text style={styles.navLink}>Support</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.navPill}
            onPress={() => Alert.alert('Privacy', 'AdvocateCaseHub utilizes enterprise 256-bit AES encryption.')}
          >
            <Text style={styles.navLink}>Privacy</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Dark Plum Welcome Banner */}
      <View style={styles.heroBanner}>
        <View style={styles.heroBadge}>
          <ShieldCheck size={13} color={colors.lavenderSoft} />
          <Text style={styles.heroBadgeText}>CHAMBERS & COUNSEL</Text>
        </View>
        <Text style={styles.heroHeading}>
          {isSignUp ? 'Set up your chambers' : 'Welcome back, Counsel'}
        </Text>
        <Text style={styles.heroSubtext}>
          {isSignUp
            ? 'Manage cases, clients, hearings, and evidence in one secure place.'
            : 'Access your active docket, upcoming hearings, and client records.'}
        </Text>
      </View>

      {/* Auth Card */}
      <View style={styles.authCard}>
        {/* Mode Switch Tabs */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tabButton, !isSignUp && styles.tabButtonActive]}
            onPress={() => toggleMode(false)}
          >
            <LogIn size={16} color={!isSignUp ? colors.textInverse : colors.textSecondary} style={{ marginRight: 6 }} />
            <Text style={[styles.tabText, !isSignUp && styles.tabTextActive]}>Sign In</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, isSignUp && styles.tabButtonActive]}
            onPress={() => toggleMode(true)}
          >
            <UserPlus size={16} color={isSignUp ? colors.textInverse : colors.textSecondary} style={{ marginRight: 6 }} />
            <Text style={[styles.tabText, isSignUp && styles.tabTextActive]}>Create Account</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.header}>
          <Text style={styles.title}>{isSignUp ? 'Create Account' : 'Welcome back'}</Text>
          <Text style={styles.subtitle}>
            {isSignUp
              ? 'Join your firm’s secure legal workspace'
              : 'Secure access to your legal workspace'}
          </Text>
        </View>

        {/* Error Banner */}
        {authError && (
          <View style={styles.errorBanner}>
            <AlertCircle size={18} color={colors.destructive} style={{ marginRight: spacing.xs }} />
            <Text style={styles.errorBannerText}>{authError}</Text>
          </View>
        )}

        {/* Full Name Field (Sign Up only) */}
        {isSignUp && (
          <Controller
            control={control}
            name="fullName"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Full Name"
                placeholder="Advocate Rajesh Sharma"
                autoCapitalize="words"
                value={value}
                onBlur={onBlur}
                onChangeText={(text) => {
                  clearError();
                  onChange(text);
                }}
                error={errors.fullName?.message}
              />
            )}
          />
        )}

        {/* Firm / Chambers Name Field (Sign Up only) */}
        {isSignUp && (
          <Controller
            control={control}
            name="firmName"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Law Firm / Chambers"
                placeholder="Sharma & Associates Law Offices"
                autoCapitalize="words"
                value={value}
                onBlur={onBlur}
                onChangeText={(text) => {
                  clearError();
                  onChange(text);
                }}
                error={errors.firmName?.message}
              />
            )}
          />
        )}

        {/* Email Field */}
        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Email Address"
              placeholder="name@firm.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={value}
              onBlur={onBlur}
              onChangeText={(text) => {
                clearError();
                onChange(text);
              }}
              error={errors.email?.message}
            />
          )}
        />

        {/* Password Field */}
        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Password"
              placeholder="Enter password (min 6 chars)"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              value={value}
              onBlur={onBlur}
              onChangeText={(text) => {
                clearError();
                onChange(text);
              }}
              error={errors.password?.message}
              rightIcon={
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  {showPassword ? (
                    <EyeOff size={18} color={colors.textSecondary} />
                  ) : (
                    <Eye size={18} color={colors.textSecondary} />
                  )}
                </TouchableOpacity>
              }
            />
          )}
        />

        {!isSignUp && (
          <TouchableOpacity
            style={styles.forgotPasswordButton}
            onPress={() =>
              Alert.alert(
                'Reset Password',
                'Please enter your registered firm email address to receive password reset instructions.'
              )
            }
          >
            <Text style={styles.forgotPasswordText}>Forgot password?</Text>
          </TouchableOpacity>
        )}

        {/* Submit Button */}
        <Button
          title={isSignUp ? 'Create Account & Sign In' : 'Sign in to Dashboard'}
          variant="primary"
          size="lg"
          loading={isSubmitting}
          onPress={() => handleSubmit(onSubmit)()}
          style={styles.actionButton}
        />

        {/* Social Divider */}
        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or continue with</Text>
          <View style={styles.dividerLine} />
        </View>

        {/* Google OAuth Button */}
        <Button
          title="Continue with Google"
          variant="outline"
          size="lg"
          onPress={handleGoogleSignIn}
        />

        {/* Switch Mode Footer */}
        <View style={styles.requestAccessRow}>
          <Text style={styles.requestAccessText}>
            {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
          </Text>
          <TouchableOpacity onPress={() => toggleMode(!isSignUp)}>
            <Text style={styles.requestAccessLink}>
              {isSignUp ? 'Sign In' : 'Create Account'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Footer */}
      <View style={styles.footer}>
        <ShieldCheck size={16} color={colors.textSecondary} style={{ marginRight: 6 }} />
        <Text style={styles.footerText}>Enterprise Grade Legal Infrastructure</Text>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: spacing.xl,
  },
  brandBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.base,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  logoBadge: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  logo: {
    width: 22,
    height: 22,
  },
  brandTitle: {
    fontSize: typography.sizes.bodyLg,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  brandTagline: {
    fontSize: typography.sizes.micro,
    color: colors.textSecondary,
    fontWeight: typography.weights.medium,
  },
  brandLinks: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  navPill: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  navLink: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.semibold,
    color: colors.textSecondary,
  },
  heroBanner: {
    backgroundColor: colors.primaryDark,
    borderRadius: radii.xl,
    padding: spacing.lg,
    marginBottom: spacing.md,
    ...shadows.hover,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    backgroundColor: 'rgba(226, 221, 231, 0.14)',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    marginBottom: spacing.sm,
  },
  heroBadgeText: {
    fontSize: typography.sizes.micro,
    fontWeight: typography.weights.bold,
    color: colors.lavenderSoft,
    letterSpacing: 0.7,
  },
  heroHeading: {
    fontSize: typography.sizes.heading,
    fontWeight: typography.weights.bold,
    color: colors.textInverse,
    letterSpacing: -0.4,
  },
  heroSubtext: {
    fontSize: typography.sizes.bodySm,
    color: colors.lavenderSoft,
    marginTop: spacing.xs,
    lineHeight: 19,
  },
  authCard: {
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.full,
    padding: 4,
    marginBottom: spacing.lg,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm + 1,
    borderRadius: radii.full,
  },
  tabButtonActive: {
    backgroundColor: colors.primaryDark,
    ...shadows.sm,
  },
  tabText: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.medium,
    color: colors.textSecondary,
  },
  tabTextActive: {
    color: colors.textInverse,
    fontWeight: typography.weights.semibold,
  },
  header: {
    marginBottom: spacing.lg,
  },
  title: {
    fontSize: typography.sizes.heading,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: typography.sizes.bodySm,
    color: colors.textSecondary,
    marginTop: spacing.xxs,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.destructiveLight,
    borderColor: colors.destructiveBorder,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  errorBannerText: {
    flex: 1,
    fontSize: typography.sizes.caption,
    color: colors.destructiveForeground,
    fontWeight: typography.weights.medium,
  },
  forgotPasswordButton: {
    alignSelf: 'flex-end',
    marginBottom: spacing.lg,
  },
  forgotPasswordText: {
    fontSize: typography.sizes.bodySm,
    color: colors.primary,
    fontWeight: typography.weights.medium,
  },
  actionButton: {
    marginBottom: spacing.base,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.base,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    paddingHorizontal: spacing.sm,
  },
  requestAccessRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  requestAccessText: {
    fontSize: typography.sizes.bodySm,
    color: colors.textSecondary,
  },
  requestAccessLink: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.semibold,
    color: colors.primary,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xl,
  },
  footerText: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
