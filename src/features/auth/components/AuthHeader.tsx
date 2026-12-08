import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { AppText, IconButton, Logo } from '../../../components/ui';
import { spacing } from '../../../theme';
import { t } from '../../../i18n/setup';

export type AuthHeaderProps = {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  showLogo?: boolean;
  /** Overrides the back button — a multi-step form steps back before leaving. */
  onBack?: () => void;
};

/** Back button, optional wordmark, then the screen's title block. */
function AuthHeaderBase({ title, subtitle, eyebrow, showLogo = false, onBack }: AuthHeaderProps) {
  const navigation = useNavigation();

  return (
    <View style={styles.wrapper}>
      {onBack || navigation.canGoBack() ? (
        <IconButton
          name="arrowLeft"
          accessibilityLabel={t('reservationPage.goBack')}
          variant="outline"
          onPress={onBack ?? navigation.goBack}
        />
      ) : null}

      {showLogo ? <Logo size={58} elevated /> : null}

      <View style={styles.titleBlock}>
        {eyebrow ? (
          <AppText variant="eyebrow" color="textAccent">
            {eyebrow}
          </AppText>
        ) : null}
        <AppText variant="display">{title}</AppText>
        {subtitle ? (
          <AppText variant="body" color="textMuted">
            {subtitle}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.lg, paddingTop: spacing.sm },
  titleBlock: { gap: spacing.xs },
});

export const AuthHeader = memo(AuthHeaderBase);
