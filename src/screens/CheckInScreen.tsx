import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ActivityIndicator, Alert, BackHandler, Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TextInput, View} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import {SheetModal} from '../components/AnimatedModal';
import {FadeInView, ScalePressable} from '../components/FadeInView';
import Card from '../components/Card';
import Icon from '../components/Icon';
import PrimaryButton from '../components/PrimaryButton';
import {api} from '../api/client';
import {useAuth} from '../context/AuthContext';
import {colors} from '../theme/colors';
import {fonts} from '../theme/typography';
import {captureCurrentLocation, Position, reverseGeocode} from '../utils/location';
import {dateText, employeeName, workDuration} from '../utils/format';
import AttendanceRecordsScreen from './AttendanceRecordsScreen';
import AttendanceRegularisationModal from '../components/AttendanceRegularisationModal';
import MoodCheckInModal from '../components/MoodCheckInModal';
import {AttendanceCategory, attendanceCounts, loadAttendanceCheckouts} from '../utils/attendanceRecords';

const DEFAULT_REQUEST_TYPE = 'MISSING_PUNCH';

function payload(position?: Position | null) {
  return position?.coords
    ? {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
      }
    : {};
}

function asArray(value: any) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.content)) return value.content;
  if (Array.isArray(value?.items)) return value.items;
  return [];
}

function todayKey() {
  return new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Dubai'});
}

function displayTime(...values: any[]) {
  const value = values.find(item => item);
  if (!value) return '-';
  const text = String(value);

  if (text.includes('T')) {
    const date = new Date(text);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
    }
  }

  const match = text.match(/^(\d{1,2}):(\d{2})/);
  if (match) {
    const hour = Number(match[1]);
    const period = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 === 0 ? 12 : hour % 12;
    return `${displayHour}:${match[2]} ${period}`;
  }

  return text;
}

function punchDate(fallbackDate: string, ...values: any[]) {
  const value = values.find(item => item);
  if (!value) return null;
  // Use the same local date as displayTime for full timestamps. Time-only
  // responses belong to the attendance day, parsed locally to avoid a UTC shift.
  const timestamp = values.find(item => item && String(item).includes('T'));
  return dateText(timestamp ? String(timestamp) : `${fallbackDate}T00:00:00`);
}

function elapsedSeconds(clock: any, todayRecord: any) {
  const isOnline = !!clock?.online;
  const previousSeconds = clock?.atWorkSecond || todayRecord?.atWorkSecond || 0;
  const currentStart = clock?.currentSessionStartUtc || todayRecord?.currentSessionStartUtc;
  let totalMs = previousSeconds * 1000;

  if (isOnline && currentStart) {
    const diffMs = Date.now() - new Date(currentStart).getTime();
    if (diffMs > 0) {
      totalMs += diffMs;
    }
  }

  return Math.floor(totalMs / 1000);
}

function timerClock(totalSeconds: number) {
  const pad = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

function canRequestRegularisation(record: any) {
  return !!record?.id && record?.attendanceStatus === 'IRREGULAR' && (!record?.regularisationStatus || record?.regularisationStatus === 'NONE');
}

function distanceMeters(from: {latitude: number; longitude: number}, to: {latitude: number; longitude: number}) {
  const earthRadius = 6371000;
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(to.latitude - from.latitude);
  const dLon = toRad(to.longitude - from.longitude);
  const lat1 = toRad(from.latitude);
  const lat2 = toRad(to.latitude);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function localFenceCheck(config: any, current: Position) {
  const latitude = Number(config?.latitude);
  const longitude = Number(config?.longitude);
  const radiusInMeters = Number(config?.radiusInMeters);
  if (!current?.coords || Number.isNaN(latitude) || Number.isNaN(longitude) || Number.isNaN(radiusInMeters)) {
    return null;
  }
  const distance = distanceMeters(current.coords, {latitude, longitude});
  return {
    withinFence: distance <= radiusInMeters,
    distance,
    radiusInMeters,
  };
}

function monthRange(date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const from = new Date(year, month, 1);
  const to = new Date(year, month + 1, 0);
  const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return {from: fmt(from), to: fmt(to)};
}

const TONE_STYLES = {
  primary: {bg: colors.primaryLight, fg: colors.primary},
  success: {bg: colors.successLight, fg: colors.success},
  warning: {bg: colors.warningLight, fg: colors.warning},
  danger: {bg: colors.dangerLight, fg: colors.danger},
  info: {bg: colors.infoLight, fg: colors.info},
  purple: {bg: colors.purpleLight, fg: colors.purple},
} as const;

function Stat({
  label,
  value,
  date,
  icon,
  tone = 'primary',
}: {
  label: string;
  value?: string | number | null;
  date?: string | null;
  icon: string;
  tone?: keyof typeof TONE_STYLES;
}) {
  const toneStyle = TONE_STYLES[tone];
  return (
    <View style={styles.statCol}>
      <View style={[styles.statIcon, {backgroundColor: toneStyle.bg}]}>
        <Icon name={icon as any} size={14} color={toneStyle.fg} />
      </View>
      <Text style={styles.statValue} numberOfLines={1}>{value || '-'}</Text>
      {!!date && <Text style={styles.statDate}>{date}</Text>}
      <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

function PunchPill({
  isClockedIn,
  onPress,
  loading,
}: {
  isClockedIn: boolean;
  onPress: () => void;
  loading?: boolean;
}) {
  return (
    <ScalePressable
      onPress={onPress}
      disabled={loading}
      scaleTo={0.97}
      style={[
        styles.punchButtonShell,
        isClockedIn ? styles.punchShadowOut : styles.punchShadowIn,
        loading && styles.punchPillPressed,
      ]}>
      <LinearGradient
        pointerEvents="none"
        colors={isClockedIn ? ['#DC2626', '#EF4444'] : ['#1D4ED8', '#2563EB', '#0EA5E9']}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 0}}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.punchPill}>
        {loading ? (
          <View style={styles.punchPillContent}>
            <ActivityIndicator color={colors.white} size="small" />
            <Text style={styles.punchPillText}>Updating…</Text>
          </View>
        ) : (
          <View style={styles.punchPillContent}>
            <View style={styles.punchIconBubble}>
              <Icon name={isClockedIn ? 'log-out-outline' : 'finger-print-outline'} size={18} color={colors.white} />
            </View>
            <Text style={styles.punchPillText}>{isClockedIn ? 'Check Out' : 'Check In'}</Text>
          </View>
        )}
      </View>
    </ScalePressable>
  );
}

export default function CheckInScreen({onRootChange}: {onRootChange?: (isRoot: boolean) => void}) {
  const insets = useSafeAreaInsets();
  const {user, profile} = useAuth();
  const [clock, setClock] = useState<any>(null);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [todayActivities, setTodayActivities] = useState<any[]>([]);
  const [workInfo, setWorkInfo] = useState<any>(null);
  const [geofence, setGeofence] = useState<any>(null);
  const [geofenceCheck, setGeofenceCheck] = useState<any>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const [resolvedAddress, setResolvedAddress] = useState<string | null>(null);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const addressRequestId = useRef(0);
  const [locating, setLocating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState('');
  const [selectedRegularisation, setSelectedRegularisation] = useState<any>(null);
  const [reason, setReason] = useState('');
  const [submittingRegularisation, setSubmittingRegularisation] = useState(false);
  const [, setTick] = useState(0);
  const [monthCursor, setMonthCursor] = useState(() => new Date());
  const [monthRecords, setMonthRecords] = useState<any[]>([]);
  const [recordsCategory, setRecordsCategory] = useState<AttendanceCategory | null>(null);
  const [monthError, setMonthError] = useState('');
  const monthRequestId = useRef(0);
  const monthSummary = useMemo(() => attendanceCounts(monthRecords), [monthRecords]);
  const [loadingMonth, setLoadingMonth] = useState(false);
  const [moodPrompt, setMoodPrompt] = useState<any>(null);

  const loadStatus = useCallback(async () => {
    setMessage('');
    const [clockRes, attendanceRes, activitiesRes, workRes, geoRes] = await Promise.allSettled([
      api.clockStatus(),
      api.myAttendance({page: 0, size: 10, sort: 'attendanceDate,desc'}),
      api.myAttendanceActivities(todayKey()),
      api.workInfo(),
      api.geoFencing(),
    ]);

    if (clockRes.status === 'fulfilled') {
      setClock(clockRes.value);
    } else {
      setMessage(clockRes.reason?.message || 'Unable to load clock status.');
    }
    if (attendanceRes.status === 'fulfilled') {
      setAttendance(asArray(attendanceRes.value));
    }
    if (activitiesRes.status === 'fulfilled') {
      setTodayActivities(asArray(activitiesRes.value));
    }
    if (workRes.status === 'fulfilled') {
      setWorkInfo(workRes.value);
    }
    if (geoRes.status === 'fulfilled') {
      setGeofence(geoRes.value);
    } else {
      setGeofence(null);
    }
  }, []);

  const loadMonthSummary = useCallback(async (cursor: Date) => {
    const requestId = ++monthRequestId.current;
    setLoadingMonth(true);
    setMonthError('');
    setMonthRecords([]);
    try {
      const {from, to} = monthRange(cursor);
      const res = await api.attendanceFullView({from, to, page: 0, size: 62});
      if (requestId !== monthRequestId.current) return;
      const records = await loadAttendanceCheckouts(asArray(res), api.myAttendanceActivities);
      if (requestId === monthRequestId.current) setMonthRecords(records);
    } catch (err: any) {
      if (requestId === monthRequestId.current) setMonthError(err?.message || 'Unable to load monthly attendance.');
    } finally {
      if (requestId === monthRequestId.current) setLoadingMonth(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    loadMonthSummary(monthCursor);
  }, [monthCursor, loadMonthSummary]);

  useEffect(() => {
    onRootChange?.(!recordsCategory);
  }, [recordsCategory, onRootChange]);

  useEffect(() => () => onRootChange?.(true), [onRootChange]);

  useEffect(() => {
    if (!recordsCategory) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setRecordsCategory(null);
      return true;
    });
    return () => subscription.remove();
  }, [recordsCategory]);

  useEffect(() => {
    locate({silent: true}).catch(err => setMessage(err.message || 'Location permission is required for attendance.'));
    const timer = setInterval(() => {
      locate({silent: true}).catch(() => {});
    }, 30000);
    return () => clearInterval(timer);
    // Location keeps polling every 30s so the header reflects live position, not just app-start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setTick(value => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const todayRecord = useMemo(
    () => attendance.find(item => item?.attendanceDate === todayKey()) || null,
    [attendance],
  );

  const liveTime = new Date();
  const wallClockLabel = liveTime.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', second: '2-digit'});
  const wallDateLabel = liveTime.toLocaleDateString(undefined, {weekday: 'short', day: 'numeric', month: 'short'});

  const isClockedIn = !!clock?.online;
  const workedSeconds = elapsedSeconds(clock, todayRecord);
  // While checked in this reads as a live ticking stopwatch (HH:MM:SS); once checked out it
  // settles into a plain "Xh Ym" total so it doesn't look like a frozen/broken timer.
  const workedLabel = isClockedIn ? timerClock(workedSeconds) : workDuration(workedSeconds);
  const isSuccessMessage = /synced/i.test(message);
  const geofenceActive = !!geofence?.start;
  const geofenceEnforced = geofenceActive && !!geofence?.enforceGeofence;
  const locationAllowed = !geofenceActive || geofenceCheck?.withinFence !== false;

  const locationLabel = resolvedAddress
    ? resolvedAddress
    : position
      ? resolvingAddress
        ? 'Fetching address…'
        : `${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)}`
      : 'Location unavailable';

  const monthLabel = monthCursor.toLocaleDateString(undefined, {month: 'short', year: 'numeric'});
  const now = new Date();
  const canGoNextMonth =
    monthCursor.getFullYear() < now.getFullYear() ||
    (monthCursor.getFullYear() === now.getFullYear() && monthCursor.getMonth() < now.getMonth());

  function shiftMonth(delta: number) {
    setMonthCursor(prev => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  }

  async function refresh() {
    setRefreshing(true);
    try {
      await Promise.all([loadStatus(), loadMonthSummary(monthCursor), locate({silent: true}).catch(() => {})]);
    } finally {
      setRefreshing(false);
    }
  }

  async function locate(options?: {silent?: boolean}) {
    setLocating(true);
    if (!options?.silent) {
      setMessage('');
    }
    try {
      const current = await captureCurrentLocation();
      setPosition(current);
      setResolvedAddress(null);
      const requestId = ++addressRequestId.current;
      setResolvingAddress(true);
      void reverseGeocode(current.coords.latitude, current.coords.longitude)
        .then(address => {
          // Ignore stale lookups from an earlier GPS refresh. Without this guard,
          // a late failed response could clear a successfully resolved address.
          if (requestId === addressRequestId.current) setResolvedAddress(address);
        })
        .finally(() => {
          if (requestId === addressRequestId.current) setResolvingAddress(false);
        });
      await validateGeofence(current, {throwWhenBlocked: false});
      return current;
    } finally {
      setLocating(false);
    }
  }

  async function validateGeofence(current: Position, options?: {throwWhenBlocked?: boolean}) {
    if (!geofence?.start || !current?.coords) {
      setGeofenceCheck(null);
      return null;
    }

    let result: any = null;
    try {
      result = await api.checkGeoLocation({
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
        employeeId: user?.employeeId || null,
      });
    } catch {
      result = localFenceCheck(geofence, current);
    }

    setGeofenceCheck(result);
    const outside = result?.withinFence === false;
    if (outside && geofence?.enforceGeofence && options?.throwWhenBlocked !== false) {
      const distance = result?.distance != null ? ` You are ${Math.round(Number(result.distance))}m from office.` : '';
      throw new Error(`Geofencing is active. You must be within office radius to ${isClockedIn ? 'check out' : 'check in'}.${distance}`);
    }
    return result;
  }

  async function submit() {
    if (clock?.attendanceRequired === false && !isClockedIn) {
      Alert.alert('Attendance not required', 'You are exempt from daily attendance. No check-in is needed.');
      return;
    }
    const kind = isClockedIn ? 'out' : 'in';
    setLoading(true);
    setMessage('');
    try {
      const network = await NetInfo.fetch();
      if (!network.isConnected) {
        throw new Error('No internet connection. Attendance needs network access.');
      }
      const current = position || (await locate());
      await validateGeofence(current, {throwWhenBlocked: true});
      if (kind === 'in') {
        await api.checkIn(payload(current));
      } else {
        await api.checkOut(payload(current));
      }
      await loadStatus();
      await loadMonthSummary(monthCursor);
      setMessage(kind === 'in' ? 'Check-in synced with HRMS.' : 'Check-out synced with HRMS.');
      if (kind === 'in') {
        try {
          const cid = profile?.companyId || user?.companyId;
          const moodStatus = await api.moodStatus(cid);
          if (moodStatus?.moodDue || moodStatus?.enpsDue) {
            setMoodPrompt(moodStatus);
          }
        } catch {
          // Mood prompt is optional and must never block attendance check-in.
        }
      }
    } catch (err: any) {
      Alert.alert('Attendance', err.message || 'Unable to submit attendance.');
      setMessage(err.message || 'Unable to submit attendance.');
    } finally {
      setLoading(false);
    }
  }

  function openRequest() {
    if (canRequestRegularisation(todayRecord)) {
      setSelectedRegularisation(todayRecord);
    } else {
      Alert.alert('Regularisation', 'You can request regularisation only for irregular attendance on a given day.');
    }
  }

  async function submitRegularisation() {
    if (!selectedRegularisation?.id) {
      Alert.alert('Regularisation', 'Select an attendance record first.');
      return;
    }
    if (!reason.trim()) {
      Alert.alert('Regularisation', 'Please enter a reason.');
      return;
    }
    setSubmittingRegularisation(true);
    try {
      await api.submitRegularisationRequest({
        attendanceId: selectedRegularisation.id,
        requestType: DEFAULT_REQUEST_TYPE,
        reason: reason.trim(),
      });
      setSelectedRegularisation(null);
      setReason('');
      await loadStatus();
      Alert.alert('Regularisation', 'Request submitted successfully.');
    } catch (err: any) {
      Alert.alert('Regularisation', err.message || 'Failed to submit request.');
    } finally {
      setSubmittingRegularisation(false);
    }
  }

  if (recordsCategory) {
    return <>
      <AttendanceRecordsScreen category={recordsCategory} month={monthLabel} monthCursor={monthCursor} onMonthChange={setMonthCursor} records={monthRecords} loading={loadingMonth} error={monthError} onCategoryChange={setRecordsCategory} onBack={() => {setSelectedRegularisation(null); setRecordsCategory(null);}} onRefresh={() => loadMonthSummary(monthCursor)} onRegularise={setSelectedRegularisation} />
      <AttendanceRegularisationModal record={selectedRegularisation} onClose={() => setSelectedRegularisation(null)} onSubmitted={async () => {await Promise.all([loadStatus(), loadMonthSummary(monthCursor)]);}} />
    </>;
  }

  return (
    <View className="flex-1 bg-background" style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} translucent={false} />
      <View style={[styles.topHeader, {paddingTop: insets.top + 10}]}>
        <View style={styles.topHeaderRow}>
          <View style={styles.topHeaderCopy}>
            <Text style={styles.heroEyebrow}>Attendance</Text>
            <Text style={styles.heroWelcome} numberOfLines={1}>Welcome, {employeeName(profile)}</Text>
          </View>
          <View style={[styles.heroChip, isClockedIn ? styles.heroChipOn : styles.heroChipOff]}>
            <View style={[styles.heroChipDot, isClockedIn ? styles.heroChipDotOn : styles.heroChipDotOff]} />
            <Text style={[styles.heroChipText, isClockedIn ? styles.heroChipTextOn : styles.heroChipTextOff]}>
              {isClockedIn ? 'Checked In' : clock?.attendanceRequired === false ? 'Exempt' : 'Not Checked In'}
            </Text>
          </View>
        </View>

        <View style={styles.locationPill}>
          <Icon name="location" size={14} color={colors.primary} style={styles.heroLocationIcon} />
          <Text style={styles.heroLocationText} numberOfLines={1}>{locationLabel}</Text>
          <View style={styles.shiftPill}>
            <Text style={styles.shiftPillText} numberOfLines={1}>
              {(workInfo?.shiftName || profile?.shiftName || 'General Shift')}
            </Text>
          </View>
        </View>
      </View>
      <ScrollView
        style={styles.scroller}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}>

        <FadeInView delay={0}>
          <View style={styles.clockHeroCard}>
            <View style={styles.clockHeroTop}>
              <Text style={styles.clockHeroEyebrow}>LIVE TIME</Text>
              {isClockedIn && (
                <View style={styles.liveSessionPill}>
                  <View style={styles.liveSessionDot} />
                  <Text style={styles.liveSessionText}>On shift · {workedLabel}</Text>
                </View>
              )}
            </View>
            <Text style={styles.clockCardTime} numberOfLines={1}>{wallClockLabel}</Text>
            <Text style={styles.clockCardDate}>{wallDateLabel}</Text>

            <View style={styles.clockActionWrap}>
              {clock?.attendanceRequired === false && !isClockedIn ? (
                <View style={styles.exemptBanner}>
                  <Icon name="shield-checkmark-outline" size={18} color={colors.primary} />
                  <Text style={styles.exemptBannerText}>
                    You are exempt from daily attendance. No check-in or regularisation is needed. Your leave policy remains unchanged.
                  </Text>
                </View>
              ) : (
                <PunchPill isClockedIn={isClockedIn} onPress={submit} loading={loading || locating} />
              )}
            </View>
          </View>
        </FadeInView>

        <FadeInView delay={50}>
          <Card style={[styles.quickStatsCard, styles.flatCard]}>
            <View style={styles.statsRow}>
              <Stat label="Check In" value={displayTime(todayRecord?.checkIn, clock?.checkIn)} date={punchDate(todayRecord?.attendanceDate || todayKey(), todayRecord?.checkIn, clock?.checkIn)} icon="log-in-outline" tone="success" />
              <View style={styles.statDivider} />
              <Stat label="Check Out" value={displayTime(todayRecord?.checkOut, clock?.checkOut)} date={punchDate(todayRecord?.attendanceDate || todayKey(), todayRecord?.checkOut, clock?.checkOut)} icon="log-out-outline" tone="purple" />
              <View style={styles.statDivider} />
              <Stat label="Working Hrs" value={workedLabel} icon="timer-outline" tone="info" />
            </View>
          </Card>
        </FadeInView>

        {!!message && !isSuccessMessage && (
          <View style={[styles.messageBanner, isSuccessMessage ? styles.messageSuccess : styles.messageError]}>
            <Icon name={isSuccessMessage ? 'checkmark-circle' : 'alert-circle'} size={16} color={isSuccessMessage ? colors.success : colors.danger} />
            <Text style={[styles.messageText, isSuccessMessage ? styles.messageTextSuccess : styles.messageTextError]}>{message}</Text>
          </View>
        )}

        <FadeInView delay={90}>
          <Card style={[styles.activityCard, styles.flatCard]}>
            <View style={styles.activityHeader}>
              <View>
                <Text style={styles.cardTitle}>Today's punch history</Text>
                <Text style={styles.cardSub}>Every mobile or biometric clock event</Text>
              </View>
              <View style={styles.activityCount}>
                <Text style={styles.activityCountText}>{todayActivities.length} event{todayActivities.length === 1 ? '' : 's'}</Text>
              </View>
            </View>
            {todayActivities.length ? todayActivities.map((activity, index) => (
              <View key={String(activity.id || index)} style={styles.activityRow}>
                <View style={[styles.activityDot, activity.clockOut ? styles.activityDotComplete : styles.activityDotOpen]} />
                <View style={styles.activityTimes}>
                  <View style={styles.activityPunch}>
                    <Text style={styles.activityTime}>In {displayTime(activity.clockIn, activity.inDatetime)}</Text>
                    {!!(activity.clockIn || activity.inDatetime) && <Text style={styles.activityDate}>{punchDate(activity.attendanceDate || todayKey(), activity.clockIn, activity.inDatetime)}</Text>}
                  </View>
                  <View style={styles.activityPunch}>
                    <Text style={styles.activityTime}>Out {displayTime(activity.clockOut, activity.outDatetime)}</Text>
                    {!!(activity.clockOut || activity.outDatetime) && <Text style={styles.activityDate}>{punchDate(activity.attendanceDate || todayKey(), activity.clockOut, activity.outDatetime)}</Text>}
                  </View>
                </View>
                <View style={[styles.activityStatusPill, activity.clockOut ? styles.activityStatusDone : styles.activityStatusActive]}>
                  <Text style={[styles.activityStatusText, activity.clockOut ? styles.activityStatusDoneText : styles.activityStatusActiveText]}>
                    {activity.clockOut ? 'Completed' : 'Open'}
                  </Text>
                </View>
              </View>
            )) : (
              <View style={styles.activityEmptyBox}>
                <Icon name="time-outline" size={20} color={colors.subtle} />
                <Text style={styles.activityEmpty}>No punches recorded yet today.</Text>
              </View>
            )}
          </Card>
        </FadeInView>

        <FadeInView delay={130}>
          <Card style={[styles.monthCard, styles.flatCard]}>
            <View style={styles.monthHead}>
              <View style={styles.geoCopy}>
                <Text style={styles.cardTitle}>Attendance This Month</Text>
                <Text style={styles.cardSub}>Tap any card to view records</Text>
              </View>
              <View style={styles.monthPicker}>
                <Pressable onPress={() => shiftMonth(-1)} hitSlop={8} style={styles.monthArrow}>
                  <Icon name="chevron-back" size={14} color={colors.primary} />
                </Pressable>
                <Text style={styles.monthPickerText}>{monthLabel}</Text>
                <Pressable onPress={() => canGoNextMonth && shiftMonth(1)} disabled={!canGoNextMonth} hitSlop={8} style={styles.monthArrow}>
                  <Icon name="chevron-forward" size={14} color={canGoNextMonth ? colors.primary : colors.subtle} />
                </Pressable>
              </View>
            </View>

            {loadingMonth ? (
              <ActivityIndicator color={colors.primary} style={styles.monthLoading} />
            ) : (
              <View style={styles.monthStatsRow}>
                <ScalePressable
                  accessibilityRole="button"
                  accessibilityLabel={`View ${monthSummary.present} present records for ${monthLabel}`}
                  onPress={() => setRecordsCategory('present')}
                  style={[styles.monthStatCard, {borderColor: 'rgba(5,150,105,0.22)', backgroundColor: '#F6FEFB'}]}
                  scaleTo={0.95}>
                  <View style={[styles.monthStatAccent, {backgroundColor: colors.success}]} />
                  <Text style={[styles.monthStatValue, {color: colors.success}]}>{String(monthSummary.present).padStart(2, '0')}</Text>
                  <Text style={styles.monthStatLabel}>Present</Text>
                </ScalePressable>
                <ScalePressable
                  accessibilityRole="button"
                  accessibilityLabel={`View ${monthSummary.absent} absent records for ${monthLabel}`}
                  onPress={() => setRecordsCategory('absent')}
                  style={[styles.monthStatCard, {borderColor: 'rgba(220,38,38,0.2)', backgroundColor: '#FEF7F7'}]}
                  scaleTo={0.95}>
                  <View style={[styles.monthStatAccent, {backgroundColor: colors.danger}]} />
                  <Text style={[styles.monthStatValue, {color: colors.danger}]}>{String(monthSummary.absent).padStart(2, '0')}</Text>
                  <Text style={styles.monthStatLabel}>Absent</Text>
                </ScalePressable>
                <ScalePressable
                  accessibilityRole="button"
                  accessibilityLabel={`View ${monthSummary.late} late in records for ${monthLabel}`}
                  onPress={() => setRecordsCategory('late')}
                  style={[styles.monthStatCard, {borderColor: 'rgba(217,119,6,0.24)', backgroundColor: '#FFFDF5'}]}
                  scaleTo={0.95}>
                  <View style={[styles.monthStatAccent, {backgroundColor: colors.warning}]} />
                  <Text style={[styles.monthStatValue, {color: colors.warning}]}>{String(monthSummary.late).padStart(2, '0')}</Text>
                  <Text style={styles.monthStatLabel}>Late In</Text>
                </ScalePressable>
              </View>
            )}

            {!!monthError && <Pressable accessibilityRole="button" onPress={() => loadMonthSummary(monthCursor)}><Text style={styles.messageTextError}>{monthError} Tap to retry.</Text></Pressable>}

            <ScalePressable onPress={openRequest} style={styles.plusRequestButton} scaleTo={0.97}>
              <Icon name="add-circle-outline" size={17} color={colors.primary} />
              <Text style={styles.plusRequestText}>Request Regularisation</Text>
            </ScalePressable>
          </Card>
        </FadeInView>

        {geofenceActive && (
          <FadeInView delay={170}>
            <Card style={styles.geofenceCard}>
              <View style={styles.cardHead}>
                <View style={[styles.cardIcon, styles.geoIconActive]}>
                  <Icon name="location-outline" size={18} color={colors.success} />
                </View>
                <Text style={[styles.cardTitle, styles.geoCopy]}>Geofencing</Text>
                <View style={[styles.chip, styles.chipActive]}>
                  <Text style={[styles.chipText, styles.chipTextActive]}>{geofenceEnforced ? 'Enforced' : 'Tracking'}</Text>
                </View>
              </View>
              <View style={styles.statsRow}>
                <Stat label="Radius" value={`${geofence?.radiusInMeters || '-'}m`} icon="scan-circle-outline" tone="primary" />
                <View style={styles.statDivider} />
                <Stat
                  label="Your Status"
                  value={geofenceCheck ? (geofenceCheck.withinFence ? 'Inside office' : 'Outside office') : position ? 'Checking' : 'Need location'}
                  icon={locationAllowed ? 'checkmark-circle-outline' : 'close-circle-outline'}
                  tone={locationAllowed ? 'success' : 'danger'}
                />
              </View>
              <Text style={[styles.geoStatusText, locationAllowed ? styles.geoStatusOk : styles.geoStatusBlocked]}>
                {geofenceCheck?.distance != null
                  ? `${Math.round(Number(geofenceCheck.distance))}m from office boundary center`
                  : 'Location permission is mandatory before attendance can be submitted.'}
              </Text>
            </Card>
          </FadeInView>
        )}

      </ScrollView>

      <SheetModal
        visible={!!selectedRegularisation}
        onClose={() => setSelectedRegularisation(null)}
        title="Request Regularisation"
        subtitle={dateText(selectedRegularisation?.attendanceDate)}
        icon="create-outline"
        dismissible={!submittingRegularisation}>
        <Text style={styles.sheetLabel}>Reason for correction</Text>
        <TextInput
          value={reason}
          onChangeText={setReason}
          placeholder="Explain why this attendance entry needs correction"
          placeholderTextColor={colors.subtle}
          multiline
          style={styles.reasonInput}
        />
        <View style={styles.formActions}>
          <PrimaryButton title="Submit Request" loading={submittingRegularisation} onPress={submitRegularisation} />
          <PrimaryButton title="Cancel" variant="outline" disabled={submittingRegularisation} onPress={() => setSelectedRegularisation(null)} />
        </View>
      </SheetModal>

      <MoodCheckInModal
        visible={!!moodPrompt}
        status={moodPrompt}
        companyId={profile?.companyId || user?.companyId}
        onClose={submitted => {
          setMoodPrompt(null);
          if (submitted) setMessage('Check-in & team mood pulse saved.');
        }}
      />

    </View>
  );
}

// React Native 0.86 supports the flex `gap` properties used below, but the
// generated project typings still omit them. Keep the runtime styles intact
// while avoiding a false-negative TypeScript build failure.
const styles = StyleSheet.create<Record<string, any>>({
  screen: {flex: 1, backgroundColor: colors.background},
  scroller: {flex: 1},
  content: {paddingBottom: 30},
  topHeader: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: 16,
    paddingBottom: 13,
    gap: 10,
    shadowColor: colors.sidebar,
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  topHeaderRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10},
  topHeaderCopy: {flex: 1, minWidth: 0},
  heroEyebrow: {color: colors.primary, fontSize: 10.5, fontFamily: fonts.semibold, letterSpacing: 0.6, textTransform: 'uppercase', includeFontPadding: false},
  heroWelcome: {color: colors.text, fontSize: 18.5, lineHeight: 24, fontFamily: fonts.semibold, letterSpacing: -0.2, marginTop: 2, includeFontPadding: false},
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  heroLocationIcon: {flexShrink: 0},
  heroLocationText: {flex: 1, color: colors.muted, fontSize: 12, fontFamily: fonts.regular, lineHeight: 16, includeFontPadding: false},
  shiftPill: {backgroundColor: colors.primaryLight, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, maxWidth: '42%'},
  shiftPillText: {color: colors.primaryDark, fontSize: 10.5, fontFamily: fonts.semibold, includeFontPadding: false},
  heroChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexShrink: 0,
  },
  heroChipOn: {backgroundColor: colors.successLight},
  heroChipOff: {backgroundColor: colors.surfaceAlt},
  heroChipDot: {width: 7, height: 7, borderRadius: 3.5},
  heroChipDotOn: {backgroundColor: colors.success},
  heroChipDotOff: {backgroundColor: colors.subtle},
  heroChipText: {fontSize: 11.5, fontFamily: fonts.semibold, includeFontPadding: false},
  heroChipTextOn: {color: colors.success},
  heroChipTextOff: {color: colors.muted},

  clockHeroCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    marginHorizontal: 16,
    marginTop: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.sidebar,
    shadowOffset: {width: 0, height: 3},
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  clockHeroTop: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6},
  clockHeroEyebrow: {color: colors.subtle, fontSize: 10.5, fontFamily: fonts.semibold, letterSpacing: 0.7, includeFontPadding: false},
  liveSessionPill: {flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.successLight, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4},
  liveSessionDot: {width: 6.5, height: 6.5, borderRadius: 3.5, backgroundColor: colors.success},
  liveSessionText: {color: colors.success, fontSize: 11.5, fontFamily: fonts.semibold, fontVariant: ['tabular-nums'], includeFontPadding: false},
  clockCardTime: {color: colors.text, fontSize: 32, lineHeight: 38, fontFamily: fonts.bold, letterSpacing: -0.6, fontVariant: ['tabular-nums'], includeFontPadding: false},
  clockCardDate: {color: colors.muted, fontSize: 13, fontFamily: fonts.medium, marginTop: 2, includeFontPadding: false},
  clockActionWrap: {marginTop: 16},
  exemptBanner: {flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: colors.primaryLight, borderRadius: 12, padding: 12},
  exemptBannerText: {flex: 1, color: colors.primaryDark, fontSize: 12.5, lineHeight: 18, fontFamily: fonts.medium},
  punchButtonShell: {
    height: 54,
    borderRadius: 15,
    overflow: 'hidden',
  },
  punchShadowIn: {
    shadowColor: colors.primaryDark,
    shadowOffset: {width: 0, height: 5},
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 4,
  },
  punchShadowOut: {
    shadowColor: colors.danger,
    shadowOffset: {width: 0, height: 5},
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 4,
  },
  punchPill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  punchPillPressed: {opacity: 0.8},
  punchPillContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  punchIconBubble: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  punchPillText: {color: colors.white, fontSize: 15.5, fontFamily: fonts.semibold, letterSpacing: 0.1, textAlign: 'center', includeFontPadding: false},

  messageBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginHorizontal: 16,
    marginTop: 14,
    borderWidth: 1,
  },
  messageSuccess: {backgroundColor: colors.successLight, borderColor: colors.successLight},
  messageError: {backgroundColor: colors.dangerLight, borderColor: colors.dangerLight},
  messageText: {flex: 1, fontSize: 13, fontFamily: fonts.semibold},
  messageTextSuccess: {color: colors.success},
  messageTextError: {color: colors.danger},

  quickStatsCard: {padding: 14, borderRadius: 18, marginHorizontal: 16, marginTop: 14, shadowOpacity: 0.06, elevation: 2},
  activityCard: {padding: 14, borderRadius: 18, marginHorizontal: 16, marginTop: 14, shadowOpacity: 0.04, elevation: 1},
  flatCard: {shadowOpacity: 0, shadowRadius: 0, elevation: 0, borderColor: colors.border},
  activityHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8},
  activityCount: {backgroundColor: colors.primaryLight, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5},
  activityCountText: {color: colors.primary, fontSize: 11, fontFamily: fonts.semibold},
  activityRow: {flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 11},
  activityDot: {width: 9, height: 9, borderRadius: 9},
  activityDotComplete: {backgroundColor: colors.success},
  activityDotOpen: {backgroundColor: colors.warning},
  activityTimes: {flex: 1, flexDirection: 'row', gap: 12},
  activityPunch: {flex: 1},
  activityDate: {color: colors.muted, fontSize: 10, fontFamily: fonts.medium, marginTop: 3},
  activityTime: {color: colors.text, fontSize: 12, fontFamily: fonts.semibold},
  activityStatusPill: {borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4},
  activityStatusDone: {backgroundColor: colors.successLight},
  activityStatusActive: {backgroundColor: colors.warningLight},
  activityStatusText: {fontSize: 11, fontFamily: fonts.semibold, includeFontPadding: false},
  activityStatusDoneText: {color: colors.success},
  activityStatusActiveText: {color: colors.warning},
  activityEmptyBox: {flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.background, borderRadius: 12, padding: 12, marginTop: 4},
  activityEmpty: {color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular},
  cardHead: {flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14},
  cardIcon: {width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight},
  cardTitle: {color: colors.text, fontSize: 16, fontFamily: fonts.bold},
  cardSub: {color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 2},

  statsRow: {flexDirection: 'row', alignItems: 'flex-start'},
  statCol: {flex: 1, alignItems: 'center', paddingHorizontal: 4},
  statDivider: {width: 1, backgroundColor: colors.border, marginTop: 4, alignSelf: 'stretch'},
  statIcon: {width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 8},
  statValue: {color: colors.text, fontSize: 14, fontFamily: fonts.semibold},
  statDate: {color: colors.muted, fontSize: 10, fontFamily: fonts.medium, marginTop: 3, textAlign: 'center'},
  statLabel: {color: colors.muted, fontSize: 10, fontFamily: fonts.medium, textTransform: 'uppercase', marginTop: 4},

  monthCard: {padding: 16, borderRadius: 18, marginHorizontal: 16, marginTop: 16, shadowOpacity: 0.06, elevation: 2},
  monthHead: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 16},
  geoCopy: {flex: 1},
  monthPicker: {flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.surfaceAlt, borderRadius: 999, paddingHorizontal: 4, paddingVertical: 4},
  monthArrow: {width: 24, height: 24, alignItems: 'center', justifyContent: 'center'},
  monthPickerText: {color: colors.text, fontSize: 12, fontFamily: fonts.semibold, minWidth: 60, textAlign: 'center'},
  monthLoading: {paddingVertical: 20},
  monthStatsRow: {flexDirection: 'row', gap: 10},
  monthStatCard: {
    flex: 1,
    minHeight: 94,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: colors.white,
    paddingVertical: 13,
    alignItems: 'center',
    overflow: 'hidden',
  },
  monthStatAccent: {position: 'absolute', top: 0, left: 18, right: 18, height: 3, borderRadius: 999},
  monthStatValue: {fontSize: 20, fontFamily: fonts.bold},
  monthStatLabel: {color: colors.textMid, fontSize: 12, fontFamily: fonts.medium, marginTop: 5},
  plusRequestButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    alignSelf: 'stretch',
    marginTop: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primaryMuted,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  plusRequestText: {color: colors.primaryDark, fontSize: 13.5, fontFamily: fonts.semibold, includeFontPadding: false},
  sheetLabel: {color: colors.textMid, fontSize: 12.5, fontFamily: fonts.medium, marginBottom: 6},

  geofenceCard: {padding: 14, borderRadius: 16, marginHorizontal: 16, marginTop: 16},
  geoIconActive: {backgroundColor: colors.successLight},
  geoStatusText: {fontSize: 12, lineHeight: 17, fontFamily: fonts.semibold, marginTop: 12},
  geoStatusOk: {color: colors.success},
  geoStatusBlocked: {color: colors.danger},

  chip: {borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5},
  chipActive: {backgroundColor: colors.successLight},
  chipText: {fontSize: 11, fontFamily: fonts.semibold},
  chipTextActive: {color: colors.success},

  formCard: {padding: 14, borderRadius: 16, marginHorizontal: 16, marginTop: 16},
  reasonInput: {
    minHeight: 84,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingTop: 12,
    color: colors.text,
    fontSize: 14,
    fontFamily: fonts.regular,
    backgroundColor: colors.surfaceAlt,
    textAlignVertical: 'top',
    marginBottom: 12,
  },
  formActions: {gap: 10},
  modalOverlay: {flex: 1, backgroundColor: 'rgba(17,24,39,0.5)', justifyContent: 'flex-end'},
  modalSheet: {
    maxHeight: '88%',
    backgroundColor: colors.background,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 10,
    paddingBottom: 24,
  },
  modalContent: {paddingHorizontal: 16, paddingTop: 12},
  modalHandle: {alignSelf: 'center', width: 40, height: 5, borderRadius: 999, backgroundColor: colors.border, marginBottom: 8},
  modalClose: {
    position: 'absolute',
    top: 14,
    right: 16,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
    zIndex: 1,
  },
});
