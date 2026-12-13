import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Share,
  Linking,
  Platform
} from 'react-native';
import { COLORS } from '../theme';

const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

function openSafeUrl(url) {
  if (/^https?:\/\//i.test(url)) {
    Linking.openURL(url).catch(() => {});
  }
}

function renderInline(text, keyPrefix, baseStyle) {
  if (!text) return null;
  const out = [];
  const re = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\[[^\]\n]+\]\(https?:\/\/[^)\s]+\)|\*[^*\n]+\*)/g;
  let last = 0;
  let m;
  let idx = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) {
      out.push(text.slice(last, m.index));
    }
    const tok = m[0];
    const k = keyPrefix + '_' + idx++;
    if (tok.startsWith('`') && tok.endsWith('`')) {
      out.push(
        <Text key={k} style={styles.inlineCode}>
          {' ' + tok.slice(1, -1) + ' '}
        </Text>
      );
    } else if ((tok.startsWith('**') && tok.endsWith('**')) || (tok.startsWith('__') && tok.endsWith('__'))) {
      out.push(
        <Text key={k} style={[baseStyle, styles.bold]}>
          {tok.slice(2, -2)}
        </Text>
      );
    } else if (tok.startsWith('~~') && tok.endsWith('~~')) {
      out.push(
        <Text key={k} style={[baseStyle, styles.strike]}>
          {tok.slice(2, -2)}
        </Text>
      );
    } else if (tok.startsWith('[')) {
      const lm = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (lm) {
        const href = lm[2];
        out.push(
          <Text key={k} style={[baseStyle, styles.link]} onPress={() => openSafeUrl(href)}>
            {lm[1]}
          </Text>
        );
      } else {
        out.push(tok);
      }
    } else if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      out.push(
        <Text key={k} style={[baseStyle, styles.italic]}>
          {tok.slice(1, -1)}
        </Text>
      );
    } else {
      out.push(tok);
    }
    last = re.lastIndex;
  }
  if (last < text.length) {
    out.push(text.slice(last));
  }
  return out;
}

function splitTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function isTableSep(line) {
  return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(line.trim());
}

function parseBlocks(src) {
  const lines = String(src || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block (handles unclosed block while streaming)
    const fence = trimmed.match(/^```([a-zA-Z0-9_+.-]*)/);
    if (fence) {
      const lang = fence[1] || 'code';
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Heading
    const hm = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (hm) {
      blocks.push({ type: 'heading', level: hm[1].length, text: hm[2] });
      i++;
      continue;
    }

    // Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'quote', text: qLines.join('\n') });
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        const om = lines[i].trim().match(/^(\d+)[.)]\s+(.*)$/);
        if (om) items.push({ num: om[1], text: om[2] });
        i++;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph
    const pLines = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        cur.startsWith('```') ||
        /^#{1,4}\s+/.test(cur) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(cur) ||
        cur.startsWith('>') ||
        /^[-*•]\s+/.test(cur) ||
        /^\d+[.)]\s+/.test(cur) ||
        (cur.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1]))
      ) {
        break;
      }
      pLines.push(lines[i]);
      i++;
    }
    blocks.push({ type: 'p', text: pLines.join('\n') });
  }

  return blocks;
}

export default function MarkdownView({ text }) {
  const blocks = parseBlocks(text);
  return (
    <View style={styles.wrap}>
      {blocks.map((b, idx) => {
        if (b.type === 'code') {
          return (
            <View key={idx} style={styles.codeCard}>
              <View style={styles.codeHead}>
                <Text style={styles.codeLang}>{b.lang}</Text>
                <TouchableOpacity
                  hitSlop={{ top: 8, bottom: 8, left: 10, right: 10 }}
                  onPress={() => Share.share({ message: b.code }).catch(() => {})}
                >
                  <Text style={styles.codeAction}>Sao chép / Gửi</Text>
                </TouchableOpacity>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <Text style={styles.codeTxt} selectable>
                  {b.code}
                </Text>
              </ScrollView>
            </View>
          );
        }
        if (b.type === 'hr') {
          return <View key={idx} style={styles.hr} />;
        }
        if (b.type === 'heading') {
          const hs = b.level === 1 ? styles.h1 : b.level === 2 ? styles.h2 : styles.h3;
          return (
            <Text key={idx} style={hs} selectable>
              {renderInline(b.text, 'h' + idx, hs)}
            </Text>
          );
        }
        if (b.type === 'quote') {
          return (
            <View key={idx} style={styles.quote}>
              <Text style={styles.quoteTxt} selectable>
                {renderInline(b.text, 'q' + idx, styles.quoteTxt)}
              </Text>
            </View>
          );
        }
        if (b.type === 'ul') {
          return (
            <View key={idx} style={styles.list}>
              {b.items.map((it, j) => (
                <View key={j} style={styles.listRow}>
                  <Text style={styles.bullet}>•</Text>
                  <Text style={styles.listTxt} selectable>
                    {renderInline(it, 'u' + idx + '_' + j, styles.listTxt)}
                  </Text>
                </View>
              ))}
            </View>
          );
        }
        if (b.type === 'ol') {
          return (
            <View key={idx} style={styles.list}>
              {b.items.map((it, j) => (
                <View key={j} style={styles.listRow}>
                  <Text style={styles.num}>{it.num}.</Text>
                  <Text style={styles.listTxt} selectable>
                    {renderInline(it.text, 'o' + idx + '_' + j, styles.listTxt)}
                  </Text>
                </View>
              ))}
            </View>
          );
        }
        if (b.type === 'table') {
          return (
            <ScrollView
              key={idx}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.tableScroll}
            >
              <View style={styles.table}>
                <View style={styles.trHead}>
                  {b.headers.map((h, ci) => (
                    <Text key={ci} style={[styles.td, styles.th]} selectable>
                      {renderInline(h, 'th' + idx + '_' + ci, styles.th)}
                    </Text>
                  ))}
                </View>
                {b.rows.map((row, ri) => (
                  <View key={ri} style={[styles.tr, ri === b.rows.length - 1 && { borderBottomWidth: 0 }]}>
                    {b.headers.map((_, ci) => (
                      <Text key={ci} style={styles.td} selectable>
                        {renderInline(row[ci] || '', 'td' + idx + '_' + ri + '_' + ci, styles.td)}
                      </Text>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
          );
        }
        return (
          <Text key={idx} style={styles.p} selectable>
            {renderInline(b.text, 'p' + idx, styles.p)}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  p: { color: COLORS.text, fontSize: 15.5, lineHeight: 24 },
  bold: { fontWeight: '700', color: '#FFFFFF' },
  italic: { fontStyle: 'italic' },
  strike: { textDecorationLine: 'line-through', color: COLORS.muted },
  link: { color: COLORS.accent, textDecorationLine: 'underline' },
  inlineCode: {
    fontFamily: MONO,
    fontSize: 13.5,
    color: '#E5E7EB',
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderRadius: 5
  },
  h1: { color: '#FFFFFF', fontSize: 20, fontWeight: '700', lineHeight: 28, marginTop: 4 },
  h2: { color: '#FFFFFF', fontSize: 17.5, fontWeight: '700', lineHeight: 25, marginTop: 4 },
  h3: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', lineHeight: 23, marginTop: 2 },
  hr: { height: 1, backgroundColor: COLORS.border, marginVertical: 4 },
  quote: {
    borderLeftWidth: 3,
    borderLeftColor: COLORS.borderStrong,
    paddingLeft: 12,
    paddingVertical: 2
  },
  quoteTxt: { color: COLORS.textSoft, fontSize: 15, lineHeight: 22 },
  list: { gap: 6 },
  listRow: { flexDirection: 'row', alignItems: 'flex-start', paddingLeft: 2 },
  bullet: { color: COLORS.muted, fontSize: 16, lineHeight: 24, width: 18 },
  num: { color: COLORS.muted, fontSize: 14.5, lineHeight: 24, minWidth: 22, fontWeight: '600' },
  listTxt: { flex: 1, color: COLORS.text, fontSize: 15.5, lineHeight: 24 },
  codeCard: {
    backgroundColor: COLORS.codeBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginVertical: 2
  },
  codeHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.codeHeader,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border
  },
  codeLang: { color: COLORS.muted, fontSize: 12, fontWeight: '600' },
  codeAction: { color: COLORS.textSoft, fontSize: 12, fontWeight: '600' },
  codeTxt: {
    fontFamily: MONO,
    fontSize: 13,
    lineHeight: 20,
    color: '#E6EDF3',
    padding: 13
  },
  tableScroll: { marginVertical: 2 },
  table: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: COLORS.codeBg
  },
  trHead: {
    flexDirection: 'row',
    backgroundColor: COLORS.codeHeader,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border
  },
  tr: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border
  },
  td: {
    width: 136,
    paddingHorizontal: 11,
    paddingVertical: 8,
    color: COLORS.text,
    fontSize: 13.5,
    lineHeight: 19
  },
  th: { fontWeight: '700', color: '#FFFFFF' }
});
