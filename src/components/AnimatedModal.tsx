import React, {useEffect, useRef} from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Icon from './Icon';
import {useSafeInsets} from './ScreenHeader';
import {colors} from '../theme/colors';
import {fonts} from '../theme/typography';

type SheetModalProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  icon?: string;
  iconTone?: 'primary' | 'danger' | 'success' | 'warning';
  dismissible?: boolean;
  closeAccessibilityLabel?: string;
  scrollable?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
};

const TONES = {
  primary: {bg: colors.primaryLight, fg: colors.primary},
  danger: {bg: colors.dangerLight, fg: colors.danger},
  success: {bg: colors.successLight, fg: colors.success},
  warning: {bg: colors.warningLight, fg: colors.warning},
};

export function SheetModal({
  visible,
  onClose,
  title,
  subtitle,
  icon,
  iconTone = 'primary',
  dismissible = true,
  closeAccessibilityLabel = 'Close',
  scrollable = true,
  contentStyle,
  children,
}: SheetModalProps) {
  const insets = useSafeInsets();
  const backdrop = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(32)).current;

  useEffect(() => {
    if (!visible) return;
    backdrop.setValue(0);
    slide.setValue(28);
    Animated.parallel([
      Animated.timing(backdrop, {toValue: 1, duration: 200, useNativeDriver: true}),
      Animated.spring(slide, {toValue: 0, speed: 22, bounciness: 3, useNativeDriver: true}),
    ]).start();
  }, [visible, backdrop, slide]);

  const tone = TONES[iconTone];
  const handleClose = () => {
    if (dismissible) onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={handleClose}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View style={[styles.sheetOverlay, {opacity: backdrop}]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
          <Animated.View
            style={[
              styles.sheet,
              {paddingBottom: Math.max(insets.bottom, 18), transform: [{translateY: slide}]},
            ]}>
            <View style={styles.handle} />
            {(title || icon) ? (
              <View style={styles.sheetHeader}>
                {!!icon && (
                  <View style={[styles.sheetHeaderIcon, {backgroundColor: tone.bg}]}>
                    <Icon name={icon as any} size={19} color={tone.fg} />
                  </View>
                )}
                <View style={styles.sheetHeaderCopy}>
                  {!!title && <Text style={styles.sheetTitle} numberOfLines={1}>{title}</Text>}
                  {!!subtitle && <Text style={styles.sheetSubtitle} numberOfLines={2}>{subtitle}</Text>}
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={closeAccessibilityLabel}
                  disabled={!dismissible}
                  onPress={handleClose}
                  hitSlop={8}
                  style={({pressed}) => [styles.closeBtn, pressed && styles.pressed, !dismissible && styles.disabled]}>
                  <Icon name="close" size={19} color={colors.textMid} />
                </Pressable>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={closeAccessibilityLabel}
                disabled={!dismissible}
                onPress={handleClose}
                hitSlop={8}
                style={({pressed}) => [styles.floatingCloseBtn, pressed && styles.pressed, !dismissible && styles.disabled]}>
                <Icon name="close" size={19} color={colors.textMid} />
              </Pressable>
            )}
            {scrollable ? (
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={[styles.sheetBody, contentStyle]}>
                {children}
              </ScrollView>
            ) : (
              <View style={[styles.sheetBody, contentStyle]}>{children}</View>
            )}
          </Animated.View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

type CenterModalProps = {
  visible: boolean;
  onClose: () => void;
  dismissible?: boolean;
  closeAccessibilityLabel?: string;
  showCloseButton?: boolean;
  cardStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
};

export function CenterModal({
  visible,
  onClose,
  dismissible = true,
  closeAccessibilityLabel = 'Close dialog',
  showCloseButton = true,
  cardStyle,
  children,
}: CenterModalProps) {
  const backdrop = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.94)).current;

  useEffect(() => {
    if (!visible) return;
    backdrop.setValue(0);
    scale.setValue(0.94);
    Animated.parallel([
      Animated.timing(backdrop, {toValue: 1, duration: 180, useNativeDriver: true}),
      Animated.spring(scale, {toValue: 1, speed: 26, bounciness: 5, useNativeDriver: true}),
    ]).start();
  }, [visible, backdrop, scale]);

  const handleClose = () => {
    if (dismissible) onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={handleClose}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View style={[styles.centerOverlay, {opacity: backdrop}]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
          <Animated.View style={[styles.centerCard, cardStyle, {transform: [{scale}]}]}>
            {showCloseButton && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={closeAccessibilityLabel}
                disabled={!dismissible}
                onPress={handleClose}
                hitSlop={8}
                style={({pressed}) => [styles.centerCloseBtn, pressed && styles.pressed, !dismissible && styles.disabled]}>
                <Icon name="close" size={18} color={colors.textMid} />
              </Pressable>
            )}
            {children}
          </Animated.View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
  },
  sheet: {
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    shadowColor: colors.sidebar,
    shadowOffset: {width: 0, height: -6},
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 16,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4.5,
    borderRadius: 999,
    backgroundColor: colors.borderDark,
    marginBottom: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sheetHeaderIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sheetHeaderCopy: {
    flex: 1,
    minWidth: 0,
  },
  sheetTitle: {
    fontFamily: fonts.semibold,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.2,
    color: colors.text,
    includeFontPadding: false,
  },
  sheetSubtitle: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
    marginTop: 2,
    includeFontPadding: false,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  floatingCloseBtn: {
    position: 'absolute',
    top: 14,
    right: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  sheetBody: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 8,
  },
  centerOverlay: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  centerCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.sidebar,
    shadowOffset: {width: 0, height: 12},
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 12,
  },
  centerCloseBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  pressed: {opacity: 0.72},
  disabled: {opacity: 0.45},
});
