import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  Alert,
  StatusBar,
  useWindowDimensions,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';

import BackArrow from '../../assests/icons/back_arrow.svg';

import { generateFillBlanks, generateTitle } from '../services/studyService';
import {
  COLORS,
  RADIUS,
  SPACING,
  TYPE,
  normalizeList,
} from '../../theme/studyTheme';

// Fixed accent for this screen — indigo, matching the rest of the app's
// primary accent (SummaryScreen's logo badge, etc), not TOOL_META.blanks.
const ACCENT = '#6366F1';
const BLANK_MARKER = '____';
const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

// Content is capped at this width and centered on very wide screens
// (tablets, foldables unfolded) so lines of text and the option grid
// don't stretch edge-to-edge and become awkward to read/tap.
const MAX_CONTENT_WIDTH = 640;

const isCorrect = (typed, answer) =>
  (typed || '').trim().toLowerCase() === (answer || '').trim().toLowerCase();

// Fisher-Yates shuffle — used to randomize option order so the correct
// answer isn't always in the same slot.
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Builds 4 tappable word options for a given blank: the correct answer
// plus distractors pulled from OTHER blanks' answers in this same set —
// real terms from the material rather than invented filler words. Pads
// with nothing further if the set doesn't have enough other blanks; the
// grid just shows fewer options in that case.
function buildOptions(blanks, index) {
  const current = blanks[index];
  if (!current) return [];

  const correct = current.answer;
  const others = blanks
    .filter((_, i) => i !== index)
    .map((b) => b.answer)
    .filter((a) => a && a.trim().toLowerCase() !== (correct || '').trim().toLowerCase());

  const uniqueOthers = [...new Set(others)];
  const distractors = shuffle(uniqueOthers).slice(0, 3);

  return shuffle([correct, ...distractors].filter(Boolean));
}

// ---------------------------------------------------------------------------
// Title helpers — same pattern as SummaryScreen/QuizScreen: generate a real
// topic title via the backend, sanitize it, and fall back to something
// derived client-side while that call is in flight (or if it fails).
// ---------------------------------------------------------------------------
function stripMarkdown(text) {
  if (!text) return '';
  return String(text)
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .trim();
}

function sanitizeTitle(raw) {
  if (!raw) return '';
  let t = stripMarkdown(raw).replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim();
  t = t.replace(/^(an?\s+)?(introduction|overview|summary|guide|intro)\s+(to|of|on)\s+/i, '');
  t = t.replace(/^(the\s+)?(basics|fundamentals|essentials)\s+of\s+/i, '');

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

// Falls back to the first blank's sentence (with the blank marker
// stripped) as a stand-in basis, since there's no summary paragraph here.
function deriveFallbackTitle(basisText) {
  if (!basisText) return 'This Exercise';
  const firstSentence = stripMarkdown(basisText)
    .replace(/^[-*\d.\s]+/, '')
    .split(/(?<=[.!?])\s+/)[0] || basisText;
  const words = firstSentence.trim().split(/\s+/).slice(0, 8);
  const title = sanitizeTitle(words.join(' '));
  return title || 'This Exercise';
}

// Builds the full StyleSheet from live measurements (font scale + option
// grid density). Called from inside the component with useMemo keyed on
// window width, so it recalculates on rotation, split-screen resize, or a
// foldable's fold-state change — a static module-level StyleSheet built
// once at import time can't do that.
function createStyles({ rf, isTablet, optionBasis }) {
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

    // Score card mirrors QuizScreen's layout: label + big number on the
    // left, a round trophy badge on the right.
    scoreCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      padding: SPACING.xl,
      marginTop: SPACING.lg,
      marginBottom: SPACING.lg,
      borderWidth: 1,
      borderColor: COLORS.border,
    },

    scoreLabel: {
      color: COLORS.textMuted,
      fontSize: rf(13),
    },

    score: {
      fontSize: rf(28),
      fontWeight: '800',
      marginTop: SPACING.xs,
      color: ACCENT,
    },

    scoreBadge: {
      width: rf(44),
      height: rf(44),
      borderRadius: rf(22),
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: `${ACCENT}22`,
    },

    progressBg: {
      height: 8,
      backgroundColor: COLORS.border,
      borderRadius: 10,
      overflow: 'hidden',
      marginBottom: SPACING.xl,
    },

    progressFill: {
      height: '100%',
      borderRadius: 10,
    },

    questionCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      padding: SPACING.xl,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderLeftWidth: 4,
      marginBottom: SPACING.xl,
    },

    sentence: {
      color: COLORS.textPrimary,
      fontSize: rf(19),
      fontWeight: '700',
      lineHeight: rf(30),
    },

    blankSlot: {
      borderBottomWidth: 2,
      fontWeight: '800',
    },

    optionsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.md,
    },

    // Option button is a row: a lettered tag (A/B/C/D) on the left, the
    // word on the right — matching the quiz's dot+text pattern.
    optionBtn: {
      // 2-up on phones, 4-up once there's tablet-width space — driven by
      // live window width, not a fixed percentage baked in once.
      flexBasis: optionBasis,
      flexGrow: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.md,
      borderWidth: 1.5,
      borderColor: COLORS.border,
      paddingVertical: SPACING.lg,
      paddingHorizontal: SPACING.md,
      minHeight: 56,
    },

    optionLetter: {
      width: rf(22),
      height: rf(22),
      borderRadius: rf(11),
      borderWidth: 1.5,
      borderColor: COLORS.border,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },

    optionLetterText: {
      fontSize: rf(11),
      fontWeight: '800',
      color: COLORS.textMuted,
    },

    optionLetterActive: {
      borderColor: 'transparent',
      backgroundColor: 'rgba(255,255,255,0.25)',
    },

    optionLetterTextActive: {
      color: '#FFFFFF',
    },

    optionCorrect: {
      backgroundColor: COLORS.success,
      borderColor: COLORS.success,
    },

    optionWrong: {
      backgroundColor: COLORS.danger,
      borderColor: COLORS.danger,
    },

    optionText: {
      color: COLORS.textPrimary,
      fontWeight: '700',
      fontSize: rf(14.5),
      flex: 1,
    },

    optionTextActive: {
      color: '#FFFFFF',
    },

    resultCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      padding: SPACING.xl,
      marginTop: SPACING.xl,
      borderWidth: 1,
      borderColor: COLORS.border,
    },

    resultRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },

    resultText: {
      fontSize: rf(17),
      fontWeight: '700',
    },

    correctAnswer: {
      color: '#FBBF24',
      marginTop: SPACING.md,
      fontWeight: '600',
      fontSize: rf(14),
    },

    nextBtn: {
      flexDirection: 'row',
      gap: 8,
      padding: SPACING.lg,
      borderRadius: RADIUS.pill,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: SPACING.xl,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.2,
      shadowRadius: 6,
      elevation: 3,
    },

    nextBtnText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: rf(16),
    },

    // Empty state sits inside the same bordered card shell used by
    // NotesScreen/WebSourcesScreen instead of a bare, borderless block.
    card: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.border,
    },

    emptyWrap: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: SPACING.xl,
      width: '100%',
      maxWidth: isTablet ? MAX_CONTENT_WIDTH : undefined,
      alignSelf: 'center',
    },

    emptyCard: {
      alignItems: 'center',
      justifyContent: 'center',
      width: '100%',
      paddingVertical: SPACING.xxxl,
      paddingHorizontal: SPACING.xl,
    },

    emptyIcon: {
      fontSize: 36,
      marginBottom: SPACING.md,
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
  });
}

export default function FillBlanksScreen({ navigation, route }) {
  const { result, sourceText, title: titleParam } = route.params || {};

  const [blanks, setBlanks] = useState(normalizeList(result, 'blanks'));
  const [currentBlank, setCurrentBlank] = useState(0);
  const [selected, setSelected] = useState(null);
  const [showResult, setShowResult] = useState(false);
  const [score, setScore] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const { width } = useWindowDimensions();

  // Recomputed live from the current window width — updates immediately
  // on rotation, split-screen resize, or fold-state change, unlike a
  // value baked in once from Dimensions.get() at module load.
  const { rf, isTablet, optionBasis } = useMemo(() => {
    const fontScale = Math.min(Math.max(width / 375, 0.9), 1.3);
    const tablet = width >= 700;
    return {
      rf: (size) => Math.round(size * fontScale),
      isTablet: tablet,
      optionBasis: tablet ? '22%' : '47%',
    };
  }, [width]);

  const styles = useMemo(
    () => createStyles({ rf, isTablet, optionBasis }),
    [rf, isTablet, optionBasis],
  );

  // Basis text for title generation/fallback: the source material if the
  // caller passed it, otherwise the first blank's sentence as a stand-in.
  const titleBasis = sourceText || blanks[0]?.text || '';

  const [title, setTitle] = useState(sanitizeTitle(titleParam) || deriveFallbackTitle(titleBasis));
  const [isTitleLoading, setIsTitleLoading] = useState(!titleParam);

  const fetchTitle = useCallback(async () => {
    try {
      const generated = await generateTitle(titleBasis);
      const cleaned = sanitizeTitle(generated);
      if (cleaned) {
        setTitle(cleaned);
      }
      return true;
    } catch (e) {
      console.log('Title generation error:', e);
      return false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titleBasis]);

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

  const blank = blanks[currentBlank];
  const progress = blanks.length ? ((currentBlank + 1) / blanks.length) * 100 : 0;

  const options = useMemo(
    () => buildOptions(blanks, currentBlank),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [blanks, currentBlank],
  );

  const sentenceParts = blank?.text?.includes(BLANK_MARKER)
    ? blank.text.split(BLANK_MARKER)
    : [blank?.text || '', ''];

  const answeredCorrectly = isCorrect(selected, blank?.answer);

  const handleSelect = (word) => {
    if (showResult) return;
    setSelected(word);
    if (isCorrect(word, blank.answer)) {
      setScore((prev) => prev + 1);
    }
    setShowResult(true);
  };

  const handleNext = () => {
    if (currentBlank < blanks.length - 1) {
      setCurrentBlank((prev) => prev + 1);
      setSelected(null);
      setShowResult(false);
    } else {
      navigation.navigate('ResultScreen', {
        type: 'fillblanks',
        score,
        total: blanks.length,
      });
    }
  };

  const fetchBlanks = useCallback(async () => {
    if (!sourceText) return false;
    try {
      const fresh = await generateFillBlanks(sourceText);
      setBlanks(normalizeList(fresh, 'blanks'));
      setCurrentBlank(0);
      setSelected(null);
      setShowResult(false);
      setScore(0);
      return true;
    } catch (e) {
      console.log('Regenerate fill-blanks error:', e);
      return false;
    }
  }, [sourceText]);

  const onRefresh = useCallback(async () => {
    if (!sourceText) return;
    setRefreshing(true);
    const ok = await fetchBlanks();
    setRefreshing(false);
    if (!ok) {
      Alert.alert('Something went wrong', 'The exercise couldn\u2019t be regenerated. Try again.');
    }
  }, [fetchBlanks, sourceText]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />

      {/* Header — same pattern as SummaryScreen/QuizScreen: back button,
          round icon badge, eyebrow row (with a loading spinner while the
          title is generating), the AI-generated topic title (wraps to a
          second line instead of truncating — no blank count shown
          anywhere), + caption. */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.backBtn}>
          <BackArrow width={20} height={20} fill={COLORS.textPrimary} />
        </Pressable>

        <View style={[styles.logo, { backgroundColor: ACCENT }]}>
          <MaterialIcons name="edit" size={18} color="#FFFFFF" />
        </View>

        <View style={styles.headerTextWrap}>
          <View style={styles.eyebrowRow}>
            <Text style={[styles.eyebrowText, { color: ACCENT }]}>FILL BLANKS</Text>
            {isTitleLoading && (
              <ActivityIndicator size="small" color={ACCENT} style={styles.eyebrowSpinner} />
            )}
          </View>
          <Text style={styles.headerTitle}>
            {isTitleLoading ? 'Generating title…' : title}
          </Text>
          <Text style={styles.headerSubtitle}>Generated by CognifyAI 🧠</Text>
        </View>
      </View>

      {!blanks.length ? (
        <View style={styles.emptyWrap}>
          <View style={[styles.card, styles.emptyCard]}>
            <Text style={styles.emptyIcon}>✏️</Text>
            <Text style={styles.emptyTitle}>No exercise yet</Text>
            <Text style={styles.emptyBody}>
              This session doesn’t have fill-in-the-blank content to show. Go back and generate some from your material.
            </Text>
          </View>
        </View>
      ) : (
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
          <View style={styles.scoreCard}>
            <View>
              <Text style={styles.scoreLabel}>Current score</Text>
              <Text style={styles.score}>
                {score} / {blanks.length}
              </Text>
            </View>
            <View style={styles.scoreBadge}>
              <MaterialIcons name="emoji-events" size={rf(20)} color={ACCENT} />
            </View>
          </View>

          <View style={styles.progressBg}>
            <View style={[styles.progressFill, { width: `${progress}%`, backgroundColor: ACCENT }]} />
          </View>

          <View style={[styles.questionCard, { borderLeftColor: ACCENT }]}>
            <Text style={styles.sentence}>
              {sentenceParts[0]}
              <Text style={[styles.blankSlot, { color: ACCENT, borderBottomColor: ACCENT }]}>
                {selected || '_____'}
              </Text>
              {sentenceParts[1]}
            </Text>
          </View>

          {/* Word options — tap one to drop it straight into the blank.
              Each is tagged A/B/C/D like the quiz's option dots, so the
              two exercise types feel like one consistent system. Exactly
              one of these is the correct answer; the rest are real
              answers pulled from the other blanks in this set. */}
          <View style={styles.optionsGrid}>
            {options.map((word, i) => {
              const isThisCorrect = isCorrect(word, blank.answer);
              const isThisSelected = selected === word;
              const isActive = showResult && (isThisCorrect || isThisSelected);

              let optionStyle = styles.optionBtn;
              let textStyle = styles.optionText;
              let letterStyle = styles.optionLetter;
              let letterTextStyle = styles.optionLetterText;

              if (showResult) {
                if (isThisCorrect) {
                  optionStyle = [styles.optionBtn, styles.optionCorrect];
                  textStyle = [styles.optionText, styles.optionTextActive];
                } else if (isThisSelected) {
                  optionStyle = [styles.optionBtn, styles.optionWrong];
                  textStyle = [styles.optionText, styles.optionTextActive];
                } else {
                  optionStyle = [styles.optionBtn, { opacity: 0.5 }];
                }
              }

              if (isActive) {
                letterStyle = [styles.optionLetter, styles.optionLetterActive];
                letterTextStyle = [styles.optionLetterText, styles.optionLetterTextActive];
              }

              return (
                <Pressable
                  key={`${word}-${i}`}
                  style={optionStyle}
                  onPress={() => handleSelect(word)}
                  disabled={showResult}
                >
                  <View style={letterStyle}>
                    {showResult && isThisCorrect ? (
                      <MaterialIcons name="check" size={rf(12)} color="#FFFFFF" />
                    ) : showResult && isThisSelected && !isThisCorrect ? (
                      <MaterialIcons name="close" size={rf(12)} color="#FFFFFF" />
                    ) : (
                      <Text style={letterTextStyle}>{OPTION_LETTERS[i] || '•'}</Text>
                    )}
                  </View>
                  <Text style={textStyle} numberOfLines={2}>
                    {word}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {showResult && (
            <>
              <View style={styles.resultCard}>
                <View style={styles.resultRow}>
                  <MaterialIcons
                    name={answeredCorrectly ? 'check-circle' : 'cancel'}
                    size={rf(20)}
                    color={answeredCorrectly ? COLORS.success : COLORS.danger}
                  />
                  <Text
                    style={[
                      styles.resultText,
                      { color: answeredCorrectly ? COLORS.success : COLORS.danger },
                    ]}
                  >
                    {answeredCorrectly ? 'Correct' : 'Incorrect'}
                  </Text>
                </View>

                {!answeredCorrectly && (
                  <Text style={styles.correctAnswer}>Correct answer: {blank.answer}</Text>
                )}
              </View>

              <Pressable style={[styles.nextBtn, { backgroundColor: ACCENT }]} onPress={handleNext}>
                <Text style={styles.nextBtnText}>
                  {currentBlank === blanks.length - 1 ? 'Finish Practice' : 'Next Blank'}
                </Text>
                <MaterialIcons name="arrow-forward" size={rf(18)} color="#FFFFFF" />
              </Pressable>
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}