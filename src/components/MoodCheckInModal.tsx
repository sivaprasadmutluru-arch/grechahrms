import React, {useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, Animated, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {colors} from '../theme/colors';
import {fonts} from '../theme/typography';
import {api} from '../api/client';

type MoodStatus = {
  moodDue?: boolean;
  enpsDue?: boolean;
  moodFrequency?: string;
};

const MOODS = [
  {score: 1, emoji: '😔', label: 'Low', color: '#DC2626', bg: '#FEE2E2'},
  {score: 2, emoji: '😐', label: 'Okay', color: '#D97706', bg: '#FEF3C7'},
  {score: 3, emoji: '🙂', label: 'Good', color: '#16A34A', bg: '#DCFCE7'},
  {score: 4, emoji: '😄', label: 'Great', color: '#6854E8', bg: '#EDE9FE'},
];

function MoodOption({
  item,
  selected,
  disabled,
  onSelect,
}: {
  item: (typeof MOODS)[number];
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.spring(scale, {
      toValue: selected ? 1.07 : 1,
      useNativeDriver: true,
      speed: 28,
      bounciness: 10,
    }).start();
  }, [selected, scale]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Mood ${item.label}`}
      accessibilityState={{selected}}
      disabled={disabled}
      onPress={onSelect}
      style={styles.moodTouch}>
      <Animated.View
        style={[
          styles.moodCard,
          {transform: [{scale}]},
          selected && {borderColor: item.color, backgroundColor: item.bg},
        ]}>
        <Text style={styles.emoji}>{item.emoji}</Text>
        <Text style={[styles.moodLabel, selected && {color: item.color, fontFamily: fonts.semibold}]}>{item.label}</Text>
      </Animated.View>
    </Pressable>
  );
}

export default function MoodCheckInModal({
  visible,
  status,
  companyId,
  onClose,
}: {
  visible: boolean;
  status: MoodStatus | null;
  companyId?: number | string | null;
  onClose: (submitted?: boolean) => void;
}) {
  const [moodScore, setMoodScore] = useState<number | null>(null);
  const [enpsScore, setEnpsScore] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const slideAnim = useRef(new Animated.Value(40)).current;
  useEffect(() => {
    if (visible) {
      setMoodScore(null);
      setEnpsScore(null);
      setComment('');
      slideAnim.setValue(40);
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        speed: 22,
        bounciness: 6,
      }).start();
    }
  }, [visible, slideAnim]);

  const moodDue = status?.moodDue !== false;
  const enpsDue = status?.enpsDue === true;
  const canSubmit = (!moodDue || moodScore !== null) && (!enpsDue || enpsScore !== null);

  async function submit() {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      await api.moodRespond(
        {
          ...(moodDue && moodScore !== null ? {moodScore} : {}),
          ...(enpsDue && enpsScore !== null ? {enpsScore} : {}),
          ...(comment.trim() ? {comment: comment.trim()} : {}),
        },
        companyId,
      );
      onClose(true);
    } catch (err: any) {
      Alert.alert('Team Mood', err?.message || 'Unable to submit your response.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => !submitting && onClose(false)}>
      <View style={styles.overlay}>
        <Animated.View style={[styles.sheet, {transform: [{translateY: slideAnim}]}]}>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetContent}>
            <View style={styles.anonPill}>
              <Text style={styles.anonText}>100% Anonymous · Team Pulse</Text>
            </View>
            <Text style={styles.title}>How are you feeling today?</Text>
            <Text style={styles.subtitle}>
              Checked in! Share a quick pulse with your team{status?.moodFrequency ? ` (${status.moodFrequency.toLowerCase()})` : ''}.
            </Text>

            {moodDue && (
              <View style={styles.moodRow}>
                {MOODS.map(item => (
                  <MoodOption
                    key={item.score}
                    item={item}
                    selected={moodScore === item.score}
                    disabled={submitting}
                    onSelect={() => setMoodScore(item.score)}
                  />
                ))}
              </View>
            )}

            {enpsDue && (
              <View style={styles.enpsBox}>
                <Text style={styles.sectionTitle}>How likely are you to recommend working here? (0–10)</Text>
                <View style={styles.enpsGrid}>
                  {Array.from({length: 11}, (_, i) => i).map(n => (
                    <Pressable
                      key={n}
                      accessibilityRole="button"
                      accessibilityLabel={`eNPS ${n}`}
                      disabled={submitting}
                      onPress={() => setEnpsScore(n)}
                      style={[styles.enpsChip, enpsScore === n && styles.enpsChipActive]}>
                      <Text style={[styles.enpsText, enpsScore === n && styles.enpsTextActive]}>{n}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            <TextInput
              accessibilityLabel="Mood comment"
              style={styles.input}
              placeholder={moodScore === 1 ? 'Care to share what is making things tough? (optional)' : 'Any thoughts for your team? (optional)'}
              placeholderTextColor={colors.muted}
              value={comment}
              onChangeText={setComment}
              multiline
              maxLength={1000}
              editable={!submitting}
            />

            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Skip mood"
                disabled={submitting}
                onPress={() => onClose(false)}
                style={styles.skipBtn}>
                <Text style={styles.skipText}>Skip</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Submit mood"
                disabled={!canSubmit || submitting}
                onPress={submit}
                style={[styles.submitBtn, (!canSubmit || submitting) && styles.disabled]}>
                {submitting ? <ActivityIndicator color={colors.white} /> : <Text style={styles.submitText}>Submit Pulse</Text>}
              </Pressable>
            </View>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 24,
  },
  sheetContent: {gap: 12},
  anonPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  anonText: {fontSize: 11.5, fontFamily: fonts.semibold, color: '#6854E8'},
  title: {fontSize: 20, fontFamily: fonts.semibold, color: colors.text, letterSpacing: -0.3},
  subtitle: {fontSize: 13.5, lineHeight: 19, fontFamily: fonts.regular, color: colors.muted},
  moodRow: {flexDirection: 'row', gap: 8, marginTop: 4},
  moodTouch: {flex: 1},
  moodCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: '#F8FAFC',
    gap: 6,
  },
  emoji: {fontSize: 28},
  moodLabel: {fontSize: 12.5, fontFamily: fonts.medium, color: colors.textMid},
  enpsBox: {gap: 8, marginTop: 4},
  sectionTitle: {fontSize: 13, fontFamily: fonts.semibold, color: colors.text},
  enpsGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  enpsChip: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  enpsChipActive: {backgroundColor: '#6854E8', borderColor: '#6854E8'},
  enpsText: {fontSize: 13, fontFamily: fonts.semibold, color: colors.textMid},
  enpsTextActive: {color: colors.white},
  input: {
    minHeight: 74,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderDark,
    padding: 12,
    fontSize: 13.5,
    fontFamily: fonts.regular,
    color: colors.text,
    textAlignVertical: 'top',
    backgroundColor: colors.white,
  },
  actions: {flexDirection: 'row', gap: 10, marginTop: 4},
  skipBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  skipText: {fontSize: 14, fontFamily: fonts.semibold, color: colors.textMid},
  submitBtn: {
    flex: 2,
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#6854E8',
  },
  submitText: {fontSize: 14, fontFamily: fonts.semibold, color: colors.white},
  disabled: {opacity: 0.45},
});
