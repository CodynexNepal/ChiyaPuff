import { Platform } from 'react-native';

export const COLORS = {
  primary: '#3D2B1F',      // Warm Espresso
  primarySoft: '#EFE7DF',  // Soft Espresso Tint
  accent: '#B86B35',       // Spiced Amber
  accentSoft: '#F8EDE4',   // Soft Amber Tint
  dark: '#1C1917',         // Deep Charcoal Ink
  background: '#F7F3EE',   // Warm Cream Canvas
  surface: '#FFFFFF',
  surfaceMuted: '#F3EDE6',
  textSecondary: '#6F675F',
  border: '#E8DFD5',
  success: '#217A55',
  successSoft: '#E9F5EF',
  online: '#10B981',
  onlineSoft: '#ECFDF5',
  error: '#C93B3B',
  errorSoft: '#FDECEC',
} as const;

export const FONTS = {
  displaySemiBold: 'Fraunces_600SemiBold',
  displayBold: 'Fraunces_700Bold',
  sansRegular: 'PlusJakartaSans_400Regular',
  sansMedium: 'PlusJakartaSans_500Medium',
  sansSemiBold: 'PlusJakartaSans_600SemiBold',
  sansBold: 'PlusJakartaSans_700Bold',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const TYPOGRAPHY = {
  display: {
    fontFamily: FONTS.displayBold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.4,
  },
  h1: {
    fontFamily: FONTS.displaySemiBold,
    fontSize: 25,
    lineHeight: 31,
    letterSpacing: -0.2,
  },
  h2: {
    fontFamily: FONTS.displaySemiBold,
    fontSize: 20,
    lineHeight: 26,
  },
  h3: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 16,
    lineHeight: 22,
  },
  body: {
    fontFamily: FONTS.sansRegular,
    fontSize: 14.5,
    lineHeight: 21,
  },
  caption: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    lineHeight: 18,
  },
  label: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    lineHeight: 16,
  },
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const SHADOWS = {
  sm: Platform.select({
    ios: {
      shadowColor: '#1C1917',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    android: {
      elevation: 2,
    },
    default: {},
  }),
  md: Platform.select({
    ios: {
      shadowColor: '#1C1917',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.08,
      shadowRadius: 16,
    },
    android: {
      elevation: 4,
    },
    default: {},
  }),
};
