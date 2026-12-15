import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Alert,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import {pick, types} from '@react-native-documents/picker';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import ReactNativeBlobUtil from 'react-native-blob-util';
import {SheetModal} from '../components/AnimatedModal';
import {FadeInView, ScalePressable} from '../components/FadeInView';
import Card from '../components/Card';
import AttendanceOverviewHeader from '../components/AttendanceOverviewHeader';
import LeaveAttachments from '../components/LeaveAttachments';
import FieldRow from '../components/FieldRow';
import Icon from '../components/Icon';
import PrimaryButton from '../components/PrimaryButton';
import ScreenHeader from '../components/ScreenHeader';
import {API_BASE_URL, API_MEDIA_BASE_URL, api, apiAuthHeaders} from '../api/client';
import {downloadPayslipPdf} from '../native/PayslipDownload';
import {useAuth} from '../context/AuthContext';
import {colors} from '../theme/colors';
import {fonts} from '../theme/typography';
import {dateText, employeeName, money, timeText, workDuration} from '../utils/format';
import {showLeaveCertificate} from '../utils/leaveCertificate';
import {moduleIsVisible} from '../utils/moduleVisibility';
import {useModuleVisibility} from '../utils/useModuleVisibility';
import HelpdeskScreen from './HelpdeskScreen';
import NotificationsScreen from './NotificationsScreen';
import PerformanceScreen from './PerformanceScreen';
import {PerformanceTarget} from '../utils/performance';

type ModuleKey = 'overview' | 'attendance' | 'leave' | 'leaveRequest' | 'payslips' | 'documents' | 'hours' | 'holidays' | 'announcements' | 'performance' | 'notifications' | 'helpdesk' | 'loans';

const LOAN_TYPES = [
  {value: 'LOAN', label: 'Loan'},
  {value: 'ADVANCED_SALARY', label: 'Advance Salary'},
  {value: 'FINE', label: 'Fine'},
];

const REGULARISATION_TYPES = [
  {value: 'LATE_ARRIVAL', label: 'Late Arrival'},
  {value: 'MISSING_PUNCH', label: 'Missing Punch'},
  {value: 'WORKING_HOURS_CORRECTION', label: 'Hours Correction'},
  {value: 'OVERTIME_REQUEST', label: 'Overtime'},
  {value: 'WRONG_STATUS', label: 'Wrong Status'},
  {value: 'HALF_TO_FULL_DAY', label: 'Half to Full Day'},
  {value: 'WORK_FROM_HOME', label: 'Work From Home'},
  {value: 'OFFICIAL_DUTY', label: 'Official Duty'},
];

const moduleInfo: Record<ModuleKey, {label: string; icon: string; subtitle: string}> = {
  overview: {label: 'Home', icon: 'grid-outline', subtitle: 'Employee self service'},
  attendance: {label: 'Attendance', icon: 'finger-print-outline', subtitle: 'Daily status and attendance history'},
  leave: {label: 'Leave', icon: 'calendar-clear-outline', subtitle: 'Full leave history and approval status'},
  leaveRequest: {label: 'Request Leave', icon: 'send-outline', subtitle: 'Check balance and submit a new application'},
  payslips: {label: 'Payslips', icon: 'wallet-outline', subtitle: 'Payroll history and monthly salary slips'},
  documents: {label: 'Documents', icon: 'document-attach-outline', subtitle: 'Requested and uploaded employee documents'},
  hours: {label: 'Hours', icon: 'time-outline', subtitle: 'Shift timings and worked hours summary'},
  holidays: {label: 'Holidays', icon: 'sparkles-outline', subtitle: 'Company holiday calendar'},
  announcements: {label: 'Announcements', icon: 'megaphone-outline', subtitle: 'Company news and important updates'},
  performance: {label: 'Performance', icon: 'checkmark-done-outline', subtitle: 'Job descriptions, KPIs and approvals'},
  notifications: {label: 'Notifications', icon: 'notifications-outline', subtitle: 'Read, unread, and cleared notifications'},
  helpdesk: {label: 'Helpdesk', icon: 'help-circle-outline', subtitle: 'Tickets and support request status'},
  loans: {label: 'Loans', icon: 'cash-outline', subtitle: 'Apply for a loan and track requests'},
};

function asArray(value: any) {
  if (Array.isArray(value)) {
    return value;
  }
  if (Array.isArray(value?.content)) {
    return value.content;
  }
  if (Array.isArray(value?.items)) {
    return value.items;
  }
  return [];
}

function uploadFile(file: any) {
  return {
    uri: file.uri,
    name: file.name || `document-${Date.now()}`,
    type: file.type || 'application/octet-stream',
  };
}

function field(item: any, names: string[], fallback: any = '-') {
  for (const name of names) {
    const value = item?.[name];
    if (value !== undefined && value !== null && value !== '') {
      return value;
    }
  }
  return fallback;
}

function profilePhotoUrl(profile: any) {
  const path = profile?.photoPath || profile?.photoUrl || profile?.avatarUrl;
  if (!path) {
    return null;
  }
  if (String(path).startsWith('http')) {
    return String(path);
  }
  return `${API_MEDIA_BASE_URL}/media/${String(path).replace(/^\//, '')}`;
}

function payslipLabel(item: any) {
  const namedPeriod = field(item, ['monthName', 'month', 'payPeriod'], '');
  if (namedPeriod && namedPeriod !== '-') return String(namedPeriod);
  const start = field(item, ['startDate'], '');
  if (start) {
    const date = new Date(start);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString(undefined, {month: 'long', year: 'numeric'});
    }
  }
  return 'Payslip';
}

function payslipId(item: any) {
  return field(item, ['id', 'payslipId', 'paySlipId', 'payrollPayslipId'], '');
}

function safeFileName(value: string) {
  const text = value.trim().replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return text || 'payslip';
}

function mediaUrl(path: any) {
  if (!path) {
    return null;
  }
  const value = String(path);
  if (value.startsWith('http')) {
    return value;
  }
  if (value.startsWith('/')) {
    return `${API_MEDIA_BASE_URL}${value}`;
  }
  return `${API_MEDIA_BASE_URL}/media/${value.replace(/^\//, '')}`;
}

function payslipPdfUrl(item: any) {
  const directUrl = field(
    item,
    ['pdfUrl', 'payslipUrl', 'downloadUrl', 'fileUrl', 'documentUrl', 'attachmentUrl'],
    '',
  );
  if (directUrl && directUrl !== '-') {
    return mediaUrl(directUrl);
  }

  const filePath = field(
    item,
    ['pdfPath', 'payslipPdfPath', 'filePath', 'documentPath', 'attachmentPath', 'path'],
    '',
  );
  if (filePath && filePath !== '-') {
    return mediaUrl(filePath);
  }
  const id = payslipId(item);
  if (id && id !== '-') {
    return api.payslipPdfUrl(id);
  }
  return null;
}

function payslipNumber(item: any, keys: string[]) {
  const value = field(item, keys, 0);
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function statusTone(status?: string) {
  const text = String(status || '').toLowerCase();
  if (text.includes('approved') || text.includes('paid') || text.includes('present')) {
    return {bg: colors.successLight, fg: colors.success};
  }
  if (text.includes('reject') || text.includes('absent') || text.includes('cancel')) {
    return {bg: colors.dangerLight, fg: colors.danger};
  }
  if (text.includes('pending') || text.includes('late') || text.includes('irregular')) {
    return {bg: colors.warningLight, fg: colors.warning};
  }
  return {bg: colors.primaryLight, fg: colors.primary};
}

function canRequestRegularisation(record: any) {
  if (record?.attendanceRequired === false || record?.displayStatus === 'EXEMPT') return false;
  const date = String(field(record, ['attendanceDate', 'date'], '')).slice(0, 10);
  const noPendingRequest = !record?.regularisationStatus || record?.regularisationStatus === 'NONE';
  if (!noPendingRequest || !date || date < earliestRegularisationDateKey() || date > todayDateKey()) return false;
  const dayStatus = String(field(record, ['displayStatus', 'status', 'attendanceStatus'], '')).replace(/[ _-]/g, '').toUpperCase();
  const attendanceStatus = String(
    record?.attendanceStatus || record?.displayStatus || record?.status || '',
  ).toUpperCase().replace(/[ -]/g, '_');
  const isCorrectable = attendanceStatus === 'IRREGULAR' || attendanceStatus === 'ABSENT';
  // Week-offs and other scheduled non-working days never need correction.
  if (['WEEKOFF', 'HOLIDAY', 'LEAVE'].includes(dayStatus)) return false;
  // An absence is an attendance exception and may be regularised just like an
  // irregular record. Virtual rows remain missing-punch requests.
  return record?.id ? isCorrectable : true;
}

function leaveStatusGroup(item: any): 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'OTHER' {
  const text = String(field(item, ['status', 'approvalStatus'], '')).toUpperCase();
  if (text.includes('REQUEST') || text.includes('PEND')) return 'PENDING';
  if (text.includes('APPROV')) return 'APPROVED';
  if (text.includes('REJECT')) return 'REJECTED';
  if (text.includes('CANCEL')) return 'CANCELLED';
  return 'OTHER';
}


function todayKey() {
  return new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Dubai'});
}

function punchDateTime(record: any, value: any) {
  if (!value) return null;
  const text = String(value);
  if (text.includes('T')) {
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const timeMatch = text.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!timeMatch) return null;

  const dateTextValue = String(field(record, ['attendanceDate', 'date', 'createdAt'], todayKey())).slice(0, 10);
  const date = new Date(`${dateTextValue}T${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}:${timeMatch[3] || '00'}`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function durationFromPunches(record: any) {
  const checkIn = punchDateTime(record, field(record, ['checkIn', 'checkInTime', 'inTime'], ''));
  const checkOut = punchDateTime(record, field(record, ['checkOut', 'checkOutTime', 'outTime'], ''));
  if (!checkIn || !checkOut) return '-';

  let seconds = Math.floor((checkOut.getTime() - checkIn.getTime()) / 1000);
  if (seconds < 0) {
    seconds += 24 * 60 * 60;
  }
  return seconds > 0 ? workDuration(seconds) : '-';
}

function attendanceTime(record: any) {
  const value = field(record, ['attendanceDate', 'date', 'createdAt'], '');
  const time = value ? new Date(value).getTime() : 0;
  return Number.isNaN(time) ? 0 : time;
}

function relativeAttendanceDay(record: any) {
  const date = String(field(record, ['attendanceDate', 'date', 'createdAt'], '')).slice(0, 10);
  const today = todayKey();
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toLocaleDateString('en-CA', {timeZone: 'Asia/Dubai'});
  if (date === today) return 'Today';
  if (date === yesterday) return 'Yesterday';
  return 'Earlier';
}

function attendanceLocation(record: any, kind: 'in' | 'out') {
  const address = kind === 'in'
    ? field(record, ['checkInAddress', 'checkInLocation'], '')
    : field(record, ['checkOutAddress', 'checkOutLocation'], '');
  if (address && address !== '-') return String(address);

  const latitude = kind === 'in'
    ? field(record, ['checkInLatitude', 'latitude'], '')
    : field(record, ['checkOutLatitude'], '');
  const longitude = kind === 'in'
    ? field(record, ['checkInLongitude', 'longitude'], '')
    : field(record, ['checkOutLongitude'], '');
  if (latitude !== '' && latitude !== '-' && longitude !== '' && longitude !== '-') {
    return `${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}`;
  }
  return 'Not recorded';
}

function hoursWorked(record: any, clock?: any) {
  const seconds = record?.atWorkSecond ?? clock?.atWorkSecond;
  if (seconds !== undefined && seconds !== null) return workDuration(Number(seconds));
  return record?.workedHours || record?.totalHours || record?.hours || record?.duration || durationFromPunches(record);
}

function regularisationLabel(record: any) {
  if (record?.attendanceRequired === false || record?.displayStatus === 'EXEMPT') return 'Attendance not required';
  const status = record?.regularisationStatus;
  const attendanceStatus = record?.attendanceStatus;
  const displayStatus = record?.displayStatus;
  if (status === 'REGULARISED' || attendanceStatus === 'REGULARISED') return 'Regularised';
  if (status === 'HAS_PENDING') return 'Pending';
  if (attendanceStatus === 'IRREGULAR' || String(displayStatus).toUpperCase() === 'ABSENT') return 'Request needed';
  if (displayStatus && displayStatus !== 'REGULAR') return String(displayStatus).replace(/_/g, ' ');
  return 'Regular';
}

function SectionTitle({title, subtitle, icon}: {title: string; subtitle?: string; icon: string}) {
  return (
    <View style={styles.sectionHead}>
      <View style={styles.sectionIcon}>
        <Icon name={icon as any} size={18} color={colors.primary} />
      </View>
      <View style={styles.sectionCopy}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {!!subtitle && <Text style={styles.sectionSub}>{subtitle}</Text>}
      </View>
    </View>
  );
}

function Metric({label, value, icon, tone = 'primary'}: {label: string; value?: any; icon: string; tone?: 'primary' | 'success' | 'warning' | 'info'}) {
  const palette = {
    primary: [colors.primaryLight, colors.primary],
    success: [colors.successLight, colors.success],
    warning: [colors.warningLight, colors.warning],
    info: [colors.infoLight, colors.info],
  }[tone];
  return (
    <Card style={styles.metric}>
      <View style={[styles.metricIcon, {backgroundColor: palette[0]}]}>
        <Icon name={icon as any} size={18} color={palette[1]} />
      </View>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue} numberOfLines={1}>{value || '-'}</Text>
    </Card>
  );
}

function HomeMetric({label, value, icon, tone}: {label: string; value?: any; icon: string; tone: 'success' | 'danger' | 'purple' | 'info'}) {
  const palette = {
    success: ['#ECFDF5', colors.success],
    danger: ['#FFF1F2', colors.danger],
    purple: ['#F5F3FF', colors.purple],
    info: ['#F0F9FF', colors.info],
  }[tone];
  return (
    <View style={styles.homeMetricTile}>
      <View style={[styles.homeMetricIconWrap, {backgroundColor: palette[0]}]}>
        <Icon name={icon as any} size={16} color={palette[1]} />
      </View>
      <View style={styles.homeMetricTextWrap}>
        <Text style={styles.homeMetricLabel} numberOfLines={1}>{label}</Text>
        <Text style={styles.homeMetricValue} numberOfLines={1}>{value || '—'}</Text>
      </View>
    </View>
  );
}

function Empty({title, text, icon = 'folder-open-outline', fullPage = false}: {title: string; text?: string; icon?: string; fullPage?: boolean}) {
  return (
    <View style={[styles.emptyState, fullPage && styles.emptyStatePage]}>
      <View style={styles.emptyIcon}>
        <Icon name={icon as any} size={28} color={colors.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {!!text && <Text style={styles.emptyText}>{text}</Text>}
    </View>
  );
}

function Pill({text}: {text?: string}) {
  const tone = statusTone(text);
  return (
    <View style={[styles.pill, {backgroundColor: tone.bg}]}>
      <Text style={[styles.pillText, {color: tone.fg}]}>{text || 'Open'}</Text>
    </View>
  );
}

function RecordCard({title, subtitle, meta, status, children}: {title: string; subtitle?: string; meta?: string; status?: string; children?: React.ReactNode}) {
  return (
    <Card style={styles.record}>
      <View style={styles.recordTop}>
        <View style={styles.recordText}>
          <Text style={styles.recordTitle}>{title}</Text>
          {!!subtitle && <Text style={styles.recordSub}>{subtitle}</Text>}
        </View>
        {!!status && <Pill text={status} />}
      </View>
      {!!meta && <Text style={styles.recordMeta}>{meta}</Text>}
      {children}
    </Card>
  );
}

function AttendanceEntry({record, onRegularise}: {record: any; onRegularise: (record: any) => void}) {
  const status = field(record, ['displayStatus', 'status', 'attendanceStatus'], '');
  const checkIn = timeText(field(record, ['checkIn', 'checkInTime', 'inTime']));
  const checkOut = timeText(field(record, ['checkOut', 'checkOutTime', 'outTime']));
  const normalizedStatus = String(status).replace(/[ _-]/g, '').toUpperCase();
  const accent = normalizedStatus === 'ABSENT' ? colors.danger
    : normalizedStatus === 'WEEKOFF' ? colors.primary
    : normalizedStatus === 'HOLIDAY' ? colors.purple
    : colors.success;

  return (
    <View style={[styles.attendanceEntry, {borderLeftColor: accent}]}>
      <View style={styles.attendanceEntryHead}>
        <View style={styles.attendanceHeadingGroup}>
          <View style={[styles.attendanceDateIcon, {backgroundColor: `${accent}16`}]}> 
            <Icon name="calendar-outline" size={19} color={accent} />
          </View>
          <View style={styles.attendanceDateWrap}>
            <Text style={styles.attendanceDate}>{dateText(field(record, ['attendanceDate', 'date', 'createdAt'], ''))}</Text>
            <Text style={styles.attendanceHours}>{hoursWorked(record)} worked</Text>
          </View>
        </View>
        <Pill text={status} />
      </View>

      <View style={styles.attendanceTimes}>
        <View style={styles.attendanceTimeColumn}>
          <View style={[styles.attendanceMetricIcon, {backgroundColor: colors.successLight}]}><Icon name="log-in-outline" size={16} color={colors.success} /></View>
          <Text style={styles.attendanceTimeLabel}>CHECK IN</Text>
          <Text style={styles.attendanceTimeValue}>{checkIn}</Text>
        </View>
        <View style={styles.attendanceTimeDivider} />
        <View style={styles.attendanceTimeColumn}>
          <View style={[styles.attendanceMetricIcon, {backgroundColor: colors.dangerLight}]}><Icon name="log-out-outline" size={16} color={colors.danger} /></View>
          <Text style={styles.attendanceTimeLabel}>CHECK OUT</Text>
          <Text style={styles.attendanceTimeValue}>{checkOut}</Text>
        </View>
        <View style={styles.attendanceTimeDivider} />
        <View style={styles.attendanceTimeColumn}>
          <View style={[styles.attendanceMetricIcon, {backgroundColor: colors.purpleLight}]}><Icon name="bar-chart-outline" size={16} color={colors.purple} /></View>
          <Text style={styles.attendanceTimeLabel}>HOURS WORKED</Text>
          <Text style={styles.attendanceTimeValue} numberOfLines={1}>{hoursWorked(record)}</Text>
        </View>
      </View>

      <View style={styles.attendanceLocations}>
        <View style={styles.attendanceLocationRow}>
          <View style={[styles.attendanceLocationIcon, {backgroundColor: colors.successLight}]}><Icon name="location-outline" size={16} color={colors.success} /></View>
          <View style={styles.attendanceLocationCopy}>
            <Text style={styles.attendanceLocationLabel}>IN LOCATION</Text>
            <Text style={styles.attendanceLocationValue} numberOfLines={2}>{attendanceLocation(record, 'in')}</Text>
          </View>
        </View>
        <View style={styles.attendanceLocationRow}>
          <View style={[styles.attendanceLocationIcon, {backgroundColor: colors.primaryLight}]}><Icon name="location-outline" size={16} color={colors.primary} /></View>
          <View style={styles.attendanceLocationCopy}>
            <Text style={styles.attendanceLocationLabel}>OUT LOCATION</Text>
            <Text style={styles.attendanceLocationValue} numberOfLines={2}>{attendanceLocation(record, 'out')}</Text>
          </View>
        </View>
      </View>

      {canRequestRegularisation(record) ? (
        <Pressable onPress={() => onRegularise(record)} style={({pressed}) => [styles.attendanceRegulariseLink, pressed && styles.pressed]}>
          <Icon name="create-outline" size={15} color={colors.warning} />
          <Text style={styles.attendanceRegulariseText}>Request regularisation</Text>
        </Pressable>
      ) : record.attendanceStatus === 'IRREGULAR' ? (
        <Text style={styles.attendanceRequestState}>{regularisationLabel(record)}</Text>
      ) : null}
    </View>
  );
}

function QuickActionTile({
  icon,
  label,
  tone = 'primary',
  onPress,
}: {
  icon: string;
  label: string;
  tone?: 'primary' | 'success' | 'warning' | 'info' | 'purple' | 'danger' | 'teal' | 'violet';
  onPress: () => void;
}) {
  const palette = {
    primary: [colors.primaryLight, colors.primary],
    purple: [colors.purpleLight, colors.purple],
    info: ['#F0F9FF', colors.accent],
    warning: [colors.warningLight, colors.warning],
    success: [colors.successLight, colors.success],
    danger: [colors.dangerLight, colors.danger],
    teal: [colors.tealSoft, colors.teal],
    violet: ['#F5F3FF', '#7C3AED'],
  }[tone];

  return (
    <ScalePressable onPress={onPress} style={styles.quickActionTile} scaleTo={0.93}>
      <View style={[styles.quickActionIconBox, {backgroundColor: palette[0]}]}>
        <Icon name={icon as any} size={22} color={palette[1]} />
      </View>
      <Text style={styles.quickActionLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>
        {label}
      </Text>
    </ScalePressable>
  );
}

function PageHeader({active, onBack, onApplyLeave, onApplyLoan}: {active: ModuleKey; onBack: () => void; onApplyLeave?: () => void; onApplyLoan?: () => void}) {
  const page = moduleInfo[active];
  const hasHeaderAction = (active === 'leave' && onApplyLeave) || (active === 'loans' && onApplyLoan);
  return (
    <ScreenHeader
      title={page.label}
      subtitle={page.subtitle}
      onBack={onBack}
      right={
        hasHeaderAction ? (
          <Pressable
            onPress={active === 'leave' ? onApplyLeave : onApplyLoan}
            style={({pressed}) => [styles.applyLeaveHeaderButton, pressed && styles.pressed]}>
            <Icon name="add-outline" size={16} color={colors.white} />
            <Text style={styles.applyLeaveHeaderText} numberOfLines={1}>Apply</Text>
          </Pressable>
        ) : undefined
      }
    />
  );
}

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function todayDateKey() {
  return dateKey(new Date());
}

// Keep the mobile picker aligned with the server policy. `Date#setMonth` can
// overflow at month ends (for example, March 31), so clamp to the last valid
// day in the target month instead of silently moving into a different month.
function earliestLeaveDateKey() {
  const today = new Date();
  const targetYear = today.getFullYear();
  const targetMonth = today.getMonth() - 2;
  const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return dateKey(new Date(targetYear, targetMonth, Math.min(today.getDate(), lastDay)));
}

function earliestRegularisationDateKey() {
  const today = new Date();
  const targetYear = today.getFullYear();
  const targetMonth = today.getMonth() - 1;
  const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return dateKey(new Date(targetYear, targetMonth, Math.min(today.getDate(), lastDay)));
}
function parseDateKey(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function CalendarDateField({
  label,
  value,
  onChange,
  minDate = earliestLeaveDateKey(),
  maxDate,
  variant = 'default',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  minDate?: string | null;
  maxDate?: string;
  variant?: 'default' | 'filter';
}) {
  const [open, setOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => parseDateKey(value) || new Date());
  const selectedDate = parseDateKey(value);
  const monthStart = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
  const firstDay = monthStart.getDay();
  const daysInMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
  const cells = Array.from({length: firstDay + daysInMonth}, (_, index) => (index < firstDay ? 0 : index - firstDay + 1));
  const monthLabel = visibleMonth.toLocaleDateString(undefined, {month: 'long', year: 'numeric'});

  function shiftMonth(offset: number) {
    setVisibleMonth(current => new Date(current.getFullYear(), current.getMonth() + offset, 1));
  }

  function openPicker() {
    setVisibleMonth(selectedDate || new Date());
    setOpen(true);
  }

  return (
    <>
      <Text style={variant === 'filter' ? styles.dateFilterLabel : styles.inputLabel}>{label}</Text>
      <Pressable onPress={openPicker} style={variant === 'filter' ? styles.dateFilterButton : styles.datePickerButton}>
        <Text style={[styles.datePickerValue, !value && styles.datePickerPlaceholder]}>{value || 'Select date'}</Text>
        <Icon name="calendar-outline" size={variant === 'filter' ? 16 : 18} color={colors.primary} />
      </Pressable>

      <SheetModal
        visible={open}
        onClose={() => setOpen(false)}
        title={label || 'Select date'}
        subtitle="Tap a day to apply"
        icon="calendar-outline"
        scrollable={false}>
        <View style={styles.calendarHeader}>
          <Pressable onPress={() => shiftMonth(-1)} style={({pressed}) => [styles.calendarNavButton, pressed && styles.pressed]}>
            <Icon name="chevron-back-outline" size={20} color={colors.primary} />
          </Pressable>
          <Text style={styles.calendarTitle}>{monthLabel}</Text>
          <Pressable onPress={() => shiftMonth(1)} style={({pressed}) => [styles.calendarNavButton, pressed && styles.pressed]}>
            <Icon name="chevron-forward-outline" size={20} color={colors.primary} />
          </Pressable>
        </View>

        <View style={styles.calendarWeekRow}>
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
            <Text key={day} style={styles.calendarWeekText}>{day}</Text>
          ))}
        </View>
        <View style={styles.calendarGrid}>
          {cells.map((day, index) => {
            const cellDate = day ? new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), day) : null;
            const cellKey = cellDate ? dateKey(cellDate) : '';
            const selected = value === cellKey;
            const isToday = cellKey === todayDateKey();
            const disabled = !day || Boolean(minDate && cellKey < minDate) || Boolean(maxDate && cellKey > maxDate);
            return (
              <Pressable
                key={`${index}-${day}`}
                disabled={disabled}
                onPress={() => {
                  onChange(cellKey);
                  setOpen(false);
                }}
                style={[
                  styles.calendarDay,
                  isToday && !selected && styles.calendarDayToday,
                  disabled && styles.calendarDayDisabled,
                  selected && styles.calendarDaySelected,
                ]}>
                {!!day && (
                  <Text
                    style={[
                      styles.calendarDayText,
                      isToday && !selected && styles.calendarDayTextToday,
                      disabled && styles.calendarDayTextDisabled,
                      selected && styles.calendarDayTextSelected,
                    ]}>
                    {day}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.calendarActions}>
          <View style={styles.flexOne}>
            <PrimaryButton
              title="Today"
              variant="outline"
              onPress={() => {
                onChange(dateKey(new Date()));
                setOpen(false);
              }}
            />
          </View>
          <View style={styles.flexOne}>
            <PrimaryButton title="Done" onPress={() => setOpen(false)} />
          </View>
        </View>
      </SheetModal>
    </>
  );
}

function LeaveRequestForm({
  leaveTypes,
  selectedLeaveType,
  setSelectedLeaveType,
  certificate,
  onPickCertificate,
  onSubmit,
  submitting,
}: {
  leaveTypes: any[];
  selectedLeaveType: any;
  setSelectedLeaveType: (value: any) => void;
  certificate: any;
  onPickCertificate: () => void;
  onSubmit: (values: {startDate: string; endDate: string; reason: string}) => void;
  submitting: boolean;
}) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const showCertificate = showLeaveCertificate(
    String(field(selectedLeaveType, ['name', 'leaveTypeName', 'typeName'], '')), startDate, endDate,
  );

  return (
    <Card style={styles.formCard}>
      <SectionTitle title="Request Leave" subtitle="Submit a new leave request to HR" icon="send-outline" />
      <Text style={styles.inputLabel}>Leave Type</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.leaveTypeRow}>
        {leaveTypes.map(type => {
          const selected = field(type, ['id']) === field(selectedLeaveType, ['id']);
          return (
            <Pressable
              key={String(field(type, ['id', 'leaveTypeId', 'name', 'leaveTypeName']))}
              onPress={() => setSelectedLeaveType(type)}
              style={[styles.leaveType, selected && styles.leaveTypeActive]}>
              <Text style={[styles.leaveTypeText, selected && styles.leaveTypeTextActive]}>
                {field(type, ['name', 'leaveTypeName', 'typeName'])}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {!leaveTypes.length && <Text style={styles.inlineHelp}>Leave types are not available yet.</Text>}

      <CalendarDateField label="Start Date" value={startDate} onChange={setStartDate} />
      <CalendarDateField label="End Date" value={endDate} onChange={setEndDate} />
      <Text style={styles.inlineHelp}>You can apply for leave up to 2 months in the past.</Text>

      {showCertificate && (
        <>
          <Text style={styles.inputLabel}>Sick leave certificate (required for more than one day)</Text>
          <Pressable onPress={onPickCertificate} style={styles.certificatePicker}>
            <Icon name="document-attach-outline" size={20} color={colors.primary} />
            <Text style={styles.certificatePickerText}>{certificate?.name || 'Attach certificate (PDF or image)'}</Text>
          </Pressable>
          <Text style={styles.inlineHelp}>No certificate is needed for one day. For more than one day, attach a certificate. The server checks the applicable leave days.</Text>
        </>
      )}

      <Text style={styles.inputLabel}>Reason</Text>
      <TextInput
        value={reason}
        onChangeText={setReason}
        placeholder="Reason for leave"
        placeholderTextColor={colors.subtle}
        multiline
        style={[styles.input, styles.reasonInput]}
      />
      <PrimaryButton
        title="Submit Leave Request"
        loading={submitting}
        onPress={() => onSubmit({startDate, endDate, reason})}
      />
    </Card>
  );
}

function LeaveBalanceCard({item}: {item: any}) {
  const used = Number(field(item, ['usedDays', 'used', 'consumedDays'], 0)) || 0;
  // `remainingDays` is calculated by the API from entitlement minus approved
  // leave. Fall back for older servers, but never present the original annual
  // allocation as though it were the employee's remaining balance.
  const reportedRemaining = field(item, ['remainingDays'], null);
  const rawAvailable = Number(field(item, ['availableDays', 'balance', 'available', 'remaining', 'days'], 0)) || 0;
  const fallbackTotal = rawAvailable + used;
  const total = Number(field(item, ['totalLeaveDays', 'totalDays', 'total'], fallbackTotal)) || fallbackTotal;
  const available = reportedRemaining !== null && reportedRemaining !== '-'
    ? Number(reportedRemaining)
    : (total > 0 ? Math.max(0, total - used) : rawAvailable);
  const ratio = total > 0 ? Math.min(1, Math.max(0, used / total)) : 0;
  const fillTone = available <= 0 && total > 0 ? colors.danger : ratio >= 0.7 ? colors.warning : colors.primary;

  return (
    <View style={styles.leaveBalanceItem}>
      <View style={styles.leaveBalanceHead}>
        <Text style={styles.leaveBalanceName} numberOfLines={1}>{field(item, ['leaveTypeName', 'name', 'typeName'])}</Text>
        <Text style={styles.leaveBalanceAvailable}>
          {available}
          <Text style={styles.leaveBalanceUnit}> left</Text>
        </Text>
      </View>
      <View style={styles.leaveProgressTrack}>
        <View style={[styles.leaveProgressFill, {width: `${ratio * 100}%`, backgroundColor: fillTone}]} />
      </View>
      <View style={styles.leaveBalanceMetaRow}>
        <Text style={styles.leaveBalanceMeta}>Used {used}</Text>
        <Text style={styles.leaveBalanceMeta}>Total {total}</Text>
      </View>
    </View>
  );
}

const LEAVE_HISTORY_PAGE_SIZE = 6;

function LeaveHistoryList({requests}: {requests: any[]}) {
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [visibleCount, setVisibleCount] = useState(LEAVE_HISTORY_PAGE_SIZE);

  const counts = useMemo(() => {
    const base = {ALL: requests.length, PENDING: 0, APPROVED: 0, REJECTED: 0};
    requests.forEach(item => {
      const group = leaveStatusGroup(item);
      if (group === 'PENDING' || group === 'APPROVED' || group === 'REJECTED') {
        base[group] += 1;
      }
    });
    return base;
  }, [requests]);

  const filtered = useMemo(() => {
    if (filter === 'ALL') return requests;
    return requests.filter(item => leaveStatusGroup(item) === filter);
  }, [requests, filter]);

  const visible = filtered.slice(0, visibleCount);
  const remaining = filtered.length - visible.length;

  if (!requests.length) {
    return <Empty title="No Leave Requests" text="Submitted leave requests will appear here." icon="calendar-outline" />;
  }

  const filters: {key: typeof filter; label: string}[] = [
    {key: 'ALL', label: `All (${counts.ALL})`},
    {key: 'PENDING', label: `Pending (${counts.PENDING})`},
    {key: 'APPROVED', label: `Approved (${counts.APPROVED})`},
    {key: 'REJECTED', label: `Rejected (${counts.REJECTED})`},
  ];

  return (
    <>
      <View style={styles.leaveFilterRow}>
        {filters.map(f => (
          <Pressable
            key={f.key}
            onPress={() => {
              setFilter(f.key);
              setVisibleCount(LEAVE_HISTORY_PAGE_SIZE);
            }}
            style={[styles.leaveFilterChip, filter === f.key && styles.leaveFilterChipActive]}>
            <Text style={[styles.leaveFilterText, filter === f.key && styles.leaveFilterTextActive]}>{f.label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.leaveListHead}>
        <Text style={styles.leaveListHeadLeft}>Date / Leave Type</Text>
        <View style={styles.leaveListHeadRight}>
          <Text style={styles.leaveListHeadStatus}>Status</Text>
          <Icon name="filter-outline" size={19} color={colors.textMid} />
        </View>
      </View>

      {filtered.length === 0 ? (
        <Empty title="No matching requests" text="Try a different filter above." icon="filter-outline" />
      ) : (
        <>
          {visible.map(item => (
            <LeaveHistoryEntry
              key={String(field(item, ['id', 'requestId', 'startDate']))}
              item={item}
            />
          ))}
          {remaining > 0 && (
            <Pressable onPress={() => setVisibleCount(v => v + LEAVE_HISTORY_PAGE_SIZE)} style={styles.showMoreButton}>
              <Text style={styles.showMoreText}>Show {Math.min(LEAVE_HISTORY_PAGE_SIZE, remaining)} more</Text>
              <Icon name="chevron-down-outline" size={14} color={colors.primary} />
            </Pressable>
          )}
          {remaining <= 0 && filtered.length > LEAVE_HISTORY_PAGE_SIZE && (
            <Pressable onPress={() => setVisibleCount(LEAVE_HISTORY_PAGE_SIZE)} style={styles.showMoreButton}>
              <Text style={styles.showMoreText}>Show less</Text>
              <Icon name="chevron-up-outline" size={14} color={colors.primary} />
            </Pressable>
          )}
        </>
      )}
    </>
  );
}

function LeaveHistoryEntry({item}: {item: any}) {
  const startDate = field(item, ['startDate', 'fromDate'], '');
  const endDate = field(item, ['endDate', 'toDate'], '');
  const parsed = new Date(`${String(startDate).slice(0, 10)}T12:00:00`);
  const validDate = !Number.isNaN(parsed.getTime());
  const days = field(item, ['requestedDays', 'days', 'totalDays'], '-');
  const reason = field(item, ['reason', 'remarks', 'description'], '');
  const status = field(item, ['status', 'approvalStatus'], 'REQUESTED');
  const tone = statusTone(status);

  return (
    <Pressable style={({pressed}) => [styles.leaveHistoryPressable, pressed && styles.pressed]}>
      <View style={styles.leaveHistoryEntry}>
        <View style={styles.leaveDateColumn}>
          <Text style={styles.leaveDateDay}>{validDate ? parsed.getDate() : '-'}</Text>
          <Text style={styles.leaveDateMonth}>{validDate ? parsed.toLocaleString('en-US', {month: 'short'}).toUpperCase() : ''}</Text>
          <Text style={styles.leaveDateYear}>{validDate ? parsed.getFullYear() : ''}</Text>
        </View>
        <View style={styles.leaveEntryDivider} />
        <View style={styles.leaveEntryCopy}>
          <View style={styles.leaveEntryTitleRow}>
            <Text style={styles.leaveEntryTitle} numberOfLines={1}>{field(item, ['leaveTypeName', 'typeName', 'name'])}</Text>
            <View style={[styles.leaveStatusPill, {backgroundColor: tone.bg}]}>
              <View style={[styles.leaveStatusDot, {backgroundColor: tone.fg}]} />
              <Text style={[styles.leaveStatusText, {color: tone.fg}]}>{String(status).replace(/_/g, ' ')}</Text>
            </View>
            <Icon name="chevron-forward-outline" size={19} color={colors.muted} />
          </View>
          <View style={styles.leaveEntryMetaRow}>
            <Icon name="calendar-outline" size={15} color={colors.muted} />
            <Text style={styles.leaveEntryMeta} numberOfLines={1}>{dateText(startDate)} – {dateText(endDate)}</Text>
          </View>
          <View style={styles.leaveEntryMetaRow}>
            <Icon name="time-outline" size={15} color={colors.muted} />
            <Text style={styles.leaveEntryMeta}>{days} day{Number(days) === 1 ? '' : 's'}</Text>
          </View>
          {!!reason && reason !== '-' && (
            <View style={styles.leaveEntryMetaRow}>
              <Icon name="document-text" size={15} color={colors.muted} />
              <Text style={styles.leaveEntryMeta} numberOfLines={2}>{reason}</Text>
            </View>
          )}
          <LeaveAttachments request={item} />
        </View>
      </View>
    </Pressable>
  );
}

function loanStatusGroup(item: any): 'PENDING' | 'APPROVED' | 'REJECTED' | 'OTHER' {
  const text = String(field(item, ['status'], '')).toUpperCase();
  if (text === 'PENDING') return 'PENDING';
  if (text === 'APPROVED') return 'APPROVED';
  if (text === 'REJECTED') return 'REJECTED';
  return 'OTHER';
}

function loanTypeLabel(value: string) {
  return LOAN_TYPES.find(type => type.value === value)?.label || value;
}

function LoanRequestForm({onSubmit, submitting}: {onSubmit: (values: {loanType: string; amount: string; installments: string; reason: string}) => void; submitting: boolean}) {
  const [loanType, setLoanType] = useState(LOAN_TYPES[0].value);
  const [amount, setAmount] = useState('');
  const [installments, setInstallments] = useState('');
  const [reason, setReason] = useState('');

  return (
    <View style={styles.sheetForm}>
      <Text style={styles.sheetInputLabel}>Type</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sheetChipRow}>
        {LOAN_TYPES.map(type => {
          const selected = loanType === type.value;
          return (
            <Pressable key={type.value} onPress={() => setLoanType(type.value)} style={[styles.leaveType, selected && styles.leaveTypeActive]}>
              <Text style={[styles.leaveTypeText, selected && styles.leaveTypeTextActive]}>{type.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Text style={styles.sheetInputLabel}>Amount</Text>
      <TextInput
        value={amount}
        onChangeText={setAmount}
        placeholder="Requested amount"
        placeholderTextColor={colors.subtle}
        keyboardType="numeric"
        style={styles.sheetInput}
      />
      <Text style={styles.sheetInputLabel}>Installments</Text>
      <TextInput
        value={installments}
        onChangeText={setInstallments}
        placeholder="Number of installments"
        placeholderTextColor={colors.subtle}
        keyboardType="numeric"
        style={styles.sheetInput}
      />
      <Text style={styles.sheetInputLabel}>Reason</Text>
      <TextInput
        value={reason}
        onChangeText={setReason}
        placeholder="Reason for the request"
        placeholderTextColor={colors.subtle}
        multiline
        style={[styles.sheetInput, styles.reasonInput]}
      />
      <PrimaryButton title="Submit Loan Request" loading={submitting} onPress={() => onSubmit({loanType, amount, installments, reason})} />
    </View>
  );
}

function LoanHistoryList({requests}: {requests: any[]}) {
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');

  const counts = useMemo(() => {
    const base = {ALL: requests.length, PENDING: 0, APPROVED: 0, REJECTED: 0};
    requests.forEach(item => {
      const group = loanStatusGroup(item);
      if (group === 'PENDING' || group === 'APPROVED' || group === 'REJECTED') {
        base[group] += 1;
      }
    });
    return base;
  }, [requests]);

  const filtered = useMemo(() => {
    if (filter === 'ALL') return requests;
    return requests.filter(item => loanStatusGroup(item) === filter);
  }, [requests, filter]);

  if (!requests.length) {
    return <Empty title="No Loan Requests" text="Submitted loan requests will appear here." icon="cash-outline" />;
  }

  const filters: {key: typeof filter; label: string}[] = [
    {key: 'ALL', label: `All (${counts.ALL})`},
    {key: 'PENDING', label: `Pending (${counts.PENDING})`},
    {key: 'APPROVED', label: `Approved (${counts.APPROVED})`},
    {key: 'REJECTED', label: `Rejected (${counts.REJECTED})`},
  ];

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.leaveFilterRow}>
        {filters.map(f => (
          <Pressable key={f.key} onPress={() => setFilter(f.key)} style={[styles.leaveFilterChip, filter === f.key && styles.leaveFilterChipActive]}>
            <Text style={[styles.leaveFilterText, filter === f.key && styles.leaveFilterTextActive]}>{f.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {filtered.length === 0 ? (
        <Empty title="No matching requests" text="Try a different filter above." icon="filter-outline" />
      ) : (
        filtered.map(item => (
          <RecordCard
            key={String(field(item, ['id'], ''))}
            title={loanTypeLabel(field(item, ['loanType'], ''))}
            subtitle={money(field(item, ['requestedAmount'], ''), '')}
            meta={[
              field(item, ['requestedInstallments'], '') ? `${field(item, ['requestedInstallments'], '')} installments` : '',
              field(item, ['reason'], ''),
              field(item, ['reviewRemarks'], ''),
            ]
              .filter(Boolean)
              .join('  •  ')}
            status={field(item, ['status'], '')}
          />
        ))
      )}
    </>
  );
}

export default function HomeScreen({onRootChange}: {onRootChange?: (isRoot: boolean) => void}) {
  const insets = useSafeAreaInsets();
  const {width: windowWidth} = useWindowDimensions();
  const {user, profile, refreshProfile} = useAuth();
  const [active, setActive] = useState<ModuleKey>('overview');
  const [performanceTarget, setPerformanceTarget] = useState<PerformanceTarget>();
  const [clock, setClock] = useState<any>(null);
  const [workInfo, setWorkInfo] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<any[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
  const [leaveBalance, setLeaveBalance] = useState<any[]>([]);
  const [payslips, setPayslips] = useState<any[]>([]);
  const [selectedPayslip, setSelectedPayslip] = useState<any>(null);
  const [downloadingPayslipId, setDownloadingPayslipId] = useState('');
  const {visibility: moduleVisibility, refreshVisibility} = useModuleVisibility(profile?.companyId || user?.companyId);
  const [holidays, setHolidays] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [loanRequests, setLoanRequests] = useState<any[]>([]);
  const [submittingLoan, setSubmittingLoan] = useState(false);
  const [loanModalVisible, setLoanModalVisible] = useState(false);
  const [selectedLeaveType, setSelectedLeaveType] = useState<any>(null);
  const [sickLeaveCertificate, setSickLeaveCertificate] = useState<any>(null);
  const [online, setOnline] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submittingLeave, setSubmittingLeave] = useState(false);
  const [uploadingDocument, setUploadingDocument] = useState(false);
  const [lastDocumentUpload, setLastDocumentUpload] = useState('');
  const [regularisationTarget, setRegularisationTarget] = useState<any>(null);
  const [regularisationType, setRegularisationType] = useState(REGULARISATION_TYPES[1].value);
  const [regularisationReason, setRegularisationReason] = useState('');
  const [regularisationCheckIn, setRegularisationCheckIn] = useState('09:00');
  const [regularisationCheckOut, setRegularisationCheckOut] = useState('');
  const [submittingRegularisation, setSubmittingRegularisation] = useState(false);
  const [attendanceFrom, setAttendanceFrom] = useState('');
  const [attendanceTo, setAttendanceTo] = useState('');
  const [appliedAttendanceFrom, setAppliedAttendanceFrom] = useState('');
  const [appliedAttendanceTo, setAppliedAttendanceTo] = useState('');
  const [attendanceLoading, setAttendanceLoading] = useState(false);

  const load = useCallback(async () => {
    const network = await NetInfo.fetch();
    setOnline(Boolean(network.isConnected));
    if (!network.isConnected) {
      return;
    }

    const results = await Promise.allSettled([
      api.clockStatus(),
      api.workInfo(),
      api.documentRequests(),
      api.attendanceFullView({from: earliestRegularisationDateKey(), to: todayDateKey(), size: 50}),
      api.myLeave(),
      api.leaveTypes(),
      api.leaveBalance(),
      api.myPayslips(),
      api.holidays(),
      api.announcements(),
      api.myLoanRequests(),
      refreshProfile(),
    ]);

    const [clockRes, workRes, docsRes, attendanceRes, leaveRes, typesRes, balanceRes, paysRes, holidayRes, announcementsRes, loansRes] = results;
    if (clockRes.status === 'fulfilled') setClock(clockRes.value);
    if (workRes.status === 'fulfilled') setWorkInfo(workRes.value);
    if (docsRes.status === 'fulfilled') setDocuments(asArray(docsRes.value));
    if (attendanceRes.status === 'fulfilled') setAttendance(asArray(attendanceRes.value));
    if (leaveRes.status === 'fulfilled') setLeaveRequests(asArray(leaveRes.value));
    if (typesRes.status === 'fulfilled') {
      const items = asArray(typesRes.value);
      setLeaveTypes(items);
      setSelectedLeaveType((current: any) => current || items[0] || null);
    }
    if (balanceRes.status === 'fulfilled') setLeaveBalance(asArray(balanceRes.value));
    if (paysRes.status === 'fulfilled') setPayslips(asArray(paysRes.value));
    if (holidayRes.status === 'fulfilled') setHolidays(asArray(holidayRes.value));
    if (announcementsRes.status === 'fulfilled') setAnnouncements(asArray(announcementsRes.value));
    if (loansRes.status === 'fulfilled') setLoanRequests(asArray(loansRes.value));
  }, [refreshProfile]);

  // The original screen only filtered the one-month default dataset in memory.
  // Fetch the selected range from the same full-view endpoint used by web so a
  // filter can return older attendance as well.
  useEffect(() => {
    if (!appliedAttendanceFrom && !appliedAttendanceTo) return;

    let current = true;
    const timeout = setTimeout(async () => {
      setAttendanceLoading(true);
      try {
        const result = await api.attendanceFullView({
          ...(appliedAttendanceFrom ? {from: appliedAttendanceFrom} : {}),
          ...(appliedAttendanceTo ? {to: appliedAttendanceTo} : {}),
          size: 500,
        });
        if (current) setAttendance(asArray(result));
      } catch (err: any) {
        if (current) Alert.alert('Attendance', err.message || 'Unable to load attendance for this date range.');
      } finally {
        if (current) setAttendanceLoading(false);
      }
    }, 250);

    return () => {
      current = false;
      clearTimeout(timeout);
    };
  }, [appliedAttendanceFrom, appliedAttendanceTo]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!moduleIsVisible(active, moduleVisibility)) {
      setActive('overview');
      setLoanModalVisible(false);
      setSelectedPayslip(null);
    }
  }, [active, moduleVisibility]);

  useEffect(() => {
    onRootChange?.(active === 'overview');
  }, [active, onRootChange]);

  const upcomingHolidays = useMemo(
    () =>
      holidays
        .filter(item => {
          const raw = field(item, ['date', 'holidayDate', 'startDate'], '');
          const date = raw ? new Date(raw) : null;
          return date && !Number.isNaN(date.getTime()) && date >= new Date(new Date().toDateString());
        })
        .slice(0, 6),
    [holidays],
  );

  const filteredAttendance = useMemo(() => {
    const from = appliedAttendanceFrom.trim();
    const to = appliedAttendanceTo.trim();
    const records = !from && !to
      ? attendance
      : attendance.filter(item => {
          const date = String(field(item, ['attendanceDate', 'date', 'createdAt'], '')).slice(0, 10);
          if (!date) return false;
          if (from && date < from) return false;
          if (to && date > to) return false;
          return true;
        });

    return [...records].sort((a, b) => attendanceTime(b) - attendanceTime(a));
  }, [attendance, appliedAttendanceFrom, appliedAttendanceTo]);

  const attendanceSections = useMemo(() => {
    if (appliedAttendanceFrom || appliedAttendanceTo) {
      return [{title: 'Filtered results', records: filteredAttendance}];
    }

    const grouped = new Map<string, any[]>([
      ['Today', []],
      ['Yesterday', []],
      ['Earlier', []],
    ]);
    filteredAttendance.forEach(record => grouped.get(relativeAttendanceDay(record))?.push(record));
    return Array.from(grouped.entries())
      .filter(([, records]) => records.length)
      .map(([title, records]) => ({title, records}));
  }, [filteredAttendance, appliedAttendanceFrom, appliedAttendanceTo]);

  const todayRecord = useMemo(
    () => attendance.find(item => item?.attendanceDate === todayKey()) || null,
    [attendance],
  );

  async function refresh() {
    await refreshVisibility();
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }

  async function openPayslipPdf(item: any) {
    const url = payslipPdfUrl(item);
    const id = payslipId(item);
    if (!url) {
      Alert.alert(
        'Payslip PDF not available',
        'This salary slip does not include enough information to open the generated PDF.',
      );
      return;
    }

    const downloadKey = String(id || field(item, ['month', 'payPeriod', 'startDate'], Date.now()));
    setDownloadingPayslipId(downloadKey);
    try {
      const fileName = `${safeFileName(payslipLabel(item))}-${safeFileName(String(id || 'salary-slip'))}.pdf`;
      const headers = url.startsWith(API_BASE_URL)
        ? apiAuthHeaders({Accept: 'application/pdf'})
        : {Accept: 'application/pdf'};
      if (Platform.OS === 'android') {
        const result = await downloadPayslipPdf(url, fileName, headers);
        Alert.alert('Payslip PDF', result || 'Download started.');
        return;
      }

      const path = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/${fileName}`;
      const result = await ReactNativeBlobUtil.config({
        fileCache: true,
        path,
        appendExt: 'pdf',
      }).fetch('GET', url, headers);
      const status = result.info().status;
      if (status < 200 || status >= 300) {
        throw new Error(`Unable to download payslip PDF (${status}).`);
      }

      ReactNativeBlobUtil.ios.openDocument(result.path());
    } catch (err: any) {
      Alert.alert('Payslip PDF', err?.message || 'Unable to open the payslip PDF.');
    } finally {
      setDownloadingPayslipId('');
    }
  }

  async function submitLeave(values: {startDate: string; endDate: string; reason: string}) {
    if (!selectedLeaveType) {
      Alert.alert('Leave Request', 'Please select a leave type.');
      return;
    }
    if (!values.startDate || !values.endDate) {
      Alert.alert('Leave Request', 'Please enter start date and end date.');
      return;
    }
    if (values.endDate < values.startDate) {
      Alert.alert('Leave Request', 'End date cannot be before start date.');
      return;
    }
    if (values.startDate < earliestLeaveDateKey()) {
      Alert.alert('Leave Request', `Leave can only be applied up to 2 months in the past (from ${earliestLeaveDateKey()}).`);
      return;
    }
    // The server determines the applicable leave days using company holidays
    // and week-off rules, and requires a certificate only above one sick day.

    setSubmittingLeave(true);
    try {
      const leaveTypeId = field(selectedLeaveType, ['id', 'leaveTypeId'], '');
      await api.applyLeave({
        leaveTypeId,
        startDate: values.startDate,
        endDate: values.endDate,
        reason: values.reason,
        certificate: sickLeaveCertificate && showLeaveCertificate(
          String(field(selectedLeaveType, ['name', 'leaveTypeName', 'typeName'], '')), values.startDate, values.endDate,
        ) ? uploadFile(sickLeaveCertificate) : undefined,
      });
      Alert.alert('Leave Request', 'Leave request submitted successfully.');
      setSickLeaveCertificate(null);
      await load();
      setActive('leave');
    } catch (err: any) {
      Alert.alert('Leave Request', err.message || 'Unable to submit leave request.');
    } finally {
      setSubmittingLeave(false);
    }
  }

  async function submitLoan(values: {loanType: string; amount: string; installments: string; reason: string}) {
    const amount = Number(values.amount);
    const installments = Number(values.installments);
    if (!amount || amount <= 0) {
      Alert.alert('Loan Request', 'Please enter a valid amount.');
      return;
    }
    if (!installments || installments <= 0) {
      Alert.alert('Loan Request', 'Please enter a valid number of installments.');
      return;
    }

    setSubmittingLoan(true);
    try {
      await api.submitLoanRequest({
        loanType: values.loanType,
        requestedAmount: amount,
        requestedInstallments: installments,
        reason: values.reason,
      });
      setLoanModalVisible(false);
      Alert.alert('Loan Request', 'Loan request submitted successfully.');
      await load();
    } catch (err: any) {
      Alert.alert('Loan Request', err.message || 'Unable to submit loan request.');
    } finally {
      setSubmittingLoan(false);
    }
  }

  async function chooseDocument() {
    setUploadingDocument(true);
    try {
      const [file] = await pick({type: [types.allFiles], allowMultiSelection: false});
      const result = await api.uploadDocument(uploadFile(file));
      setLastDocumentUpload(result?.path || file?.name || '');
      const latestDocuments = await api.documentRequests();
      setDocuments(asArray(latestDocuments));
      Alert.alert('Uploaded', result?.path || 'Document uploaded successfully.');
    } catch (err: any) {
      if (!String(err?.message || '').toLowerCase().includes('cancel')) {
        Alert.alert('Upload Failed', err.message || 'Unable to upload document.');
      }
    } finally {
      setUploadingDocument(false);
    }
  }

  async function chooseSickLeaveCertificate() {
    try {
      const [file] = await pick({type: [types.pdf, types.images], allowMultiSelection: false});
      setSickLeaveCertificate(file);
    } catch (err: any) {
      if (!String(err?.message || '').toLowerCase().includes('cancel')) {
        Alert.alert('Certificate', err.message || 'Unable to select the certificate.');
      }
    }
  }

  async function submitRegularisation() {
    if (!regularisationTarget) {
      Alert.alert('Regularisation', 'Select an attendance date first.');
      return;
    }
    if (!regularisationReason.trim()) {
      Alert.alert('Regularisation', 'Please enter a reason.');
      return;
    }
    setSubmittingRegularisation(true);
    try {
      const isVirtualDate = !regularisationTarget.id;
      if (isVirtualDate && !/^([01]\d|2[0-3]):[0-5]\d$/.test(regularisationCheckIn)) {
        Alert.alert('Regularisation', 'Enter a valid check-in time in HH:MM format.');
        return;
      }
      if (isVirtualDate && regularisationCheckOut.trim() && !/^([01]\d|2[0-3]):[0-5]\d$/.test(regularisationCheckOut.trim())) {
        Alert.alert('Regularisation', 'Enter a valid check-out time in HH:MM format.');
        return;
      }
      await api.submitRegularisationRequest(isVirtualDate
        ? {
            attendanceDate: field(regularisationTarget, ['attendanceDate', 'date']),
            requestType: 'MISSING_PUNCH',
            requestedCheckIn: regularisationCheckIn,
            ...(regularisationCheckOut.trim() ? {requestedCheckOut: regularisationCheckOut.trim()} : {}),
            reason: regularisationReason.trim(),
          }
        : {
            attendanceId: regularisationTarget.id,
            requestType: regularisationType,
            reason: regularisationReason.trim(),
          });
      setRegularisationTarget(null);
      setRegularisationReason('');
      setRegularisationCheckIn('09:00');
      setRegularisationCheckOut('');
      setRegularisationType(REGULARISATION_TYPES[1].value);
      await load();
      Alert.alert('Regularisation', 'Request submitted successfully.');
    } catch (err: any) {
      Alert.alert('Regularisation', err.message || 'Failed to submit request.');
    } finally {
      setSubmittingRegularisation(false);
    }
  }

  function openRegularisationRequest(record: any) {
    setRegularisationTarget(record);
    setRegularisationType(record?.id ? REGULARISATION_TYPES[1].value : 'MISSING_PUNCH');
    setRegularisationCheckIn('09:00');
    setRegularisationCheckOut('');
    setActive('attendance');
  }

  function renderOverview() {
    const statusText = clock?.online ? 'Checked in' : clock?.attendanceRequired === false ? 'Attendance not required' : 'Not checked in';
    const latestAnnouncement = announcements
      .filter(item => !String(field(item, ['expiresOn', 'expiryDate'], '')).slice(0, 10) || String(field(item, ['expiresOn', 'expiryDate'], '')).slice(0, 10) >= todayDateKey())
      .sort((a, b) => String(field(b, ['createdAt', 'publishedAt'], '')).localeCompare(String(field(a, ['createdAt', 'publishedAt'], ''))))[0];

    return (
      <>
        <FadeInView delay={40}>
          <View style={styles.homeAttendanceCard}>
            <AttendanceOverviewHeader statusText={statusText} online={Boolean(clock?.online)} />
            <View style={styles.homeAttendanceMetricsGrid}>
              <View style={styles.homeMetricRow}>
                <HomeMetric icon="log-in-outline" label="Check In" value={timeText(clock?.checkIn)} tone="success" />
                <HomeMetric icon="log-out-outline" label="Check Out" value={timeText(clock?.checkOut)} tone="danger" />
              </View>
              <View style={styles.homeMetricRow}>
                <HomeMetric icon="stopwatch-outline" label="Hours Worked" value={hoursWorked(todayRecord, clock)} tone="purple" />
                <HomeMetric icon="calendar-outline" label="Shift" value={profile?.shiftName || workInfo?.shiftName || 'General Shift'} tone="info" />
              </View>
            </View>
          </View>
        </FadeInView>

        <FadeInView delay={80}>
          <View style={styles.modulesHead}>
            <Text style={styles.modulesTitle}>Quick Actions</Text>
            <Pressable onPress={() => setActive('attendance')} style={({pressed}) => [styles.viewAllLink, pressed && styles.pressed]}>
              <Text style={styles.viewAllText}>View all</Text>
              <Icon name="chevron-forward-outline" size={15} color={colors.primary} />
            </Pressable>
          </View>

          <View style={styles.quickActionsCard}>
            <View style={styles.quickActionsRow}>
              <QuickActionTile icon="analytics" label="Attendance" tone="primary" onPress={() => setActive('attendance')} />
              <QuickActionTile icon="paper-plane" label="Leave" tone="purple" onPress={() => setActive('leave')} />
              <QuickActionTile icon="document-text-outline" label="Documents" tone="info" onPress={() => setActive('documents')} />
              <QuickActionTile icon="time" label="Hours" tone="warning" onPress={() => setActive('hours')} />
            </View>
            <View style={styles.quickActionsRow}>
              <QuickActionTile icon="sunny" label="Holidays" tone="success" onPress={() => setActive('holidays')} />
              <QuickActionTile icon="megaphone-outline" label="Announcements" tone="danger" onPress={() => setActive('announcements')} />
              <QuickActionTile icon="checkmark-circle" label="Performance" tone="violet" onPress={() => {setPerformanceTarget(undefined); setActive('performance');}} />
              {moduleIsVisible('payslips', moduleVisibility) && (
                <QuickActionTile icon="wallet" label="Payslips" tone="teal" onPress={() => setActive('payslips')} />
              )}
            </View>
          </View>
        </FadeInView>

        <FadeInView delay={120}>
          <ScalePressable onPress={() => setActive('announcements')} style={styles.homeAnnouncementCard} scaleTo={0.985}>
            <View style={styles.homeAnnouncementHead}>
              <View style={styles.homeAnnouncementIcon}>
                <Icon name="megaphone-outline" size={20} color={colors.primary} />
              </View>
              <View style={styles.homeAnnouncementCopy}>
                <Text style={styles.homeAnnouncementTitle}>Latest Announcements</Text>
                <Text style={styles.homeAnnouncementSub}>Stay updated with company news</Text>
              </View>
              <View style={styles.viewAllRow}>
                <Text style={styles.viewAllText}>View all</Text>
                <Icon name="chevron-forward-outline" size={14} color={colors.primary} />
              </View>
            </View>
            {latestAnnouncement ? (
              <View style={styles.homeAnnouncementBody}>
                <View style={styles.homeAnnouncementBodyTop}>
                  <View style={styles.announcementNewBadge}>
                    <Text style={styles.announcementNewBadgeText}>NEW</Text>
                  </View>
                  <Text style={styles.homeAnnouncementBodyDate}>
                    {dateText(field(latestAnnouncement, ['createdAt', 'publishedAt'], ''))}
                  </Text>
                </View>
                <Text style={styles.homeAnnouncementBodyTitle} numberOfLines={1}>
                  {field(latestAnnouncement, ['title', 'subject'], 'Announcement')}
                </Text>
                <Text style={styles.homeAnnouncementBodyText} numberOfLines={2}>
                  {field(latestAnnouncement, ['description', 'message', 'content'], 'Tap to read the update.')}
                </Text>
              </View>
            ) : (
              <View style={styles.homeAnnouncementEmpty}>
                <View style={styles.homeAnnouncementEmptyIcon}>
                  <Icon name="checkmark-circle-outline" size={22} color={colors.success} />
                </View>
                <View style={styles.homeAnnouncementCopy}>
                  <Text style={styles.homeAnnouncementEmptyTitle}>All caught up</Text>
                  <Text style={styles.homeAnnouncementEmptyText}>You have no unread company announcements.</Text>
                </View>
              </View>
            )}
          </ScalePressable>
        </FadeInView>
      </>
    );
  }

  function renderAttendance() {
    const filterHorizontalPadding = 20;
    const filterGap = 8;
    const filterApplyWidth = 84;
    const filterAvailableWidth = Math.max(0, windowWidth - filterHorizontalPadding);
    const filterDateFieldWidth = Math.max(108, Math.floor((filterAvailableWidth - filterApplyWidth - filterGap * 2) / 2));

    return (
      <>
        <View style={styles.attendanceFilterInline}>
          <View style={styles.dateFilterRow}>
            <View style={[styles.dateFilterField, {width: filterDateFieldWidth}]}>
              <CalendarDateField
                label="From"
                value={attendanceFrom}
                onChange={value => {
                  setAttendanceFrom(value);
                  if (attendanceTo && value > attendanceTo) setAttendanceTo(value);
                }}
                minDate={null}
                maxDate={todayDateKey()}
                variant="filter"
              />
            </View>
            <View style={[styles.dateFilterField, {width: filterDateFieldWidth}]}>
              <CalendarDateField
                label="To"
                value={attendanceTo}
                onChange={value => {
                  setAttendanceTo(value);
                  if (attendanceFrom && value < attendanceFrom) setAttendanceFrom(value);
                }}
                minDate={null}
                maxDate={todayDateKey()}
                variant="filter"
              />
            </View>
            <View style={[styles.dateFilterActionColumn, {width: filterApplyWidth}]}>
              <Pressable
                onPress={() => {
                  setAttendanceFrom('');
                  setAttendanceTo('');
                  setAppliedAttendanceFrom('');
                  setAppliedAttendanceTo('');
                  load();
                }}
                hitSlop={8}
                style={({pressed}) => [styles.dateFilterClearTextButton, pressed && styles.pressed]}>
                <Text style={styles.dateFilterClearText}>Clear</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (!attendanceFrom && !attendanceTo) {
                    Alert.alert('Attendance', 'Select at least one date to search.');
                    return;
                  }
                  setAppliedAttendanceFrom(attendanceFrom);
                  setAppliedAttendanceTo(attendanceTo);
                }}
                style={({pressed}) => [styles.dateFilterApply, {width: filterApplyWidth}, pressed && styles.pressed]}>
                <Text style={styles.dateFilterApplyText}>Apply</Text>
              </Pressable>
            </View>
          </View>
        </View>

        <View style={styles.attendanceHistoryHead}>
          <Text style={styles.attendanceHistoryTitle}>Attendance</Text>
          <View style={styles.attendanceHistoryMeta}>
            <Text style={styles.attendanceHistorySub}>{attendanceLoading ? 'Loading selected dates…' : `${filteredAttendance.length} record${filteredAttendance.length === 1 ? '' : 's'} found`}</Text>
            {(appliedAttendanceFrom || appliedAttendanceTo) && <Pill text="Filtered" />}
          </View>
        </View>

        {filteredAttendance.length ? (
          attendanceSections.map(section => (
            <View style={styles.attendanceSection} key={section.title}>
              <Text style={styles.attendanceSectionTitle}>{section.title}</Text>
              <View style={styles.attendanceList}>
                {section.records.map(item => (
                  <AttendanceEntry
                    key={String(field(item, ['id', 'attendanceDate', 'date']))}
                    record={item}
                    onRegularise={openRegularisationRequest}
                  />
                ))}
              </View>
            </View>
          ))
        ) : (
          <Empty title="No Attendance Records" text="Try changing the date range to view older attendance." icon="calendar-clear-outline" />
        )}

        {renderRegularisationModal()}
      </>
    );
  }

  function renderRegularisationModal() {
    return (
      <SheetModal
        visible={!!regularisationTarget}
        onClose={() => setRegularisationTarget(null)}
        title="Request Regularisation"
        subtitle={dateText(field(regularisationTarget, ['attendanceDate', 'date'], ''))}
        icon="create-outline"
        dismissible={!submittingRegularisation}>
        {regularisationTarget?.id && (
          <>
            <Text style={styles.sheetInputLabel}>Correction type</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sheetChipRow}>
              {REGULARISATION_TYPES.map(type => (
                <Pressable
                  key={type.value}
                  onPress={() => setRegularisationType(type.value)}
                  style={[styles.regularisationChip, regularisationType === type.value && styles.regularisationChipActive]}>
                  <Text style={[styles.regularisationChipText, regularisationType === type.value && styles.regularisationChipTextActive]}>
                    {type.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </>
        )}
        {!regularisationTarget?.id && (
          <>
            <View style={styles.sheetInfoBanner}>
              <Icon name="information-circle-outline" size={16} color={colors.primary} />
              <Text style={styles.sheetInfoText}>A missing-attendance request will be sent for HR approval.</Text>
            </View>
            <View style={styles.sheetTwoCol}>
              <View style={styles.flexOne}>
                <Text style={styles.sheetInputLabel}>Check-in time</Text>
                <TextInput value={regularisationCheckIn} onChangeText={setRegularisationCheckIn} placeholder="09:00" placeholderTextColor={colors.subtle} style={styles.sheetInput} />
              </View>
              <View style={styles.flexOne}>
                <Text style={styles.sheetInputLabel}>Check-out (opt.)</Text>
                <TextInput accessibilityLabel="Check-out time (optional)" value={regularisationCheckOut} onChangeText={setRegularisationCheckOut} placeholder="17:00" placeholderTextColor={colors.subtle} style={styles.sheetInput} />
              </View>
            </View>
          </>
        )}
        <Text style={styles.sheetInputLabel}>Reason</Text>
        <TextInput
          value={regularisationReason}
          onChangeText={setRegularisationReason}
          placeholder="Explain why this attendance record needs correction"
          placeholderTextColor={colors.subtle}
          multiline
          style={[styles.sheetInput, styles.reasonInput]}
        />
        <View style={styles.sheetActions}>
          <PrimaryButton title="Submit Request" loading={submittingRegularisation} onPress={submitRegularisation} />
          <PrimaryButton title="Cancel" variant="outline" disabled={submittingRegularisation} onPress={() => setRegularisationTarget(null)} />
        </View>
      </SheetModal>
    );
  }

  function renderLeave() {
    return (
      <LeaveHistoryList requests={leaveRequests} />
    );
  }

  function renderLeaveRequestPage() {
    return (
      <>
        <Card style={styles.panel}>
          <SectionTitle title="Leave Balance" subtitle="Available vs. used leave by type" icon="pie-chart-outline" />
          {leaveBalance.length ? (
            <View style={styles.leaveBalanceList}>
              {leaveBalance.map(item => (
                <LeaveBalanceCard key={String(field(item, ['leaveTypeId', 'id', 'leaveTypeName']))} item={item} />
              ))}
            </View>
          ) : (
            <Empty title="No Leave Balance" text="Leave balances will appear once HR updates them." icon="pie-chart-outline" />
          )}
        </Card>

        <LeaveRequestForm
          leaveTypes={leaveTypes}
          selectedLeaveType={selectedLeaveType}
          setSelectedLeaveType={setSelectedLeaveType}
          certificate={sickLeaveCertificate}
          onPickCertificate={chooseSickLeaveCertificate}
          onSubmit={submitLeave}
          submitting={submittingLeave}
        />
      </>
    );
  }

  function renderPayslips() {
    if (!payslips.length) {
      return <Empty fullPage title="No Payslips Available" text="Your salary slips will appear here after payroll is processed." icon="wallet-outline" />;
    }

    return (
      <View style={styles.plainList}>
        <View style={styles.payslipIntro}>
          <View style={styles.payslipIntroIcon}><Icon name="receipt-outline" size={21} color={colors.primary} /></View>
          <View style={styles.payslipIntroCopy}>
            <Text style={styles.payslipIntroTitle}>Salary slips</Text>
            <Text style={styles.payslipIntroText}>Download the official PDF payslip generated by payroll.</Text>
          </View>
        </View>
        {payslips.slice(0, 12).map(item => {
          const pdfUrl = payslipPdfUrl(item);
          const downloadKey = String(payslipId(item) || field(item, ['month', 'payPeriod', 'startDate'], ''));
          const isDownloading = downloadingPayslipId === downloadKey;
          return (
            <Pressable
              key={String(field(item, ['id', 'payrollId', 'month']))}
              disabled={isDownloading}
              onPress={() => openPayslipPdf(item)}
              style={({pressed}) => (pressed || isDownloading) && styles.pressed}>
              <Card style={styles.payslipListCard}>
                <View style={styles.payslipListTop}>
                  <View style={styles.payslipMonthIcon}><Icon name="document-text-outline" size={21} color={colors.primary} /></View>
                  <View style={styles.payslipListCopy}>
                    <Text style={styles.payslipListTitle}>{payslipLabel(item)}</Text>
                    <Text style={styles.payslipListPeriod}>{dateText(field(item, ['startDate'], ''))} – {dateText(field(item, ['endDate'], ''))}</Text>
                  </View>
                  <View style={[styles.payslipStatus, {backgroundColor: statusTone(field(item, ['status', 'paymentStatus'], '')).bg}]}>
                    <Text style={[styles.payslipStatusText, {color: statusTone(field(item, ['status', 'paymentStatus'], '')).fg}]}>{String(field(item, ['status', 'paymentStatus'], '')).replace(/_/g, ' ')}</Text>
                  </View>
                </View>
                <View style={styles.payslipListAmounts}>
                  <View style={styles.payslipListAmount}><Text style={styles.payslipAmountLabel}>Gross pay</Text><Text style={styles.payslipAmountValue}>{money(field(item, ['grossPay', 'grossSalary', 'totalEarnings'], ''), profile?.currencySymbol || '')}</Text></View>
                  <View style={styles.payslipAmountDivider} />
                  <View style={styles.payslipListAmount}><Text style={styles.payslipAmountLabel}>Net pay</Text><Text style={[styles.payslipAmountValue, styles.payslipNetValue]}>{money(field(item, ['netPay', 'netSalary', 'payableAmount'], ''), profile?.currencySymbol || '')}</Text></View>
                  <View style={[styles.payslipPdfChip, !pdfUrl && styles.payslipPdfChipMuted]}>
                    <Icon name={pdfUrl ? 'download-outline' : 'alert-circle-outline'} size={14} color={pdfUrl ? colors.white : colors.muted} />
                    <Text style={[styles.payslipPdfChipText, !pdfUrl && styles.payslipPdfChipTextMuted]}>{isDownloading ? 'Opening' : pdfUrl ? 'PDF' : 'No PDF'}</Text>
                  </View>
                </View>
              </Card>
            </Pressable>
          );
        })}
        <SheetModal
          visible={!!selectedPayslip}
          onClose={() => setSelectedPayslip(null)}
          title={payslipLabel(selectedPayslip)}
          subtitle={`Salary statement • ${employeeName(profile)}`}
          icon="receipt-outline">
          <Card style={styles.payslipDetailCard}>
            <View style={styles.payslipPeriodRow}>
              <View>
                <Text style={styles.payslipSectionLabel}>PAY PERIOD</Text>
                <Text style={styles.payslipPeriodText}>{dateText(field(selectedPayslip, ['startDate'], ''))} – {dateText(field(selectedPayslip, ['endDate'], ''))}</Text>
              </View>
              <View style={[styles.payslipStatus, {backgroundColor: statusTone(field(selectedPayslip, ['status', 'paymentStatus'], '')).bg}]}>
                <Text style={[styles.payslipStatusText, {color: statusTone(field(selectedPayslip, ['status', 'paymentStatus'], '')).fg}]}>{String(field(selectedPayslip, ['status', 'paymentStatus'], '')).replace(/_/g, ' ')}</Text>
              </View>
            </View>
            <View style={styles.payslipDivider} />
            <Text style={styles.payslipSectionLabel}>EARNINGS</Text>
            <FieldRow label="Basic pay" value={money(field(selectedPayslip, ['basicPay', 'basicSalary'], ''), profile?.currencySymbol || '')} />
            {payslipNumber(selectedPayslip, ['housingAllowance']) > 0 && <FieldRow label="Housing allowance" value={money(field(selectedPayslip, ['housingAllowance'], ''), profile?.currencySymbol || '')} />}
            {payslipNumber(selectedPayslip, ['transportAllowance']) > 0 && <FieldRow label="Transport allowance" value={money(field(selectedPayslip, ['transportAllowance'], ''), profile?.currencySymbol || '')} />}
            {payslipNumber(selectedPayslip, ['otherAllowance']) > 0 && <FieldRow label="Other allowance" value={money(field(selectedPayslip, ['otherAllowance'], ''), profile?.currencySymbol || '')} />}
            <FieldRow label="Gross pay" value={money(field(selectedPayslip, ['grossPay', 'grossSalary', 'totalEarnings'], ''), profile?.currencySymbol || '')} />
            <View style={styles.payslipDivider} />
            <Text style={styles.payslipSectionLabel}>DEDUCTIONS</Text>
            <FieldRow label="Total deductions" value={money(field(selectedPayslip, ['deduction', 'totalDeductions', 'deductions'], ''), profile?.currencySymbol || '')} />
            <View style={styles.payslipNetBlock}>
              <View>
                <Text style={styles.payslipNetLabel}>NET PAY</Text>
                <Text style={styles.payslipNetDate}>Pay date: {dateText(field(selectedPayslip, ['payDate', 'paymentDate'], ''))}</Text>
              </View>
              <Text style={styles.payslipNetAmount}>{money(field(selectedPayslip, ['netPay', 'netSalary', 'payableAmount'], ''), profile?.currencySymbol || '')}</Text>
            </View>
          </Card>
          <View style={styles.payslipModalActions}>
            <PrimaryButton
              title="Open PDF"
              loading={selectedPayslip && downloadingPayslipId === String(payslipId(selectedPayslip) || field(selectedPayslip, ['month', 'payPeriod', 'startDate'], ''))}
              onPress={() => selectedPayslip && openPayslipPdf(selectedPayslip)}
            />
            <PrimaryButton title="Close" variant="outline" onPress={() => setSelectedPayslip(null)} />
          </View>
        </SheetModal>
      </View>
    );
  }

  function renderDocuments() {
    return (
      <>
        <Card style={styles.documentCard}>
          <View style={styles.documentHeader}>
            <View style={styles.sectionIcon}>
              <Icon name="cloud-upload-outline" size={18} color={colors.primary} />
            </View>
            <View style={styles.sectionCopy}>
              <Text style={styles.sectionTitle}>Add Document</Text>
              <Text style={styles.sectionSub}>Upload employee files directly to HRMS</Text>
            </View>
          </View>
          <Text style={styles.documentHelp}>Choose PDF, image, or office documents from your device.</Text>
          <PrimaryButton title="Upload Document" onPress={chooseDocument} loading={uploadingDocument} />
          {!!lastDocumentUpload && <Text style={styles.uploadPath}>Last upload: {lastDocumentUpload}</Text>}
        </Card>

        {documents.length ? (
          <Card style={styles.documentCard}>
            {documents.map(item => (
              <View key={String(field(item, ['id', 'requestId', 'documentType', 'fileName']))} style={styles.documentRow}>
                <View style={styles.documentRowIcon}>
                  <Icon name="document-text-outline" size={18} color={colors.info} />
                </View>
                <View style={styles.documentRowText}>
                  <Text style={styles.documentTitle} numberOfLines={1}>
                    {field(item, ['documentType', 'name', 'title', 'fileName'], 'Document')}
                  </Text>
                  <Text style={styles.documentSub} numberOfLines={2}>
                    {field(item, ['description', 'fileName', 'remarks', 'path'], 'Employee document')}
                  </Text>
                  <Text style={styles.documentDate}>{dateText(field(item, ['createdAt', 'uploadedAt', 'requestedAt'], ''))}</Text>
                </View>
                <Pill text={field(item, ['status', 'requestStatus'], '')} />
              </View>
            ))}
          </Card>
        ) : (
          <Empty title="No Documents Available" text="Uploaded and requested documents will appear here." icon="document-attach-outline" />
        )}
      </>
    );
  }

  function renderHours() {
    const expected = field(workInfo, ['dailyHours', 'workingHours', 'shiftHours'], profile?.shiftHours || '-');
    return (
      <>
        <View style={styles.metricsRow}>
          <Metric label="Today" value={workDuration(clock?.atWorkSecond)} icon="timer-outline" tone="info" />
          <Metric label="Expected" value={expected} icon="business-outline" tone="primary" />
        </View>
        <Card style={styles.panel}>
          <SectionTitle title="Hours & Shift" subtitle="Work schedule and time summary" icon="time-outline" />
          <FieldRow label="Shift" value={profile?.shiftName || workInfo?.shiftName} />
          <FieldRow label="Work Type" value={profile?.workTypeName || workInfo?.workTypeName} />
          <FieldRow label="Check In" value={timeText(clock?.checkIn)} />
          <FieldRow label="Check Out" value={timeText(clock?.checkOut)} />
          <FieldRow label="At Work" value={workDuration(clock?.atWorkSecond)} />
          <FieldRow label="Expected Hours" value={expected} />
        </Card>
      </>
    );
  }

  function renderLoans() {
    return (
      <>
        <Card style={styles.panel}>
          <SectionTitle
            title="Loan History"
            subtitle={loanRequests.length ? `${loanRequests.length} request${loanRequests.length === 1 ? '' : 's'} total` : 'Track your loan requests'}
            icon="cash-outline"
          />
          <LoanHistoryList requests={loanRequests} />
        </Card>

        <SheetModal
          visible={loanModalVisible}
          onClose={() => setLoanModalVisible(false)}
          title="Request a Loan"
          subtitle="Submit a loan, advance, or fine request"
          icon="cash-outline"
          dismissible={!submittingLoan}>
          <LoanRequestForm onSubmit={submitLoan} submitting={submittingLoan} />
        </SheetModal>
      </>
    );
  }

  function renderHolidays() {
    const displayedHolidays = upcomingHolidays.length ? upcomingHolidays : holidays.slice(0, 10);
    return (
      <>
        {displayedHolidays.length ? (
          <View style={styles.holidayList}>
          {displayedHolidays.map(item => (
            <RecordCard
              key={String(field(item, ['id', 'holidayId', 'holidayDate', 'date']))}
              title={field(item, ['holidayName', 'name', 'description'], 'Holiday')}
              subtitle={dateText(field(item, ['holidayDate', 'date', 'startDate'], ''))}
              meta={field(item, ['type', 'branchName', 'companyName'], '')}
            />
          ))
          }</View>
        ) : (
          <View style={styles.holidayEmpty}>
            <View style={styles.holidayEmptyIcon}>
              <Icon name="calendar-clear-outline" size={30} color={colors.primary} />
            </View>
            <Text style={styles.holidayEmptyTitle}>No published holidays</Text>
            <Text style={styles.holidayEmptyText}>Your company has not added holidays to its calendar yet.</Text>
          </View>
        )}
      </>
    );
  }

  function renderAnnouncements() {
    const now = todayDateKey();
    const published = announcements
      .filter(item => {
        const expiry = String(field(item, ['expiresOn', 'expiryDate'], '')).slice(0, 10);
        return !expiry || expiry >= now;
      })
      .sort((a, b) => String(field(b, ['createdAt', 'publishedAt'], '')).localeCompare(String(field(a, ['createdAt', 'publishedAt'], ''))));

    if (!published.length) {
      return <Empty fullPage title="No Announcements" text="Important company updates will appear here." icon="megaphone-outline" />;
    }

    return (
      <View style={styles.plainList}>
        {published.map(item => (
          <RecordCard
            key={String(field(item, ['id', 'announcementId']))}
            title={field(item, ['title', 'subject'], 'Announcement')}
            subtitle={dateText(field(item, ['publishedAt', 'createdAt', 'date'], ''))}
            meta={field(item, ['description', 'message', 'content'], '')}
          />
        ))}
      </View>
    );
  }


  function renderActiveModule() {
    if (!moduleIsVisible(active, moduleVisibility)) return null;
    if (active === 'notifications') return <NotificationsScreen onBack={() => setActive('overview')} onOpenPerformance={target => {setPerformanceTarget(target); setActive('performance');}} />;
    if (active === 'helpdesk') return <HelpdeskScreen onBack={() => setActive('overview')} />;
    if (active === 'attendance') return renderAttendance();
    if (active === 'leave') return renderLeave();
    if (active === 'leaveRequest') return renderLeaveRequestPage();
    if (active === 'payslips') return renderPayslips();
    if (active === 'documents') return renderDocuments();
    if (active === 'hours') return renderHours();
    if (active === 'holidays') return renderHolidays();
    if (active === 'announcements') return renderAnnouncements();
    if (active === 'performance') return <PerformanceScreen key={String(profile?.companyId || user?.companyId || '')} onBack={() => setActive('overview')} target={performanceTarget} />;
    if (active === 'loans') return renderLoans();
    return renderOverview();
  }

  const homeAvatarUrl = profilePhotoUrl(profile);
  const currentHour = new Date().getHours();
  const greetingPrefix = currentHour < 12 ? 'Good morning,' : currentHour < 17 ? 'Good afternoon,' : 'Good evening,';
  const todayFormatted = new Date().toLocaleDateString(undefined, {weekday: 'short', day: 'numeric', month: 'short'});

  return (
    active === 'notifications' || active === 'helpdesk' || active === 'performance' ? (
      renderActiveModule()
    ) : active === 'overview' ? (
      <View className="flex-1 bg-background" style={styles.screen}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.surface} translucent={false} />
        <View style={[styles.homeTopBar, {paddingTop: insets.top + 10}]}>
          <View style={styles.topBar}>
            <View style={styles.brandRow}>
              <View style={styles.brandIconShell}>
                <Icon name="business-outline" size={17} color={colors.primary} />
              </View>
              <View>
                <Text style={styles.appTitle}>HRMS</Text>
                <Text style={styles.appSubtitle}>Employee workspace</Text>
              </View>
            </View>
            <View style={styles.headerActions}>
              <ScalePressable onPress={() => setActive('notifications')} style={styles.headerIconButton} scaleTo={0.9}>
                <Icon name="notifications-outline" size={19} color={colors.textMid} />
              </ScalePressable>
              <ScalePressable onPress={() => setActive('helpdesk')} style={styles.headerIconButton} scaleTo={0.9}>
                <Icon name="help-circle-outline" size={19} color={colors.textMid} />
              </ScalePressable>
            </View>
          </View>
        </View>
        <ScrollView
          style={styles.homeScroll}
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}>
          <FadeInView delay={0}>
            <View style={styles.homeGreetingHero}>
              <LinearGradient
                pointerEvents="none"
                colors={['#0F172A', '#1E3A8A', '#2563EB']}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 1}}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.heroGlowOrb} pointerEvents="none" />
              <View style={styles.homeGreetingTop}>
                <View style={styles.welcomeBlock}>
                  <Text style={styles.welcomeLabel}>{greetingPrefix}</Text>
                  <Text style={styles.welcomeName} numberOfLines={1}>{employeeName(profile)}</Text>
                  <Text style={styles.welcomeRole} numberOfLines={1}>
                    {[profile?.jobPositionName || workInfo?.jobPositionName, profile?.departmentName || workInfo?.departmentName].filter(Boolean).join(' · ') || 'Employee'}
                  </Text>
                </View>
                <View style={styles.avatarBlock}>
                  <View style={styles.avatarCircle}>
                    {homeAvatarUrl ? (
                      <Image source={{uri: homeAvatarUrl}} style={styles.avatarImage} />
                    ) : (
                      <Text style={styles.avatarText}>{employeeName(profile).split(' ').map((part: string) => part[0]).join('').slice(0, 2).toUpperCase()}</Text>
                    )}
                  </View>
                </View>
              </View>
              <View style={styles.homeGreetingFooter}>
                <View style={styles.companyBadge}>
                  <Icon name="business-outline" size={12} color="#BFDBFE" />
                  <Text style={styles.welcomeCompanyText} numberOfLines={1}>
                    {profile?.companyName || user?.companyName || 'GrechaHR Workspace'}
                  </Text>
                </View>
                <View style={styles.heroDateChip}>
                  <Icon name="calendar-outline" size={12} color="#DBEAFE" />
                  <Text style={styles.heroDateText}>{todayFormatted}</Text>
                </View>
              </View>
            </View>
          </FadeInView>
          {!online && <Text style={styles.offline}>Offline mode: reconnect to refresh HRMS data.</Text>}

          {renderOverview()}
        </ScrollView>
      </View>
    ) : (
    <View className="flex-1 bg-background" style={styles.screen}>
      <PageHeader
        active={active}
        onBack={() => setActive(active === 'leaveRequest' ? 'leave' : 'overview')}
        onApplyLeave={active === 'leave' ? () => setActive('leaveRequest') : undefined}
        onApplyLoan={active === 'loans' ? () => setLoanModalVisible(true) : undefined}
      />

      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.moduleContent, active === 'attendance' && styles.compactAttendanceContent]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}>
        <FadeInView key={active} distance={6} duration={180}>
          {!online && <Text style={styles.offline}>Offline mode: reconnect to refresh HRMS data.</Text>}

          {renderActiveModule()}
        </FadeInView>
      </ScrollView>
    </View>
    )
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.background},
  content: {paddingHorizontal: 16, paddingTop: 14, paddingBottom: 32},
  moduleContent: {paddingHorizontal: 16, paddingTop: 14, paddingBottom: 30},
  compactAttendanceContent: {paddingHorizontal: 12},
  homeTopBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: 16,
    paddingBottom: 12,
    shadowColor: colors.sidebar,
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  homeScroll: {flex: 1, backgroundColor: colors.background},
  homeGreetingHero: {
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    backgroundColor: '#0F172A',
    overflow: 'hidden',
    shadowColor: '#1E3A8A',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 4,
  },
  heroGlowOrb: {
    position: 'absolute',
    right: -28,
    top: -34,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  homeGreetingTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  homeGreetingFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.14)',
  },
  heroDateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroDateText: {color: '#EFF6FF', fontSize: 11.5, fontFamily: fonts.medium, includeFontPadding: false},
  topBar: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  brandRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  brandIconShell: {width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primaryLight, borderWidth: 1, borderColor: colors.primaryMuted, alignItems: 'center', justifyContent: 'center'},
  appTitle: {color: colors.text, fontSize: 17, lineHeight: 21, fontFamily: fonts.semibold, letterSpacing: -0.2, includeFontPadding: false},
  appSubtitle: {color: colors.muted, fontSize: 11.5, lineHeight: 15, fontFamily: fonts.regular, marginTop: 1, includeFontPadding: false},
  headerActions: {flexDirection: 'row', gap: 8},
  headerIconButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  welcomeBlock: {flex: 1, minWidth: 0, marginRight: 12},
  welcomeLabel: {color: '#BFDBFE', fontSize: 12.5, fontFamily: fonts.medium, includeFontPadding: false},
  welcomeName: {color: colors.white, fontSize: 21, lineHeight: 27, fontFamily: fonts.bold, letterSpacing: -0.25, marginTop: 2, includeFontPadding: false},
  welcomeRole: {color: 'rgba(255,255,255,0.78)', fontSize: 12.5, fontFamily: fonts.regular, marginTop: 2, includeFontPadding: false},
  companyBadge: {flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, flexShrink: 1},
  welcomeCompanyText: {color: colors.white, fontSize: 11.5, fontFamily: fonts.medium, includeFontPadding: false},
  welcomeCompany: {color: colors.muted, fontSize: 13.5, fontFamily: fonts.medium, marginTop: 4},
  avatarBlock: {alignItems: 'center', justifyContent: 'center', flexShrink: 0},
  avatarCircle: {width: 56, height: 56, borderRadius: 28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.95)', borderWidth: 2.5, borderColor: 'rgba(255,255,255,0.55)'},
  avatarImage: {width: '100%', height: '100%', resizeMode: 'cover'},
  avatarText: {color: colors.primaryDark, fontSize: 18, fontFamily: fonts.bold, includeFontPadding: false},
  offline: {color: colors.warning, backgroundColor: colors.warningLight, padding: 11, borderRadius: 12, marginBottom: 12, fontSize: 12.5, fontFamily: fonts.semibold},
  modulesHead: {marginBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  modulesTitle: {color: colors.text, fontSize: 16, fontFamily: fonts.semibold, letterSpacing: -0.15},
  viewAllLink: {flexDirection: 'row', alignItems: 'center', gap: 3},
  viewAllText: {color: colors.primary, fontSize: 12.5, fontFamily: fonts.semibold},
  applyLeaveHeaderButton: {height: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 10, backgroundColor: colors.primary, paddingHorizontal: 12},
  applyLeaveHeaderText: {color: colors.white, fontSize: 13, lineHeight: 16, fontFamily: fonts.semibold, includeFontPadding: false},
  certificatePicker: {minHeight: 48, borderWidth: 1, borderColor: colors.primaryMuted, borderRadius: 12, borderStyle: 'dashed', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, backgroundColor: colors.primaryLight},
  certificatePickerText: {flex: 1, color: colors.text, fontSize: 13, fontFamily: fonts.medium},
  quickActionsCard: {
    backgroundColor: colors.white,
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 6,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.sidebar,
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 1,
    gap: 14,
  },
  quickActionsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-around',
  },
  quickActionTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
    paddingHorizontal: 2,
  },
  quickActionIconBox: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  quickActionLabel: {
    color: colors.textMid,
    fontSize: 11.5,
    fontFamily: fonts.medium,
    textAlign: 'center',
    includeFontPadding: false,
  },
  pressed: {opacity: 0.72},
  homeAttendanceCard: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.sidebar,
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 1,
  },
  homeAttendanceMetricsGrid: {gap: 9},
  homeMetricRow: {flexDirection: 'row', gap: 9},
  homeMetricTile: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: colors.background,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: colors.surfaceAlt,
  },
  homeMetricIconWrap: {width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center'},
  homeMetricTextWrap: {flex: 1, minWidth: 0},
  homeMetricLabel: {color: colors.muted, fontSize: 10, fontFamily: fonts.medium, textTransform: 'uppercase', letterSpacing: 0.3},
  homeMetricValue: {color: colors.text, fontSize: 13, fontFamily: fonts.semibold, marginTop: 1},
  homeAnnouncementCard: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
    shadowColor: colors.sidebar,
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 1,
  },
  homeAnnouncementHead: {flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12},
  homeAnnouncementIcon: {width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight},
  homeAnnouncementCopy: {flex: 1, minWidth: 0},
  homeAnnouncementTitle: {color: colors.text, fontSize: 15.5, fontFamily: fonts.semibold},
  homeAnnouncementSub: {color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 1},
  viewAllRow: {flexDirection: 'row', alignItems: 'center', gap: 2},
  homeAnnouncementBody: {backgroundColor: colors.primaryLight, borderRadius: 14, padding: 13},
  homeAnnouncementBodyTop: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6},
  announcementNewBadge: {backgroundColor: colors.primary, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6},
  announcementNewBadgeText: {color: colors.white, fontSize: 9.5, fontFamily: fonts.semibold, letterSpacing: 0.4},
  homeAnnouncementBodyDate: {color: colors.muted, fontSize: 11, fontFamily: fonts.medium},
  homeAnnouncementBodyTitle: {color: colors.text, fontSize: 14, fontFamily: fonts.semibold},
  homeAnnouncementBodyText: {color: colors.muted, fontSize: 12.5, lineHeight: 18, fontFamily: fonts.regular, marginTop: 3},
  homeAnnouncementEmpty: {flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.background, borderRadius: 14, padding: 13},
  homeAnnouncementEmptyIcon: {width: 36, height: 36, borderRadius: 11, backgroundColor: colors.successLight, alignItems: 'center', justifyContent: 'center'},
  homeAnnouncementEmptyTitle: {color: colors.text, fontSize: 13, fontFamily: fonts.semibold},
  homeAnnouncementEmptyText: {color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 1},
  metricsRow: {flexDirection: 'row', gap: 12, marginBottom: 12},
  metric: {flex: 1, minHeight: 116},
  metricIcon: {width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginBottom: 10},
  metricLabel: {color: colors.muted, fontSize: 12, fontFamily: fonts.semibold, textTransform: 'uppercase'},
  metricValue: {color: colors.text, fontSize: 20, fontFamily: fonts.bold, marginTop: 5},
  attendanceFilter: {marginTop: 16, marginBottom: 18, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white},
  attendanceFilterInline: {marginTop: 14, marginBottom: 18},
  filterCard: {padding: 0, marginBottom: 12, overflow: 'hidden', borderRadius: 12},
  dateFilterRow: {width: '100%', flexDirection: 'row', alignItems: 'flex-end', gap: 8},
  dateFilterField: {minWidth: 0, flexShrink: 0},
  dateFilterLabel: {color: colors.textMid, fontSize: 9, fontFamily: fonts.semibold, marginBottom: 2, marginLeft: 8},
  dateFilterInput: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 10,
    color: colors.text,
    fontFamily: fonts.medium,
    backgroundColor: colors.white,
  },
  dateFilterButton: {
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 8,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  dateFilterActions: {flexDirection: 'row', gap: 8, marginTop: 10},
  dateFilterSearch: {width: 58, height: 58, flexShrink: 0, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary},
  dateFilterActionColumn: {height: 68, flexShrink: 0, alignItems: 'center', justifyContent: 'flex-end'},
  dateFilterClearTextButton: {alignSelf: 'center', paddingHorizontal: 4, marginBottom: 4},
  dateFilterClearText: {color: colors.primary, fontSize: 12, lineHeight: 20, fontFamily: fonts.semibold},
  dateFilterApply: {height: 44, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary},
  dateFilterApplyText: {color: '#FFFFFF', fontSize: 12, lineHeight: 15, fontFamily: fonts.semibold, textAlign: 'center'},
  clearFilterButton: {minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 12, backgroundColor: colors.primaryLight, paddingHorizontal: 14},
  clearFilterButtonDisabled: {opacity: 0.45},
  clearFilterText: {color: colors.primary, fontSize: 12.5, fontFamily: fonts.semibold},
  attendanceHistoryHead: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 20},
  attendanceHistoryTitle: {color: colors.text, fontSize: 20, fontFamily: fonts.semibold, letterSpacing: -0.2},
  attendanceHistoryMeta: {flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, flexShrink: 1},
  attendanceHistorySub: {color: colors.muted, fontSize: 12, fontFamily: fonts.medium, textAlign: 'right'},
  attendanceSection: {marginBottom: 24},
  attendanceSectionTitle: {color: colors.text, fontSize: 14, fontFamily: fonts.semibold, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 10},
  attendanceList: {gap: 12},
  attendanceEntry: {backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 13, borderWidth: 1, borderLeftWidth: 4, borderColor: colors.border, borderRadius: 16},
  attendanceEntryHead: {flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10},
  attendanceHeadingGroup: {flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10},
  attendanceDateIcon: {width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center'},
  attendanceDateWrap: {flex: 1},
  attendanceDate: {color: colors.text, fontSize: 15.5, fontFamily: fonts.semibold},
  attendanceHours: {color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 2},
  attendanceTimes: {flexDirection: 'row', alignItems: 'stretch', marginTop: 11, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border},
  attendanceTimeColumn: {flex: 1, minWidth: 0},
  attendanceMetricIcon: {width: 27, height: 27, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginBottom: 5},
  attendanceTimeDivider: {width: 1, backgroundColor: colors.border, marginHorizontal: 9},
  attendanceTimeLabel: {color: colors.subtle, fontSize: 9, fontFamily: fonts.semibold, letterSpacing: 0.35},
  attendanceTimeValue: {color: colors.text, fontSize: 13, fontFamily: fonts.semibold, marginTop: 3},
  attendanceLocations: {flexDirection: 'row', gap: 8, marginTop: 11, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border},
  attendanceLocationRow: {flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 7},
  attendanceLocationIcon: {width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center'},
  attendanceLocationCopy: {flex: 1},
  attendanceLocationLabel: {color: colors.subtle, fontSize: 9.5, fontFamily: fonts.semibold, letterSpacing: 0.4},
  attendanceLocationValue: {color: colors.textMid, fontSize: 12, fontFamily: fonts.regular, lineHeight: 17, marginTop: 1},
  attendanceRegulariseLink: {alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 11, borderRadius: 11, backgroundColor: colors.warningLight, paddingVertical: 9},
  attendanceRegulariseText: {color: colors.warning, fontSize: 12.5, fontFamily: fonts.semibold},
  attendanceRequestState: {color: colors.warning, fontSize: 12, fontFamily: fonts.medium, marginTop: 12},
  panel: {padding: 0, marginBottom: 12, overflow: 'hidden'},
  attendanceSummaryCard: {shadowOpacity: 0, shadowRadius: 0, elevation: 0, borderColor: colors.border},
  sectionHead: {flexDirection: 'row', alignItems: 'center', gap: 11, padding: 16, paddingBottom: 10},
  sectionIcon: {width: 38, height: 38, borderRadius: 13, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center'},
  sectionCopy: {flex: 1},
  sectionTitle: {color: colors.text, fontSize: 15.5, fontFamily: fonts.semibold},
  sectionSub: {color: colors.muted, fontSize: 12.5, marginTop: 2, fontFamily: fonts.regular},
  emptyState: {alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 28},
  emptyStatePage: {minHeight: 430, paddingTop: 48, paddingBottom: 80},
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
    marginBottom: 12,
  },
  emptyTitle: {color: colors.text, fontSize: 16, fontFamily: fonts.semibold, textAlign: 'center'},
  emptyText: {color: colors.muted, fontSize: 13, lineHeight: 19, fontFamily: fonts.regular, textAlign: 'center', marginTop: 5},
  plainList: {marginTop: 4},
  holidayList: {paddingTop: 8},
  holidayEmpty: {marginTop: 24, alignItems: 'center', paddingHorizontal: 28, paddingVertical: 34, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white},
  holidayEmptyIcon: {width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight, marginBottom: 14},
  holidayEmptyTitle: {color: colors.text, fontSize: 16, fontFamily: fonts.semibold, textAlign: 'center'},
  holidayEmptyText: {color: colors.muted, fontSize: 13, lineHeight: 19, fontFamily: fonts.regular, textAlign: 'center', marginTop: 6},
  record: {marginHorizontal: 16, marginBottom: 10, padding: 14},
  recordTop: {flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10},
  recordText: {flex: 1},
  recordTitle: {color: colors.text, fontSize: 14.5, fontFamily: fonts.semibold},
  recordSub: {color: colors.textMid, fontSize: 13, marginTop: 4, fontFamily: fonts.regular},
  recordMeta: {color: colors.muted, fontSize: 12, marginTop: 8, fontFamily: fonts.regular},
  regulariseButton: {alignSelf: 'stretch', minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 14, borderRadius: 12, backgroundColor: colors.warning, paddingHorizontal: 14, paddingVertical: 11},
  homeRegulariseButton: {minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginHorizontal: 16, marginTop: 10, marginBottom: 14, borderRadius: 12, backgroundColor: colors.warning, paddingHorizontal: 14, paddingVertical: 11},
  regulariseButtonText: {color: colors.white, fontSize: 13, fontFamily: fonts.semibold},
  regularisationStatusPill: {alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10, borderRadius: 999, backgroundColor: colors.surfaceAlt, paddingHorizontal: 10, paddingVertical: 6},
  regularisationStatusText: {fontSize: 12, fontFamily: fonts.semibold},
  pill: {borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5},
  pillText: {fontSize: 10.5, fontFamily: fonts.semibold, textTransform: 'uppercase', letterSpacing: 0.2},
  requestLeaveCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.primary,
    borderWidth: 1,
    borderColor: colors.primaryDark,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  requestLeaveCtaIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestLeaveCtaCopy: {flex: 1},
  requestLeaveCtaTitle: {color: colors.white, fontSize: 15, fontFamily: fonts.semibold},
  requestLeaveCtaSub: {color: 'rgba(255,255,255,0.86)', fontSize: 12, fontFamily: fonts.regular, marginTop: 2},
  leaveBalanceList: {paddingHorizontal: 16, paddingBottom: 16, gap: 10},
  leaveBalanceItem: {backgroundColor: colors.surfaceAlt, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.border},
  leaveBalanceHead: {flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10},
  leaveBalanceName: {flex: 1, color: colors.text, fontSize: 14, fontFamily: fonts.semibold},
  leaveBalanceAvailable: {color: colors.text, fontSize: 18, fontFamily: fonts.bold},
  leaveBalanceUnit: {color: colors.muted, fontSize: 11, fontFamily: fonts.medium},
  leaveProgressTrack: {height: 6, borderRadius: 999, backgroundColor: colors.border, marginTop: 10, overflow: 'hidden'},
  leaveProgressFill: {height: 6, borderRadius: 999},
  leaveBalanceMetaRow: {flexDirection: 'row', justifyContent: 'space-between', marginTop: 8},
  leaveBalanceMeta: {color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium},
  leaveFilterRow: {flexDirection: 'row', gap: 7, paddingTop: 4, paddingBottom: 14},
  leaveFilterChip: {flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 6, paddingVertical: 9, backgroundColor: colors.white},
  leaveFilterChipActive: {backgroundColor: colors.primary, borderColor: colors.primary},
  leaveFilterText: {color: colors.textMid, fontSize: 11, fontFamily: fonts.medium},
  leaveFilterTextActive: {color: colors.white, fontFamily: fonts.semibold},
  leaveListHead: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 13, marginHorizontal: -12},
  leaveListHeadLeft: {color: colors.muted, fontSize: 12, fontFamily: fonts.bold},
  leaveListHeadRight: {flexDirection: 'row', alignItems: 'center', gap: 12},
  leaveListHeadStatus: {color: colors.muted, fontSize: 12, fontFamily: fonts.bold},
  leaveHistoryPressable: {width: '100%'},
  leaveHistoryEntry: {width: '100%', flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'stretch', paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: colors.border},
  leaveDateColumn: {width: 62, flexShrink: 0, alignItems: 'flex-start', paddingLeft: 2},
  leaveDateDay: {color: colors.text, fontSize: 27, lineHeight: 31, fontFamily: fonts.bold},
  leaveDateMonth: {color: colors.muted, fontSize: 12, fontFamily: fonts.semibold, marginTop: 1},
  leaveDateYear: {color: colors.muted, fontSize: 12, fontFamily: fonts.semibold, marginTop: 2},
  leaveEntryDivider: {width: 1, backgroundColor: colors.border, marginRight: 14},
  leaveEntryCopy: {flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0},
  leaveEntryTitleRow: {flexDirection: 'row', alignItems: 'center', gap: 7},
  leaveEntryTitle: {flex: 1, minWidth: 0, color: colors.text, fontSize: 16, fontFamily: fonts.bold},
  leaveStatusPill: {flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 6},
  leaveStatusDot: {width: 7, height: 7, borderRadius: 4},
  leaveStatusText: {fontSize: 10, fontFamily: fonts.bold, textTransform: 'uppercase'},
  leaveEntryMetaRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 8},
  leaveEntryMeta: {flex: 1, color: colors.muted, fontSize: 12, lineHeight: 16, fontFamily: fonts.medium},
  showMoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginHorizontal: 16,
    marginTop: 2,
    marginBottom: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.primaryLight,
  },
  showMoreText: {color: colors.primary, fontSize: 12.5, fontFamily: fonts.semibold},
  formCard: {padding: 0, marginBottom: 12, overflow: 'hidden'},
  inputLabel: {color: colors.textMid, fontSize: 12.5, fontFamily: fonts.medium, marginHorizontal: 16, marginBottom: 7},
  input: {
    minHeight: 48,
    marginHorizontal: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    color: colors.text,
    fontSize: 14,
    fontFamily: fonts.regular,
    backgroundColor: colors.surfaceAlt,
  },
  reasonInput: {minHeight: 82, paddingTop: 12, textAlignVertical: 'top'},
  leaveTypeRow: {gap: 8, paddingHorizontal: 16, paddingBottom: 12},
  leaveType: {borderRadius: 999, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.white},
  leaveTypeActive: {backgroundColor: colors.primary, borderColor: colors.primary},
  leaveTypeText: {color: colors.textMid, fontSize: 12.5, fontFamily: fonts.medium},
  leaveTypeTextActive: {color: colors.white, fontFamily: fonts.semibold},
  inlineHelp: {color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, marginHorizontal: 16, marginBottom: 12},
  documentAction: {paddingHorizontal: 16, paddingBottom: 12},
  uploadPath: {color: colors.success, fontSize: 12.5, fontFamily: fonts.medium, marginHorizontal: 16, marginBottom: 12},
  documentCard: {padding: 14, borderRadius: 14, marginBottom: 12},
  documentHeader: {flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 12},
  documentHelp: {color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginBottom: 12},
  documentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  documentRowIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.infoLight,
  },
  documentRowText: {flex: 1},
  documentTitle: {color: colors.text, fontSize: 14, fontFamily: fonts.semibold},
  documentSub: {color: colors.textMid, fontSize: 12.5, lineHeight: 18, fontFamily: fonts.regular, marginTop: 3},
  documentDate: {color: colors.subtle, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 5},
  regularisationTypeRow: {gap: 8, paddingHorizontal: 16, paddingBottom: 12},
  regularisationChip: {borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, paddingHorizontal: 12, paddingVertical: 7},
  regularisationChipActive: {backgroundColor: colors.primary, borderColor: colors.primary},
  regularisationChipText: {color: colors.textMid, fontSize: 12, fontFamily: fonts.medium},
  regularisationChipTextActive: {color: colors.white, fontFamily: fonts.semibold},
  regularisationActions: {gap: 10, paddingHorizontal: 16, paddingBottom: 16},
  payslipIntro: {flexDirection: 'row', gap: 11, alignItems: 'center', paddingHorizontal: 4, marginBottom: 16},
  payslipIntroIcon: {width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight},
  payslipIntroCopy: {flex: 1},
  payslipIntroTitle: {color: colors.text, fontSize: 18, fontFamily: fonts.bold},
  payslipIntroText: {color: colors.muted, fontSize: 12, lineHeight: 17, fontFamily: fonts.medium, marginTop: 2},
  payslipListCard: {marginBottom: 11, padding: 14, borderRadius: 16},
  payslipListTop: {flexDirection: 'row', alignItems: 'center', gap: 10},
  payslipMonthIcon: {width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight},
  payslipListCopy: {flex: 1, minWidth: 0},
  payslipListTitle: {color: colors.text, fontSize: 15, fontFamily: fonts.bold},
  payslipListPeriod: {color: colors.muted, fontSize: 11, fontFamily: fonts.medium, marginTop: 3},
  payslipStatus: {borderRadius: 999, paddingHorizontal: 8, paddingVertical: 5},
  payslipStatusText: {fontSize: 9, fontFamily: fonts.bold, textTransform: 'uppercase'},
  payslipListAmounts: {flexDirection: 'row', alignItems: 'center', marginTop: 13, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border},
  payslipListAmount: {flex: 1},
  payslipAmountLabel: {color: colors.muted, fontSize: 10, fontFamily: fonts.semibold, textTransform: 'uppercase'},
  payslipAmountValue: {color: colors.text, fontSize: 14, fontFamily: fonts.bold, marginTop: 3},
  payslipNetValue: {color: colors.success},
  payslipAmountDivider: {height: 30, width: 1, backgroundColor: colors.border, marginHorizontal: 14},
  payslipPdfChip: {flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, backgroundColor: colors.primary, paddingHorizontal: 10, paddingVertical: 7},
  payslipPdfChipMuted: {backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border},
  payslipPdfChipText: {color: colors.white, fontSize: 10, fontFamily: fonts.bold},
  payslipPdfChipTextMuted: {color: colors.muted},
  payslipStatementHead: {alignItems: 'center', paddingTop: 3, paddingBottom: 18},
  payslipStatementIcon: {width: 52, height: 52, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, marginBottom: 9},
  payslipStatementTitle: {color: colors.text, fontSize: 21, fontFamily: fonts.bold, textAlign: 'center'},
  payslipStatementSub: {color: colors.muted, fontSize: 12, fontFamily: fonts.medium, textAlign: 'center', marginTop: 4},
  payslipDetailCard: {marginBottom: 16, padding: 16},
  payslipPeriodRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10},
  payslipSectionLabel: {color: colors.subtle, fontSize: 10, letterSpacing: 0.7, fontFamily: fonts.bold},
  payslipPeriodText: {color: colors.text, fontSize: 13, fontFamily: fonts.semibold, marginTop: 5},
  payslipDivider: {height: 1, backgroundColor: colors.border, marginVertical: 15},
  payslipNetBlock: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 14, padding: 14, borderRadius: 14, backgroundColor: colors.successLight},
  payslipNetLabel: {color: colors.success, fontSize: 10, letterSpacing: 0.6, fontFamily: fonts.bold},
  payslipNetDate: {color: colors.textMid, fontSize: 11, fontFamily: fonts.medium, marginTop: 4},
  payslipNetAmount: {color: colors.success, fontSize: 18, fontFamily: fonts.bold, textAlign: 'right'},
  payslipModalActions: {gap: 10},
  datePickerButton: {
    minHeight: 48,
    marginHorizontal: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: colors.surfaceAlt,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  datePickerValue: {flex: 1, color: colors.text, fontSize: 12.5, fontFamily: fonts.medium},
  datePickerPlaceholder: {color: colors.subtle},
  modalOverlay: {flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end'},
  modalSheet: {
    maxHeight: '88%',
    backgroundColor: colors.background,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 10,
    paddingBottom: 24,
  },
  modalHandle: {alignSelf: 'center', width: 40, height: 5, borderRadius: 999, backgroundColor: colors.borderDark, marginBottom: 8},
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
  calendarSheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 10,
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  calendarHeader: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12},
  calendarNavButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  calendarTitle: {color: colors.text, fontSize: 16, fontFamily: fonts.semibold},
  calendarWeekRow: {flexDirection: 'row', marginBottom: 8},
  calendarWeekText: {width: `${100 / 7}%`, color: colors.muted, fontSize: 11, fontFamily: fonts.semibold, textAlign: 'center'},
  calendarGrid: {flexDirection: 'row', flexWrap: 'wrap'},
  calendarDay: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  flexOne: {flex: 1},
  sheetForm: {gap: 2},
  sheetInputLabel: {color: colors.textMid, fontSize: 12.5, fontFamily: fonts.medium, marginBottom: 6},
  sheetInput: {
    minHeight: 46,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 13,
    color: colors.text,
    fontSize: 14,
    fontFamily: fonts.regular,
    backgroundColor: colors.background,
  },
  sheetChipRow: {gap: 8, paddingBottom: 12},
  sheetTwoCol: {flexDirection: 'row', gap: 10},
  sheetInfoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.primaryLight,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  sheetInfoText: {flex: 1, color: colors.primaryDark, fontSize: 12.5, lineHeight: 18, fontFamily: fonts.medium},
  sheetActions: {gap: 10, marginTop: 4},
  calendarDayToday: {borderWidth: 1.5, borderColor: colors.primaryMuted, backgroundColor: colors.primaryLight},
  calendarDayTextToday: {color: colors.primaryDark, fontFamily: fonts.semibold},
  calendarDayDisabled: {opacity: 0.35},
  calendarDaySelected: {backgroundColor: colors.primary},
  calendarDayText: {color: colors.textMid, fontSize: 14, fontFamily: fonts.medium},
  calendarDayTextDisabled: {color: colors.subtle},
  calendarDayTextSelected: {color: colors.white, fontFamily: fonts.semibold},
  calendarActions: {flexDirection: 'row', gap: 10, marginTop: 16},
});
