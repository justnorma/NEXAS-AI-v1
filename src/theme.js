import Constants from 'expo-constants';

const extra = (Constants.expoConfig && Constants.expoConfig.extra) || {};
export const IS_BETA = extra.variant === 'beta';
export const APP_VERSION = (Constants.expoConfig && Constants.expoConfig.version) || '2.0.0';
export const PACKAGE_NAME =
  (Constants.expoConfig && Constants.expoConfig.android && Constants.expoConfig.android.package) ||
  (IS_BETA ? 'com.nexas.ai.beta' : 'com.nexas.ai');

export const COLORS = {
  bg: '#0B0B0D',
  drawer: '#111216',
  sheet: '#15161B',
  surface: '#18191F',
  surfaceHover: '#22242C',
  userBubble: '#24262F',
  codeBg: '#121318',
  codeHeader: '#1A1C23',
  border: 'rgba(255,255,255,0.08)',
  borderStrong: 'rgba(255,255,255,0.16)',
  text: '#F4F4F6',
  textSoft: '#D4D4DB',
  muted: '#8E8E9A',
  dim: '#5A5A66',
  primaryBtn: '#F4F4F6',
  primaryBtnText: '#0B0B0D',
  accent: IS_BETA ? '#F59E0B' : '#8B9EFF',
  accentSoft: IS_BETA ? 'rgba(245,158,11,0.14)' : 'rgba(139,158,255,0.14)',
  accentBorder: IS_BETA ? 'rgba(245,158,11,0.34)' : 'rgba(139,158,255,0.34)',
  danger: '#F87171',
  dangerSoft: 'rgba(248,113,113,0.10)',
  dangerBorder: 'rgba(248,113,113,0.28)',
  success: '#4ADE80'
};
