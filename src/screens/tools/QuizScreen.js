import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';

import { generateTitle } from '../../services/studyService';

import {
  COLORS,
  SPACING,
  RADIUS,
  TYPE,
  TOOL_META,
  normalizeList,
} from '../../theme/studyTheme';

const meta = TOOL_META.quiz;

// Backend contract is { question, options, correctIndex }. Also accept
// a legacy `answer` key defensively in case an older payload shape
// ever comes through.
const getCorrectIndex = (q) => (typeof q.correctIndex === 'number' ? q.correctIndex : q.answer);

// Locked brand accent — used for the progress bar, selected/option border,
// submit button, and score text, instead of meta.accent.
const ACCENT = '#6366F1';

// Same responsive scaling as SummaryScreen / FlashcardScreen.
const BASE_WIDTH = 375;
const BASE_HEIGHT = 812;
const TABLET_BREAKPOINT = 768;
const MAX_CONTENT_WIDTH = 600;

function useResponsiveScale() {
  const { width, height, fontScale } = useWindowDimensions();

  return useMemo(() => {
    const wScale = Math.min(Math.max(width / BASE_WIDTH, 0.85), 1.3);
    const hScale = Math.min(Math.max(height / BASE_HEIGHT, 0.85), 1.25);
    const isTablet = width >= TABLET_BREAKPOINT;
    const a11yFactor = Math.min(fontScale || 1, 1.2);

    const rf = (size) => Math.round(size * wScale * a11yFactor);
    const rs = (size) => Math.round(size * wScale);
    const rv = (size) => Math.round(size * hScale);

    return {
      width,
      isTablet,
      rf,
      rs,
      rv,
      maxContentWidth: isTablet ? MAX_CONTENT_WIDTH : width,
    };
  }, [width, height, fontScale]);
}

// ---------------------------------------------------------------------------
// Title helpers — copied from SummaryScreen's pattern so the quiz header
// generates/sanitizes its topic title the exact same way, instead of just
// printing "Question X of Y".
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

// Cheap client-side stand-in while the real AI-generated title is loading
// (or if that call fails). Since a quiz has no summary paragraph to pull
// from, this falls back to the first question's text instead.
function deriveFallbackTitle(basisText) {
  if (!basisText) return 'This Quiz';
  const firstSentence = stripMarkdown(basisText)
    .replace(/^[-*\d.\s]+/, '')
    .split(/(?<=[.!?])\s+/)[0] || basisText;
  const words = firstSentence.trim().split(/\s+/).slice(0, 8);
  const title = sanitizeTitle(words.join(' '));
  return title || 'This Quiz';
}

export default function QuizScreen({ navigation, route }) {
  const { result, sourceText, title: titleParam } = route.params || {};

  const scale = useResponsiveScale();
  const styles = useMemo(() => createStyles(scale), [scale]);

  const [questions] = useState(normalizeList(result, 'quiz'));
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [showResult, setShowResult] = useState(false);
  const [score, setScore] = useState(0);

  // Basis text for title generation/fallback: the source material if the
  // caller passed it, otherwise the first question as a stand-in.
  const titleBasis = sourceText || questions[0]?.question || '';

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

  const question = questions[currentQuestion];
  const progress = questions.length ? ((currentQuestion + 1) / questions.length) * 100 : 0;

  const handleSubmit = () => {
    if (selectedOption === null) return;
    if (selectedOption === getCorrectIndex(question)) {
      setScore((prev) => prev + 1);
    }
    setShowResult(true);
  };

  const handleNext = () => {
    if (currentQuestion < questions.length - 1) {
      setCurrentQuestion((prev) => prev + 1);
      setSelectedOption(null);
      setShowResult(false);
    } else {
      navigation.navigate('ResultScreen', {
        type: 'quiz',
        score,
        total: questions.length,
      });
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />

      {/* Header — back button, ACCENT logo badge, eyebrow row (with a
          loading spinner while the title is generating), the AI-generated
          topic title itself (wraps to a second line instead of
          truncating — no question count shown anywhere), + caption. */}
      <View style={styles.headerOuter}>
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.backBtn}>
            <MaterialIcons name="arrow-back" size={scale.rf(22)} color={COLORS.textPrimary} />
          </Pressable>

          <View style={styles.logo}>
            <Text style={styles.logoIcon}>{meta.icon}</Text>
          </View>

          <View style={styles.headerTextWrap}>
            <View style={styles.eyebrowRow}>
              <Text style={styles.eyebrowText}>
                {meta.label.toUpperCase()}
              </Text>
              {isTitleLoading && (
                <ActivityIndicator size="small" color={ACCENT} style={styles.eyebrowSpinner} />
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

      {!questions.length ? (
        <View style={styles.scrollOuter}>
          <View style={[styles.card, styles.emptyCard, { maxWidth: scale.maxContentWidth }]}>
            <Text style={styles.emptyIcon}>❓</Text>
            <Text style={styles.emptyTitle}>No quiz yet</Text>
            <Text style={styles.emptyBody}>
              This session doesn't have a quiz to show. Go back and generate one from your material.
            </Text>
          </View>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={styles.contentInner}>
            <View style={styles.scoreCard}>
              <View>
                <Text style={styles.scoreLabel}>Current score</Text>
                <Text style={styles.score}>
                  {score} / {questions.length}
                </Text>
              </View>
              <View style={styles.scoreBadge}>
                <MaterialIcons name="emoji-events" size={scale.rf(20)} color={ACCENT} />
              </View>
            </View>

            <View style={styles.progressBg}>
              <View style={[styles.progressFill, { width: `${progress}%` }]} />
            </View>

            <View style={styles.questionCard}>
              <Text style={styles.question}>{question.question}</Text>

              {question.options.map((option, index) => {
                const isCorrect = index === getCorrectIndex(question);
                const isPicked = selectedOption === index;

                let optionStyle = [styles.option];
                if (showResult && isCorrect) {
                  optionStyle = [styles.option, styles.optionCorrect];
                } else if (showResult && isPicked && !isCorrect) {
                  optionStyle = [styles.option, styles.optionWrong];
                } else if (isPicked) {
                  optionStyle = [styles.option, styles.optionSelected];
                }

                return (
                  <Pressable
                    key={index}
                    style={optionStyle}
                    onPress={() => setSelectedOption(index)}
                    disabled={showResult}
                  >
                    <View
                      style={[
                        styles.optionDot,
                        isPicked && styles.optionDotSelected,
                        showResult && isCorrect && styles.optionDotCorrect,
                        showResult && isPicked && !isCorrect && styles.optionDotWrong,
                      ]}
                    >
                      {showResult && isCorrect && (
                        <MaterialIcons name="check" size={scale.rf(12)} color="#FFFFFF" />
                      )}
                      {showResult && isPicked && !isCorrect && (
                        <MaterialIcons name="close" size={scale.rf(12)} color="#FFFFFF" />
                      )}
                    </View>
                    <Text style={styles.optionText}>{option}</Text>
                  </Pressable>
                );
              })}
            </View>

            {!showResult ? (
              <Pressable
                style={[styles.submitBtn, selectedOption === null && { opacity: 0.5 }]}
                disabled={selectedOption === null}
                onPress={handleSubmit}
              >
                <Text style={styles.submitText}>Submit Answer</Text>
              </Pressable>
            ) : (
              <>
                <View style={styles.resultCard}>
                  <View style={styles.resultRow}>
                    <MaterialIcons
                      name={selectedOption === getCorrectIndex(question) ? 'check-circle' : 'cancel'}
                      size={scale.rf(20)}
                      color={selectedOption === getCorrectIndex(question) ? COLORS.success : COLORS.danger}
                    />
                    <Text
                      style={[
                        styles.resultText,
                        {
                          color:
                            selectedOption === getCorrectIndex(question)
                              ? COLORS.success
                              : COLORS.danger,
                        },
                      ]}
                    >
                      {selectedOption === getCorrectIndex(question) ? 'Correct' : 'Incorrect'}
                    </Text>
                  </View>

                  {selectedOption !== getCorrectIndex(question) && (
                    <Text style={styles.correctAnswer}>
                      Correct answer: {question.options[getCorrectIndex(question)]}
                    </Text>
                  )}
                </View>

                <Pressable style={styles.submitBtn} onPress={handleNext}>
                  <Text style={styles.submitText}>
                    {currentQuestion === questions.length - 1 ? 'Finish Quiz' : 'Next Question'}
                  </Text>
                </Pressable>
              </>
            )}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function createStyles(scale) {
  const { rf, rs, rv, maxContentWidth } = scale;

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
      padding: 4,
    },

    logo: {
      width: rf(36),
      height: rf(36),
      borderRadius: rf(12),
      backgroundColor: ACCENT,
      justifyContent: 'center',
      alignItems: 'center',
      flexShrink: 0,
    },

    logoIcon: {
      fontSize: rf(16),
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
      color: ACCENT,
    },

    eyebrowSpinner: {
      transform: [{ scale: 0.7 }],
    },

    headerTitle: {
      marginTop: 2,
      fontSize: rf(17),
      fontWeight: '800',
      color: '#FFFFFF',
      lineHeight: rf(23),
    },

    headerSubtitle: {
      marginTop: 2,
      fontSize: rf(12),
      color: '#6B7280',
    },

    scrollOuter: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: rs(SPACING.xl),
    },

    scrollContent: {
      alignItems: 'center',
      paddingBottom: rv(40),
    },

    contentInner: {
      width: '100%',
      maxWidth: maxContentWidth,
      paddingHorizontal: rs(SPACING.xl),
      paddingTop: rv(SPACING.lg),
    },

    card: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.border,
    },

    scoreCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      padding: rs(SPACING.xl),
      marginBottom: rv(SPACING.lg),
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
      marginTop: 2,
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
      marginBottom: rv(SPACING.lg),
    },

    progressFill: {
      height: '100%',
      borderRadius: 10,
      backgroundColor: ACCENT,
    },

    questionCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.border,
      padding: rs(SPACING.xl),
      borderLeftWidth: 4,
      borderLeftColor: ACCENT,
    },

    question: {
      ...TYPE.h2,
      fontSize: rf(18),
      lineHeight: rf(25),
      marginBottom: rv(SPACING.lg),
    },

    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: rs(SPACING.md),
      backgroundColor: COLORS.surfaceRaised,
      padding: rs(SPACING.lg),
      borderRadius: RADIUS.md,
      marginBottom: rv(SPACING.md),
      borderWidth: 1,
      borderColor: 'transparent',
    },

    optionSelected: {
      borderColor: ACCENT,
      borderWidth: 1.5,
    },

    optionDot: {
      width: rf(22),
      height: rf(22),
      borderRadius: rf(11),
      borderWidth: 1.5,
      borderColor: COLORS.border,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },

    optionDotSelected: {
      backgroundColor: ACCENT,
      borderColor: ACCENT,
    },

    optionDotCorrect: {
      backgroundColor: COLORS.success,
      borderColor: COLORS.success,
    },

    optionDotWrong: {
      backgroundColor: COLORS.danger,
      borderColor: COLORS.danger,
    },

    optionCorrect: {
      borderColor: COLORS.success,
      backgroundColor: `${COLORS.success}18`,
    },

    optionWrong: {
      borderColor: COLORS.danger,
      backgroundColor: `${COLORS.danger}18`,
    },

    optionText: {
      color: COLORS.textPrimary,
      fontSize: rf(14),
      flex: 1,
    },

    submitBtn: {
      padding: rv(SPACING.lg),
      borderRadius: RADIUS.pill,
      alignItems: 'center',
      marginTop: rv(SPACING.lg),
      backgroundColor: ACCENT,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.2,
      shadowRadius: 6,
      elevation: 3,
    },

    submitText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: rf(14),
    },

    resultCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      padding: rs(SPACING.xl),
      marginTop: rv(SPACING.lg),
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
      marginTop: rv(SPACING.md),
      fontWeight: '600',
      fontSize: rf(13),
    },

    emptyCard: {
      alignItems: 'center',
      justifyContent: 'center',
      width: '100%',
      paddingVertical: rv(SPACING.xxxl),
      paddingHorizontal: rs(SPACING.xl),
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
  });
}