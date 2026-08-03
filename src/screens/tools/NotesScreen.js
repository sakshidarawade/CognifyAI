import React, { useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Share,
  StatusBar,
  useWindowDimensions,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Clipboard from '@react-native-clipboard/clipboard';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';

import BackArrow from '../../assests/icons/back_arrow.svg';

import {
  generateNotes,
  generateStudyPDF,
} from '../../services/studyService';

import {
  COLORS,
  SPACING,
  RADIUS,
  TYPE,
  normalizeText,
} from '../../theme/studyTheme';

// Fixed accent for this screen — indigo, matching the rest of the app's
// primary accent (e.g. SummaryScreen's logo badge), not TOOL_META.notes.
const ACCENT = '#6366F1';

// Content is capped at this width and centered on very wide screens
// (tablets, foldables unfolded) so lines of text don't stretch
// edge-to-edge and become hard to read.
const MAX_CONTENT_WIDTH = 640;

// ---------------------------------------------------------------------------
// The backend returns notes as markdown-flavored text (headers with #,
// bullets with -, *, or +, **bold** spans). There's no markdown renderer in
// this project, so this parses just enough structure to render clean
// sections — and keeps **bold** markers intact per-block so they can be
// rendered as actual bold spans instead of being stripped to plain text.
// ---------------------------------------------------------------------------
const parseNotes = (raw) => {
  if (!raw) return [];

  const lines = raw.split('\n');
  const blocks = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Check indentation on the *untrimmed* line before we throw the
    // leading whitespace away — this is what lets a nested bullet
    // (e.g. "  - sub point") render indented instead of flattening
    // to the same level as top-level bullets.
    const isIndented = /^\s{2,}/.test(rawLine);

    if (line.startsWith('#')) {
      blocks.push({ type: 'heading', text: line.replace(/^#+\s*/, '') });
    } else if (/^[-*+]\s+/.test(line)) {
      // Accepts -, *, and + as bullet markers (the backend isn't
      // consistent about which one it emits between generations) so
      // every bullet renders as the accent dot instead of some of
      // them leaking through as a literal "+" character.
      blocks.push({
        type: 'bullet',
        text: line.replace(/^[-*+]\s+/, ''),
        indent: isIndented ? 1 : 0,
      });
    } else {
      blocks.push({ type: 'paragraph', text: line });
    }
  }

  return blocks;
};

// Splits a line on **bold** markers and renders each segment as its own
// <Text>, bold ones styled distinctly — so important words actually
// render bold instead of showing raw asterisks or losing the emphasis
// entirely.
function renderInlineBold(text, baseStyle, boldStyle) {
  if (!text) return null;
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);

  return parts.map((part, i) => {
    const boldMatch = /^\*\*([^*]+)\*\*$/.exec(part);
    if (boldMatch) {
      return (
        <Text key={i} style={[baseStyle, boldStyle]}>
          {boldMatch[1]}
        </Text>
      );
    }
    return (
      <Text key={i} style={baseStyle}>
        {part}
      </Text>
    );
  });
}

// Plain-text version (all bold markers stripped) — used for Copy/Share/PDF
// export, where inline styling doesn't apply.
function stripBold(text) {
  if (!text) return '';
  return text.replace(/\*\*/g, '');
}

export default function NotesScreen({ navigation, route }) {
  const { result, sourceText, title: titleParam } = route.params || {};
  const { width } = useWindowDimensions();

  // Recomputed live from the current window width — updates immediately
  // on rotation, split-screen resize, or fold-state change, unlike a
  // value baked in once from Dimensions.get() at module load.
  const { rf, isTablet } = useMemo(() => {
    const fontScale = Math.min(Math.max(width / 375, 0.9), 1.3);
    return {
      rf: (size) => Math.round(size * fontScale),
      isTablet: width >= 700,
    };
  }, [width]);

  const styles = useMemo(() => createStyles({ rf, isTablet }), [rf, isTablet]);

  const [notesText, setNotesText] = useState(normalizeText(result, 'notes'));
  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const blocks = useMemo(() => parseNotes(notesText), [notesText]);
  const title = titleParam || 'Study Notes';

  const plainNotesText = useMemo(() => stripBold(notesText), [notesText]);

  const bulletLines = useMemo(
    () => blocks.filter((b) => b.type === 'bullet').map((b) => stripBold(b.text)),
    [blocks],
  );

  const fetchNotes = useCallback(async () => {
    if (!sourceText) return false;
    try {
      const fresh = await generateNotes(sourceText);
      setNotesText(normalizeText(fresh, 'notes'));
      return true;
    } catch (e) {
      console.log('Regenerate notes error:', e);
      return false;
    }
  }, [sourceText]);

  // Pull-to-refresh regenerates the notes from the original material —
  // mirrors SummaryScreen's pull-to-refresh pattern (there it re-asks for
  // a title; here there's no separate title call, so it re-asks for the
  // notes themselves).
  const onRefresh = useCallback(async () => {
    if (!sourceText) return;
    setRefreshing(true);
    const ok = await fetchNotes();
    setRefreshing(false);
    if (!ok) {
      Alert.alert('Something went wrong', 'The notes couldn\u2019t be regenerated. Try again.');
    }
  }, [fetchNotes, sourceText]);

  const copyNotes = () => {
    if (!plainNotesText) return;
    Clipboard.setString(plainNotesText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const shareNotes = async () => {
    if (!plainNotesText) return;
    try {
      await Share.share({ message: plainNotesText, title: 'Notes' });
    } catch (e) {
      console.log('Share error:', e);
    }
  };

  const exportPDF = useCallback(async () => {
    if (!plainNotesText || isExporting) {
      return;
    }

    try {
      setIsExporting(true);

      const path = await generateStudyPDF({
        title,
        summary: plainNotesText,
        key_points: bulletLines,
      });

      Alert.alert(
        'Success',
        `PDF downloaded successfully.\n\nSaved to:\n${path}`,
      );
    } catch (e) {
      console.log('Export Error:', e);

      Alert.alert(
        'Export Failed',
        e.message || 'Unable to generate PDF.',
      );
    } finally {
      setIsExporting(false);
    }
  }, [
    plainNotesText,
    bulletLines,
    title,
    isExporting,
  ]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />

      {/* Header — same pattern as SummaryScreen: back button, round icon
          badge, eyebrow row, title (wraps to a second line for long
          titles instead of truncating), caption. */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.backBtn}>
          <BackArrow width={20} height={20} fill={COLORS.textPrimary} />
        </Pressable>

        <View style={[styles.logo, { backgroundColor: ACCENT }]}>
          <MaterialIcons name="notes" size={18} color="#FFFFFF" />
        </View>

        <View style={styles.headerTextWrap}>
          <Text style={[styles.eyebrowText, { color: ACCENT }]}>NOTES</Text>
          <Text style={styles.headerTitle}>
            {title}
          </Text>
          <Text style={styles.headerSubtitle}>Generated by CognifyAI 🧠</Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={ACCENT}
            colors={[ACCENT]}
          />
        }
      >
        {blocks.length > 0 ? (
          <View style={styles.card}>
            <View style={styles.tabContent}>
              {blocks.map((block, index) => {
                if (block.type === 'heading') {
                  return (
                    <Text
                      key={index}
                      style={[styles.heading, { color: ACCENT }]}
                    >
                      {renderInlineBold(block.text, styles.heading, styles.boldSpan)}
                    </Text>
                  );
                }
                if (block.type === 'bullet') {
                  return (
                    <View
                      key={index}
                      style={[
                        styles.bulletRow,
                        block.indent ? { marginLeft: SPACING.lg } : null,
                      ]}
                    >
                      <View style={[styles.bulletDot, { backgroundColor: ACCENT }]} />
                      <Text style={styles.bulletText}>
                        {renderInlineBold(block.text, styles.bulletText, styles.boldSpan)}
                      </Text>
                    </View>
                  );
                }
                return (
                  <Text key={index} style={styles.paragraph}>
                    {renderInlineBold(block.text, styles.paragraph, styles.boldSpan)}
                  </Text>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={[styles.card, styles.emptyCard]}>
            <Text style={styles.emptyIcon}>🗒️</Text>
            <Text style={styles.emptyTitle}>No notes yet</Text>
            <Text style={styles.emptyBody}>
              This session doesn’t have notes to show. Go back and generate some from your material.
            </Text>
          </View>
        )}

        {/* Actions — Copy/Share as a paired row of secondary ghost pills,
            Export as its own full-width, accent-filled primary button —
            same layout as SummaryScreen. */}
        {notesText && (
          <View style={styles.actionsWrap}>
            <View style={styles.secondaryRow}>
              <Pressable onPress={copyNotes} style={{ flex: 1 }}>
                {({ pressed }) => (
                  <View style={[styles.actionBtn, pressed && styles.actionBtnActive]}>
                    <MaterialIcons
                      name={copied ? 'check' : 'content-copy'}
                      size={rf(16)}
                      color={pressed ? '#FFFFFF' : COLORS.textPrimary}
                    />
                    <Text style={[styles.actionBtnText, pressed && styles.actionBtnTextActive]}>
                      {copied ? 'Copied' : 'Copy'}
                    </Text>
                  </View>
                )}
              </Pressable>

              <Pressable onPress={shareNotes} style={{ flex: 1 }}>
                {({ pressed }) => (
                  <View style={[styles.actionBtn, pressed && styles.actionBtnActive]}>
                    <MaterialIcons
                      name="ios-share"
                      size={rf(16)}
                      color={pressed ? '#FFFFFF' : COLORS.textPrimary}
                    />
                    <Text style={[styles.actionBtnText, pressed && styles.actionBtnTextActive]}>
                      Share
                    </Text>
                  </View>
                )}
              </Pressable>
            </View>

            <Pressable onPress={exportPDF} disabled={isExporting}>
              {({ pressed }) => (
                <View
                  style={[
                    styles.exportBtn,
                    { backgroundColor: ACCENT },
                    pressed && { opacity: 0.85 },
                    isExporting && { opacity: 0.7 },
                  ]}
                >
                  {isExporting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <MaterialIcons name="download" size={rf(18)} color="#FFFFFF" />
                      <Text style={styles.exportBtnText}>Export as PDF</Text>
                    </>
                  )}
                </View>
              )}
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles({ rf, isTablet }) {
  return StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.lg,
    gap: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    width: '100%',
    maxWidth: isTablet ? MAX_CONTENT_WIDTH : undefined,
    alignSelf: 'center',
  },

  backBtn: {
    marginRight: SPACING.xs,
    padding: 4,
  },

  logo: {
    width: 36,
    height: 36,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },

  headerTextWrap: {
    flex: 1,
    minWidth: 0,
  },

  eyebrowText: {
    fontSize: rf(11),
    fontWeight: '800',
    letterSpacing: 1,
  },

  headerTitle: {
    marginTop: 2,
    fontSize: rf(18),
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: rf(24),
  },

  headerSubtitle: {
    marginTop: 2,
    fontSize: rf(12),
    color: '#6B7280',
  },

  scrollContent: {
    paddingBottom: 40,
    paddingHorizontal: SPACING.xl,
    width: '100%',
    maxWidth: isTablet ? MAX_CONTENT_WIDTH : undefined,
    alignSelf: 'center',
  },

  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginTop: SPACING.lg,
  },

  tabContent: {
    padding: SPACING.xl,
  },

  heading: {
    fontSize: rf(15),
    fontWeight: '800',
    marginTop: SPACING.lg,
    marginBottom: SPACING.sm,
  },

  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },

  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 8,
  },

  bulletText: {
    ...TYPE.body,
    fontSize: rf(15),
    flex: 1,
    lineHeight: rf(21),
    color: COLORS.textPrimary,
  },

  paragraph: {
    ...TYPE.body,
    fontSize: rf(15),
    lineHeight: rf(23),
    marginBottom: SPACING.md,
  },

  boldSpan: {
    fontWeight: '800',
    color: '#FFFFFF',
  },

  emptyCard: {
    alignItems: 'center',
    paddingVertical: SPACING.xxxl,
  },

  emptyIcon: {
    fontSize: 32,
    marginBottom: SPACING.sm,
  },

  emptyTitle: {
    ...TYPE.h2,
    marginBottom: SPACING.xs,
    fontSize: rf(16),
  },

  emptyBody: {
    ...TYPE.body,
    color: COLORS.textMuted,
    textAlign: 'center',
    fontSize: rf(14),
  },

  actionsWrap: {
    marginTop: SPACING.xl,
    gap: SPACING.sm,
  },

  secondaryRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },

  actionBtn: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    paddingVertical: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },

  actionBtnActive: {
    backgroundColor: COLORS.textPrimary,
    borderColor: COLORS.textPrimary,
  },

  actionBtnText: {
    color: COLORS.textPrimary,
    fontWeight: '700',
    fontSize: rf(13),
  },

  actionBtnTextActive: {
    color: '#FFFFFF',
  },

  exportBtn: {
    flexDirection: 'row',
    gap: 8,
    borderRadius: RADIUS.pill,
    paddingVertical: SPACING.lg + 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },

  exportBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: rf(14),
  },
  });
}