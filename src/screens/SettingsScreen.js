import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert
} from 'react-native';
import { checkServer, updateProfile } from '../api';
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
    }
  }, [visible, serverUrl, user]);

  const handleSaveServer = async () => {
    setSrvStatus('Đang kiểm tra...');
    try {
      const clean = await saveServerUrl(urlDraft);
      const info = await checkServer(clean, IS_BETA ? 'beta' : 'stable');
      onServerChange(clean);
      setSrvStatus('Đã lưu • Server ' + (info.version || 'OK'));
    } catch (e) {
      const clean = await saveServerUrl(urlDraft);
      onServerChange(clean);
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

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.title}>Cài đặt</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeTxt}>Xong</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          <View style={styles.card}>
            <Text style={styles.secTitle}>Thông tin ứng dụng</Text>
            <Text style={styles.meta}>Loại: {IS_BETA ? 'Bản Thử nghiệm (Beta)' : 'Bản Chính thức'}</Text>
            <Text style={styles.meta}>Mã gói: {PACKAGE_NAME}</Text>
            <Text style={styles.meta}>Phiên bản APK: v{APP_VERSION} (không tự ép cập nhật)</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.secTitle}>Địa chỉ Server</Text>
            <TextInput
              style={styles.input}
              value={urlDraft}
              onChangeText={setUrlDraft}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="https://ten-mien-cua-ban.com"
              placeholderTextColor={COLORS.muted}
            />
            <TouchableOpacity style={styles.btn} onPress={handleSaveServer}>
              <Text style={styles.btnTxt}>Lưu & Kiểm tra kết nối</Text>
            </TouchableOpacity>
            {!!srvStatus && <Text style={styles.meta}>{srvStatus}</Text>}
          </View>

          <View style={styles.card}>
            <Text style={styles.secTitle}>Hồ sơ tài khoản</Text>
            <Text style={styles.label}>Tên hiển thị</Text>
            <TextInput
              style={styles.input}
              value={newUsername}
              onChangeText={setNewUsername}
              autoCapitalize="none"
            />
            <Text style={styles.label}>Mật khẩu hiện tại (chỉ nhập khi đổi MK)</Text>
            <TextInput
              style={styles.input}
              value={curPwd}
              onChangeText={setCurPwd}
              secureTextEntry
            />
            <Text style={styles.label}>Mật khẩu mới</Text>
            <TextInput
              style={styles.input}
              value={newPwd}
              onChangeText={setNewPwd}
              secureTextEntry
            />
            {!!err && <Text style={[styles.meta, { color: COLORS.danger }]}>{err}</Text>}
            {!!msg && <Text style={[styles.meta, { color: COLORS.success }]}>{msg}</Text>}
            <TouchableOpacity style={styles.btn} onPress={handleSaveProfile}>
              <Text style={styles.btnTxt}>Lưu hồ sơ</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.dangerBtn, { marginBottom: 10 }]}
            onPress={() =>
              Alert.alert('Xóa lịch sử?', 'Toàn bộ đoạn chat lưu trên máy này sẽ bị xóa.', [
                { text: 'Hủy', style: 'cancel' },
                { text: 'Xóa', style: 'destructive', onPress: onClearChats }
              ])
            }
          >
            <Text style={styles.dangerTxt}>Xóa lịch sử chat trên máy</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.dangerBtn} onPress={onLogout}>
            <Text style={styles.dangerTxt}>Đăng xuất ({user && user.username})</Text>
          </TouchableOpacity>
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
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surface
  },
  title: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  closeBtn: { paddingHorizontal: 12, paddingVertical: 6, backgroundColor: COLORS.accent, borderRadius: 10 },
  closeTxt: { color: '#fff', fontWeight: '700', fontSize: 13 },
  body: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border
  },
  secTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700', marginBottom: 10 },
  label: { color: COLORS.muted, fontSize: 12, marginBottom: 4 },
  meta: { color: COLORS.muted, fontSize: 12, marginTop: 6, lineHeight: 18 },
  input: {
    backgroundColor: COLORS.bg,
    color: COLORS.text,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
    fontSize: 14
  },
  btn: {
    backgroundColor: COLORS.accent,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center'
  },
  btnTxt: { color: '#fff', fontWeight: '700', fontSize: 14 },
  dangerBtn: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center'
  },
  dangerTxt: { color: COLORS.danger, fontWeight: '700', fontSize: 14 }
});
