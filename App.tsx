import './global.css';
import React, {useEffect, useRef, useState} from 'react';
import {Animated, AppState, SafeAreaView, StatusBar, StyleSheet, Text, TextInput, View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import BootSplash from 'react-native-bootsplash';
import BottomTabs, {AvailableTabKey} from './src/components/BottomTabs';
import {AuthProvider, useAuth} from './src/context/AuthContext';
import AdminScreen from './src/screens/AdminScreen';
import CheckInScreen from './src/screens/CheckInScreen';
import HomeScreen from './src/screens/HomeScreen';
import LoginScreen from './src/screens/LoginScreen';
import PerformanceScreen from './src/screens/PerformanceScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import MyTeamScreen from './src/screens/MyTeamScreen';
import {colors} from './src/theme/colors';
import {captureCurrentLocation} from './src/utils/location';
import {isAdminRole, userRoles} from './src/utils/roles';
import {fonts} from './src/theme/typography';

// Keep typography clean and consistent across all screens.
const AppText = Text as typeof Text & {defaultProps?: Record<string, unknown>};
const AppTextInput = TextInput as typeof TextInput & {defaultProps?: Record<string, unknown>};
AppText.defaultProps = {
  ...AppText.defaultProps,
  style: [{fontFamily: fonts.regular, color: colors.text, includeFontPadding: false}, AppText.defaultProps?.style],
};
AppTextInput.defaultProps = {
  ...AppTextInput.defaultProps,
  style: [{fontFamily: fonts.regular, color: colors.text, includeFontPadding: false}, AppTextInput.defaultProps?.style],
};

function Shell() {
  const {booting, token, user, profile, refreshProfile} = useAuth();
  const [tab, setTab] = useState<AvailableTabKey>('checkin');
  const [homeAtRoot, setHomeAtRoot] = useState(true);
  const [checkInAtRoot, setCheckInAtRoot] = useState(true);
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const showAdmin = isAdminRole(userRoles(user, profile));
  const showTeam = profile?.isReportingManager === true;

  useEffect(() => {
    if (!token) return;
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') refreshProfile().catch(() => {});
    });
    return () => listener.remove();
  }, [token, refreshProfile]);

  useEffect(() => {
    if (!booting) {
      BootSplash.hide({fade: true});
    }
  }, [booting]);

  useEffect(() => {
    if (token) {
      captureCurrentLocation().catch(() => {
        // Check In/Out remains blocked until location is enabled.
      });
    }
  }, [token]);

  useEffect(() => {
    if (!showAdmin && tab === 'admin') {
      setTab('home');
    }
    if (!showTeam && tab === 'team') setTab('home');
  }, [showAdmin, showTeam, tab]);

  function handleTabChange(nextTab: AvailableTabKey) {
    if (nextTab === tab) return;
    fadeAnim.setValue(0.86);
    setTab(nextTab);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 160,
      useNativeDriver: true,
    }).start();
  }

  if (booting) {
    return (
      <>
        <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
        <SafeAreaView style={styles.safe} />
      </>
    );
  }

  if (!token) {
    return (
      <>
        <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
        <LoginScreen />
      </>
    );
  }

  return (
    <View style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
      <Animated.View style={[styles.content, {opacity: fadeAnim}]}>
        {tab === 'home' && <HomeScreen onRootChange={setHomeAtRoot} />}
        {tab === 'performance' && <PerformanceScreen key={String(profile?.companyId || user?.companyId || '')} onBack={() => handleTabChange('home')} />}
        {tab === 'admin' && showAdmin && <AdminScreen />}
        {tab === 'team' && showTeam && <MyTeamScreen />}
        {tab === 'checkin' && <CheckInScreen onRootChange={setCheckInAtRoot} />}
        {tab === 'profile' && <ProfileScreen />}
      </Animated.View>
      {(tab !== 'home' || homeAtRoot) && (tab !== 'checkin' || checkInAtRoot) && (
        <BottomTabs active={tab} onChange={handleTabChange} showAdmin={showAdmin} showTeam={showTeam} />
      )}
    </View>
  );
}

function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
  },
});

export default App;
