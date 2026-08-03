// src/explores/LearnFromNewsScreen.js

import React, {
  useEffect,
  useState,
  useCallback,
  useMemo,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  FlatList,
  Pressable,
  ActivityIndicator,
  RefreshControl,
  Image,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  GROQ_API_KEY,
  GROQ_MODEL,
} from '../config/aiConfig';
import { moderateScale, normalizeFont, useScreenDimensions } from '../utils/responsive';

const CATEGORIES = [
  {
    title: 'AI',
    rssUrl: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml',
  },
  {
    title: 'Technology',
    rssUrl: 'http://feeds.bbci.co.uk/news/technology/rss.xml',
  },
  {
    title: 'Science',
    rssUrl: 'http://feeds.bbci.co.uk/news/science_and_environment/rss.xml',
  },
  {
    title: 'Business',
    rssUrl: 'http://feeds.bbci.co.uk/news/business/rss.xml',
  },
  {
    title: 'Health',
    rssUrl: 'http://feeds.bbci.co.uk/news/health/rss.xml',
  },
  {
    title: 'World',
    rssUrl: 'http://feeds.bbci.co.uk/news/world/rss.xml',
  },
];

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

export default function LearnFromNewsScreen({ navigation }) {
  const { width, height } = useScreenDimensions();
  const styles = useMemo(() => createStyles(width, height), [width, height]);

  const [selectedCategory, setSelectedCategory] = useState(0);
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [knowledgeMap, setKnowledgeMap] = useState({});

  const fetchNews = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const rssUrl = CATEGORIES[selectedCategory].rssUrl;

      const response = await fetch(
        `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(
          rssUrl,
        )}`,
      );

      const json = await response.json();

      if (json?.items && Array.isArray(json.items)) {
        setArticles(json.items);
      } else {
        setArticles([]);
      }
    } catch (err) {
      console.log('News fetch error:', err);
      setError('Unable to fetch news at the moment.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedCategory]);

  useEffect(() => {
    fetchNews();
  }, [fetchNews]);

  useEffect(() => {
    setKnowledgeMap({});
  }, [selectedCategory]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchNews();
  };

  const openArticle = url => {
    navigation.navigate('NewsWebView', { url });
  };

  const extractImageUrl = item => {
    try {
      if (item?.thumbnail) return item.thumbnail;
      if (item?.enclosure?.link) return item.enclosure.link;
      if (item?.enclosure?.url) return item.enclosure.url;
      if (item?.['media:content']?.url) return item['media:content'].url;
      if (item?.['media:thumbnail']?.url) return item['media:thumbnail'].url;

      const contentImage = item?.content?.match(
        /<img[^>]+src=['"]([^'"]+)['"]/i,
      )?.[1];
      if (contentImage) return contentImage;

      const descriptionImage = item?.description?.match(
        /<img[^>]+src=['"]([^'"]+)['"]/i,
      )?.[1];
      if (descriptionImage) return descriptionImage;

      return null;
    } catch (err) {
      return null;
    }
  };

  const getArticleId = item => item.guid || item.link;

  const fetchKnowledge = async item => {
    const id = getArticleId(item);

    setKnowledgeMap(prev => ({
      ...prev,
      [id]: { loading: true, text: '', error: '' },
    }));

    try {
      const cleanDescription = item?.description
        ?.replace(/<[^>]*>/g, '')
        ?.trim();

      const prompt =
        `You're helping someone learn from the news, not just read it.\n\n` +
        `Headline: ${item.title}\n` +
        `Summary: ${cleanDescription || 'N/A'}\n\n` +
        `In 3-4 short sentences, explain the underlying concept, context, or "why it matters" behind this story so a curious reader walks away having learned something — not just a rehash of the headline. Keep it simple and jargon-free.`;

      const response = await fetch(GROQ_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.5,
          max_tokens: 220,
        }),
      });

      const json = await response.json();
      const text = json?.choices?.[0]?.message?.content?.trim();

      if (!text) {
        throw new Error(json?.error?.message || 'Empty response');
      }

      setKnowledgeMap(prev => ({
        ...prev,
        [id]: { loading: false, text, error: '' },
      }));
    } catch (err) {
      console.log('Groq knowledge error:', err);

      setKnowledgeMap(prev => ({
        ...prev,
        [id]: {
          loading: false,
          text: '',
          error: 'Could not generate an insight. Tap to retry.',
        },
      }));
    }
  };

  const dismissKnowledge = item => {
    const id = getArticleId(item);

    setKnowledgeMap(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const renderArticle = ({ item }) => {
    const imageUrl = extractImageUrl(item);

    const cleanDescription = item?.description
      ?.replace(/<[^>]*>/g, '')
      ?.replace(item.title, '')
      ?.trim();

    const id = getArticleId(item);
    const knowledge = knowledgeMap[id];

    return (
      <View style={styles.card}>
        {imageUrl ? (
          <Image
            source={{ uri: imageUrl }}
            style={styles.image}
            resizeMode="cover"
            onError={() => console.log('Image failed:', imageUrl)}
          />
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.placeholderText}>News Image</Text>
          </View>
        )}

        <View style={styles.cardContent}>
          <Text style={styles.articleTitle} numberOfLines={3}>
            {item.title}
          </Text>

          <Text style={styles.articleDesc} numberOfLines={4}>
            {cleanDescription || 'Tap Read to view the complete article.'}
          </Text>

          {knowledge?.loading && (
            <View style={styles.knowledgeBox}>
              <ActivityIndicator size="small" color="#8B5CF6" />
              <Text style={styles.knowledgeLoadingText}>
                Digging up the insight...
              </Text>
            </View>
          )}

          {knowledge?.text && (
            <View style={styles.knowledgeBox}>
              <View style={styles.knowledgeHeader}>
                <Text style={styles.knowledgeLabel}>💡 What to learn</Text>

                <Pressable
                  hitSlop={8}
                  onPress={() => dismissKnowledge(item)}
                  style={styles.backButton}
                >
                  <Text style={styles.backButtonText}>← Back</Text>
                </Pressable>
              </View>

              <Text style={styles.knowledgeText}>{knowledge.text}</Text>
            </View>
          )}

          {knowledge?.error && (
            <Pressable
              onPress={() => fetchKnowledge(item)}
              style={styles.knowledgeBox}
            >
              <Text style={styles.knowledgeErrorText}>{knowledge.error}</Text>
            </Pressable>
          )}

          <View style={styles.bottomRow}>
            <Text style={styles.source} numberOfLines={1}>
              {item.author || 'BBC News'}
            </Text>

            <View style={styles.buttonRow}>
              {!knowledge?.text && !knowledge?.loading && (
                <Pressable
                  style={[styles.readButton, styles.learnButton]}
                  onPress={() => fetchKnowledge(item)}
                >
                  <Text style={styles.readButtonText}>Learn</Text>
                </Pressable>
              )}

              <Pressable
                style={styles.readButton}
                onPress={() => openArticle(item.link)}
              >
                <Text style={styles.readButtonText}>Read</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <StatusBar backgroundColor="#061128" barStyle="light-content" />

      <View style={styles.header}>
        <Text style={styles.title}>Learn From News</Text>

        <Text style={styles.dateText}>
          {new Date().toLocaleDateString('en-IN', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })}
        </Text>

        <Text style={styles.subtitle}>
          Stay informed and turn today's headlines into knowledge.
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabsContainer}
      >
        {CATEGORIES.map((category, index) => (
          <Pressable
            key={category.title}
            style={[
              styles.tab,
              selectedCategory === index && styles.activeTab,
            ]}
            onPress={() => setSelectedCategory(index)}
          >
            <Text
              style={[
                styles.tabText,
                selectedCategory === index && styles.activeTabText,
              ]}
            >
              {category.title}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.divider} />

      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color="#8B5CF6" />
          <Text style={styles.loadingText}>Fetching today's news...</Text>
        </View>
      ) : error ? (
        <View style={styles.loader}>
          <Text style={styles.errorText}>{error}</Text>

          <Pressable style={styles.retryButton} onPress={fetchNews}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={articles}
          renderItem={renderArticle}
          keyExtractor={(item, index) =>
            item.guid || item.link || index.toString()
          }
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#8B5CF6"
            />
          }
        />
      )}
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
      maxWidth: ms(300),
    },

    tabsContainer: {
      paddingHorizontal: ms(16),
      paddingBottom: ms(16),
    },

    tab: {
      height: ms(38),
      paddingHorizontal: ms(18),
      borderRadius: ms(19),
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: ms(10),
      backgroundColor: '#122240',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.05)',
    },

    activeTab: {
      backgroundColor: '#8B5CF6',
    },

    tabText: {
      color: '#AAB8D4',
      fontSize: nf(13),
      fontWeight: '700',
    },

    activeTabText: {
      color: '#FFFFFF',
    },

    divider: {
      height: 1,
      backgroundColor: 'rgba(255,255,255,0.05)',
      marginHorizontal: ms(16),
      marginBottom: ms(16),
    },

    listContent: {
      paddingHorizontal: ms(16),
      paddingBottom: ms(40),
    },

    card: {
      backgroundColor: '#102347',
      borderRadius: ms(22),
      overflow: 'hidden',
      marginBottom: ms(18),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.05)',
    },

    image: {
      width: '100%',
      height: ms(220),
      backgroundColor: '#122240',
    },

    placeholder: {
      width: '100%',
      height: ms(220),
      backgroundColor: '#122240',
      justifyContent: 'center',
      alignItems: 'center',
    },

    placeholderText: {
      color: '#94A3B8',
      fontWeight: '600',
      fontSize: nf(14),
    },

    cardContent: {
      padding: ms(16),
    },

    articleTitle: {
      color: '#FFFFFF',
      fontSize: nf(18),
      fontWeight: '800',
      lineHeight: ms(26),
    },

    articleDesc: {
      marginTop: ms(10),
      color: '#94A3B8',
      fontSize: nf(13),
      lineHeight: ms(20),
    },

    knowledgeBox: {
      marginTop: ms(14),
      backgroundColor: 'rgba(139,92,246,0.1)',
      borderRadius: ms(14),
      padding: ms(12),
      borderWidth: 1,
      borderColor: 'rgba(139,92,246,0.25)',
      flexDirection: 'row',
      alignItems: 'flex-start',
      flexWrap: 'wrap',
    },

    knowledgeHeader: {
      width: '100%',
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: ms(6),
    },

    knowledgeLabel: {
      color: '#A78BFA',
      fontSize: nf(12),
      fontWeight: '800',
    },

    backButton: {
      paddingHorizontal: ms(8),
      paddingVertical: ms(2),
    },

    backButtonText: {
      color: '#94A3B8',
      fontSize: nf(12),
      fontWeight: '700',
    },

    knowledgeText: {
      color: '#E2E8F0',
      fontSize: nf(13),
      lineHeight: ms(19),
    },

    knowledgeLoadingText: {
      marginLeft: ms(8),
      color: '#94A3B8',
      fontSize: nf(13),
    },

    knowledgeErrorText: {
      color: '#EF4444',
      fontSize: nf(12),
      fontWeight: '600',
    },

    bottomRow: {
      marginTop: ms(18),
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },

    buttonRow: {
      flexDirection: 'row',
    },

    source: {
      flex: 1,
      color: '#8B5CF6',
      fontSize: nf(12),
      fontWeight: '700',
      marginRight: ms(12),
    },

    readButton: {
      backgroundColor: '#8B5CF6',
      paddingHorizontal: ms(18),
      paddingVertical: ms(10),
      borderRadius: ms(14),
    },

    learnButton: {
      backgroundColor: '#122240',
      borderWidth: 1,
      borderColor: '#8B5CF6',
      marginRight: ms(8),
    },

    readButtonText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: nf(13),
    },

    loader: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },

    loadingText: {
      marginTop: ms(14),
      color: '#94A3B8',
      fontSize: nf(14),
    },

    errorText: {
      color: '#EF4444',
      marginBottom: ms(20),
      fontSize: nf(14),
    },

    retryButton: {
      backgroundColor: '#8B5CF6',
      paddingHorizontal: ms(20),
      paddingVertical: ms(12),
      borderRadius: ms(12),
    },

    retryText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: nf(14),
    },
  });
}