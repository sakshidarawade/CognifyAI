// screens/HistoryScreen.js

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  Pressable,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  useWindowDimensions,
  PixelRatio,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';

import { getHistoryCounts } from '../services/studyHistoryService';

import BackArrowIcon from '../assests/icons/back_arrow.svg';
import SummaryIcon from '../assests/icons/summary.svg';
import NotesIcon from '../assests/icons/notes.svg';
import FlashcardsIcon from '../assests/icons/flashcards.svg';
import QuizIcon from '../assests/icons/quiz.svg';
import FillBlanksIcon from '../assests/icons/fillblanks.svg';
import WebIcon from '../assests/icons/web.svg';

// Single theme color + background across every History screen.
const THEME = '#6366F1';
const BG = '#0F172A';
const CARD_BG = '#1E293B';
const BORDER = '#2A3548';

// ------------------------------------------------------------------
// SCALING HELPERS — relative to device width/density, no fixed px.
// ------------------------------------------------------------------
const guidelineBaseWidth = 375;

const scale = (size, windowWidth) => (windowWidth / guidelineBaseWidth) * size;

const moderateScale = (size, windowWidth, factor = 0.35) =>
  size + (scale(size, windowWidth) - size) * factor;

const normalizeFont = (size, windowWidth) => {
  const newSize = moderateScale(size, windowWidth, 0.3);
  return Math.round(PixelRatio.roundToNearestPixel(newSize));
};

// ------------------------------------------------------------------
// TOOL CATEGORY CONFIG — accent colors removed, single THEME used
// for every card's icon badge / left stripe now.
// ------------------------------------------------------------------
const HISTORY_CATEGORIES = [
  {
    toolType: 'summary',
    label: 'Summary',
    Icon: SummaryIcon,
    unit: 'saved summaries',
  },
  {
    toolType: 'notes',
    label: 'Notes',
    Icon: NotesIcon,
    unit: 'note sets',
  },
  {
    toolType: 'flashcards',
    label: 'Flashcards',
    Icon: FlashcardsIcon,
    unit: 'decks',
  },
  {
    toolType: 'quiz',
    label: 'Quiz',
    Icon: QuizIcon,
    unit: 'quizzes',
  },
  {
    toolType: 'fill_blanks',
    label: 'Fill in the Blanks',
    Icon: FillBlanksIcon,
    unit: 'exercises',
  },
  {
    toolType: 'web_sources',
    label: 'Web Sources',
    Icon: WebIcon,
    unit: 'searches',
  },
];

export default function HistoryScreen({ navigation }) {
  const { width, height } = useWindowDimensions();

  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadCounts = useCallback(async () => {
    try {
      setError(null);
      const result = await getHistoryCounts();
      setCounts(result || {});
    } catch (e) {
      console.log('Load history counts error:', e);
      setError('Failed to load history.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadCounts();
    }, [loadCounts]),
  );

  const handleRefresh = () => {
    setRefreshing(true);
    loadCounts();
  };

  const openList = (toolType, label) => {
    navigation.navigate('HistoryListScreen', { toolType, label });
  };

  // --- Derived sizing — compact, capped, adaptive ---
  const s = (size) => moderateScale(size, width);
  const f = (size) => normalizeFont(size, width);

  const horizontalPadding = width * 0.045;
  const cardGap = s(10);
  const cardPaddingV = s(12);
  const cardPaddingH = s(14);
  const cardRadius = s(14);
  const iconBadgeSize = s(38);
  const iconSize = f(18);
  const titleSize = f(14.5);
  const subtitleSize = f(11.5);
  const chevronSize = f(16);
  const backIconSize = f(18);

  const renderEmpty = () => {
    if (loading) return null;
    return (
      <View
        style={{
          alignItems: 'center',
          paddingTop: height * 0.12,
          paddingHorizontal: horizontalPadding,
        }}
      >
        <Text
          style={{
            color: '#FFFFFF',
            fontSize: titleSize + 2,
            fontWeight: '700',
            textAlign: 'center',
          }}
        >
          {error || 'No history yet'}
        </Text>
        <Text
          style={{
            color: '#94A3B8',
            fontSize: subtitleSize + 1,
            textAlign: 'center',
            marginTop: s(6),
            lineHeight: (subtitleSize + 1) * 1.5,
          }}
        >
          {error
            ? 'Pull down to try again.'
            : 'Generate a summary, quiz, or flashcards to see them here.'}
        </Text>
      </View>
    );
  };

  const renderCard = ({ item }) => {
    const count = counts[item.toolType] ?? 0;
    const { Icon } = item;

    return (
      <Pressable
        onPress={() => openList(item.toolType, item.label)}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: CARD_BG,
          borderRadius: cardRadius,
          paddingVertical: cardPaddingV,
          paddingHorizontal: cardPaddingH,
          marginBottom: cardGap,
          borderWidth: 1,
          borderColor: BORDER,
          opacity: pressed ? 0.85 : 1,
          borderLeftWidth: s(3),
          borderLeftColor: THEME,
        })}
      >
        {/* ICON BADGE — icon rendered as-is, no fill override */}
        <View
          style={{
            width: iconBadgeSize,
            height: iconBadgeSize,
            borderRadius: iconBadgeSize / 2,
            backgroundColor: `${THEME}22`,
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: s(12),
          }}
        >
          <Icon width={iconSize} height={iconSize} />
        </View>

        {/* TEXT */}
        <View style={{ flex: 1 }}>
          <Text
            style={{
              color: '#FFFFFF',
              fontSize: titleSize,
              fontWeight: '600',
            }}
            numberOfLines={1}
          >
            {item.label}
          </Text>
          <Text
            style={{
              color: '#94A3B8',
              fontSize: subtitleSize,
              marginTop: s(2),
            }}
          >
            {count} {item.unit}
          </Text>
        </View>

        {/* CHEVRON */}
        <Text
          style={{
            color: THEME,
            fontSize: chevronSize,
            marginLeft: s(6),
            fontWeight: '700',
          }}
        >
          ›
        </Text>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: BG }}>
      {/* HEADER */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: horizontalPadding,
          paddingTop: s(6),
          paddingBottom: s(4),
        }}
      >
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={s(10)}
          style={{ paddingRight: s(12) }}
        >
          <BackArrowIcon width={backIconSize} height={backIconSize} fill="#FFFFFF" />
        </Pressable>

        <Text
          style={{
            color: '#FFFFFF',
            fontSize: f(17),
            fontWeight: '700',
          }}
        >
          History
        </Text>
      </View>

      {/* CONTENT */}
      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={THEME} />
        </View>
      ) : (
        <FlatList
          data={HISTORY_CATEGORIES}
          keyExtractor={(item) => item.toolType}
          renderItem={renderCard}
          contentContainerStyle={{
            paddingHorizontal: horizontalPadding,
            paddingTop: s(6),
            paddingBottom: height * 0.12,
            flexGrow: 1,
          }}
          ListEmptyComponent={renderEmpty}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={THEME}
              colors={[THEME]}
            />
          }
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}