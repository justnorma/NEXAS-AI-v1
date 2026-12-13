import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

const extra = (Constants.expoConfig && Constants.expoConfig.extra) || {};
export const DEFAULT_SERVER_URL = extra.defaultServerUrl || 'http://192.168.1.10:9999';

const KEYS = {
  serverUrl: 'nx_native_server_url',
  token: 'nx_native_token',
  user: 'nx_native_user',
  model: 'nx_native_model',
  thinking: 'nx_native_thinking'
};

export function normalizeUrl(raw) {
  let u = String(raw || '').trim().replace(/\/+$/, '');
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = 'http://' + u;
  return u;
}

export async function loadSession() {
  const pairs = await AsyncStorage.multiGet([
    KEYS.serverUrl,
    KEYS.token,
    KEYS.user,
    KEYS.model,
    KEYS.thinking
  ]);
  const map = Object.fromEntries(pairs);
  let user = null;
  try { user = map[KEYS.user] ? JSON.parse(map[KEYS.user]) : null; } catch (e) {}
  return {
    serverUrl: normalizeUrl(map[KEYS.serverUrl] || DEFAULT_SERVER_URL),
    token: map[KEYS.token] || '',
    user,
    model: map[KEYS.model] || 'nexas-pro',
    thinking: map[KEYS.thinking] || 'medium'
  };
}

export async function saveServerUrl(url) {
  const clean = normalizeUrl(url);
  await AsyncStorage.setItem(KEYS.serverUrl, clean);
  return clean;
}

export async function saveAuth(token, user) {
  await AsyncStorage.multiSet([
    [KEYS.token, token || ''],
    [KEYS.user, JSON.stringify(user || null)]
  ]);
}

export async function clearAuth() {
  await AsyncStorage.multiRemove([KEYS.token, KEYS.user]);
}

export async function savePrefs({ model, thinking }) {
  const ops = [];
  if (model) ops.push([KEYS.model, model]);
  if (thinking) ops.push([KEYS.thinking, thinking]);
  if (ops.length) await AsyncStorage.multiSet(ops);
}

export async function loadChats(userId) {
  if (!userId) return [];
  try {
    const raw = await AsyncStorage.getItem('nx_native_chats_' + userId);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

export async function saveChats(userId, chats) {
  if (!userId) return;
  await AsyncStorage.setItem('nx_native_chats_' + userId, JSON.stringify((chats || []).slice(0, 60)));
}
