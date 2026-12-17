import React, {useRef} from 'react';
import {Animated, Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from './Icon';
import {useSafeInsets} from './ScreenHeader';
import {colors} from '../theme/colors';
import {fonts} from '../theme/typography';

export type TabKey = 'home' | 'checkin' | 'profile';

export type AvailableTabKey = TabKey | 'performance' | 'admin' | 'team';

const baseTabs: Array<{key: AvailableTabKey; label: string; icon: string; activeIcon: string}> = [
  {key: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home'},
  {key: 'performance', label: 'Performance', icon: 'trending-up-outline', activeIcon: 'trending-up'},
  {key: 'checkin', label: 'Check In', icon: 'finger-print-outline', activeIcon: 'finger-print'},
  {key: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person'},
];

const adminTab = {key: 'admin' as AvailableTabKey, label: 'Admin', icon: 'shield-outline', activeIcon: 'shield-checkmark'};
const teamTab = {key: 'team' as AvailableTabKey, label: 'My Team', icon: 'people-outline', activeIcon: 'people'};

function TabItem({
  tab,
  selected,
  onPress,
}: {
  tab: {key: AvailableTabKey; label: string; icon: string; activeIcon: string};
  selected: boolean;
  onPress: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;

  function animateTo(value: number) {
    Animated.spring(scale, {
      toValue: value,
      useNativeDriver: true,
      speed: 36,
      bounciness: 6,
    }).start();
  }

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{selected}}
      accessibilityLabel={tab.label}
      onPress={onPress}
      onPressIn={() => animateTo(0.92)}
      onPressOut={() => animateTo(1)}
      style={styles.item}>
      <Animated.View style={[styles.itemInner, {transform: [{scale}]}]}>
        <View style={[styles.iconPill, selected && styles.iconPillActive]}>
          <Icon
            name={(selected ? tab.activeIcon : tab.icon) as any}
            size={21}
            color={selected ? colors.primary : colors.muted}
          />
        </View>
        <Text
          numberOfLines={1}
          style={[styles.label, selected && styles.labelActive]}>
          {tab.label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

export default function BottomTabs({
  active,
  onChange,
  showAdmin = false,
  showTeam = false,
}: {
  active: AvailableTabKey;
  onChange: (tab: AvailableTabKey) => void;
  showAdmin?: boolean;
  showTeam?: boolean;
}) {
  const insets = useSafeInsets();
  const tabs = [baseTabs[0], baseTabs[1], ...(showAdmin ? [adminTab] : []), ...(showTeam ? [teamTab] : []), baseTabs[2], baseTabs[3]];
  const bottomPad = Math.max(insets.bottom, 10);

  return (
    <View style={[styles.wrap, {paddingBottom: bottomPad}]}>
      <View style={styles.bar}>
        {tabs.map(tab => (
          <TabItem
            key={tab.key}
            tab={tab}
            selected={active === tab.key}
            onPress={() => onChange(tab.key)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
    paddingHorizontal: 8,
    shadowColor: colors.sidebar,
    shadowOffset: {width: 0, height: -3},
    shadowOpacity: 0.045,
    shadowRadius: 10,
    elevation: 6,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
  },
  itemInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  iconPill: {
    width: 44,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  iconPillActive: {
    backgroundColor: colors.primaryLight,
  },
  label: {
    fontFamily: fonts.medium,
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 0.1,
    color: colors.muted,
    includeFontPadding: false,
  },
  labelActive: {
    fontFamily: fonts.semibold,
    color: colors.primaryDark,
  },
});
