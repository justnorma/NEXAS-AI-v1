import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StatusBar
} from 'react-native';
import { authRequest, checkServer, resetPassword, sendOtp, verifyOtp } from '../api';
import { BRAND_EMBLEM, ICONS } from '../icons';
import { saveServerUrl } from '../storage';
import { COLORS, IS_BETA } from '../theme';

export default function AuthScreen({ initialServerUrl, onLoggedIn }) {
  const [mode, setMode] = useState('login');
  const [serverUrl, setServerUrl] = useState(initialServerUrl);
  const [showServer, setShowServer] = useState(false);
  const [pingOk, setPingOk] = useState(null);
  const [pingMsg, setPingMsg] = useState('');
  const [pinging, setPinging] = useState(false);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [needOtp, setNeedOtp] = useState(false);
  const [otpInfo, setOtpInfo] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handlePing = async () => {
    setPinging(true);
    setPingMsg('');
    setPingOk(null);
    try {
      const clean = await saveServerUrl(serverUrl);
      setServerUrl(clean);
      const info = await checkServer(clean, IS_BETA ? 'beta' : 'stable');
      setPingOk(true);
      setPingMsg('Đã kết nối' + (info.version ? ' · ' + info.version : ''));
    } catch (e) {
      setPingOk(false);
      setPingMsg(e.message);
    } finally {
      setPinging(false);
    }
  };

  const handleSendOtp = async () => {
    setError('');
    setOtpInfo('');
    setSendingOtp(true);
    try {
      const clean = await saveServerUrl(serverUrl);
      const r = await sendOtp(clean, { email: email.trim(), user: username.trim() });
      if (!r.ok || !r.data.ok) {
        setError(r.data.error || 'Không gửi được mã OTP.');
        return;
      }
      if (r.data.mode === 'instant') {
        setOtpInfo('Server đang bật OTP nội bộ. Xem mã 6 số trong file server.log.');
      } else {
        setOtpInfo('Đã gửi mã 6 số tới ' + (r.data.email || email.trim()));
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = async () => {
    setError('');
    setNotice('');
    const u = username.trim();
    if (!u || !password) {
      setError('Nhập đủ tên tài khoản và mật khẩu.');
      return;
    }
    setLoading(true);
    try {
      const clean = await saveServerUrl(serverUrl);
      setServerUrl(clean);

      if (mode === 'reset') {
        if (!email.trim()) {
          setError('Nhập email đã đăng ký tài khoản.');
          return;
        }
        const rr = await resetPassword(clean, {
          username: u,
          email: email.trim(),
          newPassword: password
        });
        if (!rr.ok || !rr.data.ok) {
          setError(rr.data.error || 'Đặt lại mật khẩu thất bại.');
          return;
        }
        setNotice('Đã đổi mật khẩu. Giờ bạn có thể đăng nhập.');
        setMode('login');
        return;
      }

      let otpToken = '';
      if (needOtp) {
        const em = email.trim() || u;
        const cd = otpCode.replace(/\s+/g, '');
        if (!/^\d{6}$/.test(cd)) {
          setError('Nhập đủ 6 chữ số mã OTP.');
          return;
        }
        const vr = await verifyOtp(clean, { email: em, code: cd });
        if (!vr.ok || !vr.data.ok) {
          setError(vr.data.error || 'Mã OTP không hợp lệ.');
          return;
        }
        otpToken = vr.data.token;
      }

      const ar = await authRequest(clean, mode, { username: u, password, otpToken });
      if (ar.status === 403 && ar.data && ar.data.requireOtp) {
        setNeedOtp(true);
        setError('Tài khoản cần xác minh mã OTP qua Email.');
        return;
      }
      if (!ar.ok || !ar.data.ok || !ar.data.token) {
        setError(ar.data.error || 'Đăng nhập thất bại.');
        return;
      }
      onLoggedIn({ serverUrl: clean, token: ar.data.token, user: ar.data.user });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const topPad = Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 44;

  return (
    <KeyboardAvoidingView
      style={[styles.root, { paddingTop: topPad }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Image source={BRAND_EMBLEM} style={styles.emblem} resizeMode="contain" />
          <View style={styles.titleRow}>
            <Text style={styles.title}>Nexas AI</Text>
            {IS_BETA && (
              <View style={styles.betaPill}>
                <Text style={styles.betaTxt}>BETA</Text>
              </View>
            )}
          </View>
          <Text style={styles.subtitle}>Đăng nhập để tiếp tục</Text>
        </View>

        <View style={styles.tabs}>
          {[
            ['login', 'Đăng nhập'],
            ['register', 'Đăng ký'],
            ['reset', 'Quên MK']
          ].map(([id, label]) => (
            <TouchableOpacity
              key={id}
              activeOpacity={0.8}
              style={[styles.tab, mode === id && styles.tabActive]}
              onPress={() => {
                setMode(id);
                setError('');
                setNotice('');
              }}
            >
              <Text style={[styles.tabTxt, mode === id && styles.tabTxtActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.form}>
          <TextInput
            style={styles.input}
            value={username}
            onChangeText={setUsername}
            placeholder="Tên tài khoản"
            placeholderTextColor={COLORS.dim}
            autoCapitalize="none"
            autoCorrect={false}
          />

          {(mode === 'reset' || needOtp) && (
            <View style={styles.row}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={email}
                onChangeText={setEmail}
                placeholder="Email"
                placeholderTextColor={COLORS.dim}
                keyboardType="email-address"
                autoCapitalize="none"
              />
              {needOtp && mode !== 'reset' && (
                <TouchableOpacity
                  style={styles.otpBtn}
                  onPress={handleSendOtp}
                  disabled={sendingOtp}
                >
                  <Text style={styles.otpBtnTxt}>{sendingOtp ? '...' : 'Gửi mã'}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {needOtp && mode !== 'reset' && (
            <>
              <TextInput
                style={styles.input}
                value={otpCode}
                onChangeText={setOtpCode}
                placeholder="Mã OTP (6 số)"
                placeholderTextColor={COLORS.dim}
                keyboardType="number-pad"
                maxLength={6}
              />
              {!!otpInfo && <Text style={styles.info}>{otpInfo}</Text>}
            </>
          )}

          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder={mode === 'reset' ? 'Mật khẩu mới' : 'Mật khẩu'}
            placeholderTextColor={COLORS.dim}
            secureTextEntry
          />

          {!!error && <Text style={styles.err}>{error}</Text>}
          {!!notice && <Text style={styles.ok}>{notice}</Text>}

          <TouchableOpacity
            activeOpacity={0.85}
            style={[styles.primaryBtn, loading && { opacity: 0.7 }]}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.primaryBtnText} />
            ) : (
              <Text style={styles.primaryTxt}>
                {mode === 'login' ? 'Tiếp tục' : mode === 'register' ? 'Tạo tài khoản' : 'Đổi mật khẩu'}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.serverToggle}
          activeOpacity={0.7}
          onPress={() => setShowServer(!showServer)}
        >
          <Text style={styles.serverToggleTxt} numberOfLines={1}>
            {serverUrl}
          </Text>
          <Image
            source={showServer ? ICONS.chevronDown : ICONS.chevronRight}
            style={styles.serverChev}
          />
        </TouchableOpacity>

        {showServer && (
          <View style={styles.serverBox}>
            <TextInput
              style={styles.input}
              value={serverUrl}
              onChangeText={setServerUrl}
              placeholder="http://127.0.0.1 hoặc https://..."
              placeholderTextColor={COLORS.dim}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity style={styles.secBtn} onPress={handlePing} disabled={pinging}>
              <Text style={styles.secBtnTxt}>
                {pinging ? 'Đang kiểm tra...' : 'Kiểm tra kết nối'}
              </Text>
            </TouchableOpacity>
            {!!pingMsg && (
              <View style={styles.statusRow}>
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: pingOk ? COLORS.success : COLORS.danger }
                  ]}
                />
                <Text
                  style={[
                    styles.statusTxt,
                    { color: pingOk ? COLORS.success : COLORS.danger }
                  ]}
                >
                  {pingMsg}
                </Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 36
  },
  hero: { alignItems: 'center', marginBottom: 32 },
  emblem: { width: 82, height: 82, marginBottom: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.6
  },
  betaPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accentBorder
  },
  betaTxt: { color: COLORS.accent, fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  subtitle: { color: COLORS.muted, fontSize: 14.5, marginTop: 6 },
  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 4,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: COLORS.border
  },
  tab: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  tabActive: { backgroundColor: COLORS.surfaceHover },
  tabTxt: { color: COLORS.muted, fontSize: 13.5, fontWeight: '600' },
  tabTxtActive: { color: COLORS.text },
  form: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    backgroundColor: COLORS.surface,
    color: COLORS.text,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 15,
    paddingVertical: 14,
    fontSize: 15
  },
  otpBtn: {
    backgroundColor: COLORS.surfaceHover,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14
  },
  otpBtnTxt: { color: COLORS.text, fontWeight: '600', fontSize: 14 },
  primaryBtn: {
    backgroundColor: COLORS.primaryBtn,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 6
  },
  primaryTxt: { color: COLORS.primaryBtnText, fontSize: 15.5, fontWeight: '700' },
  serverToggle: {
    marginTop: 26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8
  },
  serverToggleTxt: { color: COLORS.dim, fontSize: 12.5, maxWidth: '82%' },
  serverChev: { width: 13, height: 13, tintColor: COLORS.dim },
  serverBox: {
    marginTop: 6,
    gap: 10,
    backgroundColor: COLORS.drawer,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border
  },
  secBtn: {
    backgroundColor: COLORS.surfaceHover,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center'
  },
  secBtnTxt: { color: COLORS.text, fontSize: 13.5, fontWeight: '600' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingTop: 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  statusTxt: { fontSize: 12.5, flex: 1 },
  err: { color: COLORS.danger, fontSize: 13, lineHeight: 18 },
  ok: { color: COLORS.success, fontSize: 13, lineHeight: 18 },
  info: { color: COLORS.muted, fontSize: 12.5, lineHeight: 18 }
});
