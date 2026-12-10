import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Animated, { FadeInLeft, FadeInRight } from 'react-native-reanimated';

import { AuthFormScreen } from '../components/AuthFormScreen';
import { AuthHeader } from '../components/AuthHeader';
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter';
import { AppText, Button, Checkbox, PhoneField, TextField } from '../../../components/ui';
import { spacing } from '../../../theme';
import { useForm, type ValidationSchema } from '../../../hooks/useForm';
import {
  compose,
  email as validateEmail,
  matches,
  minLength,
  required,
} from '../../../utils/validation';
import { DEFAULT_COUNTRY, joinPhone, PHONE_COUNTRIES, phoneProblem } from '../../../utils/phone';
import { useAppDispatch } from '../../../store/hooks';
import type { AuthStackParamList } from '../../../navigation/types';
import { useSignUpMutation } from '../api/authApi';
import { sessionStarted } from '../authSlice';
import { t } from '../../../i18n/setup';

type Navigation = NativeStackNavigationProp<AuthStackParamList>;

type Step = 'email' | 'details';

type EmailValues = { email: string };

type DetailsValues = {
  firstName: string;
  lastName: string;
  /** The country picked beside the phone field, by ISO code. */
  countryIso: string;
  /** The digits typed after that country's code. */
  phone: string;
  password: string;
  confirmPassword: string;
};

const countryOf = (iso: string) => PHONE_COUNTRIES.find(country => country.iso === iso) ?? DEFAULT_COUNTRY;

const PHONE_MESSAGES = { required: 'app.form.phoneRequired', invalid: 'app.form.phoneInvalid' } as const;

const emailSchema: ValidationSchema<EmailValues> = { email: validateEmail };

const detailsSchema: ValidationSchema<DetailsValues> = {
  firstName: required('app.form.firstNameRequired'),
  lastName: required('app.form.lastNameRequired'),
  phone: (value, values) => {
    const problem = phoneProblem(countryOf(values.countryIso).code, value);
    return problem ? t(PHONE_MESSAGES[problem]) : undefined;
  },
  password: compose(required('login.enterPassword'), minLength(8, 'app.form.passwordLength')),
  confirmPassword: matches<DetailsValues>('password', 'app.form.confirmRequired', 'signupFlow.mismatch'),
};

/**
 * Sign-up in two steps on one screen: the email first, then the account
 * details. Both live in one route so the back button (and Android's hardware
 * back) steps from details to email instead of leaving sign-up — and the email
 * already typed survives the trip back.
 */
export function SignUpScreen() {
  const navigation = useNavigation<Navigation>();
  const dispatch = useAppDispatch();
  const [signUp, { isLoading, error, reset }] = useSignUpMutation();
  const [step, setStep] = useState<Step>('email');
  // Which way the step change went, so the new step slides in from that side.
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const emailForm = useForm<EmailValues>({
    initialValues: { email: '' },
    schema: emailSchema,
    onSubmit: () => {
      setDirection('forward');
      setStep('details');
    },
  });

  const submit = useCallback(
    async (values: DetailsValues) => {
      const email = emailForm.values.email.trim();
      try {
        const { session } = await signUp({
          firstName: values.firstName,
          lastName: values.lastName,
          email,
          phone: joinPhone(countryOf(values.countryIso).code, values.phone),
          password: values.password,
          acceptedTerms,
        }).unwrap();

        if (session) {
          dispatch(sessionStarted(session));
          navigation.goBack();
          return;
        }

        // Created, but the automatic sign-in did not go through.
        navigation.replace('SignIn', {
          email,
          notice: t('app.auth.createdSignIn'),
        });
      } catch {
        // Shown under the form from the mutation's own `error`.
      }
    },
    [signUp, dispatch, navigation, emailForm.values.email, acceptedTerms],
  );

  const detailsForm = useForm<DetailsValues>({
    initialValues: {
      firstName: '',
      lastName: '',
      countryIso: DEFAULT_COUNTRY.iso,
      phone: '',
      password: '',
      confirmPassword: '',
    },
    schema: detailsSchema,
    onSubmit: submit,
  });

  const goBackToEmail = useCallback(() => {
    reset();
    setDirection('back');
    setStep('email');
  }, [reset]);

  // Android's hardware back follows the on-screen one.
  useEffect(() => {
    if (step !== 'details') {
      return undefined;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goBackToEmail();
      return true;
    });
    return () => subscription.remove();
  }, [step, goBackToEmail]);

  // A server error refers to the values as they were sent; clear it as soon as
  // the user edits anything, so a stale message never sits under a fixed form.
  const detailsField = useCallback(
    (field: keyof DetailsValues) => {
      const props = detailsForm.fieldProps(field);
      return {
        ...props,
        onChangeText: (text: string) => {
          if (error) {
            reset();
          }
          props.onChangeText(text);
        },
      };
    },
    [detailsForm, error, reset],
  );

  const entering = (direction === 'forward' ? FadeInRight : FadeInLeft).duration(240);

  const signInLink = (
    <Pressable
      accessibilityRole="button"
      onPress={() => navigation.replace('SignIn')}
      style={styles.switchLink}>
      <AppText variant="body" color="textMuted">
        {t('signupFlow.haveAccount')} <AppText variant="bodyStrong">{t('signupFlow.signIn')}</AppText>
      </AppText>
    </Pressable>
  );

  if (step === 'email') {
    return (
      <AuthFormScreen
        footer={
          <>
            <Button label={t('signupFlow.continue')} onPress={emailForm.handleSubmit} />
            {signInLink}
          </>
        }>
        <Animated.View key="email" entering={entering}>
          <AuthHeader
            showLanguage
            eyebrow={t('signupFlow.stepOf', { step: 1, total: 2 })}
            title={t('app.auth.createTitle')}
            subtitle={t('app.auth.emailIntro')}
          />

          <View style={styles.fields}>
            <TextField
              label={t('app.auth.email')}
              icon="mail"
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              onSubmitEditing={emailForm.handleSubmit}
              {...emailForm.fieldProps('email')}
            />
          </View>
        </Animated.View>
      </AuthFormScreen>
    );
  }

  return (
    <AuthFormScreen
      footer={
        <>
          <Checkbox
            checked={acceptedTerms}
            onChange={setAcceptedTerms}
            accessibilityLabel={t('signupFlow.agreement')}>
            <AppText variant="body" color="textMuted">
              {t('signupFlow.agreement')}
            </AppText>
          </Checkbox>

          <Button
            label={t('headings.signup.createAccount')}
            loading={isLoading}
            // Terms are a legal gate, so they block submission outright rather
            // than surfacing as a field error after the fact.
            disabled={!acceptedTerms || detailsForm.isSubmitting}
            style={styles.submit}
            onPress={detailsForm.handleSubmit}
          />
        </>
      }>
      <Animated.View key="details" entering={entering}>
        <AuthHeader
          eyebrow={t('signupFlow.stepOf', { step: 2, total: 2 })}
          title={t('app.auth.details')}
          subtitle={t('app.auth.signingUpAs', { email: emailForm.values.email.trim() })}
          onBack={goBackToEmail}
        />

        <View style={styles.fields}>
          <View style={styles.row}>
            <TextField
              label={t('signupFlow.firstName')}
              placeholder="Sara"
              autoComplete="given-name"
              textContentType="givenName"
              containerStyle={styles.rowItem}
              {...detailsField('firstName')}
            />
            <TextField
              label={t('signupFlow.lastName')}
              placeholder="Borg"
              autoComplete="family-name"
              textContentType="familyName"
              containerStyle={styles.rowItem}
              {...detailsField('lastName')}
            />
          </View>

          <PhoneField
            label={t('signupFlow.phone')}
            country={countryOf(detailsForm.values.countryIso)}
            onCountryChange={country => detailsForm.setValue('countryIso', country.iso)}
            placeholder="9931 8386"
            {...detailsField('phone')}
          />

          <View style={styles.passwordBlock}>
            <TextField
              label={t('signupFlow.password')}
              icon="lock"
              placeholder={t('app.auth.passwordHint')}
              secure
              autoComplete="new-password"
              textContentType="newPassword"
              {...detailsField('password')}
            />
            <PasswordStrengthMeter password={detailsForm.values.password} />
          </View>

          <TextField
            label={t('signupFlow.confirmPassword')}
            icon="lock"
            placeholder={t('signupFlow.confirmPlaceholder')}
            secure
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={acceptedTerms ? detailsForm.handleSubmit : undefined}
            {...detailsField('confirmPassword')}
          />

          {error ? (
            <AppText variant="caption" color="danger">
              {'message' in error ? String(error.message) : t('app.auth.createFailed')}
            </AppText>
          ) : null}
        </View>
      </Animated.View>
    </AuthFormScreen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: spacing.lg, paddingTop: spacing.xl },
  row: { flexDirection: 'row', gap: spacing.md },
  rowItem: { flex: 1 },
  passwordBlock: { gap: spacing.sm },
  submit: { marginTop: spacing.xs },
  switchLink: { alignItems: 'center', paddingVertical: spacing.sm },
});
