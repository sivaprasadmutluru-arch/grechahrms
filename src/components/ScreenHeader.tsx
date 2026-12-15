import React from 'react';
import {Pressable, StatusBar, StyleSheet, Text, View} from 'react-native';
import * as SafeArea from 'react-native-safe-area-context';
import Icon from './Icon';
import {colors} from '../theme/colors';
import {fonts} from '../theme/typography';

export function useSafeInsets() {
  try {
    if (typeof SafeArea.useSafeAreaInsets === 'function') {
      const insets = SafeArea.useSafeAreaInsets();
      if (insets) return insets;
    }
  } catch {
    // Fallback for unit tests that mount screens outside SafeAreaProvider.
  }
  return {top: 0, bottom: 0, left: 0, right: 0};
}

type ScreenHeaderProps = {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  onBack?: () => void;
  backAccessibilityLabel?: string;
  backDisabled?: boolean;
  leftIcon?: string;
  right?: React.ReactNode;
  bottom?: React.ReactNode;
  safeTop?: boolean;
};

export default function ScreenHeader({
  title,
  subtitle,
  eyebrow,
  onBack,
  backAccessibilityLabel = 'Back',
  backDisabled = false,
  leftIcon,
  right,
  bottom,
  safeTop = true,
}: ScreenHeaderProps) {
  const insets = useSafeInsets();

  return (
    <View style={[styles.container, {paddingTop: safeTop ? insets.top + 10 : 12}]}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} translucent={false} />
      <View style={styles.row}>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={backAccessibilityLabel}
            disabled={backDisabled}
            onPress={onBack}
            hitSlop={8}
            style={({pressed}) => [
              styles.backButton,
              pressed && styles.backButtonPressed,
              backDisabled && styles.disabled,
            ]}>
            <Icon name="chevron-back" size={20} color={colors.text} />
          </Pressable>
        ) : leftIcon ? (
          <View style={styles.leadingIcon}>
            <Icon name={leftIcon as any} size={19} color={colors.primary} />
          </View>
        ) : null}

        <View style={styles.copy}>
          {!!eyebrow && (
            <Text style={styles.eyebrow} numberOfLines={1}>
              {eyebrow}
            </Text>
          )}
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {!!subtitle && (
            <Text style={styles.subtitle} numberOfLines={2}>
              {subtitle}
            </Text>
          )}
        </View>

        {!!right && <View style={styles.right}>{right}</View>}
      </View>
      {!!bottom && <View style={styles.bottom}>{bottom}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: 16,
    paddingBottom: 13,
    shadowColor: colors.sidebar,
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 42,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  backButtonPressed: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primaryMuted,
    transform: [{scale: 0.96}],
  },
  disabled: {
    opacity: 0.45,
  },
  leadingIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontFamily: fonts.semibold,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 0.65,
    textTransform: 'uppercase',
    color: colors.primary,
    marginBottom: 2,
    includeFontPadding: false,
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 19,
    lineHeight: 24,
    letterSpacing: -0.25,
    color: colors.text,
    includeFontPadding: false,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
    marginTop: 2,
    includeFontPadding: false,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  bottom: {
    marginTop: 10,
  },
});
