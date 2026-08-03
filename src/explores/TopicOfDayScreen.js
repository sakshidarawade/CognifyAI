import React, {
  useEffect,
  useRef,
  useState,
  useMemo,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Animated,
  RefreshControl,
  ImageBackground,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from 'react-native-vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  GROQ_API_KEY,
  GROQ_MODEL,
  GROQ_ENDPOINT,
  PIXABAY_API_KEY,
  PIXABAY_ENDPOINT,
} from '../config/aiConfig';
import { moderateScale, normalizeFont, useScreenDimensions } from '../utils/responsive';

const STORAGE_KEY = 'topicOfTheDay:v1';
const MAX_HISTORY = 30;

const CATEGORY_THEMES = [
  {
    match: ['science', 'physics', 'chemistry', 'biology'],
    icon: 'flask',
    gradient: ['#0F3D3E', '#0B1220'],
    accent: '#2DD4BF',
  },
  {
    match: ['space', 'astronomy', 'cosmos', 'universe'],
    icon: 'planet',
    gradient: ['#1E1B4B', '#0B1220'],
    accent: '#818CF8',
  },
  {
    match: ['history', 'ancient', 'civilization'],
    icon: 'time',
    gradient: ['#4A2E13', '#0B1220'],
    accent: '#F59E0B',
  },
  {
    match: ['psychology', 'mind', 'behavior', 'cognit'],
    icon: 'happy',
    gradient: ['#4A1942', '#0B1220'],
    accent: '#EC4899',
  },
  {
    match: ['technology', 'computer', 'ai', 'engineering'],
    icon: 'hardware-chip',
    gradient: ['#0C3A4C', '#0B1220'],
    accent: '#38BDF8',
  },
  {
    match: ['nature', 'animal', 'ecolog', 'environment'],
    icon: 'leaf',
    gradient: ['#1E3A1A', '#0B1220'],
    accent: '#84CC16',
  },
  {
    match: ['art', 'music', 'culture', 'literature'],
    icon: 'color-palette',
    gradient: ['#4A1F3D', '#0B1220'],
    accent: '#F472B6',
  },
  {
    match: ['philosophy', 'ethic', 'logic'],
    icon: 'infinite',
    gradient: ['#2E2350', '#0B1220'],
    accent: '#A78BFA',
  },
  {
    match: ['mytholog', 'legend', 'folklore'],
    icon: 'flame',
    gradient: ['#4A2413', '#0B1220'],
    accent: '#F97316',
  },
  {
    match: ['econom', 'finance', 'business'],
    icon: 'trending-up',
    gradient: ['#3D3A0F', '#0B1220'],
    accent: '#FBBF24',
  },
];

const DEFAULT_THEME = {
  icon: 'sparkles',
  gradient: ['#2E1F52', '#0B1220'],
  accent: '#8B5CF6',
};

function getCategoryTheme(category = '') {
  const c = category.toLowerCase();
  const found = CATEGORY_THEMES.find(theme =>
    theme.match.some(keyword => c.includes(keyword)),
  );
  return found || DEFAULT_THEME;
}

function getTodayKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildSystemPrompt(recentTopics) {
  const base = `You are a brilliant, engaging educator who finds fascinating topics from science, history, space, psychology, technology, nature, art, philosophy, mythology, and economics, and explains them in a way that sparks curiosity for a general audience of any age.

Respond with ONLY valid JSON — no markdown fences, no commentary, no text before or after.

Match this exact schema:
{
  "topic": "short catchy title, max 8 words",
  "category": "one short category, e.g. Science, History, Space, Psychology, Technology, Nature, Art, Philosophy, Mythology, Economics",
  "imageQuery": "2-3 concrete, visual, photographable keywords for finding a stock photo related to this topic, e.g. 'galaxy stars night sky' or 'ancient roman ruins'",
  "hook": "1-2 sentence intriguing opening line that makes someone want to keep reading",
  "explanation": "3-5 sentences clearly explaining the topic in an engaging, jargon-free way",
  "funFact": "one genuinely surprising, specific fact related to the topic",
  "whyItMatters": "1-2 sentences on why this is worth knowing or how it connects to everyday life",
  "ponder": "one open-ended, thought-provoking question related to the topic for the reader to reflect on"
}

Pick a genuinely interesting, non-obvious topic each time — avoid generic, overused ones, and vary the category.`;

  if (!recentTopics || recentTopics.length === 0) {
    return base;
  }

  return `${base}

IMPORTANT: The reader has already seen these topics recently, in order from oldest to most recent:
${recentTopics.map(t => `- ${t}`).join('\n')}

Do NOT repeat any of these topics, and do NOT pick something so similar it would feel like a repeat (e.g. same specific event, person, or narrow concept). Pick something genuinely different, ideally from a different category than the most recent few.`;
}

async function generateTopicWithGroq(recentTopics) {
  if (!GROQ_API_KEY || GROQ_API_KEY === 'YOUR_GROQ_API_KEY_HERE') {
    throw new Error(
      'Add your free Groq API key in config/aiConfig.js to enable generation.',
    );
  }

  const response = await fetch(GROQ_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      temperature: 1,
      max_tokens: 900,
      messages: [
        { role: 'system', content: buildSystemPrompt(recentTopics) },
        {
          role: 'user',
          content: `Give me today's topic. Random seed: ${Date.now()}. Return only the JSON object described in the system prompt.`,
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();

    if (response.status === 429) {
      throw new Error(
        "Hit Groq's free rate limit — wait a minute and try again.",
      );
    }

    throw new Error(`Groq request failed (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const raw = data?.choices?.[0]?.message?.content;

  if (!raw) {
    throw new Error('Groq returned an empty response.');
  }

  const cleaned = raw.replace(/```json|```/g, '').trim();

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    throw new Error("Couldn't parse today's topic — try again.");
  }

  if (!parsed.topic || !parsed.explanation) {
    throw new Error('Incomplete topic came back — try again.');
  }

  return parsed;
}

async function fetchTopicImage(query) {
  if (!PIXABAY_API_KEY || PIXABAY_API_KEY === 'YOUR_PIXABAY_API_KEY_HERE') {
    return null;
  }

  try {
    const params = new URLSearchParams({
      key: PIXABAY_API_KEY,
      q: query,
      image_type: 'photo',
      orientation: 'horizontal',
      safesearch: 'true',
      per_page: '5',
    });

    const response = await fetch(`${PIXABAY_ENDPOINT}?${params.toString()}`);

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    const hit = data?.hits?.[0];

    return hit ? hit.largeImageURL || hit.webformatURL : null;
  } catch (err) {
    console.log('Pixabay fetch failed', err);
    return null;
  }
}

async function readStoredState() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (err) {
    console.log('Failed to read stored topic', err);
    return null;
  }
}

async function writeStoredState(state) {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.log('Failed to persist topic', err);
  }
}

export default function TopicOfTheDayScreen() {
  const { width, height } = useScreenDimensions();
  const styles = useMemo(() => createStyles(width, height), [width, height]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [topic, setTopic] = useState(null);
  const [imageUrl, setImageUrl] = useState(null);
  const [error, setError] = useState(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    loadTopic();
  }, []);

  const runEntranceAnimation = () => {
    fadeAnim.setValue(0);
    slideAnim.setValue(20);

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 450,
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

  const loadTopic = async (isRefresh) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const todayKey = getTodayKey();
      const stored = await readStoredState();

      if (stored && stored.date === todayKey && stored.topic) {
        setTopic(stored.topic);
        setImageUrl(stored.imageUrl || null);
        runEntranceAnimation();
        return;
      }

      const history = stored?.history || [];
      const recentTopics = history.slice(-MAX_HISTORY);

      const result = await generateTopicWithGroq(recentTopics);
      setTopic(result);

      const photoUrl = await fetchTopicImage(
        result.imageQuery || result.category || result.topic,
      );
      setImageUrl(photoUrl);

      const updatedHistory = [...recentTopics, result.topic].slice(
        -MAX_HISTORY,
      );

      await writeStoredState({
        date: todayKey,
        topic: result,
        imageUrl: photoUrl,
        history: updatedHistory,
      });

      runEntranceAnimation();
    } catch (err) {
      console.log(err);
      setError(
        err.message || "Couldn't load a topic right now. Try again.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => loadTopic(true);

  if (loading) {
    return (
      <SafeAreaView edges={['top']} style={styles.container}>
        <StatusBar backgroundColor="#061128" barStyle="light-content" />
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#8B5CF6" />
          <Text style={styles.loadingText}>Finding something fascinating...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const theme = topic ? getCategoryTheme(topic.category) : DEFAULT_THEME;

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <StatusBar backgroundColor="#061128" barStyle="light-content" />

      <ScrollView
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
          <Text style={styles.title}>Topic of the Day</Text>

          <Text style={styles.dateText}>
            {new Date().toLocaleDateString('en-IN', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </Text>

          <Text style={styles.subtitle}>
            A fresh, fascinating idea every day — picked just for you.
          </Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.body}>
          {error ? (
            <View style={styles.errorCard}>
              <Ionicons name="cloud-offline" size={normalizeFont(28, width)} color="#F87171" />
              <Text style={styles.errorText}>{error}</Text>

              <Pressable onPress={() => loadTopic(false)} style={styles.retryButton}>
                <Text style={styles.retryButtonText}>Retry</Text>
              </Pressable>
            </View>
          ) : (
            <Animated.View
              style={{
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              }}
            >
              {imageUrl ? (
                <ImageBackground
                  source={{ uri: imageUrl }}
                  style={styles.heroCard}
                  imageStyle={styles.heroImage}
                >
                  <LinearGradient
                    colors={['rgba(11,18,32,0.15)', 'rgba(11,18,32,0.96)']}
                    style={styles.heroScrim}
                  >
                    <View
                      style={[
                        styles.categoryBadge,
                        {
                          backgroundColor: `${theme.accent}33`,
                          borderColor: `${theme.accent}77`,
                        },
                      ]}
                    >
                      <Ionicons name={theme.icon} size={normalizeFont(12, width)} color={theme.accent} />
                      <Text
                        style={[styles.categoryBadgeText, { color: theme.accent }]}
                      >
                        {topic.category}
                      </Text>
                    </View>

                    <Text style={styles.heroTitle}>{topic.topic}</Text>
                    <Text style={styles.heroHook}>{topic.hook}</Text>

                    <Text style={styles.imageCredit}>Photo via Pixabay</Text>
                  </LinearGradient>
                </ImageBackground>
              ) : (
                <LinearGradient
                  colors={theme.gradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.heroCardNoImage}
                >
                  <View
                    style={[
                      styles.heroIconWrap,
                      {
                        backgroundColor: `${theme.accent}22`,
                        borderColor: `${theme.accent}55`,
                      },
                    ]}
                  >
                    <Ionicons name={theme.icon} size={normalizeFont(30, width)} color={theme.accent} />
                  </View>

                  <View
                    style={[
                      styles.categoryBadgeSolid,
                      {
                        backgroundColor: `${theme.accent}22`,
                        borderColor: `${theme.accent}55`,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.categoryBadgeText, { color: theme.accent }]}
                    >
                      {topic.category}
                    </Text>
                  </View>

                  <Text style={styles.heroTitleCentered}>{topic.topic}</Text>
                  <Text style={styles.heroHookCentered}>{topic.hook}</Text>
                </LinearGradient>
              )}

              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Ionicons name="book" size={normalizeFont(17, width)} color="#C4B5FD" />
                  <Text style={styles.cardHeading}>The Full Story</Text>
                </View>
                <Text style={styles.cardBody}>{topic.explanation}</Text>
              </View>

              <View style={[styles.card, styles.funFactCard]}>
                <View style={styles.cardHeaderRow}>
                  <Ionicons name="flash" size={normalizeFont(17, width)} color="#FDE68A" />
                  <Text style={[styles.cardHeading, { color: '#FDE68A' }]}>
                    Fun Fact
                  </Text>
                </View>
                <Text style={styles.cardBody}>{topic.funFact}</Text>
              </View>

              <View style={[styles.card, styles.whyCard]}>
                <View style={styles.cardHeaderRow}>
                  <Ionicons name="bulb" size={normalizeFont(17, width)} color="#4ADE80" />
                  <Text style={[styles.cardHeading, { color: '#4ADE80' }]}>
                    Why It Matters
                  </Text>
                </View>
                <Text style={styles.cardBody}>{topic.whyItMatters}</Text>
              </View>

              <View style={styles.ponderCard}>
                <Ionicons
                  name="help-circle"
                  size={normalizeFont(22, width)}
                  color="#A78BFA"
                  style={{ marginBottom: moderateScale(10, width) }}
                />
                <Text style={styles.ponderText}>{topic.ponder}</Text>
              </View>
            </Animated.View>
          )}
        </View>
      </ScrollView>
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

    dateText: {
      marginTop: ms(6),
      color: '#A78BFA',
      fontSize: nf(14),
      fontWeight: '700',
    },

    title: {
      color: '#FFFFFF',
      fontSize: nf(30),
      fontWeight: '900',
      letterSpacing: 0.5,
    },

    subtitle: {
      marginTop: ms(10),
      color: '#94A3B8',
      fontSize: nf(13),
      textAlign: 'center',
      lineHeight: ms(20),
      maxWidth: ms(280),
    },

    divider: {
      height: 1,
      backgroundColor: 'rgba(255,255,255,0.05)',
      marginHorizontal: ms(16),
      marginBottom: ms(20),
    },

    body: {
      paddingHorizontal: ms(12),
    },

    errorCard: {
      backgroundColor: '#102347',
      borderRadius: ms(20),
      padding: ms(28),
      alignItems: 'center',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.06)',
    },

    errorText: {
      color: '#F87171',
      lineHeight: ms(22),
      marginTop: ms(12),
      textAlign: 'center',
      fontSize: nf(14),
    },

    retryButton: {
      marginTop: ms(18),
      backgroundColor: '#8B5CF6',
      paddingVertical: ms(12),
      paddingHorizontal: ms(28),
      borderRadius: ms(14),
    },

    retryButtonText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: nf(14),
    },

    // --- Hero with real photo ---

    heroCard: {
      height: ms(320),
      borderRadius: ms(28),
      overflow: 'hidden',
      marginBottom: ms(18),
    },

    heroImage: {
      borderRadius: ms(28),
    },

    heroScrim: {
      flex: 1,
      justifyContent: 'flex-end',
      padding: ms(22),
    },

    categoryBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: ms(6),
      alignSelf: 'flex-start',
      paddingHorizontal: ms(12),
      paddingVertical: ms(6),
      borderRadius: ms(20),
      borderWidth: 1,
      marginBottom: ms(12),
    },

    categoryBadgeSolid: {
      paddingHorizontal: ms(14),
      paddingVertical: ms(6),
      borderRadius: ms(20),
      borderWidth: 1,
      marginBottom: ms(14),
    },

    categoryBadgeText: {
      fontSize: nf(11),
      fontWeight: '800',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },

    heroTitle: {
      color: '#FFFFFF',
      fontSize: nf(22),
      fontWeight: '800',
      lineHeight: ms(28),
      marginBottom: ms(8),
    },

    heroHook: {
      color: '#E2E8F0',
      fontSize: nf(13.5),
      lineHeight: ms(20),
      fontStyle: 'italic',
    },

    imageCredit: {
      color: 'rgba(255,255,255,0.45)',
      fontSize: nf(10),
      marginTop: ms(12),
    },

    // --- Hero fallback (no image found) ---

    heroCardNoImage: {
      borderRadius: ms(28),
      padding: ms(26),
      alignItems: 'center',
      marginBottom: ms(18),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.08)',
    },

    heroIconWrap: {
      width: ms(64),
      height: ms(64),
      borderRadius: ms(20),
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 1,
      marginBottom: ms(16),
    },

    heroTitleCentered: {
      color: '#FFFFFF',
      fontSize: nf(24),
      fontWeight: '800',
      textAlign: 'center',
      lineHeight: ms(30),
      marginBottom: ms(12),
    },

    heroHookCentered: {
      color: '#CBD5E1',
      fontSize: nf(14.5),
      lineHeight: ms(22),
      textAlign: 'center',
      fontStyle: 'italic',
    },

    card: {
      backgroundColor: '#102347',
      borderRadius: ms(20),
      padding: ms(20),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.06)',
      marginBottom: ms(14),
    },

    funFactCard: {
      borderColor: 'rgba(253,230,138,0.2)',
    },

    whyCard: {
      borderColor: 'rgba(74,222,128,0.2)',
    },

    cardHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: ms(8),
      marginBottom: ms(10),
    },

    cardHeading: {
      color: '#C4B5FD',
      fontWeight: '700',
      fontSize: nf(14),
    },

    cardBody: {
      color: '#E2E8F0',
      fontSize: nf(14.5),
      lineHeight: ms(22),
    },

    ponderCard: {
      backgroundColor: 'rgba(139,92,246,0.1)',
      borderRadius: ms(20),
      padding: ms(22),
      borderWidth: 1,
      borderColor: 'rgba(139,92,246,0.25)',
      marginBottom: ms(20),
      alignItems: 'center',
    },

    ponderText: {
      color: '#E9D5FF',
      fontSize: nf(15.5),
      lineHeight: ms(23),
      textAlign: 'center',
      fontWeight: '600',
      fontStyle: 'italic',
    },
  });
}