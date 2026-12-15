import React from 'react';
import {ActivityIndicator, Pressable, StyleSheet, Text} from 'react-native';
import {colors} from '../theme/colors';
import {fonts} from '../theme/typography';

type Props = {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'outline' | 'danger';
};

export default function PrimaryButton({title, onPress, loading, disabled, variant = 'primary'}: Props) {
  const outline = variant === 'outline';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({pressed}) => [
        styles.button,
        outline && styles.outline,
        variant === 'danger' && styles.danger,
        pressed && !disabled && !loading && styles.pressed,
        (disabled || loading) && styles.dim,
      ]}>
      {loading ? (
        <ActivityIndicator color={outline ? colors.primary : colors.surface} />
      ) : (
        <Text numberOfLines={1} style={[styles.text, outline && styles.outlineText]}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.primary,
    paddingHorizontal: 18,
    shadowColor: colors.primaryDark,
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 2,
  },
  outline: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderDark,
    shadowOpacity: 0,
    elevation: 0,
  },
  danger: {
    backgroundColor: colors.danger,
    shadowColor: colors.danger,
  },
  pressed: {
    opacity: 0.88,
    transform: [{scale: 0.99}],
  },
  dim: {
    opacity: 0.55,
  },
  text: {
    color: colors.surface,
    fontFamily: fonts.semibold,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 0.1,
    textAlign: 'center',
    includeFontPadding: false,
  },
  outlineText: {
    color: colors.textMid,
  },
});
