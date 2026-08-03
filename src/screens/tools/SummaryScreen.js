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
  Platform,
} from 'react-native';
// react-native's own SafeAreaView is a no-op on Android, which is why
// your header was drawing under the status bar / camera cutout on the S22.
// react-native-safe-area-context reads the real native window/display-cutout
// insets on both platforms. It's almost certainly already in your deps
// (React Navigation requires it) — if not: npm i react-native-safe-area-context
import { SafeAreaView } from 'react-native-safe-area-context';
import Clipboard from '@react-native-clipboard/clipboard';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';

// Real PDF export for bare RN CLI (not Expo — these are native modules):
//   npm install react-native-html-to-pdf react-native-blob-util
//   cd ios && pod install          (iOS)
//   npx react-native run-android   (Android — rebuild so the native code links)
// Android manifest (needed only for the legacy pre-Android-10 file-copy
// path below): add inside <manifest>, above <application>:
//   <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28"/>
//
// Swapped react-native-fs for react-native-blob-util: on Android 10+
// (scoped storage — this includes the Pixel 9 Pro/API 35 emulator) a plain
// RNFS.copyFile() into the Downloads path fails silently, which is why the
// old "Saved to Downloads" alert was never actually true on-device. Only
// writing through the MediaStore Downloads collection (what
// react-native-blob-util's MediaCollection API does) actually produces a
// visible file in Downloads on modern Android without extra permissions.

import BackArrow from '../../assests/icons/back_arrow.svg';

// Optional: add a `generateTitle(text)` export to studyService that calls your
// FastAPI backend (same pattern as your old generateSummary) and returns a
// short topic string, e.g. "Photosynthesis" or "The French Revolution".
// If it doesn't exist yet / the call fails, the screen falls back to a
// title derived from the summary text itself — nothing breaks either way.
import {
  generateTitle,
  generateStudyPDF,
} from '../../services/studyService';

import {
  COLORS,
  SPACING,
  RADIUS,
  TYPE,
  TOOL_META,
  normalizeText,
} from '../../theme/studyTheme';

const meta = TOOL_META.summary;

// ---------------------------------------------------------------------------
// Responsive scaling
// ---------------------------------------------------------------------------
// Reference device: a "standard" small phone (iPhone SE / small Android),
// 375x812. Everything scales relative to that, but width and height are
// scaled independently and clamped separately:
//  - rf/rs (width-based) drive font sizes and horizontal spacing.
//  - rv (height-based) drives vertical spacing/paddings.
// Splitting them matters on devices like the S22 (tall 20:9 screen) where
// scaling vertical gaps off width alone over-compresses the layout, and on
// tablets/emulator windows where width-based scaling alone would blow up
// vertical rhythm.
const BASE_WIDTH = 375;
const BASE_HEIGHT = 812;
const TABLET_BREAKPOINT = 768;
const SMALL_DEVICE_BREAKPOINT = 360;
const MAX_CONTENT_WIDTH = 600;

function useResponsiveScale() {
  const { width, height, fontScale } = useWindowDimensions();

  return useMemo(() => {
    const rawWScale = width / BASE_WIDTH;
    const rawHScale = height / BASE_HEIGHT;

    // Clamp so nothing gets absurdly tiny (foldable cover screens) or
    // absurdly huge (tablets, maximized emulator windows).
    const wScale = Math.min(Math.max(rawWScale, 0.85), 1.3);
    const hScale = Math.min(Math.max(rawHScale, 0.85), 1.25);

    const isTablet = width >= TABLET_BREAKPOINT;
    const isSmallDevice = width < SMALL_DEVICE_BREAKPOINT;
    const isLandscape = width > height;

    // Respect the user's OS-level font scaling setting, but don't let
    // accessibility text sizes (fontScale can be 1.5-2x) blow the header
    // layout apart — cap our contribution, RN still applies the rest to
    // <Text> automatically via allowFontScaling.
    const a11yFactor = Math.min(fontScale || 1, 1.2);

    const rf = (size) => Math.round(size * wScale * a11yFactor);
    const rs = (size) => Math.round(size * wScale);
    const rv = (size) => Math.round(size * hScale);

    const maxContentWidth = isTablet ? MAX_CONTENT_WIDTH : width;

    return {
      width,
      height,
      isTablet,
      isSmallDevice,
      isLandscape,
      rf,
      rs,
      rv,
      maxContentWidth,
    };
  }, [width, height, fontScale]);
}

// ---------------------------------------------------------------------------
// Strips markdown emphasis (**bold** and stray *) so nothing shows raw
// asterisks — used everywhere text reaches the screen or the PDF.
// ---------------------------------------------------------------------------
function stripMarkdown(text) {
  if (!text) return '';
  return String(text)
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .trim();
}

function formatSummary(text, styles) {
  if (!text) return null;
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => stripMarkdown(p.replace(/\n/g, ' ')))
    .filter(Boolean);

  return paragraphs.map((para, idx) => (
    <View key={`p-${idx}`} style={styles.paragraphWrap}>
      <Text style={styles.paragraphText}>{para}</Text>
    </View>
  ));
}

function deriveKeyPoints(text) {
  if (!text) return [];
  const points = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[-*]\s+/.test(l) || /^\d+\.\s+/.test(l))
    .map((l) => stripMarkdown(l.replace(/^[-*]\s+/, '').replace(/^\d+\.\s+/, '')));

  if (points.length) return points;

  return stripMarkdown(text)
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .slice(0, 6);
}

// Strips markdown, wrapping quotes, and generic lead-in phrasing (e.g.
// "Introduction to X" -> "X") so what's left is the actual topic, not a
// generic word like "Introduction" or "Overview".
function sanitizeTitle(raw) {
  if (!raw) return '';
  let t = stripMarkdown(raw).replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim();
  t = t.replace(/^(an?\s+)?(introduction|overview|summary|guide|intro)\s+(to|of|on)\s+/i, '');
  t = t.replace(/^(the\s+)?(basics|fundamentals|essentials)\s+of\s+/i, '');

  // Both the question the user pasted and, sometimes, the AI's own title
  // come back as "Keyword: long explanation ..." (e.g. "Debugging: The
  // process of identifying, analyzing, and fixing errors..."). The header
  // only has room for the keyword itself, so once markdown/quotes are
  // stripped, cut everything from the first colon onward and keep just the
  // term in front of it — but only when that term is actually
  // keyword-sized (a handful of words), not a full sentence that happens
  // to contain a colon further in.
  const colonIdx = t.indexOf(':');
  if (colonIdx !== -1) {
    const keyword = t.slice(0, colonIdx).trim();
    if (keyword && keyword.split(/\s+/).length <= 5) {
      t = keyword;
    }
  }

  t = t.replace(/[.,;:!?]+$/, '').trim();
  return t;
}

// Cheap client-side stand-in for a topic title, used instantly while the
// real AI-generated title is loading (or if that call fails). Takes the
// first sentence, strips markdown/bullets/generic lead-ins, and trims to a
// few words.
function deriveFallbackTitle(text) {
  if (!text) return 'This Material';
  const firstSentence = stripMarkdown(text)
    .replace(/^[-*\d.\s]+/, '')
    .split(/(?<=[.!?])\s+/)[0] || text;
  const words = firstSentence.trim().split(/\s+/).slice(0, 8);
  const title = sanitizeTitle(words.join(' '));
  return title || 'This Material';
}

export default function SummaryScreen({ navigation, route }) {
  const { result, sourceText, keyPoints: keyPointsParam, title: titleParam } = route.params || {};

  const scale = useResponsiveScale();
  const styles = useMemo(() => createStyles(scale), [scale]);

  const [summaryText] = useState(normalizeText(result, 'summary'));
  const [title, setTitle] = useState(sanitizeTitle(titleParam) || deriveFallbackTitle(normalizeText(result, 'summary')));
  const [isTitleLoading, setIsTitleLoading] = useState(!titleParam);
  const [activeTab, setActiveTab] = useState('summary'); // 'summary' | 'keypoints'
  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const keyPoints = useMemo(
    () => (keyPointsParam && keyPointsParam.length ? keyPointsParam : deriveKeyPoints(summaryText)),
    [keyPointsParam, summaryText],
  );

  const formattedSummary = useMemo(() => formatSummary(summaryText, styles), [summaryText, styles]);

  const fetchTitle = useCallback(async () => {
    try {
      const generated = await generateTitle(sourceText || summaryText);
      const cleaned = sanitizeTitle(generated);
      if (cleaned) {
        setTitle(cleaned);
      }
      return true;
    } catch (e) {
      console.log('Title generation error:', e);
      return false;
    }
  }, [sourceText, summaryText]);

  React.useEffect(() => {
    if (titleParam) return; // caller already generated/knows the title
    let cancelled = false;
    (async () => {
      await fetchTitle();
      if (!cancelled) setIsTitleLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pull-to-refresh: re-asks the AI for a title (useful if it failed to
  // load the first time, or came back too generic). The summary text and
  // key points themselves stay put — that regenerate step was removed on
  // purpose earlier.
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchTitle();
    setIsTitleLoading(false);
    setRefreshing(false);
  }, [fetchTitle]);

  const copySummary = () => {
    if (!summaryText) return;
    Clipboard.setString(summaryText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const shareSummary = async () => {
    if (!summaryText) return;
    try {
      await Share.share({ message: summaryText, title: 'Summary' });
    } catch (e) {
      console.log('Share error:', e);
    }
  };

  const exportPDF = useCallback(async () => {
    if (!summaryText) return;

    try {
      setIsExporting(true);

      const displayTitle = isTitleLoading
        ? 'This Material'
        : title;

      const path = await generateStudyPDF({
        title: displayTitle,
        summary: summaryText,
        key_points: keyPoints,
      });

      Alert.alert(
        'Success',
        `PDF downloaded successfully.`,
      );
    } catch (e) {
      console.log('Export Error:', e);

      Alert.alert(
        'Export failed',
        e.message || 'Unable to generate PDF.',
      );
    } finally {
      setIsExporting(false);
    }
  }, [
    summaryText,
    keyPoints,
    title,
    isTitleLoading,
  ]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />

      {/* Header — back button, small round icon badge, an "SUMMARY" eyebrow
          row (icon + label), then the topic title, then the "Generated by
          CognifyAI" caption. The title used to be forced to one line with
          an ellipsis ("Importance of Education Disc..."), which cut off
          the actual topic. Per feedback, it now wraps onto a second line
          instead of truncating — nothing below it is position-fixed, so a
          taller header just pushes the summary card down slightly rather
          than overlapping anything.
          Wrapped in a maxWidth centering container below so the header
          doesn't stretch edge-to-edge on tablets/large emulator windows. */}
      <View style={styles.headerOuter}>
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.backBtn}>
            <BackArrow width={scale.rf(20)} height={scale.rf(20)} fill={COLORS.textPrimary} />
          </Pressable>

          <View style={styles.logo}>
            <MaterialIcons name="auto-awesome" size={scale.rf(18)} color="#FFFFFF" />
          </View>

          <View style={styles.headerTextWrap}>
            <View style={styles.eyebrowRow}>
              <Text style={[styles.eyebrowText, { color: meta.accent }]}>SUMMARY</Text>
              {isTitleLoading && (
                <ActivityIndicator size="small" color={meta.accent} style={styles.eyebrowSpinner} />
              )}
            </View>
            <Text style={styles.headerTitle}>
              {isTitleLoading ? 'Generating title…' : title}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              Generated by CognifyAI 🧠
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={meta.accent}
            colors={[meta.accent]}
          />
        }
      >
        <View style={styles.contentInner}>
          {summaryText ? (
            <View style={styles.card}>
              {/* Tabs: Summary / Key Points, single segmented-control pill
                  instead of two loose buttons with an underline, so the
                  active state reads clearly at a glance. */}
              <View style={styles.segmentWrap}>
                <View style={styles.segment}>
                  <Pressable
                    onPress={() => setActiveTab('summary')}
                    style={[styles.segmentBtn, activeTab === 'summary' && { backgroundColor: meta.accent }]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        activeTab === 'summary' && styles.segmentTextActive,
                      ]}
                    >
                      Summary
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setActiveTab('keypoints')}
                    style={[styles.segmentBtn, activeTab === 'keypoints' && { backgroundColor: meta.accent }]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        activeTab === 'keypoints' && styles.segmentTextActive,
                      ]}
                    >
                      Key Points
                    </Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.tabContent}>
                {activeTab === 'summary' ? (
                  formattedSummary
                ) : (
                  <View style={styles.keyPointsList}>
                    {keyPoints.map((point, i) => (
                      <View
                        key={`kp-${i}`}
                        style={[
                          styles.keyPointRow,
                          i === keyPoints.length - 1 && { marginBottom: 0, borderBottomWidth: 0, paddingBottom: 0 },
                        ]}
                      >
                        <View style={[styles.keyPointBullet, { backgroundColor: meta.accent }]} />
                        <Text style={styles.keyPointText}>{stripMarkdown(point)}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </View>
          ) : (
            <View style={[styles.card, styles.emptyCard]}>
              <Text style={styles.emptyIcon}>📭</Text>
              <Text style={styles.emptyTitle}>No summary yet</Text>
              <Text style={styles.emptyBody}>
                This session doesn't have a summary to show. Go back and generate one from your material.
              </Text>
            </View>
          )}

          {/* Actions — Copy/Share as a paired row of secondary ghost pills,
              Export as its own full-width, accent-filled primary button
              beneath them, so the main action (saving your work) reads as
              the clear next step rather than competing evenly with Copy/Share.
              On landscape/tablet widths the row has room to breathe instead
              of squishing three controls into a narrow column. */}
          {summaryText && (
            <View style={styles.actionsWrap}>
              <View style={styles.secondaryRow}>
                <Pressable onPress={copySummary} style={{ flex: 1 }}>
                  {({ pressed }) => (
                    <View style={[styles.actionBtn, pressed && styles.actionBtnActive]}>
                      <MaterialIcons
                        name={copied ? 'check' : 'content-copy'}
                        size={scale.rf(16)}
                        color={pressed ? '#FFFFFF' : COLORS.textPrimary}
                      />
                      <Text style={[styles.actionBtnText, pressed && styles.actionBtnTextActive]}>
                        {copied ? 'Copied' : 'Copy'}
                      </Text>
                    </View>
                  )}
                </Pressable>

                <Pressable onPress={shareSummary} style={{ flex: 1 }}>
                  {({ pressed }) => (
                    <View style={[styles.actionBtn, pressed && styles.actionBtnActive]}>
                      <MaterialIcons
                        name="ios-share"
                        size={scale.rf(16)}
                        color={pressed ? '#FFFFFF' : COLORS.textPrimary}
                      />
                      <Text style={[styles.actionBtnText, pressed && styles.actionBtnTextActive]}>Share</Text>
                    </View>
                  )}
                </Pressable>
              </View>

              <Pressable onPress={exportPDF} disabled={isExporting}>
                {({ pressed }) => (
                  <View
                    style={[
                      styles.exportBtn,
                      { backgroundColor: meta.accent },
                      pressed && { opacity: 0.85 },
                      isExporting && { opacity: 0.7 },
                    ]}
                  >
                    {isExporting ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <MaterialIcons name="download" size={scale.rf(18)} color="#FFFFFF" />
                        <Text style={styles.exportBtnText}>Export as PDF</Text>
                      </>
                    )}
                  </View>
                )}
              </Pressable>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// Styles are now a factory keyed off the live responsive scale object, so
// every size on screen — fonts, paddings, radii, icon sizes — re-derives
// whenever the window dimensions change (rotation, split-screen, foldable
// unfold, or just running in a resizable emulator window).
// ---------------------------------------------------------------------------
function createStyles(scale) {
  const { rf, rs, rv, isTablet, isSmallDevice, maxContentWidth } = scale;

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: COLORS.bg,
    },

    headerOuter: {
      width: '100%',
      alignItems: 'center',
      borderBottomWidth: 1,
      borderBottomColor: COLORS.border,
    },

    header: {
      width: '100%',
      maxWidth: maxContentWidth,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: rs(SPACING.xl),
      paddingTop: rv(SPACING.sm),
      paddingBottom: rv(SPACING.lg),
      gap: rs(SPACING.sm),
    },

    backBtn: {
      marginRight: rs(SPACING.xs),
      padding: 4,
    },

    headerTextWrap: {
      flex: 1,
      minWidth: 0, // keeps this column from stretching the row when the title wraps to 2 lines
    },

    logo: {
      width: rf(36),
      height: rf(36),
      borderRadius: rf(12),
      backgroundColor: '#6366F1',
      justifyContent: 'center',
      alignItems: 'center',
      flexShrink: 0,
    },

    eyebrowRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },

    eyebrowText: {
      fontSize: rf(11),
      fontWeight: '800',
      letterSpacing: 1,
    },

    eyebrowSpinner: {
      transform: [{ scale: 0.7 }],
    },

    headerTitle: {
      marginTop: 2,
      fontSize: isSmallDevice ? rf(16) : rf(18),
      fontWeight: '800',
      color: '#FFFFFF',
      lineHeight: isSmallDevice ? rf(20) : rf(22),
    },

    headerSubtitle: {
      marginTop: 2,
      fontSize: rf(12),
      color: '#6B7280',
    },

    scrollContent: {
      paddingBottom: rv(40),
      alignItems: 'center', // centers the maxWidth inner content on tablets
    },

    contentInner: {
      width: '100%',
      maxWidth: maxContentWidth,
      paddingHorizontal: rs(SPACING.xl),
    },

    card: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.border,
      overflow: 'hidden',
      marginTop: rv(SPACING.lg),
    },

    segmentWrap: {
      padding: rs(SPACING.sm),
      borderBottomWidth: 1,
      borderBottomColor: COLORS.border,
    },

    segment: {
      flexDirection: 'row',
      backgroundColor: COLORS.bg,
      borderRadius: RADIUS.pill,
      padding: 4,
      gap: 4,
    },

    segmentBtn: {
      flex: 1,
      borderRadius: RADIUS.pill,
      paddingVertical: rv(SPACING.sm),
      alignItems: 'center',
      justifyContent: 'center',
    },

    segmentText: {
      ...TYPE.caption,
      fontSize: rf(13),
      color: COLORS.textMuted,
      fontWeight: '700',
    },

    segmentTextActive: {
      color: '#FFFFFF',
    },

    tabContent: {
      padding: rs(SPACING.xl),
    },

    paragraphWrap: {
      marginBottom: rv(SPACING.md),
    },

    paragraphText: {
      ...TYPE.body,
      fontSize: rf(15),
      lineHeight: rf(23),
    },

    // Key points: plain vertical list, no pill/oval background — a small
    // accent dot + full-width text row so nothing gets clipped or truncated.
    keyPointsList: {
      width: '100%',
    },

    keyPointRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: rs(SPACING.sm),
      paddingBottom: rv(SPACING.md),
      marginBottom: rv(SPACING.md),
      borderBottomWidth: 1,
      borderBottomColor: COLORS.border,
    },

    keyPointBullet: {
      width: 6,
      height: 6,
      borderRadius: 3,
      marginTop: 8,
    },

    keyPointText: {
      ...TYPE.body,
      fontSize: rf(15),
      flex: 1,
      lineHeight: rf(21),
      color: COLORS.textPrimary,
    },

    emptyCard: {
      alignItems: 'center',
      paddingVertical: rv(SPACING.xxxl),
      borderLeftWidth: 1,
    },

    emptyIcon: {
      fontSize: rf(32),
      marginBottom: rv(SPACING.sm),
    },

    emptyTitle: {
      ...TYPE.h2,
      marginBottom: rv(SPACING.xs),
    },

    emptyBody: {
      ...TYPE.body,
      color: COLORS.textMuted,
      textAlign: 'center',
    },

    actionsWrap: {
      marginTop: rv(SPACING.xl),
      gap: rv(SPACING.sm),
      // On tablets/landscape, actions can sit as a row instead of stacking
      // to make better use of the extra width.
      flexDirection: isTablet ? 'row' : 'column',
      alignItems: isTablet ? 'center' : 'stretch',
    },

    secondaryRow: {
      flexDirection: 'row',
      gap: rs(SPACING.sm),
      flex: isTablet ? 1 : undefined,
    },

    // Copy/Share — outlined ghost pills, secondary to Export.
    actionBtn: {
      flexDirection: 'row',
      gap: 6,
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.pill,
      paddingVertical: rv(SPACING.lg),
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

    // Export — full-width, accent-filled, the clear primary action.
    exportBtn: {
      flexDirection: 'row',
      gap: 8,
      borderRadius: RADIUS.pill,
      paddingVertical: rv(SPACING.lg) + 2,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.2,
      shadowRadius: 6,
      elevation: 3,
      minWidth: isTablet ? 220 : undefined,
      paddingHorizontal: isTablet ? rs(SPACING.xl) : undefined,
    },

    exportBtnText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: rf(14),
    },
  });
}