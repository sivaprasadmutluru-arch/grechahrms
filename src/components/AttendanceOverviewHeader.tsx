import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import Icon from './Icon';
import {colors} from '../theme/colors';
import {fonts} from '../theme/typography';

export default function AttendanceOverviewHeader({statusText, online}: {statusText: string; online: boolean}) {
  return (
    <View style={styles.header} testID="attendance-overview-header">
      <View style={styles.heading} testID="attendance-overview-heading">
        <View style={styles.icon}><Icon name="finger-print-outline" size={20} color={colors.primary} /></View>
        <View style={styles.copy} testID="attendance-overview-copy">
          <Text style={styles.title}>Today's Attendance</Text>
          <Text style={styles.subtitle}>Daily activity & schedule</Text>
        </View>
      </View>
      <View
        testID="attendance-overview-status"
        accessible
        accessibilityLabel={`Attendance status: ${statusText}`}
        accessibilityLiveRegion="polite"
        style={[styles.pill, {backgroundColor: online ? '#ECFDF5' : '#FFF1F2'}]}>
        <View style={[styles.dot, {backgroundColor: online ? colors.success : colors.danger}]} />
        <Text style={[styles.statusText, {color: online ? colors.success : colors.danger}]}>{statusText}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The badge has its own row: it never competes with the heading for horizontal space.
  header: {flexDirection: 'column', alignItems: 'stretch', gap: 10, marginBottom: 14},
  heading: {flexDirection: 'row', alignItems: 'center', minWidth: 0, gap: 10},
  icon: {width: 38, height: 38, flexShrink: 0, borderRadius: 12, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center'},
  copy: {flex: 1, minWidth: 0},
  title: {color: colors.text, fontSize: 16, fontFamily: fonts.bold, flexShrink: 1},
  subtitle: {color: colors.muted, fontSize: 12, fontFamily: fonts.medium, marginTop: 2, flexShrink: 1},
  pill: {alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16},
  dot: {width: 7, height: 7, flexShrink: 0, borderRadius: 3.5},
  statusText: {fontSize: 12, fontFamily: fonts.bold, flexShrink: 1},
});
