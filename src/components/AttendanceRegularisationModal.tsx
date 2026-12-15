import React, {useEffect, useState} from 'react';
import {Alert, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import {api} from '../api/client';
import {dateText} from '../utils/format';
import {colors} from '../theme/colors';
import {fonts} from '../theme/typography';
import {SheetModal} from './AnimatedModal';
import Icon from './Icon';
import PrimaryButton from './PrimaryButton';

type Props = {record: any; onClose: () => void; onSubmitted: () => Promise<void>};

export default function AttendanceRegularisationModal({record, onClose, onSubmitted}: Props) {
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCheckIn(record?.id ? '' : '09:00');
    setCheckOut('');
    setReason('');
  }, [record]);

  const close = () => {
    if (!saving) onClose();
  };

  async function submit() {
    if (!record || saving) return;
    const validTime = /^([01]\d|2[0-3]):[0-5]\d$/;
    if ((!record.id || checkIn.trim()) && !validTime.test(checkIn.trim())) {
      Alert.alert('Regularisation', 'Enter a valid check-in time in HH:MM format.');
      return;
    }
    if (checkOut.trim() && !validTime.test(checkOut.trim())) {
      Alert.alert('Regularisation', 'Enter a valid check-out time in HH:MM format.');
      return;
    }
    if (!reason.trim()) {
      Alert.alert('Regularisation', 'Please enter a reason.');
      return;
    }
    setSaving(true);
    try {
      await api.submitRegularisationRequest({
        ...(record.id ? {attendanceId: record.id} : {attendanceDate: record.attendanceDate || record.date}),
        requestType: 'MISSING_PUNCH',
        ...(checkIn.trim() ? {requestedCheckIn: checkIn.trim()} : {}),
        ...(checkOut.trim() ? {requestedCheckOut: checkOut.trim()} : {}),
        reason: reason.trim(),
      });
      onClose();
      await onSubmitted();
      Alert.alert('Regularisation', 'Request submitted successfully.');
    } catch (err: any) {
      Alert.alert('Regularisation', err?.message || 'Unable to submit request.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SheetModal
      visible={!!record}
      onClose={close}
      title="Request Regularisation"
      subtitle={dateText(`${String(record?.attendanceDate || record?.date || '').slice(0, 10)}T00:00:00`)}
      icon="create-outline"
      dismissible={!saving}
      closeAccessibilityLabel="Close regularisation request">
      <View style={styles.infoBanner}>
        <Icon name="information-circle-outline" size={16} color={colors.primary} />
        <Text style={styles.help}>Enter corrected times in 24-hour format (HH:MM). HR approval is required.</Text>
      </View>

      <View style={styles.timeRow}>
        <View style={styles.timeCol}>
          <Text style={styles.label}>Check-in{record?.id ? ' (opt.)' : ''}</Text>
          <TextInput
            accessibilityLabel="Requested check-in time"
            editable={!saving}
            value={checkIn}
            onChangeText={setCheckIn}
            placeholder="09:00"
            placeholderTextColor={colors.subtle}
            style={styles.input}
          />
        </View>
        <View style={styles.timeCol}>
          <Text style={styles.label}>Check-out (opt.)</Text>
          <TextInput
            accessibilityLabel="Requested check-out time"
            editable={!saving}
            value={checkOut}
            onChangeText={setCheckOut}
            placeholder="17:00"
            placeholderTextColor={colors.subtle}
            style={styles.input}
          />
        </View>
      </View>

      <Text style={styles.label}>Reason</Text>
      <TextInput
        accessibilityLabel="Reason for correction"
        editable={!saving}
        value={reason}
        onChangeText={setReason}
        placeholder="Explain the missing or irregular punch"
        placeholderTextColor={colors.subtle}
        multiline
        style={[styles.input, styles.reason]}
      />

      <PrimaryButton title="Submit Request" loading={saving} onPress={submit} />
      <Pressable
        accessibilityRole="button"
        disabled={saving}
        onPress={close}
        style={({pressed}) => [styles.cancel, pressed && styles.pressed, saving && styles.disabled]}>
        <Text style={styles.cancelText}>Cancel</Text>
      </Pressable>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.primaryLight,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
  },
  help: {flex: 1, fontSize: 12, lineHeight: 17, fontFamily: fonts.medium, color: colors.primaryDark},
  timeRow: {flexDirection: 'row', gap: 10},
  timeCol: {flex: 1},
  label: {fontSize: 12.5, fontFamily: fonts.medium, color: colors.textMid, marginBottom: 6},
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.background,
    paddingHorizontal: 13,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
    fontFamily: fonts.regular,
    marginBottom: 14,
    minHeight: 46,
  },
  reason: {minHeight: 92, textAlignVertical: 'top'},
  cancel: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    marginTop: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.white,
  },
  cancelText: {color: colors.textMid, fontSize: 14, fontFamily: fonts.semibold},
  pressed: {opacity: 0.72},
  disabled: {opacity: 0.45},
});
