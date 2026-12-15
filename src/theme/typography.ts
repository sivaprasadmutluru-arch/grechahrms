import {TextStyle} from 'react-native';
import {colors} from './colors';

export const fonts = {
  regular: 'Poppins-Regular',
  medium: 'Poppins-Medium',
  semibold: 'Poppins-SemiBold',
  bold: 'Poppins-Bold',
  extrabold: 'Poppins-ExtraBold',
} as const;

export const fontSize = {
  micro: 10,
  caption: 12,
  label: 13,
  body: 14,
  title: 16,
  heading: 19,
  display: 26,
} as const;

// Use explicit Poppins weight families without numeric fontWeight so Android
// never applies faux-bold smearing on top of Poppins-Regular.
export const textStyles: Record<string, TextStyle> = {
  display: {
    fontFamily: fonts.bold,
    fontSize: 26,
    lineHeight: 33,
    letterSpacing: -0.4,
    color: colors.text,
    includeFontPadding: false,
  },
  pageTitle: {
    fontFamily: fonts.semibold,
    fontSize: 19,
    lineHeight: 25,
    letterSpacing: -0.25,
    color: colors.text,
    includeFontPadding: false,
  },
  pageSubtitle: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
    includeFontPadding: false,
  },
  sectionTitle: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: -0.2,
    color: colors.text,
    includeFontPadding: false,
  },
  cardTitle: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    lineHeight: 21,
    letterSpacing: -0.1,
    color: colors.text,
    includeFontPadding: false,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.textMid,
    includeFontPadding: false,
  },
  bodyMedium: {
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
    includeFontPadding: false,
  },
  caption: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
    includeFontPadding: false,
  },
  captionMedium: {
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
    includeFontPadding: false,
  },
  label: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMid,
    includeFontPadding: false,
  },
  overline: {
    fontFamily: fonts.semibold,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.muted,
    includeFontPadding: false,
  },
  button: {
    fontFamily: fonts.semibold,
    fontSize: 14.5,
    lineHeight: 20,
    letterSpacing: 0.1,
    includeFontPadding: false,
  },
  badge: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.2,
    includeFontPadding: false,
  },
};
