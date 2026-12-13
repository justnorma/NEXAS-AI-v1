import * as FileSystem from 'expo-file-system';
import { normalizeUrl } from './storage';

async function jsonReq(baseUrl, path, { method = 'GET', token = '', headers = {}, body, timeoutMs = 15000 } = {}) {
  const root = normalizeUrl(baseUrl);
  if (!root) throw new Error('Chưa nhập địa chỉ server.');
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const hdrs = { ...headers };
    if (token) hdrs['x-session-token'] = token;
    if (body !== undefined && !hdrs['Content-Type']) {
      hdrs['Content-Type'] = 'application/json';
    }
    const res = await fetch(root + path, {
      method,
      headers: hdrs,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ac.signal
    });
    const text = await res.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { error: text.slice(0, 200) }; }
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    if (e && e.name === 'AbortError') {
      throw new Error('Quá thời gian kết nối server. Kiểm tra lại link và mạng.');
    }
    throw new Error('Không kết nối được tới server: ' + (e && e.message ? e.message : String(e)));
  } finally {
    clearTimeout(timer);
  }
}

export async function checkServer(baseUrl, channel = 'stable') {
  const r = await jsonReq(baseUrl, '/api/version?channel=' + encodeURIComponent(channel) + '&t=' + Date.now(), {
    timeoutMs: 7000
  });
  if (!r.ok) throw new Error(r.data.error || ('HTTP ' + r.status));
  return r.data;
}

export function sendOtp(baseUrl, { email, user }) {
  return jsonReq(baseUrl, '/api/otp/send', {
    method: 'POST',
    body: { email, user }
  });
}

export function verifyOtp(baseUrl, { email, code }) {
  return jsonReq(baseUrl, '/api/otp/verify', {
    method: 'POST',
    body: { email, code }
  });
}

export function authRequest(baseUrl, mode, { username, password, otpToken }) {
  const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
  const headers = { 'x-nexas-user': encodeURIComponent(username || '') };
  if (otpToken) headers['x-nexas-otp-token'] = otpToken;
  return jsonReq(baseUrl, endpoint, {
    method: 'POST',
    headers,
    body: { username, password }
  });
}

export function resetPassword(baseUrl, { username, email, newPassword }) {
  return jsonReq(baseUrl, '/api/auth/reset-password', {
    method: 'POST',
    body: { username, email, newPassword }
  });
}

export function getBootstrap(baseUrl, token) {
  return jsonReq(baseUrl, '/api/bootstrap', { token });
}

export function updateProfile(baseUrl, token, payload) {
  return jsonReq(baseUrl, '/api/auth/profile', {
    method: 'POST',
    token,
    body: payload
  });
}

export function logoutApi(baseUrl, token) {
  return jsonReq(baseUrl, '/api/auth/logout', {
    method: 'POST',
    token
  }).catch(() => {});
}

export async function uploadAttachment(baseUrl, token, file) {
  const root = normalizeUrl(baseUrl);
  const res = await FileSystem.uploadAsync(root + '/api/upload', file.uri, {
    httpMethod: 'POST',
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers: {
      'x-session-token': token,
      'x-file-name': encodeURIComponent(file.name || 'file'),
      'x-file-kind': file.kind || 'doc',
      'Content-Type': 'application/octet-stream'
    }
  });
  let data = {};
  try { data = JSON.parse(res.body || '{}'); } catch (e) {}
  if (res.status < 200 || res.status >= 300 || !data.ok) {
    throw new Error(data.error || ('Tải tệp thất bại (HTTP ' + res.status + ')'));
  }
  return data.attachment;
}

// Dung XMLHttpRequest de stream SSE on dinh tren Android Hermes (khong can polyfill)
export function streamChat(baseUrl, token, { model, messages, thinkingLevel }, callbacks) {
  const root = normalizeUrl(baseUrl);
  const xhr = new XMLHttpRequest();
  let seenLen = 0;
  let lineBuf = '';
  let finished = false;
  let providerName = '';

  const finishOnce = (err) => {
    if (finished) return;
    finished = true;
    if (err) callbacks.onError && callbacks.onError(err);
    else callbacks.onDone && callbacks.onDone(providerName);
  };

  const consumeChunk = (text) => {
    lineBuf += text;
    const lines = lineBuf.split('\n');
    lineBuf = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload) continue;
      if (payload === '[DONE]') {
        finishOnce(null);
        return;
      }
      try {
        const ev = JSON.parse(payload);
        if (ev.error) {
          finishOnce(new Error(ev.error.message || String(ev.error)));
          return;
        }
        const delta = (ev.choices && ev.choices[0] && (ev.choices[0].delta || ev.choices[0].message)) || {};
        if (delta.content) callbacks.onDelta && callbacks.onDelta(delta.content);
        const rsn = delta.reasoning_content || delta.reasoning;
        if (rsn) callbacks.onReasoning && callbacks.onReasoning(rsn);
      } catch (e) {}
    }
  };

  xhr.open('POST', root + '/api/chat', true);
  xhr.setRequestHeader('Content-Type', 'application/json');
  xhr.setRequestHeader('x-session-token', token);
  xhr.timeout = 90000;

  xhr.onreadystatechange = () => {
    if (xhr.readyState >= 2 && !providerName) {
      try { providerName = xhr.getResponseHeader('X-Nexas-Provider') || ''; } catch (e) {}
    }
    if (xhr.readyState === 4 && !finished) {
      const tail = (xhr.responseText || '').slice(seenLen);
      seenLen = (xhr.responseText || '').length;
      if (xhr.status >= 200 && xhr.status < 300) {
        if (tail) consumeChunk(tail + '\n');
        finishOnce(null);
      } else {
        let msg = 'Lỗi máy chủ (HTTP ' + xhr.status + ')';
        try {
          const j = JSON.parse(xhr.responseText || '{}');
          msg = (j.error && (j.error.message || j.error)) || msg;
        } catch (e) {}
        finishOnce(new Error(msg));
      }
    }
  };

  xhr.onprogress = () => {
    if (xhr.status < 200 || xhr.status >= 300) return;
    const all = xhr.responseText || '';
    const diff = all.slice(seenLen);
    seenLen = all.length;
    if (diff) consumeChunk(diff);
  };

  xhr.onerror = () => finishOnce(new Error('Mất kết nối tới máy chủ AI.'));
  xhr.ontimeout = () => finishOnce(new Error('Máy chủ AI phản hồi quá lâu.'));

  xhr.send(JSON.stringify({ model, messages, thinkingLevel }));

  return () => {
    finished = true;
    try { xhr.abort(); } catch (e) {}
  };
}
