/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.tsx', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        primaryDark: '#1D4ED8',
        primary: '#2563EB',
        primaryLight: '#EFF6FF',
        accent: '#0EA5E9',
        sidebar: '#0F172A',
        background: '#F8FAFC',
        surface: '#FFFFFF',
        inputBg: '#F1F5F9',
        border: '#E2E8F0',
        glassBorder: '#E2E8F0',
        textPrimary: '#0F172A',
        textSecondary: '#334155',
        textMuted: '#64748B',
        textPlaceholder: '#94A3B8',
        success: '#059669',
        successBg: '#ECFDF5',
        warning: '#D97706',
        warningBg: '#FFFBEB',
        danger: '#DC2626',
        dangerBg: '#FEF2F2',
      },
      fontFamily: {
        regular: ['Poppins-Regular'],
        medium: ['Poppins-Medium'],
        semibold: ['Poppins-SemiBold'],
        bold: ['Poppins-Bold'],
        extrabold: ['Poppins-ExtraBold'],
      },
    },
  },
  plugins: [],
};
