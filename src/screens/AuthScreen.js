import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import { authRequest, checkServer, resetPassword, sendOtp, verifyOtp } from '../api';
import { saveServerUrl } from '../storage';
import { COLORS, IS_BETA } from '../theme';

export default function AuthScreen({ initialServerUrl, onLoggedIn }) {
  const [mode, setMode] = useState('login'); // login | register | reset
  const [serverUrl, setServerUrl] = useState(initialServerUrl);
  const [showServer, setShowServer] = useState(false);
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
    try {
      const clean = await saveServerUrl(serverUrl);
      setServerUrl(clean);
      const info = await checkServer(clean, IS_BETA ? 'beta' : 'stable');
      setPingMsg('Kết nối OK' + (info.version ? ' • ' + info.version : ''));
    } catch (e) {
      setPingMsg('Lỗi: ' + e.message);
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
        setError('Server yêu cầu xác minh OTP qua Email trước khi vào.');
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

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.logoWrap}>
          <View style={styles.logoBox}>
            <Text style={styles.logoTxt}>N</Text>
          </View>
          <Text style={styles.title}>{IS_BETA ? 'Nexas AI Beta' : 'Nexas AI'}</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeTxt}>
              {IS_BETA ? 'THỬ NGHIỆM • APP GỐC' : 'CHÍNH THỨC • APP GỐC'}
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.tabs}>
            {[
              ['login', 'Đăng nhập'],
              ['register', 'Đăng ký'],
              ['reset', 'Quên MK']
            ].map(([id, label]) => (
              <TouchableOpacity
                key={id}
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

          <Text style={styles.label}>Tên tài khoản</Text>
          <TextInput
            style={styles.input}
            value={username}
            onChangeText={setUsername}
            placeholder="admin hoặc tên của bạn"
            placeholderTextColor={COLORS.muted}
            autoCapitalize="none"
          />

          {(mode === 'reset' || needOtp) && (
            <>
              <Text style={styles.label}>Email</Text>
              <View style={styles.row}>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="ten@gmail.com"
                  placeholderTextColor={COLORS.muted}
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
              <View style={{ height: 12 }} />
            </>
          )}

          {needOtp && mode !== 'reset' && (
            <>
              <Text style={styles.label}>Mã OTP (6 số)</Text>
              <TextInput
                style={styles.input}
                value={otpCode}
                onChangeText={setOtpCode}
                placeholder="123456"
                placeholderTextColor={COLORS.muted}
                keyboardType="number-pad"
                maxLength={6}
              />
              {!!otpInfo && <Text style={styles.info}>{otpInfo}</Text>}
            </>
          )}

          <Text style={styles.label}>{mode === 'reset' ? 'Mật khẩu mới' : 'Mật khẩu'}</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Tối thiểu 4 ký tự"
            placeholderTextColor={COLORS.muted}
            secureTextEntry
          />

          {!!error && <Text style={styles.err}>{error}</Text>}
          {!!notice && <Text style={styles.ok}>{notice}</Text>}

          <TouchableOpacity style={styles.primaryBtn} onPress={handleSubmit} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryTxt}>
                {mode === 'login' ? 'Vào Nexas AI' : mode === 'register' ? 'Tạo tài khoản' : 'Đổi mật khẩu'}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.serverToggle} onPress={() => setShowServer(!showServer)}>
            <Text style={styles.serverToggleTxt}>
              {showServer ? 'Ẩn cấu hình server' : 'Server: ' + serverUrl}
            </Text>
          </TouchableOpacity>

          {showServer && (
            <View style={styles.serverBox}>
              <Text style={styles.label}>Địa chỉ server (HTTP LAN hoặc HTTPS)</Text>
              <TextInput
                style={styles.input}
                value={serverUrl}
                onChangeText={setServerUrl}
                placeholder="http://192.168.1.5:9999"
                placeholderTextColor={COLORS.muted}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity style={styles.secBtn} onPress={handlePing} disabled={pinging}>
                <Text style={styles.secBtnTxt}>{pinging ? 'Đang kiểm tra...' : 'Kiểm tra kết nối'}</Text>
              </TouchableOpacity>
              {!!pingMsg && (
                <Text style={[styles.info, pingMsg.startsWith('Lỗi') && { color: COLORS.danger }]}>
                  {pingMsg}
                </Text>
              )}
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  logoWrap: { alignItems: 'center', marginBottom: 24 },
  logoBox: {
    width: 68,
    height: 68,
    borderRadius: 20,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12
  },
  logoTxt: { color: '#fff', fontSize: 34, fontWeight: '800' },
  title: { color: COLORS.text, fontSize: 26, fontWeight: '800' },
  badge: {
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accent
  },
  badgeTxt: { color: COLORS.accent, fontSize: 11, fontWeight: '700' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: 12,
    padding: 4,
    marginBottom: 16
  },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  tabActive: { backgroundColor: COLORS.accent },
  tabTxt: { color: COLORS.muted, fontSize: 13, fontWeight: '600' },
  tabTxtActive: { color: '#fff' },
  label: { color: COLORS.muted, fontSize: 12, marginBottom: 6, fontWeight: '600' },
  input: {
    backgroundColor: COLORS.bg,
    color: COLORS.text,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    marginBottom: 12
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  otpBtn: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.accent,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12
  },
  otpBtnTxt: { color: COLORS.accent, fontWeight: '700', fontSize: 13 },
  primaryBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4
  },
  primaryTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
  secBtn: {
    backgroundColor: COLORS.surface2,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border
  },
  secBtnTxt: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  serverToggle: { marginTop: 14, alignItems: 'center' },
  serverToggleTxt: { color: COLORS.muted, fontSize: 12 },
  serverBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border
  },
  err: { color: COLORS.danger, fontSize: 12, marginBottom: 10 },
  ok: { color: COLORS.success, fontSize: 12, marginBottom: 10 },
  info: { color: COLORS.muted, fontSize: 12, marginTop: 4, marginBottom: 8 }
});
