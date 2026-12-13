import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  FlatList,
  StyleSheet,
  Modal,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  StatusBar,
  ActivityIndicator,
  Alert,
  ScrollView,
  Share,
  Animated
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { getBootstrap, streamChat, uploadAttachment } from '../api';
import MarkdownView from '../components/MarkdownView';
import { BRAND_EMBLEM, ICONS } from '../icons';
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

const QUICK_PROMPTS = [
  { title: 'Viết & sửa code', sub: 'Tìm lỗi và tối ưu nhanh', prompt: 'Giúp mình kiểm tra và tối ưu đoạn code này: ' },
  { title: 'Tóm tắt nhanh', sub: 'Rút gọn ý chính dễ đọc', prompt: 'Tóm tắt ngắn gọn các ý chính của nội dung sau: ' },
  { title: 'Lên kế hoạch', sub: 'Chia bước rõ ràng, thực tế', prompt: 'Lập giúp mình kế hoạch từng bước để ' },
  { title: 'Giải thích gọn', sub: 'Dễ hiểu, không lan man', prompt: 'Giải thích thật ngắn gọn và dễ hiểu về ' }
];

function groupChatsByDate(list) {
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 86400000;
  const buckets = [
    { key: 'today', label: 'Hôm nay', items: [] },
    { key: 'yesterday', label: 'Hôm qua', items: [] },
    { key: 'week', label: '7 ngày qua', items: [] },
    { key: 'older', label: 'Cũ hơn', items: [] }
  ];
  for (const c of list) {
    const ts = c.updatedAt || 0;
    if (ts >= startToday) buckets[0].items.push(c);
    else if (ts >= startToday - dayMs) buckets[1].items.push(c);
    else if (ts >= startToday - 7 * dayMs) buckets[2].items.push(c);
    else buckets[3].items.push(c);
  }
  return buckets.filter((b) => b.items.length > 0);
}

function TypingDots() {
  const a1 = useRef(new Animated.Value(0.25)).current;
  const a2 = useRef(new Animated.Value(0.25)).current;
  const a3 = useRef(new Animated.Value(0.25)).current;

  useEffect(() => {
    const pulse = (val, delay) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, { toValue: 1, duration: 360, useNativeDriver: true }),
          Animated.timing(val, { toValue: 0.25, duration: 360, useNativeDriver: true }),
          Animated.delay(360 - delay)
        ])
      );
    const l1 = pulse(a1, 0);
    const l2 = pulse(a2, 160);
    const l3 = pulse(a3, 320);
    l1.start();
    l2.start();
    l3.start();
    return () => {
      l1.stop();
      l2.stop();
      l3.stop();
    };
  }, [a1, a2, a3]);

  return (
    <View style={styles.dotsRow}>
      {[a1, a2, a3].map((v, i) => (
        <Animated.View key={i} style={[styles.typingDot, { opacity: v }]} />
      ))}
    </View>
  );
}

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
  const [searchQuery, setSearchQuery] = useState('');
  const [input, setInput] = useState('');
  const [pendingAtts, setPendingAtts] = useState([]);
  const [attachOpen, setAttachOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState('');
  const [kbVisible, setKbVisible] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [expandedThink, setExpandedThink] = useState({});

  const abortRef = useRef(null);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const chatsRef = useRef(chats);
  chatsRef.current = chats;

  useEffect(() => {
    const s1 = Keyboard.addListener('keyboardDidShow', () => setKbVisible(true));
    const s2 = Keyboard.addListener('keyboardDidHide', () => setKbVisible(false));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);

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

  const groupedChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? chats.filter((c) => (c.title || '').toLowerCase().includes(q))
      : chats;
    return groupChatsByDate(list);
  }, [chats, searchQuery]);

  const updateChats = (updater) => {
    setChats((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (user && user.id) saveChats(user.id, next).catch(() => {});
      return next;
    });
  };

  const stopStream = () => {
    if (abortRef.current) {
      abortRef.current();
      abortRef.current = null;
    }
    setStreaming(false);
    setStreamingMsgId('');
    if (user && user.id) saveChats(user.id, chatsRef.current).catch(() => {});
  };

  const handleNewChat = () => {
    if (streaming) stopStream();
    if (activeChat.messages.length === 0) {
      setDrawerOpen(false);
      return;
    }
    const c = newChatObj();
    updateChats((prev) => [c, ...prev]);
    setActiveId(c.id);
    setPendingAtts([]);
    setAttachOpen(false);
    setDrawerOpen(false);
  };

  const handleDeleteChat = (id) => {
    if (id === activeId && streaming) stopStream();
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

  const handlePickImage = async (fromCamera) => {
    setAttachOpen(false);
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Thiếu quyền', fromCamera ? 'Cấp quyền camera để chụp ảnh.' : 'Cấp quyền thư viện để gửi ảnh/video.');
      return;
    }
    const opts = {
      mediaTypes: ImagePicker.MediaTypeOptions ? ImagePicker.MediaTypeOptions.All : ['images', 'videos'],
      quality: 0.85
    };
    const res = fromCamera
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets || !res.assets[0]) return;
    const asset = res.assets[0];
    const kind = asset.type === 'video' ? 'video' : 'image';
    const name = asset.fileName || ('media_' + Date.now() + (kind === 'video' ? '.mp4' : '.jpg'));
    await doUpload({ uri: asset.uri, name, kind });
  };

  const handlePickDoc = async () => {
    setAttachOpen(false);
    const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (res.canceled || !res.assets || !res.assets[0]) return;
    const asset = res.assets[0];
    await doUpload({ uri: asset.uri, name: asset.name || 'document', kind: 'doc' });
  };

  const doUpload = async (file) => {
    setUploading(true);
    try {
      const att = await uploadAttachment(serverUrl, token, file);
      const enriched = file.kind === 'image' ? { ...att, localUri: file.uri } : att;
      setPendingAtts((prev) => [...prev, enriched]);
    } catch (e) {
      Alert.alert('Lỗi tải tệp', e.message);
    } finally {
      setUploading(false);
    }
  };

  const sanitizeForApi = (msgs) =>
    msgs.map((m) => ({
      role: m.role,
      content: m.content,
      attachments:
        m.attachments && m.attachments.length
          ? m.attachments.map(({ localUri, ...rest }) => rest)
          : undefined
    }));

  const runStreamIntoMessage = (chatId, asstId, historyMessages) => {
    setStreaming(true);
    setStreamingMsgId(asstId);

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
      { model: modelId, messages: sanitizeForApi(historyMessages), thinkingLevel: thinking },
      {
        onDelta: (piece) => patchAssistant((m) => ({ ...m, content: m.content + piece })),
        onReasoning: (piece) => patchAssistant((m) => ({ ...m, reasoning: (m.reasoning || '') + piece })),
        onDone: (provider) => {
          setStreaming(false);
          setStreamingMsgId('');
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
          setStreamingMsgId('');
          abortRef.current = null;
          updateChats((prev) =>
            prev.map((c) =>
              c.id !== chatId
                ? c
                : {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === asstId
                        ? { ...m, content: (m.content ? m.content + '\n\n' : '') + 'Lỗi: ' + err.message }
                        : m
                    )
                  }
            )
          );
        }
      }
    );
  };

  const handleSend = () => {
    const text = input.trim();
    if ((!text && !pendingAtts.length) || streaming || uploading) return;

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

    const nextHistory = [...activeChat.messages, userMsg];
    updateChats((prev) => {
      const exists = prev.some((c) => c.id === chatId);
      const list = exists ? prev : [activeChat, ...prev];
      const updated = list.map((c) => {
        if (c.id !== chatId) return c;
        const title = c.messages.length === 0 ? (text || 'Tệp đính kèm').slice(0, 40) : c.title;
        return { ...c, title, messages: [...nextHistory, asstMsg], updatedAt: Date.now() };
      });
      return updated.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    });

    setInput('');
    setPendingAtts([]);
    setAttachOpen(false);
    runStreamIntoMessage(chatId, asstId, nextHistory);
  };

  const handleRegenerate = (asstId) => {
    if (streaming) return;
    const idx = activeChat.messages.findIndex((m) => m.id === asstId);
    if (idx <= 0) return;
    const prior = activeChat.messages.slice(0, idx);
    const freshAsst = {
      id: 'm_a_' + Date.now(),
      role: 'assistant',
      content: '',
      reasoning: '',
      provider: ''
    };
    updateChats((prev) =>
      prev.map((c) =>
        c.id !== activeChat.id ? c : { ...c, messages: [...prior, freshAsst], updatedAt: Date.now() }
      )
    );
    runStreamIntoMessage(activeChat.id, freshAsst.id, prior);
  };

  const canSend = (input.trim().length > 0 || pendingAtts.length > 0) && !uploading;
  const userName = (user && user.username) || 'bạn';
  const userInitial = userName.slice(0, 1).toUpperCase();

  const renderMessage = ({ item }) => {
    const isUser = item.role === 'user';
    if (isUser) {
      const imgs = (item.attachments || []).filter((a) => a.kind === 'image' && a.localUri);
      const others = (item.attachments || []).filter((a) => !(a.kind === 'image' && a.localUri));
      return (
        <View style={styles.userRow}>
          {imgs.length > 0 && (
            <View style={styles.msgImgRow}>
              {imgs.map((a) => (
                <Image key={a.id} source={{ uri: a.localUri }} style={styles.msgThumb} />
              ))}
            </View>
          )}
          {others.length > 0 && (
            <View style={styles.fileChipCol}>
              {others.map((a) => (
                <View key={a.id} style={styles.fileChip}>
                  <Image source={ICONS.file} style={styles.fileChipIco} />
                  <Text style={styles.fileChipTxt} numberOfLines={1}>{a.name}</Text>
                </View>
              ))}
            </View>
          )}
          {!!item.content && (
            <View style={styles.userBubble}>
              <Text style={styles.userTxt} selectable>{item.content}</Text>
            </View>
          )}
        </View>
      );
    }

    const isThisStreaming = streaming && streamingMsgId === item.id;
    const showRsn = !!expandedThink[item.id];
    return (
      <View style={styles.asstRow}>
        <View style={styles.asstHead}>
          <Image source={BRAND_EMBLEM} style={styles.asstStar} resizeMode="contain" />
          <Text style={styles.asstName}>Nexas AI</Text>
          {IS_BETA && <View style={styles.asstBetaDot} />}
        </View>

        {!!item.reasoning && (
          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.thinkCard}
            onPress={() => setExpandedThink((p) => ({ ...p, [item.id]: !p[item.id] }))}
          >
            <View style={styles.thinkHead}>
              <Image source={ICONS.star} style={styles.thinkIco} />
              <Text style={styles.thinkLbl}>
                {isThisStreaming && !item.content ? 'Đang suy luận...' : 'Quá trình suy luận'}
              </Text>
              <Image
                source={showRsn ? ICONS.chevronDown : ICONS.chevronRight}
                style={styles.thinkChev}
              />
            </View>
            {showRsn && (
              <Text style={styles.thinkTxt} selectable>{item.reasoning}</Text>
            )}
          </TouchableOpacity>
        )}

        {item.content ? (
          <MarkdownView text={item.content} />
        ) : isThisStreaming ? (
          <TypingDots />
        ) : null}

        {!isThisStreaming && !!item.content && (
          <View style={styles.asstActions}>
            <TouchableOpacity
              style={styles.actBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              onPress={() => Share.share({ message: item.content }).catch(() => {})}
            >
              <Image source={ICONS.share} style={styles.actIco} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              onPress={() => handleRegenerate(item.id)}
            >
              <Image source={ICONS.refresh} style={styles.actIco} />
            </TouchableOpacity>
            {!!item.provider && (
              <Text style={styles.provTxt} numberOfLines={1}>{item.provider}</Text>
            )}
          </View>
        )}
      </View>
    );
  };

  const topPad = Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 48;
  const bottomPad = Platform.OS === 'android' ? (kbVisible ? 10 : 24) : 30;

  return (
    <KeyboardAvoidingView
      style={[styles.root, { paddingTop: topPad }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header tối giản */}
      <View style={styles.topbar}>
        <TouchableOpacity
          style={styles.topBtn}
          activeOpacity={0.65}
          onPress={() => setDrawerOpen(true)}
        >
          <Image source={ICONS.menu} style={styles.topIco} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.modelTrigger}
          activeOpacity={0.7}
          onPress={() => setModelOpen(true)}
        >
          <Text style={styles.modelTriggerTxt} numberOfLines={1}>
            {activeModel.name}
          </Text>
          {IS_BETA && (
            <View style={styles.betaMicro}>
              <Text style={styles.betaMicroTxt}>BETA</Text>
            </View>
          )}
          <Image source={ICONS.chevronDown} style={styles.modelChev} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.topBtn}
          activeOpacity={0.65}
          onPress={handleNewChat}
        >
          <Image source={ICONS.newChat} style={styles.topIco} />
        </TouchableOpacity>
      </View>

      {/* Nội dung chat hoặc màn chào */}
      {activeChat.messages.length === 0 ? (
        <ScrollView
          contentContainerStyle={styles.emptyWrap}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.heroHalo}>
            <Image source={BRAND_EMBLEM} style={styles.heroStar} resizeMode="contain" />
          </View>
          <Text style={styles.emptyTitle}>Chào, {userName}</Text>
          <Text style={styles.emptySub}>Bạn muốn xử lý gì hôm nay?</Text>

          <View style={styles.promptGrid}>
            {QUICK_PROMPTS.map((qp, i) => (
              <TouchableOpacity
                key={i}
                style={styles.promptCard}
                activeOpacity={0.75}
                onPress={() => {
                  setInput(qp.prompt);
                  setTimeout(() => inputRef.current && inputRef.current.focus(), 60);
                }}
              >
                <Text style={styles.promptTitle}>{qp.title}</Text>
                <Text style={styles.promptSub}>{qp.sub}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      ) : (
        <FlatList
          ref={listRef}
          data={activeChat.messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          contentContainerStyle={styles.listContent}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => {
            if (streaming && listRef.current) {
              listRef.current.scrollToEnd({ animated: false });
            }
          }}
        />
      )}

      {/* Khu vực nhập liệu nổi */}
      <View style={[styles.composerWrap, { paddingBottom: bottomPad }]}>
        {attachOpen && (
          <View style={styles.attachBar}>
            <TouchableOpacity style={styles.attachTile} activeOpacity={0.75} onPress={() => handlePickImage(false)}>
              <Image source={ICONS.image} style={styles.attachIco} />
              <Text style={styles.attachTxt}>Thư viện</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachTile} activeOpacity={0.75} onPress={() => handlePickImage(true)}>
              <Image source={ICONS.camera} style={styles.attachIco} />
              <Text style={styles.attachTxt}>Chụp ảnh</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachTile} activeOpacity={0.75} onPress={handlePickDoc}>
              <Image source={ICONS.file} style={styles.attachIco} />
              <Text style={styles.attachTxt}>Tệp tin</Text>
            </TouchableOpacity>
          </View>
        )}

        {(pendingAtts.length > 0 || uploading) && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.pendingStrip}
          >
            {pendingAtts.map((a) =>
              a.kind === 'image' && a.localUri ? (
                <View key={a.id} style={styles.pendingImgBox}>
                  <Image source={{ uri: a.localUri }} style={styles.pendingImg} />
                  <TouchableOpacity
                    style={styles.removeBadge}
                    onPress={() => setPendingAtts((p) => p.filter((x) => x.id !== a.id))}
                  >
                    <Image source={ICONS.close} style={styles.removeIco} />
                  </TouchableOpacity>
                </View>
              ) : (
                <View key={a.id} style={styles.pendingFileBox}>
                  <Image source={ICONS.file} style={styles.fileChipIco} />
                  <Text style={styles.pendingFileTxt} numberOfLines={1}>{a.name}</Text>
                  <TouchableOpacity
                    onPress={() => setPendingAtts((p) => p.filter((x) => x.id !== a.id))}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <Image source={ICONS.close} style={styles.removeIco} />
                  </TouchableOpacity>
                </View>
              )
            )}
            {uploading && (
              <View style={styles.pendingLoad}>
                <ActivityIndicator size="small" color={COLORS.textSoft} />
              </View>
            )}
          </ScrollView>
        )}

        <View style={styles.pill}>
          <TouchableOpacity
            style={[styles.plusBtn, attachOpen && styles.plusBtnActive]}
            activeOpacity={0.75}
            onPress={() => setAttachOpen((v) => !v)}
            disabled={uploading}
          >
            <Image
              source={attachOpen ? ICONS.close : ICONS.plus}
              style={[styles.plusIco, attachOpen && { width: 15, height: 15 }]}
            />
          </TouchableOpacity>

          <TextInput
            ref={inputRef}
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder="Hỏi Nexas AI..."
            placeholderTextColor={COLORS.muted}
            multiline
            maxLength={12000}
            onFocus={() => setAttachOpen(false)}
          />

          {streaming ? (
            <TouchableOpacity style={styles.sendCircleActive} activeOpacity={0.8} onPress={stopStream}>
              <Image source={ICONS.stop} style={styles.stopIco} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={canSend ? styles.sendCircleActive : styles.sendCircleIdle}
              activeOpacity={canSend ? 0.8 : 1}
              onPress={handleSend}
              disabled={!canSend}
            >
              <Image
                source={ICONS.arrowUp}
                style={[styles.sendIco, !canSend && { tintColor: COLORS.dim }]}
              />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Thanh bên lịch sử chat */}
      <Modal
        visible={drawerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDrawerOpen(false)}
      >
        <View style={styles.drawerBackdrop}>
          <View style={[styles.drawer, { paddingTop: topPad + 8, paddingBottom: Platform.OS === 'android' ? 22 : 34 }]}>
            <View style={styles.drawerSearch}>
              <Image source={ICONS.search} style={styles.searchIco} />
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Tìm đoạn chat"
                placeholderTextColor={COLORS.dim}
              />
            </View>

            <TouchableOpacity style={styles.drawerNewRow} activeOpacity={0.75} onPress={handleNewChat}>
              <Image source={ICONS.newChat} style={styles.drawerNewIco} />
              <Text style={styles.drawerNewTxt}>Đoạn chat mới</Text>
            </TouchableOpacity>

            <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
              {groupedChats.map((grp) => (
                <View key={grp.key} style={styles.groupWrap}>
                  <Text style={styles.groupLbl}>{grp.label}</Text>
                  {grp.items.map((c) => {
                    const isAct = c.id === activeChat.id;
                    return (
                      <View key={c.id} style={[styles.chatRow, isAct && styles.chatRowActive]}>
                        <TouchableOpacity
                          style={{ flex: 1, paddingVertical: 10 }}
                          activeOpacity={0.7}
                          onPress={() => {
                            setActiveId(c.id);
                            setDrawerOpen(false);
                          }}
                        >
                          <Text
                            style={[styles.chatRowTxt, isAct && { color: '#FFFFFF', fontWeight: '600' }]}
                            numberOfLines={1}
                          >
                            {c.title}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.delBtn}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          onPress={() => handleDeleteChat(c.id)}
                        >
                          <Image source={ICONS.trash} style={styles.delIco} />
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={styles.profileRow}
              activeOpacity={0.75}
              onPress={() => {
                setDrawerOpen(false);
                setSettingsOpen(true);
              }}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarTxt}>{userInitial}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.profileName} numberOfLines={1}>{userName}</Text>
                <Text style={styles.profileSub} numberOfLines={1}>
                  {IS_BETA ? 'Nexas AI Beta' : 'Nexas AI'}
                </Text>
              </View>
              <Image source={ICONS.settings} style={styles.settingsIco} />
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setDrawerOpen(false)} />
        </View>
      </Modal>

      {/* Bottom sheet chọn Model */}
      <Modal
        visible={modelOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModelOpen(false)}
      >
        <View style={styles.sheetBackdrop}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setModelOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: Platform.OS === 'android' ? 28 : 38 }]}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Chọn mô hình</Text>

            <View style={styles.tierBar}>
              {[
                ['low', 'Nhanh'],
                ['medium', 'Cân bằng'],
                ['high', 'Suy luận sâu']
              ].map(([id, label]) => (
                <TouchableOpacity
                  key={id}
                  activeOpacity={0.8}
                  style={[styles.tierBtn, thinking === id && styles.tierBtnActive]}
                  onPress={() => {
                    setThinking(id);
                    savePrefs({ thinking: id });
                  }}
                >
                  <Text style={[styles.tierTxt, thinking === id && styles.tierTxtActive]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <FlatList
              data={models}
              keyExtractor={(m) => m.id}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const selected = item.id === modelId;
                const desc = item.description || item.desc || '';
                return (
                  <TouchableOpacity
                    activeOpacity={0.75}
                    style={[styles.modelItem, selected && styles.modelItemActive]}
                    onPress={() => {
                      setModelId(item.id);
                      savePrefs({ model: item.id });
                      setModelOpen(false);
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <View style={styles.modelNameRow}>
                        <Text style={styles.modelName}>{item.name || item.id}</Text>
                        {!!item.badge && (
                          <View style={styles.badgeMicro}>
                            <Text style={styles.badgeMicroTxt}>{item.badge}</Text>
                          </View>
                        )}
                      </View>
                      {!!desc && (
                        <Text style={styles.modelDesc} numberOfLines={2}>{desc}</Text>
                      )}
                    </View>
                    {selected && <Image source={ICONS.check} style={styles.checkIco} />}
                  </TouchableOpacity>
                );
              }}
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
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 10,
    backgroundColor: COLORS.bg
  },
  topBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center'
  },
  topIco: { width: 22, height: 22, tintColor: COLORS.textSoft },
  modelTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '68%',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999
  },
  modelTriggerTxt: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2
  },
  betaMicro: {
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 5,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accentBorder
  },
  betaMicroTxt: { color: COLORS.accent, fontSize: 9, fontWeight: '800', letterSpacing: 0.4 },
  modelChev: { width: 14, height: 14, tintColor: COLORS.muted, marginTop: 1 },

  emptyWrap: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 32
  },
  heroHalo: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14
  },
  heroStar: { width: 76, height: 76 },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 27,
    fontWeight: '700',
    letterSpacing: -0.6
  },
  emptySub: {
    color: COLORS.muted,
    fontSize: 15,
    marginTop: 6,
    marginBottom: 30
  },
  promptGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  promptCard: {
    width: '48.4%',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: COLORS.border
  },
  promptTitle: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  promptSub: { color: COLORS.muted, fontSize: 12, marginTop: 3, lineHeight: 16 },

  listContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
    gap: 20
  },
  userRow: { alignItems: 'flex-end', gap: 6 },
  userBubble: {
    maxWidth: '84%',
    backgroundColor: COLORS.userBubble,
    borderRadius: 20,
    borderBottomRightRadius: 6,
    paddingHorizontal: 15,
    paddingVertical: 11
  },
  userTxt: { color: COLORS.text, fontSize: 15.5, lineHeight: 22.5 },
  msgImgRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6 },
  msgThumb: { width: 156, height: 156, borderRadius: 16, backgroundColor: COLORS.surface },
  fileChipCol: { alignItems: 'flex-end', gap: 4 },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    maxWidth: 230
  },
  fileChipIco: { width: 15, height: 15, tintColor: COLORS.textSoft },
  fileChipTxt: { color: COLORS.textSoft, fontSize: 13, flexShrink: 1 },

  asstRow: { alignItems: 'stretch', paddingRight: 4 },
  asstHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  asstStar: { width: 22, height: 22, marginLeft: -3 },
  asstName: { color: COLORS.textSoft, fontSize: 13.5, fontWeight: '600' },
  asstBetaDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.accent },

  thinkCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 10
  },
  thinkHead: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  thinkIco: { width: 14, height: 14, tintColor: COLORS.accent },
  thinkLbl: { flex: 1, color: COLORS.textSoft, fontSize: 13, fontWeight: '600' },
  thinkChev: { width: 13, height: 13, tintColor: COLORS.muted },
  thinkTxt: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border
  },

  dotsRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10 },
  typingDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.textSoft },

  asstActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 10
  },
  actBtn: { padding: 2 },
  actIco: { width: 16, height: 16, tintColor: COLORS.muted },
  provTxt: { color: COLORS.dim, fontSize: 11, marginLeft: 'auto' },

  composerWrap: {
    paddingHorizontal: 12,
    paddingTop: 6,
    backgroundColor: COLORS.bg
  },
  attachBar: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10
  },
  attachTile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingVertical: 11
  },
  attachIco: { width: 18, height: 18, tintColor: COLORS.text },
  attachTxt: { color: COLORS.text, fontSize: 13.5, fontWeight: '500' },

  pendingStrip: { gap: 8, paddingBottom: 10, alignItems: 'center' },
  pendingImgBox: { position: 'relative' },
  pendingImg: { width: 62, height: 62, borderRadius: 12, backgroundColor: COLORS.surface },
  removeBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  removeIco: { width: 11, height: 11, tintColor: '#FFFFFF' },
  pendingFileBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
    maxWidth: 180
  },
  pendingFileTxt: { color: COLORS.text, fontSize: 12.5, flexShrink: 1 },
  pendingLoad: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center'
  },

  pill: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: COLORS.surface,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingLeft: 7,
    paddingRight: 7,
    paddingVertical: 6,
    gap: 6
  },
  plusBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surfaceHover,
    alignItems: 'center',
    justifyContent: 'center'
  },
  plusBtnActive: { backgroundColor: 'rgba(255,255,255,0.16)' },
  plusIco: { width: 19, height: 19, tintColor: COLORS.text },
  input: {
    flex: 1,
    color: COLORS.text,
    fontSize: 15.5,
    lineHeight: 21,
    paddingHorizontal: 4,
    paddingTop: Platform.OS === 'android' ? 7 : 8,
    paddingBottom: Platform.OS === 'android' ? 7 : 8,
    maxHeight: 132
  },
  sendCircleActive: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primaryBtn,
    alignItems: 'center',
    justifyContent: 'center'
  },
  sendCircleIdle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surfaceHover,
    alignItems: 'center',
    justifyContent: 'center'
  },
  sendIco: { width: 18, height: 18, tintColor: COLORS.primaryBtnText },
  stopIco: { width: 15, height: 15, tintColor: COLORS.primaryBtnText },

  drawerBackdrop: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.62)'
  },
  drawer: {
    width: '82%',
    backgroundColor: COLORS.drawer,
    paddingHorizontal: 14,
    borderRightWidth: 1,
    borderRightColor: COLORS.border
  },
  drawerSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 10
  },
  searchIco: { width: 16, height: 16, tintColor: COLORS.dim },
  searchInput: { flex: 1, color: COLORS.text, fontSize: 14.5, paddingVertical: 10 },
  drawerNewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
    marginBottom: 8
  },
  drawerNewIco: { width: 19, height: 19, tintColor: COLORS.text },
  drawerNewTxt: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  groupWrap: { marginTop: 12 },
  groupLbl: {
    color: COLORS.dim,
    fontSize: 11.5,
    fontWeight: '700',
    paddingHorizontal: 12,
    marginBottom: 4
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 6,
    borderRadius: 11,
    marginBottom: 2
  },
  chatRowActive: { backgroundColor: COLORS.surfaceHover },
  chatRowTxt: { color: COLORS.textSoft, fontSize: 14.5 },
  delBtn: { padding: 8 },
  delIco: { width: 15, height: 15, tintColor: COLORS.dim },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingTop: 12,
    paddingHorizontal: 6,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    alignItems: 'center',
    justifyContent: 'center'
  },
  avatarTxt: { color: COLORS.accent, fontSize: 15, fontWeight: '700' },
  profileName: { color: COLORS.text, fontSize: 14.5, fontWeight: '600' },
  profileSub: { color: COLORS.muted, fontSize: 12 },
  settingsIco: { width: 19, height: 19, tintColor: COLORS.muted, marginRight: 4 },

  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)'
  },
  sheet: {
    maxHeight: '76%',
    backgroundColor: COLORS.sheet,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: COLORS.border
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignSelf: 'center',
    marginBottom: 14
  },
  sheetTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 14,
    paddingHorizontal: 4
  },
  tierBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: 13,
    padding: 4,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border
  },
  tierBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  tierBtnActive: { backgroundColor: COLORS.surfaceHover },
  tierTxt: { color: COLORS.muted, fontSize: 13, fontWeight: '600' },
  tierTxtActive: { color: COLORS.text },
  modelItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 14,
    marginBottom: 6
  },
  modelItemActive: { backgroundColor: COLORS.surfaceHover },
  modelNameRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  modelName: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  badgeMicro: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.08)'
  },
  badgeMicroTxt: { color: COLORS.textSoft, fontSize: 10, fontWeight: '700' },
  modelDesc: { color: COLORS.muted, fontSize: 12.5, marginTop: 3 },
  checkIco: { width: 18, height: 18, tintColor: COLORS.text }
});
