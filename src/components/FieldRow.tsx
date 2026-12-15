import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {colors} from '../theme/colors';
import {fonts} from '../theme/typography';

export default function FieldRow({label, value}: {label: string; value?: string | number | null}) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value || '-'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  label: {
    color: colors.muted,
    fontFamily: fonts.medium,
    fontSize: 11.5,
    lineHeight: 16,
    letterSpacing: 0.4,
    marginBottom: 3,
    textTransform: 'uppercase',
    includeFontPadding: false,
  },
  value: {
    color: colors.ink,
    fontFamily: fonts.medium,
    fontSize: 14.5,
    lineHeight: 20,
    includeFontPadding: false,
  },
});
