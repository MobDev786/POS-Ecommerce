import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, I18nManager, Pressable, SectionList, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';

import { Screen, ScreenHeader } from '../../../components/layout';
import { AppText, Icon, SearchBar } from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing } from '../../../theme';
import { chooseLanguage } from '../../../i18n';
import { deviceLanguageTags } from '../../../i18n/deviceLanguage';
import { directionChange } from '../../../i18n/direction';
import { languageInfo } from '../../../i18n/languages';
import { languageSections, type PickerLanguage } from '../../../i18n/languagePicker';

/** A language's name in another language, where the phone's Intl knows it. */
function nameIn(language: string) {
  return (code: string) => {
    try {
      const DisplayNames = (Intl as unknown as { DisplayNames?: new (...args: unknown[]) => { of(code: string): string | undefined } }).DisplayNames;
      if (!DisplayNames) {
        return '';
      }
      const name = new DisplayNames([language], { type: 'language', fallback: 'none' }).of(code) ?? '';
      return name.charAt(0).toLocaleUpperCase(language) + name.slice(1);
    } catch {
      return '';
    }
  };
}

/**
 * Choose the app's language, as on the web: suggested languages first (the
 * current one and the phone's), then all of them; search by any name. A
 * language that reads the other way restarts the app to flip the layout.
 */
export function LanguageScreen() {
  const navigation = useNavigation();
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  const [switching, setSwitching] = useState<string | null>(null);
  const current = i18n.language;

  const sections = useMemo(
    () =>
      languageSections({ query, current, deviceTags: deviceLanguageTags(), nameIn: nameIn(current) })
        .filter(section => section.items.length > 0)
        .map(section => ({ ...section, data: section.items })),
    [query, current],
  );

  const pick = useCallback(
    async (code: string) => {
      if (switching) {
        return;
      }
      if (code === current) {
        navigation.goBack();
        return;
      }
      // A new language remounts every screen with the navigation state as it
      // was, so close the picker first or it comes back open. A language that
      // flips the layout restarts the app instead: show it while that happens.
      if (!directionChange(code, I18nManager.isRTL)) {
        navigation.goBack();
        chooseLanguage(code).catch(() => {});
        return;
      }
      setSwitching(code);
      const restarting = await chooseLanguage(code);
      if (!restarting) {
        navigation.goBack();
      }
    },
    [current, navigation, switching],
  );

  if (switching) {
    // The language's own name while the app switches (and maybe restarts).
    return (
      <Screen>
        <View style={styles.switching}>
          <AppText variant="h2">{languageInfo(switching)?.native}</AppText>
          <ActivityIndicator color={colors.primary} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen edges={['top']}>
      <ScreenHeader title={t('nav.chooseLanguage')} />
      <SearchBar
        placeholder={t('nav.searchLanguage')}
        value={query}
        onChangeText={setQuery}
        style={styles.search}
      />
      <SectionList
        sections={sections}
        keyExtractor={language => language.code}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.list}
        renderSectionHeader={({ section }) =>
          section.id === 'results' ? null : (
            <AppText variant="eyebrow" color="textMuted" style={styles.sectionTitle}>
              {section.id === 'suggested' ? t('nav.suggestedLanguages') : t('nav.allLanguages')}
            </AppText>
          )
        }
        renderItem={({ item }) => (
          <LanguageRow language={item} selected={item.code === current} onPress={pick} />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <AppText variant="bodyStrong" align="center">
              {t('nav.noLanguage')}
            </AppText>
            <AppText variant="caption" color="textMuted" align="center">
              {t('nav.noLanguageHint')}
            </AppText>
          </View>
        }
      />
    </Screen>
  );
}

function LanguageRow({
  language,
  selected,
  onPress,
}: {
  language: PickerLanguage;
  selected: boolean;
  onPress: (code: string) => void;
}) {
  return (
    <Pressable
      onPress={() => onPress(language.code)}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${language.native}, ${language.secondary}`}
      style={({ pressed }) => [styles.row, selected && styles.rowSelected, pressed && styles.rowPressed]}>
      <View style={styles.code}>
        <AppText variant="captionStrong" color="textMuted">
          {language.code.toUpperCase()}
        </AppText>
      </View>
      <View style={styles.names}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {language.native}
        </AppText>
        <AppText variant="caption" color="textMuted" numberOfLines={1}>
          {language.secondary}
        </AppText>
      </View>
      {selected ? <Icon name="check" size={20} color={colors.primary} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  search: { marginHorizontal: SCREEN_GUTTER, marginTop: spacing.sm },
  list: { paddingHorizontal: SCREEN_GUTTER, paddingBottom: spacing.xxl },
  sectionTitle: { marginTop: spacing.xl, marginBottom: spacing.sm, marginLeft: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
  },
  rowSelected: { backgroundColor: colors.surface },
  rowPressed: { opacity: 0.6 },
  code: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.border,
  },
  names: { flex: 1, gap: spacing.xxs },
  empty: { marginTop: spacing.xxl, gap: spacing.xs },
  switching: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
});
