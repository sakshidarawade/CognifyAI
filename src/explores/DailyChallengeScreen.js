import React, { useEffect, useRef, useState, useMemo } from 'react';

import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  TextInput,
  Pressable,
  ActivityIndicator,
  Alert,
  Animated,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { GROQ_API_KEY, GROQ_MODEL } from '../config/aiConfig';
import { moderateScale, normalizeFont, useScreenDimensions } from '../utils/responsive';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MIN_ANSWER_LENGTH = 10;

function getCategoryIcon(category) {
  const c = (category || '').toLowerCase();

  if (c.includes('science') || c.includes('nature')) return 'flask';
  if (c.includes('history')) return 'time';
  if (c.includes('geography')) return 'earth';
  if (c.includes('sport')) return 'football';
  if (c.includes('music')) return 'musical-notes';
  if (c.includes('film') || c.includes('movie')) return 'film';
  if (c.includes('video game') || c.includes('game')) return 'game-controller';
  if (c.includes('art')) return 'color-palette';
  if (c.includes('animal')) return 'paw';
  if (c.includes('math')) return 'calculator';
  if (c.includes('computer') || c.includes('technology')) return 'hardware-chip';
  if (c.includes('book') || c.includes('literature')) return 'book';
  if (c.includes('celebrit')) return 'star';
  if (c.includes('mythology')) return 'flame';
  if (c.includes('politic')) return 'megaphone';

  return 'help-circle';
}

const DIFFICULTY_COLORS = {
  easy: '#22C55E',
  medium: '#F59E0B',
  hard: '#EF4444',
};

const TOPIC_POOL = [
  'science', 'world history', 'geography', 'mythology', 'art and design',
  'technology', 'space and astronomy', 'literature', 'music history',
  'psychology', 'economics', 'biology', 'architecture', 'philosophy',
];

function pickTopic() {
  return TOPIC_POOL[Math.floor(Math.random() * TOPIC_POOL.length)];
}

async function getDailyChallenge() {
  const topic = pickTopic();

  const prompt =
    `Write one educational daily-challenge question for a "learn something new" app, on the topic of ${topic}.\n\n` +
    `It should be genuinely interesting, not trivial pub-quiz trivia. Pick a specific difficulty ` +
    `("Easy", "Medium", or "Hard") that matches how obscure or advanced the question is.\n\n` +
    `Respond with ONLY valid JSON, no markdown fences, no preamble, in exactly this shape:\n` +
    `{"category": "short category name", "difficulty": "Easy" | "Medium" | "Hard", ` +
    `"question": "the question text", "answer": "the correct answer, concise", ` +
    `"whyItMatters": "1-2 sentences on why this fact or concept is worth knowing"}`;

  const response = await fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.9,
      max_tokens: 300,
    }),
  });

  const json = await response.json();
  const raw = json?.choices?.[0]?.message?.content?.trim();

  if (!raw) {
    throw new Error(json?.error?.message || 'No challenge received');
  }

  const cleaned = raw
    .replace(/^```json/i, '')
    .replace(/^```/, '')
    .replace(/```$/, '')
    .trim();

  const parsed = JSON.parse(cleaned);

  return {
    id: Date.now().toString(),
    title: 'Daily Knowledge Challenge',
    category: parsed.category,
    question: parsed.question,
    whyItMatters: parsed.whyItMatters,
    difficulty: parsed.difficulty,
    answer: parsed.answer,
    date: new Date().toDateString(),
  };
}

export default function DailyChallengeScreen() {
  const { width, height } = useScreenDimensions();
  const styles = useMemo(() => createStyles(width, height), [width, height]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [answer, setAnswer] = useState('');
  const [challenge, setChallenge] = useState(null);
  const [error, setError] = useState(null);
  const [focused, setFocused] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(16)).current;
  const celebrateAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    loadChallenge();
  }, []);

  const runEntranceAnimation = () => {
    fadeAnim.setValue(0);
    slideAnim.setValue(16);

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 420,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 8,
        tension: 60,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const loadChallenge = async () => {
    try {
      setLoading(true);
      setError(null);

      const data = await getDailyChallenge();

      setChallenge(data);
      setCompleted(false);
      setAnswer('');
      runEntranceAnimation();
    } catch (err) {
      console.log(err);
      setError("Couldn't load today's challenge. Pull down to try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadChallenge();
  };

  const submitAnswer = async () => {
    if (answer.trim().length < MIN_ANSWER_LENGTH) {
      Alert.alert(
        'A little more please',
        'Write at least a sentence or two before submitting.',
      );
      return;
    }

    try {
      setCompleted(true);

      celebrateAnim.setValue(0);
      Animated.spring(celebrateAnim, {
        toValue: 1,
        friction: 6,
        tension: 80,
        useNativeDriver: true,
      }).start();
    } catch (err) {
      console.log(err);
      Alert.alert('Error', 'Failed to submit answer.');
    }
  };

  if (loading) {
    return (
      <SafeAreaView edges={['top']} style={styles.container}>
        <StatusBar backgroundColor="#061128" barStyle="light-content" />
        <KeyboardAvoidingView
          style={styles.container}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color="#8B5CF6" />
            <Text style={styles.loadingText}>
              Loading today's challenge...
            </Text>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  const iconName = challenge
    ? getCategoryIcon(challenge.category)
    : 'sparkles';

  const difficultyColor = challenge?.difficulty
    ? DIFFICULTY_COLORS[challenge.difficulty.toLowerCase()] || '#64748B'
    : '#64748B';

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <StatusBar backgroundColor="#061128" barStyle="light-content" />

      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#8B5CF6"
          />
        }
      >
        <View style={styles.header}>
          <Text style={styles.title}>Daily Challenge</Text>

          <Text style={styles.dateText}>
            {new Date().toLocaleDateString('en-IN', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </Text>

          <Text style={styles.subtitle}>
            One challenge. One day. Endless perspectives.
          </Text>

          <View style={styles.streakPill}>
            <Ionicons name="flame" size={normalizeFont(14, width)} color="#F59E0B" />
            <Text style={styles.streakText}>Day 1</Text>
          </View>
        </View>

        <View style={styles.divider} />

        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>

            <Pressable onPress={loadChallenge} style={styles.retryButton}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </Pressable>
          </View>
        ) : (
          <Animated.View
            style={{
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
              paddingHorizontal: moderateScale(12, width),
            }}
          >
            <View style={styles.card}>
              <View style={styles.chipRow}>
                <View style={styles.categoryChip}>
                  <Ionicons name={iconName} size={normalizeFont(16, width)} color="#A78BFA" />
                  <Text style={styles.categoryChipText}>
                    {challenge.category}
                  </Text>
                </View>

                {challenge.difficulty && (
                  <View
                    style={[
                      styles.difficultyChip,
                      { borderColor: `${difficultyColor}55` },
                    ]}
                  >
                    <Text
                      style={[
                        styles.difficultyChipText,
                        { color: difficultyColor },
                      ]}
                    >
                      {challenge.difficulty}
                    </Text>
                  </View>
                )}
              </View>

              <Text style={styles.cardTitle}>{challenge.title}</Text>

              <Text style={styles.cardQuestion}>{challenge.question}</Text>
            </View>

            <View style={styles.tipCard}>
              <Ionicons
                name="bulb"
                size={normalizeFont(20, width)}
                color="#22C55E"
                style={{ marginTop: 2 }}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.tipTitle}>Why this challenge?</Text>
                <Text style={styles.tipBody}>{challenge.whyItMatters}</Text>
              </View>
            </View>

            {!completed && (
              <>
                <Text style={styles.sectionLabel}>Your Response</Text>

                <TextInput
                  value={answer}
                  onChangeText={setAnswer}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  multiline
                  placeholder="There are no right or wrong answers..."
                  placeholderTextColor="#64748B"
                  style={[
                    styles.input,
                    focused && styles.inputFocused,
                  ]}
                />

                <Text style={styles.charCount}>
                  {answer.trim().length} characters
                </Text>

                <Pressable
                  onPress={submitAnswer}
                  disabled={answer.trim().length < MIN_ANSWER_LENGTH}
                  style={[
                    styles.submitButton,
                    answer.trim().length < MIN_ANSWER_LENGTH &&
                      styles.submitButtonDisabled,
                  ]}
                >
                  <Text style={styles.submitButtonText}>Submit Response</Text>
                </Pressable>
              </>
            )}

            {completed && (
              <Animated.View
                style={{
                  marginTop: moderateScale(24, width),
                  transform: [
                    {
                      scale: celebrateAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.85, 1],
                      }),
                    },
                  ],
                  opacity: celebrateAnim,
                }}
              >
                <View style={styles.completedCard}>
                  <Text style={styles.completedEmoji}>🎉</Text>

                  <Text style={styles.completedTitle}>
                    Challenge Completed
                  </Text>

                  <Text style={styles.completedBody}>
                    Great job reflecting today.
                  </Text>

                  <Text style={styles.completedLabel}>Correct Answer:</Text>

                  <Text style={styles.completedAnswer}>
                    {challenge.answer}
                  </Text>

                  <Text style={styles.completedBody}>
                    A new challenge will unlock tomorrow.
                  </Text>
                </View>
              </Animated.View>
            )}
          </Animated.View>
        )}
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(width, height) {
  const ms = (size, factor) => moderateScale(size, width, factor);
  const nf = (size, factor) => normalizeFont(size, width, factor);

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: '#061128',
    },

    scrollContent: {
      paddingBottom: ms(40),
    },

    loadingWrap: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },

    loadingText: {
      color: '#94A3B8',
      marginTop: ms(20),
      fontSize: nf(14),
    },

    header: {
      alignItems: 'center',
      paddingTop: ms(10),
      paddingBottom: ms(20),
      paddingHorizontal: ms(20),
    },

    title: {
      color: '#FFFFFF',
      fontSize: nf(30),
      fontWeight: '900',
      letterSpacing: 0.5,
    },

    dateText: {
      marginTop: ms(6),
      color: '#A78BFA',
      fontSize: nf(14),
      fontWeight: '700',
    },

    subtitle: {
      marginTop: ms(10),
      color: '#94A3B8',
      fontSize: nf(13),
      textAlign: 'center',
      lineHeight: ms(20),
      maxWidth: ms(280),
    },

    streakPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: ms(6),
      marginTop: ms(14),
      backgroundColor: '#122240',
      borderRadius: ms(20),
      paddingHorizontal: ms(14),
      paddingVertical: ms(8),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.05)',
    },

    streakText: {
      color: '#FDE68A',
      fontWeight: '700',
      fontSize: nf(13),
    },

    divider: {
      height: 1,
      backgroundColor: 'rgba(255,255,255,0.05)',
      marginHorizontal: ms(16),
      marginBottom: ms(16),
    },

    errorCard: {
      marginHorizontal: ms(12),
      backgroundColor: '#122240',
      borderRadius: ms(20),
      padding: ms(20),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.05)',
    },

    errorText: {
      color: '#F87171',
      lineHeight: ms(22),
      fontSize: nf(14),
    },

    retryButton: {
      marginTop: ms(16),
      backgroundColor: '#8B5CF6',
      paddingVertical: ms(12),
      borderRadius: ms(14),
      alignItems: 'center',
    },

    retryButtonText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: nf(14),
    },

    card: {
      backgroundColor: '#102347',
      borderRadius: ms(22),
      padding: ms(22),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.06)',
    },

    chipRow: {
      flexDirection: 'row',
      gap: ms(10),
      marginBottom: ms(18),
      flexWrap: 'wrap',
    },

    categoryChip: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      backgroundColor: '#122240',
      paddingHorizontal: ms(14),
      paddingVertical: ms(8),
      borderRadius: ms(20),
      gap: ms(8),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.05)',
    },

    categoryChipText: {
      color: '#C4B5FD',
      fontWeight: '700',
      fontSize: nf(12),
    },

    difficultyChip: {
      alignSelf: 'flex-start',
      backgroundColor: '#122240',
      paddingHorizontal: ms(14),
      paddingVertical: ms(8),
      borderRadius: ms(20),
      borderWidth: 1,
    },

    difficultyChipText: {
      fontWeight: '700',
      fontSize: nf(12),
    },

    cardTitle: {
      color: '#FFFFFF',
      fontSize: nf(22),
      fontWeight: '800',
      marginBottom: ms(16),
    },

    cardQuestion: {
      color: '#E2E8F0',
      fontSize: nf(17),
      lineHeight: ms(28),
    },

    tipCard: {
      marginTop: ms(16),
      backgroundColor: '#102347',
      borderRadius: ms(20),
      padding: ms(18),
      flexDirection: 'row',
      gap: ms(12),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.05)',
    },

    tipTitle: {
      color: '#22C55E',
      fontWeight: '700',
      marginBottom: ms(8),
      fontSize: nf(14),
    },

    tipBody: {
      color: '#CBD5E1',
      lineHeight: ms(22),
      fontSize: nf(14),
    },

    sectionLabel: {
      color: '#FFFFFF',
      fontSize: nf(17),
      fontWeight: '700',
      marginTop: ms(26),
      marginBottom: ms(12),
    },

    input: {
      minHeight: ms(150),
      backgroundColor: '#102347',
      color: '#FFFFFF',
      borderRadius: ms(20),
      padding: ms(18),
      textAlignVertical: 'top',
      borderWidth: 1.5,
      borderColor: 'rgba(255,255,255,0.06)',
      fontSize: nf(15),
      lineHeight: ms(22),
    },

    inputFocused: {
      borderColor: '#8B5CF6',
    },

    charCount: {
      color: '#64748B',
      fontSize: nf(12),
      marginTop: ms(8),
      textAlign: 'right',
    },

    submitButton: {
      marginTop: ms(16),
      backgroundColor: '#8B5CF6',
      padding: ms(18),
      borderRadius: ms(18),
      alignItems: 'center',
      shadowColor: '#8B5CF6',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 10,
      elevation: 6,
    },

    submitButtonDisabled: {
      backgroundColor: '#122240',
      opacity: 0.6,
      shadowOpacity: 0,
      elevation: 0,
    },

    submitButtonText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: nf(16),
    },

    completedCard: {
      backgroundColor: '#102347',
      borderRadius: ms(22),
      padding: ms(26),
      alignItems: 'center',
      borderWidth: 1,
      borderColor: 'rgba(34,197,94,0.2)',
    },

    completedEmoji: {
      fontSize: nf(46),
    },

    completedTitle: {
      color: '#4ADE80',
      fontSize: nf(22),
      fontWeight: '800',
      marginTop: ms(14),
    },

    completedBody: {
      color: '#CBD5E1',
      textAlign: 'center',
      marginTop: ms(12),
      lineHeight: ms(24),
      fontSize: nf(14),
    },

    completedLabel: {
      color: '#CBD5E1',
      textAlign: 'center',
      marginTop: ms(16),
      lineHeight: ms(24),
      fontSize: nf(14),
    },

    completedAnswer: {
      color: '#22C55E',
      fontSize: nf(18),
      fontWeight: '700',
      marginTop: ms(8),
      textAlign: 'center',
    },
  });
}