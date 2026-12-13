import Constants from 'expo-constants';

const extra = (Constants.expoConfig && Constants.expoConfig.extra) || {};
export const IS_BETA = extra.variant === 'beta';
export const APP_VERSION = (Constants.expoConfig && Constants.expoConfig.version) || '1.0.0';
export const PACKAGE_NAME =
  (Constants.expoConfig && Constants.expoConfig.android && Constants.expoConfig.android.package) ||
  (IS_BETA ? 'com.nexas.ai.beta' : 'com.nexas.ai');

export const COLORS = {
  bg: '#0b1020',
  surface: '#131a2e',
  surface2: '#1b2440',
  border: '#273357',
  text: '#f1f5f9',
  muted: '#94a3b8',
  accent: IS_BETA ? '#f97316' : '#6366f1',
  accentSoft: IS_BETA ? 'rgba(249,115,22,0.16)' : 'rgba(99,102,241,0.18)',
  danger: '#ef4444',
  success: '#22c55e'
};
