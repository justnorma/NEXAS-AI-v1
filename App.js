import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { logoutApi } from './src/api';
import AuthScreen from './src/screens/AuthScreen';
import ChatScreen from './src/screens/ChatScreen';
import { clearAuth, loadSession, saveAuth } from './src/storage';
import { COLORS } from './src/theme';

export default function App() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState({
    serverUrl: '',
    token: '',
    user: null,
    model: 'nexas-pro',
    thinking: 'medium'
  });

  useEffect(() => {
    loadSession().then((s) => {
      setSession(s);
      setReady(true);
    });
  }, []);

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.bg, alignItems: 'center', justifyContent: 'center' }}>
        <StatusBar style="light" backgroundColor={COLORS.bg} />
        <ActivityIndicator size="small" color={COLORS.textSoft} />
      </View>
    );
  }

  if (!session.token || !session.user) {
    return (
      <>
        <StatusBar style="light" backgroundColor={COLORS.bg} />
        <AuthScreen
          initialServerUrl={session.serverUrl}
          onLoggedIn={async ({ serverUrl, token, user }) => {
            await saveAuth(token, user);
            setSession((prev) => ({ ...prev, serverUrl, token, user }));
          }}
        />
      </>
    );
  }

  return (
    <>
      <StatusBar style="light" backgroundColor={COLORS.bg} />
      <ChatScreen
        serverUrl={session.serverUrl}
        token={session.token}
        user={session.user}
        initialModel={session.model}
        initialThinking={session.thinking}
        onServerChange={(serverUrl) => setSession((prev) => ({ ...prev, serverUrl }))}
        onUserChange={async (user) => {
          await saveAuth(session.token, user);
          setSession((prev) => ({ ...prev, user }));
        }}
        onLogout={async () => {
          await logoutApi(session.serverUrl, session.token);
          await clearAuth();
          setSession((prev) => ({ ...prev, token: '', user: null }));
        }}
      />
    </>
  );
}
