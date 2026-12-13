import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Modal,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  ActivityIndicator,
  Alert,
  ScrollView
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { getBootstrap, streamChat, uploadAttachment } from '../api';
import { loadChats, saveChats, savePrefs } from '../storage';
import { COLORS, IS_BETA } from '../theme';
import SettingsScreen from './SettingsScreen';

function newChatObj() {
  return {
    id: 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    title: 'Đoạn chat mới',
    messages: [],
    updatedAt: Date.now()
  };
}

const FALLBACK_MODELS = [
  { id: 'nexas-pro', name: 'Nexas AI Pro 4.0', badge: 'FREE', description: 'Đa năng mặc định' },
  { id: 'nexas-fast', name: 'Nexas AI Fast 4.0', badge: 'FREE', description: 'Phản hồi nhanh' },
  { id: 'nexas-reasoner', name: 'Nexas DeepThink R1', badge: 'FREE', description: 'Suy luận sâu' },
  { id: 'nexas-coder', name: 'Nexas AI Coder 4.0', badge: 'FREE', description: 'Chuyên lập trình' }
];

export default function ChatScreen({
  serverUrl,
  token,
  user,
  initialModel,
  initialThinking,
  onServerChange,
  onUserChange,
  onLogout
}) {
  const [models, setModels] = useState(FALLBACK_MODELS);
  const [modelId, setModelId] = useState(initialModel || 'nexas-pro');
  const [thinking, setThinking] = useState(initialThinking || 'medium');

  const [chats, setChats] = useState([]);
  const [activeId, setActiveId] = useState('');
  const [input, setInput] = useState('');
  const [pendingAtts, setPendingAtts] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [streaming, setStreaming] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [expandedThink, setExpandedThink] = useState({});

  const abortRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const saved = await loadChats(user && user.id);
      if (!alive) return;
      if (saved.length) {
        setChats(saved);
        setActiveId(saved[0].id);
      } else {
        const first = newChatObj();
        setChats([first]);
        setActiveId(first.id);
      }
    })();
    return () => { alive = false; };
  }, [user && user.id]);

  useEffect(() => {
    if (!serverUrl || !token) return;
    getBootstrap(serverUrl, token)
      .then((r) => {
        if (r.status === 401) {
          onLogout();
          return;
        }
        if (r.ok && r.data) {
          if (r.data.user) onUserChange(r.data.user);
          if (Array.isArray(r.data.allModels) && r.data.allModels.length) {
            setModels(r.data.allModels);
          }
        }
      })
      .catch(() => {});
  }, [serverUrl, token]);

  const activeChat = chats.find((c) => c.id === activeId) || chats[0] || newChatObj();
  const activeModel = models.find((m) => m.id === modelId) || models[0] || FALLBACK_MODELS[0];

  const updateChats = (updater) => {
    setChats((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (user && user.id) saveChats(user.id, next).catch(() => {});
      return next;
    });
  };

  const handleNewChat = () => {
    if (abortRef.current) { abortRef.current(); abortRef.current = null; }
    setStreaming(false);
    const c = newChatObj();
    updateChats((prev) => [c, ...prev]);
    setActiveId(c.id);
    setPendingAtts([]);
    setDrawerOpen(false);
  };

  const handleDeleteChat = (id) => {
    updateChats((prev) => {
      const filtered = prev.filter((c) => c.id !== id);
      if (!filtered.length) {
        const fresh = newChatObj();
        setActiveId(fresh.id);
        return [fresh];
      }
      if (activeId === id) setActiveId(filtered[0].id);
      return filtered;
    });
  };

  const handlePickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Thiếu quyền', 'Cấp quyền truy cập ảnh để gửi hình/video.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions ? ImagePicker.MediaTypeOptions.All : ['images', 'videos'],
      quality: 0.85
    });
    if (res.canceled || !res.assets || !res.assets[0]) return;
    const asset = res.assets[0];
    const kind = asset.type === 'video' ? 'video' : 'image';
    const name = asset.fileName || ('media_' + Date.now() + (kind === 'video' ? '.mp4' : '.jpg'));
    await doUpload({ uri: asset.uri, name, kind });
  };

  const handlePickDoc = async () => {
    const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (res.canceled || !res.assets || !res.assets[0]) return;
    const asset = res.assets[0];
    await doUpload({ uri: asset.uri, name: asset.name || 'document', kind: 'doc' });
  };

  const doUpload = async (file) => {
    setUploading(true);
    try {
      const att = await uploadAttachment(serverUrl, token, file);
      setPendingAtts((prev) => [...prev, att]);
    } catch (e) {
      Alert.alert('Lỗi tải tệp', e.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSend = () => {
    const text = input.trim();
    if ((!text && !pendingAtts.length) || streaming) return;

    const chatId = activeChat.id;
    const userMsg = {
      id: 'm_u_' + Date.now(),
      role: 'user',
      content: text,
      attachments: pendingAtts
    };
    const asstId = 'm_a_' + (Date.now() + 1);
    const asstMsg = {
      id: asstId,
      role: 'assistant',
      content: '',
      reasoning: '',
      provider: ''
    };

    const historyForApi = [...activeChat.messages, userMsg].map((m) => ({
      role: m.role,
      content: m.content,
      attachments: m.attachments && m.attachments.length ? m.attachments : undefined
    }));

    updateChats((prev) => {
      const exists = prev.some((c) => c.id === chatId);
      const list = exists ? prev : [activeChat, ...prev];
      return list.map((c) => {
        if (c.id !== chatId) return c;
        const title = c.messages.length === 0 ? (text || 'Tệp đính kèm').slice(0, 38) : c.title;
        return { ...c, title, messages: [...c.messages, userMsg, asstMsg], updatedAt: Date.now() };
      });
    });

    setInput('');
    setPendingAtts([]);
    setStreaming(true);

    const patchAssistant = (fn) => {
      setChats((prev) =>
        prev.map((c) =>
          c.id !== chatId
            ? c
            : { ...c, messages: c.messages.map((m) => (m.id === asstId ? fn(m) : m)) }
        )
      );
    };

    abortRef.current = streamChat(
      serverUrl,
      token,
      { model: modelId, messages: historyForApi, thinkingLevel: thinking },
      {
        onDelta: (piece) => patchAssistant((m) => ({ ...m, content: m.content + piece })),
        onReasoning: (piece) => patchAssistant((m) => ({ ...m, reasoning: (m.reasoning || '') + piece })),
        onDone: (provider) => {
          setStreaming(false);
          abortRef.current = null;
          updateChats((prev) =>
            prev.map((c) =>
              c.id !== chatId
                ? c
                : {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === asstId ? { ...m, provider: provider || m.provider } : m
                    )
                  }
            )
          );
        },
        onError: (err) => {
          setStreaming(false);
          abortRef.current = null;
          updateChats((prev) =>
            prev.map((c) =>
              c.id !== chatId
                ? c
                : {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === asstId
                        ? { ...m, content: (m.content ? m.content + '\n\n' : '') + '[Lỗi] ' + err.message }
                        : m
                    )
                  }
            )
          );
        }
      }
    );
  };

  const handleStop = () => {
    if (abortRef.current) {
      abortRef.current();
      abortRef.current = null;
    }
    setStreaming(false);
    if (user && user.id) saveChats(user.id, chats).catch(() => {});
  };

  const renderMessage = ({ item }) => {
    const isUser = item.role === 'user';
    const showRsn = !!expandedThink[item.id];
    return (
      <View style={[styles.msgWrap, isUser ? styles.msgUserWrap : styles.msgAsstWrap]}>
        <View style={[styles.bubble, isUser ? styles.bubbleUser : styles.bubbleAsst]}>
          {Array.isArray(item.attachments) && item.attachments.length > 0 && (
            <View style={styles.attRow}>
              {item.attachments.map((a) => (
                <View key={a.id} style={styles.attChip}>
                  <Text style={styles.attChipTxt} numberOfLines={1}>
                    {a.kind === 'image' ? '[Ảnh] ' : a.kind === 'video' ? '[Video] ' : '[Tệp] '}
                    {a.name}
                  </Text>
                </View>
              ))}
            </View>
          )}
          {!isUser && !!item.reasoning && (
            <TouchableOpacity
              style={styles.thinkBox}
              onPress={() => setExpandedThink((p) => ({ ...p, [item.id]: !p[item.id] }))}
            >
              <Text style={styles.thinkLbl}>
                {showRsn ? 'Ẩn suy luận ▲' : 'Xem quá trình suy luận ▼'}
              </Text>
              {showRsn && <Text style={styles.thinkTxt}>{item.reasoning}</Text>}
            </TouchableOpacity>
          )}
          <Text style={styles.msgTxt} selectable>
            {item.content || (streaming && !isUser ? '...' : '')}
          </Text>
          {!isUser && !!item.provider && (
            <Text style={styles.provTxt}>{item.provider}</Text>
          )}
        </View>
      </View>
    );
  };

  const topPad = Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 44;

  return (
    <KeyboardAvoidingView
      style={[styles.root, { paddingTop: topPad }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.topbar}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => setDrawerOpen(true)}>
          <View style={styles.bar} />
          <View style={styles.bar} />
          <View style={[styles.bar, { width: 14 }]} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.modelPill} onPress={() => setModelOpen(true)}>
          <Text style={styles.modelPillTxt} numberOfLines={1}>
            {activeModel.name}
          </Text>
          {IS_BETA && <Text style={styles.betaTag}>BETA</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.iconBtn} onPress={() => setSettingsOpen(true)}>
          <Text style={styles.gearTxt}>⚙</Text>
        </TouchableOpacity>
      </View>

      {activeChat.messages.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyLogo}>
            <Text style={styles.emptyLogoTxt}>N</Text>
          </View>
          <Text style={styles.emptyTitle}>
            Xin chào, {(user && user.username) || 'bạn'}
          </Text>
          <Text style={styles.emptySub}>
            Model đang chọn: {activeModel.name}
          </Text>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={activeChat.messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={() => listRef.current && listRef.current.scrollToEnd({ animated: false })}
        />
      )}

      {pendingAtts.length > 0 && (
        <ScrollView horizontal style={styles.pendingBar} contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}>
          {pendingAtts.map((a) => (
            <TouchableOpacity
              key={a.id}
              style={styles.pendingChip}
              onPress={() => setPendingAtts((prev) => prev.filter((x) => x.id !== a.id))}
            >
              <Text style={styles.pendingTxt} numberOfLines={1}>{a.name} ×</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <View style={styles.composer}>
        <TouchableOpacity style={styles.toolBtn} onPress={handlePickImage} disabled={uploading}>
          <Text style={styles.toolTxt}>Ảnh</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.toolBtn} onPress={handlePickDoc} disabled={uploading}>
          <Text style={styles.toolTxt}>{uploading ? '...' : 'Tệp'}</Text>
        </TouchableOpacity>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder="Nhắn cho Nexas AI..."
          placeholderTextColor={COLORS.muted}
          multiline
          maxLength={12000}
        />
        {streaming ? (
          <TouchableOpacity style={[styles.sendBtn, { backgroundColor: COLORS.danger }]} onPress={handleStop}>
            <Text style={styles.sendTxt}>Dừng</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.sendBtn} onPress={handleSend} disabled={uploading}>
            {uploading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.sendTxt}>Gửi</Text>}
          </TouchableOpacity>
        )}
      </View>

      {/* Drawer lich su chat */}
      <Modal visible={drawerOpen} transparent animationType="fade" onRequestClose={() => setDrawerOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.drawer, { paddingTop: topPad + 8 }]}>
            <TouchableOpacity style={styles.newChatBtn} onPress={handleNewChat}>
              <Text style={styles.newChatTxt}>+ Đoạn chat mới</Text>
            </TouchableOpacity>
            <FlatList
              data={chats}
              keyExtractor={(c) => c.id}
              renderItem={({ item }) => (
                <View style={[styles.chatItem, item.id === activeChat.id && styles.chatItemActive]}>
                  <TouchableOpacity
                    style={{ flex: 1 }}
                    onPress={() => {
                      setActiveId(item.id);
                      setDrawerOpen(false);
                    }}
                  >
                    <Text style={styles.chatItemTxt} numberOfLines={1}>{item.title}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDeleteChat(item.id)} style={{ paddingHorizontal: 8 }}>
                    <Text style={{ color: COLORS.muted, fontSize: 16 }}>×</Text>
                  </TouchableOpacity>
                </View>
              )}
            />
          </View>
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setDrawerOpen(false)} />
        </View>
      </Modal>

      {/* Chon Model & Muc suy luan */}
      <Modal visible={modelOpen} transparent animationType="slide" onRequestClose={() => setModelOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Chọn Model AI</Text>
              <TouchableOpacity onPress={() => setModelOpen(false)}>
                <Text style={{ color: COLORS.accent, fontWeight: '700' }}>Đóng</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.tierRow}>
              {[
                ['low', 'Nhanh'],
                ['medium', 'Cân bằng'],
                ['high', 'Suy luận sâu']
              ].map(([id, label]) => (
                <TouchableOpacity
                  key={id}
                  style={[styles.tierPill, thinking === id && styles.tierPillActive]}
                  onPress={() => {
                    setThinking(id);
                    savePrefs({ thinking: id });
                  }}
                >
                  <Text style={[styles.tierTxt, thinking === id && { color: '#fff' }]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <FlatList
              data={models}
              keyExtractor={(m) => m.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.modelRow, item.id === modelId && styles.modelRowActive]}
                  onPress={() => {
                    setModelId(item.id);
                    savePrefs({ model: item.id });
                    setModelOpen(false);
                  }}
                >
                  <Text style={styles.modelName}>{item.name || item.id}</Text>
                  {!!(item.badge || item.description || item.desc) && (
                    <Text style={styles.modelDesc} numberOfLines={2}>
                      {[item.badge, item.description || item.desc].filter(Boolean).join(' • ')}
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      <SettingsScreen
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        serverUrl={serverUrl}
        token={token}
        user={user}
        onServerChange={onServerChange}
        onUserChange={onUserChange}
        onClearChats={() => {
          const fresh = newChatObj();
          updateChats([fresh]);
          setActiveId(fresh.id);
          setSettingsOpen(false);
        }}
        onLogout={() => {
          setSettingsOpen(false);
          onLogout();
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surface
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4
  },
  bar: { width: 18, height: 2, backgroundColor: COLORS.text, borderRadius: 2 },
  gearTxt: { color: COLORS.text, fontSize: 18 },
  modelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '66%',
    backgroundColor: COLORS.surface2,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border
  },
  modelPillTxt: { color: COLORS.text, fontWeight: '700', fontSize: 13 },
  betaTag: {
    color: COLORS.accent,
    fontSize: 10,
    fontWeight: '800'
  },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyLogo: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14
  },
  emptyLogoTxt: { color: '#fff', fontSize: 30, fontWeight: '800' },
  emptyTitle: { color: COLORS.text, fontSize: 21, fontWeight: '700' },
  emptySub: { color: COLORS.muted, fontSize: 13, marginTop: 6 },
  listContent: { padding: 12, paddingBottom: 20 },
  msgWrap: { marginBottom: 10, flexDirection: 'row' },
  msgUserWrap: { justifyContent: 'flex-end' },
  msgAsstWrap: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '88%', borderRadius: 16, paddingHorizontal: 13, paddingVertical: 10 },
  bubbleUser: { backgroundColor: COLORS.accent, borderBottomRightRadius: 4 },
  bubbleAsst: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderBottomLeftRadius: 4
  },
  msgTxt: { color: COLORS.text, fontSize: 15, lineHeight: 22 },
  provTxt: { color: COLORS.muted, fontSize: 10, marginTop: 6 },
  attRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  attChip: {
    backgroundColor: 'rgba(0,0,0,0.28)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    maxWidth: 200
  },
  attChipTxt: { color: '#fff', fontSize: 11 },
  thinkBox: {
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    padding: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border
  },
  thinkLbl: { color: COLORS.muted, fontSize: 11, fontWeight: '600' },
  thinkTxt: { color: COLORS.muted, fontSize: 12, marginTop: 6, lineHeight: 18 },
  pendingBar: { maxHeight: 42, paddingVertical: 4, backgroundColor: COLORS.surface },
  pendingChip: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.accent,
    borderRadius: 10,
    paddingHorizontal: 10,
    justifyContent: 'center',
    maxWidth: 170
  },
  pendingTxt: { color: COLORS.text, fontSize: 12 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface
  },
  toolBtn: {
    backgroundColor: COLORS.surface2,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border
  },
  toolTxt: { color: COLORS.text, fontSize: 12, fontWeight: '600' },
  input: {
    flex: 1,
    backgroundColor: COLORS.bg,
    color: COLORS.text,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
    maxHeight: 110,
    fontSize: 14
  },
  sendBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12
  },
  sendTxt: { color: '#fff', fontWeight: '700', fontSize: 13 },
  modalBackdrop: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.55)' },
  drawer: {
    width: '78%',
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    paddingBottom: 24,
    borderRightWidth: 1,
    borderRightColor: COLORS.border
  },
  newChatBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 14
  },
  newChatTxt: { color: '#fff', fontWeight: '700', fontSize: 14 },
  chatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginBottom: 4
  },
  chatItemActive: { backgroundColor: COLORS.surface2 },
  chatItemTxt: { color: COLORS.text, fontSize: 14 },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    maxHeight: '75%',
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    borderTopWidth: 1,
    borderColor: COLORS.border
  },
  sheetHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12
  },
  sheetTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  tierRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tierPill: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center'
  },
  tierPillActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  tierTxt: { color: COLORS.muted, fontSize: 12, fontWeight: '600' },
  modelRow: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.bg,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border
  },
  modelRowActive: { borderColor: COLORS.accent, backgroundColor: COLORS.accentSoft },
  modelName: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  modelDesc: { color: COLORS.muted, fontSize: 12, marginTop: 3 }
});
