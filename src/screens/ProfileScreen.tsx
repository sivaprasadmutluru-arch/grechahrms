import React, {useCallback, useEffect, useState} from 'react';
import {ActivityIndicator, Alert, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import {launchImageLibrary} from 'react-native-image-picker';
import LinearGradient from 'react-native-linear-gradient';
import {CenterModal, SheetModal} from '../components/AnimatedModal';
import {FadeInView, ScalePressable} from '../components/FadeInView';
import Card from '../components/Card';
import Icon from '../components/Icon';
import PrimaryButton from '../components/PrimaryButton';
import ScreenHeader from '../components/ScreenHeader';
import {API_BASE_URL, API_MEDIA_BASE_URL, api} from '../api/client';
import {useAuth} from '../context/AuthContext';
import {colors} from '../theme/colors';
import {fonts} from '../theme/typography';
import {dateText, employeeName, initials, money} from '../utils/format';
import {disableBiometricLogin, enableBiometricLogin, isBiometricLoginEnabled, supportedBiometry} from '../utils/biometrics';

type EditForm = {
  phone: string;
  dateOfBirth: string;
  currentAddress: string;
  permanentAddress: string;
  country: string;
  state: string;
  city: string;
  zip: string;
  emergencyContactName: string;
  emergencyContact: string;
  emergencyContactRelation: string;
};

const emptyForm: EditForm = {
  phone: '',
  dateOfBirth: '',
  currentAddress: '',
  permanentAddress: '',
  country: '',
  state: '',
  city: '',
  zip: '',
  emergencyContactName: '',
  emergencyContact: '',
  emergencyContactRelation: '',
};

function formFromProfile(profile: any): EditForm {
  return {
    phone: profile?.phone || '',
    dateOfBirth: profile?.dateOfBirth || '',
    currentAddress: profile?.currentAddress || '',
    permanentAddress: profile?.permanentAddress || '',
    country: profile?.country || '',
    state: profile?.state || '',
    city: profile?.city || '',
    zip: profile?.zip || '',
    emergencyContactName: profile?.emergencyContactName || '',
    emergencyContact: profile?.emergencyContact || '',
    emergencyContactRelation: profile?.emergencyContactRelation || '',
  };
}

function photoUrl(profile: any) {
  const path = profile?.photoPath || profile?.photoUrl || profile?.avatarUrl;
  if (!path) {
    return null;
  }
  if (String(path).startsWith('http')) {
    return String(path);
  }
  return `${API_MEDIA_BASE_URL}/media/${String(path).replace(/^\//, '')}`;
}

function fileUrl(path?: string | null) {
  if (!path) {
    return null;
  }
  if (String(path).startsWith('http')) {
    return String(path);
  }
  return `${API_BASE_URL}/files/${String(path).replace(/^\//, '')}`;
}

function companyLogoUrl(company: any, profile: any) {
  return fileUrl(
    company?.logoPath ||
      company?.companyLogoPath ||
      company?.logoUrl ||
      profile?.companyLogoPath ||
      profile?.logoPath ||
      profile?.organizationLogoPath,
  );
}

function organizationName(company: any, profile: any, user: any) {
  return company?.name || company?.companyName || profile?.companyName || user?.companyName || 'Organization';
}

function pickedPhoto(file: any) {
  return {
    uri: file.uri,
    name: file.fileName || `profile-photo-${Date.now()}.jpg`,
    type: file.type || 'image/jpeg',
  };
}

function Section({
  title,
  subtitle,
  icon,
  children,
}: {
  title: string;
  subtitle?: string;
  icon: string;
  children: React.ReactNode;
}) {
  return (
    <Card style={styles.section}>
      <View style={styles.sectionHead}>
        <View style={styles.sectionIcon}>
          <Icon name={icon as any} size={18} color={colors.primary} />
        </View>
        <View style={styles.sectionCopy}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {!!subtitle && <Text style={styles.sectionSub}>{subtitle}</Text>}
        </View>
      </View>
      {children}
    </Card>
  );
}

function MiniStat({
  label,
  value,
  tone = 'primary',
  grid = false,
}: {
  label: string;
  value?: string | number | null;
  tone?: 'primary' | 'success' | 'info';
  grid?: boolean;
}) {
  const palette = {
    primary: [colors.primaryLight, colors.primary],
    success: [colors.successLight, colors.success],
    info: [colors.infoLight, colors.info],
  }[tone];

  return (
    <View style={[styles.miniStat, grid && styles.miniStatGrid, tone === 'success' && grid && styles.miniStatHighlight]}>
      <View style={styles.miniHeadRow}>
        <View style={[styles.miniDot, {backgroundColor: palette[1]}]} />
        <Text style={styles.miniLabel} numberOfLines={1}>{label}</Text>
      </View>
      <Text style={[styles.miniValue, tone === 'success' && grid && styles.miniValueSuccess]} numberOfLines={2}>
        {value || '-'}
      </Text>
    </View>
  );
}

function InfoRow({label, value}: {label: string; value?: string | number | null}) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} numberOfLines={2}>{value || '-'}</Text>
    </View>
  );
}

function EditableField({
  label,
  value,
  onChangeText,
  placeholder,
  multiline,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
}) {
  return (
    <View style={styles.editField}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder || label}
        placeholderTextColor={colors.subtle}
        multiline={multiline}
        style={[styles.input, multiline && styles.multilineInput]}
      />
    </View>
  );
}

export default function ProfileScreen() {
  const {user, profile, signOut, refreshProfile} = useAuth();
  const [workInfo, setWorkInfo] = useState<any>(null);
  const [bank, setBank] = useState<any>(null);
  const [companyInfo, setCompanyInfo] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoVersion, setPhotoVersion] = useState(Date.now());
  const [form, setForm] = useState<EditForm>(emptyForm);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricLoading, setBiometricLoading] = useState(false);
  const [biometricModalOpen, setBiometricModalOpen] = useState(false);
  const [biometricPassword, setBiometricPassword] = useState('');
  const [showBiometricPassword, setShowBiometricPassword] = useState(false);
  const [signOutModalOpen, setSignOutModalOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const currency = profile?.currencySymbol || '';
  const profilePhotoUrl = photoUrl(profile);
  const avatarSource = profilePhotoUrl ? `${profilePhotoUrl}${profilePhotoUrl.includes('?') ? '&' : '?'}_t=${photoVersion}` : null;
  const orgName = organizationName(companyInfo, profile, user);
  const orgLogo = companyLogoUrl(companyInfo, profile);
  const orgLocation = [companyInfo?.city || profile?.companyCity, companyInfo?.state || profile?.companyState, companyInfo?.country || profile?.companyCountry]
    .filter(Boolean)
    .join(', ');

  const load = useCallback(async () => {
    const network = await NetInfo.fetch();
    if (!network.isConnected) {
      return;
    }
    const [workRes, bankRes, companyRes] = await Promise.allSettled([
      api.workInfo(),
      api.bankDetails(),
      api.myCompanyInfo(),
      refreshProfile(),
    ]);
    if (workRes.status === 'fulfilled') {
      setWorkInfo(workRes.value);
    }
    if (bankRes.status === 'fulfilled') {
      setBank(bankRes.value);
    } else {
      setBank(null);
    }
    if (companyRes.status === 'fulfilled') {
      setCompanyInfo(companyRes.value);
    }
  }, [refreshProfile]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!editing) {
      setForm(formFromProfile(profile));
    }
  }, [editing, profile]);

  useEffect(() => {
    isBiometricLoginEnabled().then(setBiometricEnabled).catch(() => setBiometricEnabled(false));
  }, []);

  async function refresh() {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }

  function updateField(key: keyof EditForm, value: string) {
    setForm(current => ({...current, [key]: value}));
  }

  function startEdit() {
    setForm(formFromProfile(profile));
    setEditing(true);
  }

  async function saveProfile() {
    setSaving(true);
    try {
      await api.updateMyProfile({
        phone: form.phone || undefined,
        dateOfBirth: form.dateOfBirth || undefined,
        currentAddress: form.currentAddress || undefined,
        permanentAddress: form.permanentAddress || undefined,
        country: form.country || undefined,
        state: form.state || undefined,
        city: form.city || undefined,
        zip: form.zip || undefined,
        emergencyContactName: form.emergencyContactName || undefined,
        emergencyContact: form.emergencyContact || undefined,
        emergencyContactRelation: form.emergencyContactRelation || undefined,
      });
      await refreshProfile();
      setEditing(false);
      Alert.alert('Profile', 'Profile updated successfully.');
    } catch (err: any) {
      Alert.alert('Profile', err.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  }

  async function changeProfilePhoto() {
    if (uploadingPhoto) {
      return;
    }
    setUploadingPhoto(true);
    try {
      const result = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 1,
        quality: 0.8,
      });
      if (result.didCancel) {
        return;
      }
      const file = result.assets?.[0];
      if (!file?.uri) {
        Alert.alert('Profile Photo', 'Please select a valid photo.');
        return;
      }
      await api.uploadMyPhoto(pickedPhoto(file));
      await refreshProfile();
      setPhotoVersion(Date.now());
      Alert.alert('Profile Photo', 'Profile photo updated successfully.');
    } catch (err: any) {
      const message = String(err?.message || '');
      if (!message.toLowerCase().includes('cancel')) {
        Alert.alert('Profile Photo', message || 'Failed to upload profile photo.');
      }
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function requestBiometricEnable() {
    try {
      const available = await supportedBiometry();
      if (!available) {
        Alert.alert('Biometric login', 'Fingerprint or Face ID is not available on this device.');
        return;
      }
      setBiometricPassword('');
      setBiometricModalOpen(true);
    } catch {
      Alert.alert('Biometric login', 'Unable to check device biometric support.');
    }
  }

  async function confirmBiometricEnable() {
    const username = user?.email || user?.username || profile?.email;
    if (!username || !biometricPassword) {
      Alert.alert('Biometric login', 'Enter your current password to enable biometric login.');
      return;
    }
    setBiometricLoading(true);
    try {
      // Verify the current password before placing it in the device keychain.
      await api.login(username, biometricPassword);
      await enableBiometricLogin({username, password: biometricPassword});
      setBiometricEnabled(true);
      setBiometricModalOpen(false);
      setBiometricPassword('');
      Alert.alert('Biometric login enabled', 'You can now use your device biometric to sign in securely.');
    } catch (err: any) {
      Alert.alert('Biometric login', err.message || 'Unable to enable biometric login.');
    } finally {
      setBiometricLoading(false);
    }
  }

  async function turnOffBiometricLogin() {
    setBiometricLoading(true);
    try {
      await disableBiometricLogin();
      setBiometricEnabled(false);
    } catch (err: any) {
      Alert.alert('Biometric login', err.message || 'Unable to turn off biometric login.');
    } finally {
      setBiometricLoading(false);
    }
  }

  async function confirmSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
      setSignOutModalOpen(false);
    }
  }

  return (
    <View className="flex-1 bg-background" style={styles.screen}>
      <ScreenHeader
        title="Profile"
        subtitle="Your employee workspace"
        right={
          <ScalePressable
            accessibilityRole="button"
            accessibilityLabel={editing ? 'Cancel profile editing' : 'Edit profile'}
            onPress={editing ? () => setEditing(false) : startEdit}
            scaleTo={0.94}
            style={styles.editButton}>
            <Icon name={editing ? 'close-outline' : 'create-outline'} size={15} color={colors.primary} />
            <Text style={styles.editButtonText}>{editing ? 'Cancel' : 'Edit'}</Text>
          </ScalePressable>
        }
      />

      <ScrollView
        style={styles.scroller}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}>
        <FadeInView delay={0}>
          <View style={styles.hero}>
            <LinearGradient
              pointerEvents="none"
              colors={['#EFF6FF', '#FFFFFF']}
              start={{x: 0, y: 0}}
              end={{x: 0, y: 1}}
              style={styles.heroTopTint}
            />
            <View style={styles.heroIdentity}>
              <ScalePressable
                accessibilityRole="button"
                accessibilityLabel="Change profile photo"
                onPress={changeProfilePhoto}
                disabled={uploadingPhoto}
                scaleTo={0.94}
                style={[styles.avatarWrap, uploadingPhoto && styles.pressed]}>
                <View style={styles.avatar}>
                  {uploadingPhoto ? (
                    <ActivityIndicator color={colors.primary} />
                  ) : avatarSource ? (
                    <Image source={{uri: avatarSource}} style={styles.avatarImage} />
                  ) : (
                    <Text style={styles.avatarText}>{initials(profile)}</Text>
                  )}
                </View>
                <View style={styles.avatarBadge}>
                  <Icon name="camera-outline" size={13} color={colors.white} />
                </View>
              </ScalePressable>
              <View style={styles.heroCopy}>
                <View style={styles.statusChipRow}>
                  <View style={[styles.statusBadge, profile?.isActive === false ? styles.statusBadgeOff : styles.statusBadgeOn]}>
                    <View style={[styles.statusDot, {backgroundColor: profile?.isActive === false ? colors.danger : colors.success}]} />
                    <Text style={[styles.statusBadgeText, {color: profile?.isActive === false ? colors.danger : colors.success}]}>
                      {profile?.isActive === false ? 'Inactive' : 'Active'}
                    </Text>
                  </View>
                  {!!(profile?.badgeId || profile?.id) && (
                    <Text style={styles.empIdPill}>#{profile?.badgeId || profile?.id}</Text>
                  )}
                </View>
                <Text style={styles.name} numberOfLines={1}>{employeeName(profile)}</Text>
                <Text style={styles.role} numberOfLines={1}>{profile?.jobPositionName || workInfo?.jobPositionName || 'Employee'}</Text>
                <Text style={styles.company} numberOfLines={1}>{profile?.companyName || user?.companyName || 'HRMS'}</Text>
              </View>
            </View>

            <View style={styles.heroStats}>
              <MiniStat label="Employee ID" value={profile?.badgeId || profile?.id} />
              <MiniStat label="Department" value={profile?.departmentName || workInfo?.departmentName} tone="info" />
              <MiniStat label="Status" value={profile?.isActive === false ? 'Inactive' : 'Active'} tone="success" />
            </View>
          </View>
        </FadeInView>

        <FadeInView delay={40}>
          <Card style={styles.organizationCard}>
            <View style={styles.organizationHead}>
              <View style={styles.orgLogo}>
                {orgLogo ? (
                  <Image source={{uri: orgLogo}} style={styles.orgLogoImage} />
                ) : (
                  <Text style={styles.orgLogoText}>{orgName.slice(0, 2).toUpperCase()}</Text>
                )}
              </View>
              <View style={styles.orgCopy}>
                <Text style={styles.orgLabel}>Organization</Text>
                <Text style={styles.orgName} numberOfLines={1}>{orgName}</Text>
                <Text style={styles.orgSub} numberOfLines={1}>
                  {companyInfo?.companyType || companyInfo?.type || profile?.branchName || 'Employee workplace'}
                </Text>
              </View>
            </View>
            <View style={styles.orgDetails}>
              <MiniStat label="Branch" value={profile?.branchName || companyInfo?.branchName || companyInfo?.parentName || 'Head Office'} tone="info" />
              <MiniStat label="Department" value={profile?.departmentName || workInfo?.departmentName} />
              <MiniStat label="Location" value={orgLocation || companyInfo?.address || '-'} tone="success" />
            </View>
            {(companyInfo?.email || companyInfo?.phone || companyInfo?.website) && (
              <View style={styles.orgContact}>
                {!!companyInfo?.email && (
                  <View style={styles.orgContactRow}>
                    <Icon name="mail-outline" size={13} color={colors.muted} />
                    <Text style={styles.orgContactText} numberOfLines={1}>{companyInfo.email}</Text>
                  </View>
                )}
                {!!companyInfo?.phone && (
                  <View style={styles.orgContactRow}>
                    <Icon name="call-outline" size={13} color={colors.muted} />
                    <Text style={styles.orgContactText} numberOfLines={1}>{companyInfo.phone}</Text>
                  </View>
                )}
                {!!companyInfo?.website && (
                  <View style={styles.orgContactRow}>
                    <Icon name="globe-outline" size={13} color={colors.muted} />
                    <Text style={styles.orgContactText} numberOfLines={1}>{companyInfo.website}</Text>
                  </View>
                )}
              </View>
            )}
          </Card>
        </FadeInView>

        <FadeInView delay={80}>
          <Section title="Contact & Personal" subtitle="Employee personal details" icon="person-circle-outline">
            <InfoRow label="Email" value={profile?.email || user?.email} />
            <InfoRow label="Work Email" value={profile?.workEmail || workInfo?.workEmail} />
            <InfoRow label="Phone" value={profile?.phone} />
            <InfoRow label="Work Phone" value={profile?.workPhone || workInfo?.workMobile} />
            <InfoRow label="Gender" value={profile?.gender} />
            <InfoRow label="Date of Birth" value={dateText(profile?.dateOfBirth)} />
            <InfoRow label="Nationality" value={profile?.nationality} />
            <InfoRow label="Current Address" value={profile?.currentAddress} />
            <InfoRow label="Permanent Address" value={profile?.permanentAddress} />
            <InfoRow label="Emergency Contact" value={[profile?.emergencyContactName, profile?.emergencyContact].filter(Boolean).join(' - ')} />
          </Section>
        </FadeInView>

        <FadeInView delay={110}>
          <Section title="Work & Shift" subtitle="Current HR assignment" icon="briefcase-outline">
            <InfoRow label="Department" value={profile?.departmentName || workInfo?.departmentName} />
            <InfoRow label="Job Role" value={profile?.jobRoleName || workInfo?.jobRoleName} />
            <InfoRow label="Job Position" value={profile?.jobPositionName || workInfo?.jobPositionName} />
            <InfoRow label="Shift" value={profile?.shiftName || workInfo?.shiftName} />
            <InfoRow label="Work Type" value={profile?.workTypeName || workInfo?.workTypeName} />
            <InfoRow label="Reporting Manager" value={profile?.reportingManagerName || workInfo?.reportingManagerName} />
            <InfoRow label="Date Joining" value={dateText(profile?.dateJoining || workInfo?.dateJoining)} />
          </Section>
        </FadeInView>

        <FadeInView delay={140}>
          <Section title="Compensation" subtitle="Salary structure summary" icon="wallet-outline">
            <View style={styles.payGrid}>
              <MiniStat grid label="Basic" value={money(profile?.basicPay || workInfo?.basicSalary, currency)} />
              <MiniStat grid label="Housing" value={money(profile?.housingAllowance || workInfo?.housingAllowance, currency)} />
              <MiniStat grid label="Transport" value={money(profile?.transportAllowance || workInfo?.transportAllowance, currency)} />
              <MiniStat grid label="Total" value={money(profile?.totalSalary || workInfo?.totalSalary, currency)} tone="success" />
            </View>
          </Section>
        </FadeInView>

        <FadeInView delay={170}>
          <Section title="Bank Details" subtitle="Payroll bank account" icon="business-outline">
            {bank ? (
              <>
                <InfoRow label="Bank Name" value={bank.bankName} />
                <InfoRow label="Account Number" value={bank.accountNumber} />
                <InfoRow label="Branch" value={bank.branch} />
                <InfoRow label="IFSC Code" value={bank.ifscCode} />
                <InfoRow label="SWIFT Code" value={bank.swiftCode} />
                <InfoRow label="Bank Address" value={bank.address || [bank.city, bank.state, bank.country].filter(Boolean).join(', ')} />
              </>
            ) : (
              <Text style={styles.emptyText}>No bank details are available for this employee.</Text>
            )}
          </Section>
        </FadeInView>

        <FadeInView delay={200}>
          <Section title="Sign-in security" subtitle="Use this device to sign in faster" icon="finger-print-outline">
            <View style={styles.securityRow}>
              <View style={styles.securityCopy}>
                <Text style={styles.securityTitle}>Biometric login · {biometricEnabled ? 'Enabled' : 'Not enabled'}</Text>
                <Text style={styles.securityText}>
                  {biometricEnabled ? 'Fingerprint or Face ID is enabled on this device.' : 'Enable fingerprint or Face ID after confirming your password.'}
                </Text>
              </View>
              <ScalePressable
                accessibilityRole="button"
                accessibilityLabel={biometricEnabled ? 'Turn off biometric login' : 'Enable biometric login'}
                disabled={biometricLoading}
                onPress={biometricEnabled ? turnOffBiometricLogin : requestBiometricEnable}
                scaleTo={0.94}
                style={[styles.securityButton, biometricEnabled && styles.securityButtonEnabled, biometricLoading && styles.pressed]}>
                {biometricLoading ? <ActivityIndicator size="small" color={colors.white} /> : <Text style={styles.securityButtonText}>{biometricEnabled ? 'Turn off' : 'Enable'}</Text>}
              </ScalePressable>
            </View>
          </Section>
        </FadeInView>

        <View style={styles.logout}>
          <PrimaryButton title="Sign Out" variant="danger" onPress={() => setSignOutModalOpen(true)} />
        </View>
      </ScrollView>

      <SheetModal
        visible={editing}
        onClose={() => setEditing(false)}
        title="Edit Profile Details"
        subtitle="Update personal, address, and emergency information"
        icon="create-outline"
        dismissible={!saving}>
        <Text style={styles.sheetGroupLabel}>Personal</Text>
        <EditableField label="Phone" value={form.phone} onChangeText={value => updateField('phone', value)} />
        <EditableField label="Date of Birth" value={form.dateOfBirth} onChangeText={value => updateField('dateOfBirth', value)} placeholder="YYYY-MM-DD" />

        <Text style={styles.sheetGroupLabel}>Address</Text>
        <EditableField label="Current Address" value={form.currentAddress} onChangeText={value => updateField('currentAddress', value)} multiline />
        <EditableField label="Permanent Address" value={form.permanentAddress} onChangeText={value => updateField('permanentAddress', value)} multiline />
        <View style={styles.twoCol}>
          <View style={styles.col}>
            <EditableField label="City" value={form.city} onChangeText={value => updateField('city', value)} />
          </View>
          <View style={styles.col}>
            <EditableField label="State" value={form.state} onChangeText={value => updateField('state', value)} />
          </View>
        </View>
        <View style={styles.twoCol}>
          <View style={styles.col}>
            <EditableField label="Country" value={form.country} onChangeText={value => updateField('country', value)} />
          </View>
          <View style={styles.col}>
            <EditableField label="ZIP" value={form.zip} onChangeText={value => updateField('zip', value)} />
          </View>
        </View>

        <Text style={styles.sheetGroupLabel}>Emergency Contact</Text>
        <EditableField label="Emergency Contact Name" value={form.emergencyContactName} onChangeText={value => updateField('emergencyContactName', value)} />
        <EditableField label="Emergency Contact" value={form.emergencyContact} onChangeText={value => updateField('emergencyContact', value)} />
        <EditableField label="Relation" value={form.emergencyContactRelation} onChangeText={value => updateField('emergencyContactRelation', value)} />

        <View style={styles.saveAction}>
          <PrimaryButton title="Save Changes" loading={saving} onPress={saveProfile} />
          <PrimaryButton title="Cancel" variant="outline" disabled={saving} onPress={() => setEditing(false)} />
        </View>
      </SheetModal>

      <CenterModal
        visible={biometricModalOpen}
        onClose={() => {
          setBiometricModalOpen(false);
          setShowBiometricPassword(false);
        }}
        dismissible={!biometricLoading}
        closeAccessibilityLabel="Close biometric login dialog">
        <View style={styles.modalIconPrimary}>
          <Icon name="finger-print-outline" size={26} color={colors.primary} />
        </View>
        <Text style={styles.modalTitle}>Enable biometric login</Text>
        <Text style={styles.modalText}>
          Confirm your current password once. It will be encrypted in your device’s secure storage and protected by fingerprint or Face ID.
        </Text>
        <View style={styles.modalInputWrap}>
          <Icon name="lock-closed-outline" size={17} color={colors.muted} />
          <TextInput
            value={biometricPassword}
            onChangeText={setBiometricPassword}
            secureTextEntry={!showBiometricPassword}
            autoCapitalize="none"
            placeholder="Current password"
            placeholderTextColor={colors.subtle}
            style={styles.modalInputField}
          />
          <Pressable onPress={() => setShowBiometricPassword(v => !v)} hitSlop={8}>
            <Icon name={showBiometricPassword ? 'eye-outline' : 'eye-off-outline'} size={18} color={colors.muted} />
          </Pressable>
        </View>
        <View style={styles.modalActions}>
          <Pressable onPress={() => setBiometricModalOpen(false)} disabled={biometricLoading} style={styles.modalCancel}>
            <Text style={styles.modalCancelText}>Cancel</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Confirm enable biometric login" onPress={confirmBiometricEnable} disabled={biometricLoading} style={styles.modalConfirm}>
            {biometricLoading ? <ActivityIndicator size="small" color={colors.white} /> : <Text style={styles.modalConfirmText}>Enable</Text>}
          </Pressable>
        </View>
      </CenterModal>

      <CenterModal
        visible={signOutModalOpen}
        onClose={() => !signingOut && setSignOutModalOpen(false)}
        dismissible={!signingOut}
        closeAccessibilityLabel="Close sign-out dialog"
        cardStyle={styles.signOutCardAlign}>
        <View style={styles.signOutModalIcon}>
          <Icon name="log-out-outline" size={26} color={colors.danger} />
        </View>
        <Text style={styles.signOutModalTitle}>Sign out?</Text>
        <Text style={styles.signOutModalText}>You will need to enter your credentials again to access your employee workspace.</Text>
        <View style={styles.signOutModalActions}>
          <Pressable accessibilityRole="button" disabled={signingOut} onPress={() => setSignOutModalOpen(false)} style={[styles.signOutCancel, signingOut && styles.pressed]}>
            <Text style={styles.signOutCancelText}>Stay signed in</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Sign out" disabled={signingOut} onPress={confirmSignOut} style={[styles.signOutConfirm, signingOut && styles.pressed]}>
            {signingOut ? <ActivityIndicator size="small" color={colors.white} /> : <Text style={styles.signOutConfirmText}>Sign out</Text>}
          </Pressable>
        </View>
      </CenterModal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.background},
  scroller: {flex: 1},
  content: {padding: 16, paddingTop: 14, paddingBottom: 28},
  hero: {
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    shadowColor: colors.sidebar,
    shadowOffset: {width: 0, height: 3},
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  heroTopTint: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 76,
  },
  heroIdentity: {flexDirection: 'row', alignItems: 'center', gap: 14},
  heroCopy: {flex: 1, minWidth: 0},
  statusChipRow: {flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4},
  statusBadge: {flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3},
  statusBadgeOn: {backgroundColor: colors.successLight},
  statusBadgeOff: {backgroundColor: colors.dangerLight},
  statusDot: {width: 6, height: 6, borderRadius: 3},
  statusBadgeText: {fontSize: 10.5, fontFamily: fonts.semibold, includeFontPadding: false},
  empIdPill: {color: colors.muted, fontSize: 11, fontFamily: fonts.medium, includeFontPadding: false},
  avatarWrap: {position: 'relative'},
  avatar: {
    width: 66,
    height: 66,
    borderRadius: 20,
    backgroundColor: colors.primaryLight,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: colors.primaryDark,
    shadowOffset: {width: 0, height: 3},
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
  avatarImage: {width: '100%', height: '100%'},
  avatarBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  avatarText: {color: colors.primaryDark, fontSize: 21, fontFamily: fonts.bold},
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primaryMuted,
  },
  editButtonText: {color: colors.primaryDark, fontSize: 12.5, fontFamily: fonts.semibold, includeFontPadding: false},
  pressed: {opacity: 0.72},
  name: {color: colors.text, fontSize: 19.5, lineHeight: 25, fontFamily: fonts.bold, letterSpacing: -0.2},
  role: {color: colors.primaryDark, fontSize: 13, fontFamily: fonts.medium, marginTop: 2},
  company: {color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, marginTop: 1},
  heroStats: {flexDirection: 'row', alignItems: 'stretch', gap: 8, marginTop: 16},
  organizationCard: {padding: 15, marginBottom: 12, borderRadius: 18},
  organizationHead: {flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12},
  orgLogo: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  orgLogoImage: {width: '100%', height: '100%'},
  orgLogoText: {color: colors.primary, fontSize: 16, fontFamily: fonts.bold},
  orgCopy: {flex: 1},
  orgLabel: {color: colors.muted, fontSize: 10, fontFamily: fonts.semibold, letterSpacing: 0.5, textTransform: 'uppercase'},
  orgName: {color: colors.text, fontSize: 16.5, lineHeight: 22, fontFamily: fonts.semibold, marginTop: 2},
  orgSub: {color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 2},
  orgDetails: {flexDirection: 'row', gap: 8},
  orgContact: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 12,
    paddingTop: 10,
    gap: 6,
  },
  orgContactRow: {flexDirection: 'row', alignItems: 'center', gap: 7},
  orgContactText: {flex: 1, color: colors.textMid, fontSize: 12.5, fontFamily: fonts.regular},
  miniStat: {
    flex: 1,
    minHeight: 58,
    backgroundColor: colors.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    justifyContent: 'center',
  },
  miniStatGrid: {
    flex: 0,
    width: '48%',
    minHeight: 68,
  },
  miniStatHighlight: {
    backgroundColor: colors.successLight,
    borderColor: 'rgba(5, 150, 105, 0.22)',
  },
  miniHeadRow: {flexDirection: 'row', alignItems: 'center', gap: 5},
  miniDot: {width: 6, height: 6, borderRadius: 3},
  miniLabel: {color: colors.muted, fontSize: 9.5, fontFamily: fonts.semibold, textTransform: 'uppercase', letterSpacing: 0.35},
  miniValue: {color: colors.text, fontSize: 13, lineHeight: 18, fontFamily: fonts.semibold, marginTop: 4},
  miniValueSuccess: {color: colors.success, fontSize: 14, fontFamily: fonts.bold},
  section: {marginBottom: 12, padding: 0, overflow: 'hidden', borderRadius: 18},
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 15,
    paddingTop: 15,
    paddingBottom: 11,
  },
  sectionIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  sectionCopy: {flex: 1},
  sectionTitle: {color: colors.text, fontSize: 15.5, fontFamily: fonts.semibold},
  sectionSub: {color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 1},
  payGrid: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, paddingHorizontal: 15, paddingBottom: 16},
  emptyText: {color: colors.muted, fontSize: 13, fontFamily: fonts.regular, paddingHorizontal: 16, paddingBottom: 16},
  infoRow: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 15,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  infoLabel: {width: 118, color: colors.muted, fontSize: 12, fontFamily: fonts.medium},
  infoValue: {flex: 1, color: colors.text, fontSize: 13.5, lineHeight: 19, fontFamily: fonts.medium, textAlign: 'right'},
  sheetGroupLabel: {
    color: colors.primary,
    fontSize: 11,
    fontFamily: fonts.semibold,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 4,
    marginBottom: 10,
  },
  editField: {marginBottom: 12},
  inputLabel: {color: colors.textMid, fontSize: 12.5, fontFamily: fonts.medium, marginBottom: 6},
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 13,
    color: colors.text,
    fontSize: 14,
    fontFamily: fonts.regular,
    backgroundColor: colors.background,
  },
  multilineInput: {minHeight: 80, paddingTop: 12, textAlignVertical: 'top'},
  twoCol: {flexDirection: 'row', gap: 10},
  col: {flex: 1},
  saveAction: {gap: 10, marginTop: 6, paddingBottom: 8},
  logout: {marginTop: 4},
  securityRow: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 15, paddingBottom: 15},
  securityCopy: {flex: 1},
  securityTitle: {color: colors.text, fontSize: 14, fontFamily: fonts.semibold},
  securityText: {color: colors.muted, fontSize: 12, lineHeight: 18, fontFamily: fonts.regular, marginTop: 3},
  securityButton: {minWidth: 82, minHeight: 42, flexShrink: 0, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10},
  securityButtonEnabled: {backgroundColor: colors.danger},
  securityButtonText: {color: colors.white, fontSize: 12.5, fontFamily: fonts.semibold},
  modalIconPrimary: {width: 52, height: 52, borderRadius: 16, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center', marginBottom: 12},
  modalTitle: {color: colors.text, fontSize: 18, fontFamily: fonts.semibold, paddingRight: 28},
  modalText: {color: colors.muted, fontSize: 13, lineHeight: 20, fontFamily: fonts.regular, marginTop: 6},
  modalInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.borderDark,
    backgroundColor: colors.background,
    borderRadius: 12,
    height: 48,
    marginTop: 16,
    paddingHorizontal: 12,
  },
  modalInputField: {flex: 1, color: colors.text, fontSize: 14, fontFamily: fonts.regular},
  modalActions: {flexDirection: 'row', gap: 10, marginTop: 18},
  modalCancel: {flex: 1, height: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center'},
  modalCancelText: {color: colors.textMid, fontSize: 13.5, fontFamily: fonts.semibold},
  modalConfirm: {flex: 1, height: 46, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center'},
  modalConfirmText: {color: colors.white, fontSize: 13.5, fontFamily: fonts.semibold},
  signOutCardAlign: {alignItems: 'center'},
  signOutModalIcon: {width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.dangerLight},
  signOutModalTitle: {color: colors.text, fontSize: 19, fontFamily: fonts.semibold, marginTop: 14},
  signOutModalText: {color: colors.muted, fontSize: 13, lineHeight: 20, fontFamily: fonts.regular, textAlign: 'center', marginTop: 6},
  signOutModalActions: {flexDirection: 'row', gap: 10, alignSelf: 'stretch', marginTop: 20},
  signOutCancel: {flex: 1, minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt},
  signOutCancelText: {color: colors.textMid, fontSize: 13.5, fontFamily: fonts.semibold},
  signOutConfirm: {flex: 1, minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.danger},
  signOutConfirmText: {color: colors.white, fontSize: 13.5, fontFamily: fonts.semibold},
});
