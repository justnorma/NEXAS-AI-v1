import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  StyleSheet,
  ScrollView,
  Alert,
  Platform,
  StatusBar
} from 'react-native';
import { checkServer, updateProfile } from '../api';
import { ICONS } from '../icons';
import { saveServerUrl } from '../storage';
import { APP_VERSION, COLORS, IS_BETA, PACKAGE_NAME } from '../theme';

export default function SettingsScreen({
  visible,
  onClose,
  serverUrl,
  token,
  user,
  onServerChange,
  onUserChange,
  onClearChats,
  onLogout
}) {
  const [urlDraft, setUrlDraft] = useState(serverUrl);
  const [srvOk, setSrvOk] = useState(null);
  const [srvStatus, setSrvStatus] = useState('');
  const [newUsername, setNewUsername] = useState((user && user.username) || '');
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (visible) {
      setUrlDraft(serverUrl);
      setNewUsername((user && user.username) || '');
      setCurPwd('');
      setNewPwd('');
      setMsg('');
      setErr('');
      setSrvStatus('');
      setSrvOk(null);
    }
  }, [visible, serverUrl, user]);

  const handleSaveServer = async () => {
    setSrvStatus('Đang kiểm tra...');
    setSrvOk(null);
    try {
      const clean = await saveServerUrl(urlDraft);
      const info = await checkServer(clean, IS_BETA ? 'beta' : 'stable');
      onServerChange(clean);
      setSrvOk(true);
      setSrvStatus('Đã lưu · Server ' + (info.version || 'OK'));
    } catch (e) {
      const clean = await saveServerUrl(urlDraft);
      onServerChange(clean);
      setSrvOk(false);
      setSrvStatus('Đã lưu nhưng chưa kết nối được: ' + e.message);
    }
  };

  const handleSaveProfile = async () => {
    setMsg('');
    setErr('');
    const payload = {};
    if (newUsername.trim() && user && newUsername.trim() !== user.username) {
      payload.newUsername = newUsername.trim();
    }
    if (newPwd) {
      payload.currentPassword = curPwd;
      payload.newPassword = newPwd;
    }
    if (!Object.keys(payload).length) {
      setMsg('Chưa có thay đổi nào.');
      return;
    }
    try {
      const r = await updateProfile(serverUrl, token, payload);
      if (!r.ok || !r.data.ok) {
        setErr(r.data.error || 'Không lưu được hồ sơ.');
        return;
      }
      onUserChange(r.data.user);
      setCurPwd('');
      setNewPwd('');
      setMsg('Đã cập nhật hồ sơ.');
    } catch (e) {
      setErr(e.message);
    }
  };

  const topPad = Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 48;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: topPad }]}>
        <View style={styles.header}>
          <Text style={styles.title}>Cài đặt</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
            <Image source={ICONS.close} style={styles.closeIco} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.sectionLabel}>MÁY CHỦ</Text>
          <View style={styles.card}>
            <TextInput
              style={styles.input}
              value={urlDraft}
              onChangeText={setUrlDraft}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="http://127.0.0.1 hoặc https://..."
              placeholderTextColor={COLORS.dim}
            />
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveServer} activeOpacity={0.85}>
              <Text style={styles.primaryBtnTxt}>Lưu & kiểm tra kết nối</Text>
            </TouchableOpacity>
            {!!srvStatus && (
              <View style={styles.statusRow}>
                {srvOk !== null && (
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: srvOk ? COLORS.success : COLORS.danger }
                    ]}
                  />
                )}
                <Text
                  style={[
                    styles.statusTxt,
                    srvOk === true && { color: COLORS.success },
                    srvOk === false && { color: COLORS.danger }
                  ]}
                >
                  {srvStatus}
                </Text>
              </View>
            )}
          </View>

          <Text style={styles.sectionLabel}>TÀI KHOẢN</Text>
          <View style={styles.card}>
            <Text style={styles.fieldLabel}>Tên hiển thị</Text>
            <TextInput
              style={styles.input}
              value={newUsername}
              onChangeText={setNewUsername}
              autoCapitalize="none"
            />
            <Text style={styles.fieldLabel}>Mật khẩu hiện tại</Text>
            <TextInput
              style={styles.input}
              value={curPwd}
              onChangeText={setCurPwd}
              placeholder="Chỉ nhập khi muốn đổi"
              placeholderTextColor={COLORS.dim}
              secureTextEntry
            />
            <Text style={styles.fieldLabel}>Mật khẩu mới</Text>
            <TextInput
              style={styles.input}
              value={newPwd}
              onChangeText={setNewPwd}
              placeholder="Tối thiểu 4 ký tự"
              placeholderTextColor={COLORS.dim}
              secureTextEntry
            />
            {!!err && <Text style={[styles.statusTxt, { color: COLORS.danger }]}>{err}</Text>}
            {!!msg && <Text style={[styles.statusTxt, { color: COLORS.success }]}>{msg}</Text>}
            <TouchableOpacity style={styles.secBtn} onPress={handleSaveProfile} activeOpacity={0.8}>
              <Text style={styles.secBtnTxt}>Cập nhật hồ sơ</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionLabel}>ỨNG DỤNG</Text>
          <View style={styles.card}>
            <View style={styles.infoRow}>
              <Text style={styles.infoKey}>Kênh</Text>
              <Text style={styles.infoVal}>{IS_BETA ? 'Beta (Thử nghiệm)' : 'Chính thức'}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.infoRow}>
              <Text style={styles.infoKey}>Phiên bản</Text>
              <Text style={styles.infoVal}>v{APP_VERSION}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.infoRow}>
              <Text style={styles.infoKey}>Mã gói</Text>
              <Text style={styles.infoVal}>{PACKAGE_NAME}</Text>
            </View>
          </View>

          <View style={styles.dangerGroup}>
            <TouchableOpacity
              style={styles.dangerBtn}
              activeOpacity={0.8}
              onPress={() =>
                Alert.alert('Xóa lịch sử chat?', 'Toàn bộ đoạn chat lưu trên máy này sẽ bị xóa.', [
                  { text: 'Hủy', style: 'cancel' },
                  { text: 'Xóa hết', style: 'destructive', onPress: onClearChats }
                ])
              }
            >
              <Text style={styles.dangerTxt}>Xóa lịch sử chat trên máy</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.dangerBtn} activeOpacity={0.8} onPress={onLogout}>
              <Text style={styles.dangerTxt}>Đăng xuất ({user && user.username})</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14
  },
  title: { color: COLORS.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center'
  },
  closeIco: { width: 16, height: 16, tintColor: COLORS.textSoft },
  body: { paddingHorizontal: 18, paddingBottom: 48 },
  sectionLabel: {
    color: COLORS.muted,
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginTop: 14,
    marginBottom: 8,
    marginLeft: 4
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10
  },
  fieldLabel: { color: COLORS.muted, fontSize: 12.5, marginBottom: -4, marginLeft: 2 },
  input: {
    backgroundColor: COLORS.bg,
    color: COLORS.text,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14.5
  },
  primaryBtn: {
    backgroundColor: COLORS.primaryBtn,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center'
  },
  primaryBtnTxt: { color: COLORS.primaryBtnText, fontWeight: '700', fontSize: 14.5 },
  secBtn: {
    backgroundColor: COLORS.surfaceHover,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 2
  },
  secBtnTxt: { color: COLORS.text, fontWeight: '600', fontSize: 14.5 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  statusTxt: { color: COLORS.muted, fontSize: 12.5, flex: 1, lineHeight: 18 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3
  },
  infoKey: { color: COLORS.muted, fontSize: 14 },
  infoVal: { color: COLORS.text, fontSize: 14, fontWeight: '500' },
  divider: { height: 1, backgroundColor: COLORS.border },
  dangerGroup: { marginTop: 22, gap: 10 },
  dangerBtn: {
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center'
  },
  dangerTxt: { color: COLORS.danger, fontWeight: '600', fontSize: 14.5 }
});
