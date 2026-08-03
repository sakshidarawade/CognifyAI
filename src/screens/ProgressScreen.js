// screens/ProgressScreen.js

import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  useWindowDimensions,
  PixelRatio,
  StatusBar,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';

import { getStudyHistoryByTool } from '../services/studyHistoryService';
import { getUserChatSessions } from '../services/chatServices';

import BackArrowIcon from '../assests/icons/back_arrow.svg';
import ProgressIcon from '../assests/icons/progress.svg';
import NewChatIcon from '../assests/icons/new_chat.svg';
import SummaryIcon from '../assests/icons/summary.svg';
import NotesIcon from '../assests/icons/notes.svg';
import FlashcardsIcon from '../assests/icons/flashcards.svg';
import QuizIcon from '../assests/icons/quiz.svg';
import FillBlanksIcon from '../assests/icons/fillblanks.svg';
import WebIcon from '../assests/icons/web.svg';

// Single theme, matching every other screen in the app.
const THEME = '#6366F1';
const BG = '#0F172A';
const CARD_BG = '#1E293B';
const BORDER = '#2A3548';

// ------------------------------------------------------------------
// SCALING HELPERS — same clamped moderate-scale approach used across
// the app (History screens, ChatScreen, SplashScreen, SmartViewer,
// Dashboard).
// ------------------------------------------------------------------
const guidelineBaseWidth = 375;
const MIN_SCALE_WIDTH = 320;
const MAX_SCALE_WIDTH = 480;

const getEffectiveWidth = (windowWidth) => {
  if (windowWidth < MIN_SCALE_WIDTH) return MIN_SCALE_WIDTH;
  if (windowWidth > MAX_SCALE_WIDTH) return MAX_SCALE_WIDTH;
  return windowWidth;
};

const scale = (size, windowWidth) =>
  (getEffectiveWidth(windowWidth) / guidelineBaseWidth) * size;

const moderateScale = (size, windowWidth, factor = 0.35) =>
  size + (scale(size, windowWidth) - size) * factor;

const normalizeFont = (size, windowWidth) => {
  const newSize = moderateScale(size, windowWidth, 0.3);
  return Math.round(PixelRatio.roundToNearestPixel(newSize));
};

// Keeps the pull-to-refresh spinner visible for at least this long so
// it never just flashes on a fast connection — same pattern used
// across History/Chat/Dashboard.
const MIN_REFRESH_VISIBLE_MS = 500;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Same tool-type keys your History screens already use — this screen
// reads the exact same records, just counts them instead of listing
// them. Route names match what HistoryListScreen expects as params.
const TOOLS = [
  { toolType: 'summary', label: 'Summaries', Icon: SummaryIcon },
  { toolType: 'notes', label: 'Notes', Icon: NotesIcon },
  { toolType: 'flashcards', label: 'Flashcards', Icon: FlashcardsIcon },
  { toolType: 'quiz', label: 'Quiz', Icon: QuizIcon },
  { toolType: 'fill_blanks', label: 'Fill in the Blanks', Icon: FillBlanksIcon },
  { toolType: 'web_sources', label: 'Web Sources', Icon: WebIcon },
];

export default function ProgressScreen({ navigation }) {
  const { width } = useWindowDimensions();
  const s = (size) => moderateScale(size, width);
  const f = (size) => normalizeFont(size, width);

  const [counts, setCounts] = useState(null); // { summary: 4, notes: 2, ... }
  const [chatCount, setChatCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const inFlightRef = useRef(false);

  const loadStats = useCallback(async ({ isManualRefresh = false } = {}) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    const startedAt = Date.now();
    try {
      setError(null);

      // One call per tool type, in parallel, plus chat sessions —
      // reusing the exact same services your History/Chat screens
      // already call, just reading `.length` instead of rendering
      // the full list.
      const [toolResults, chatSessions] = await Promise.all([
        Promise.all(
          TOOLS.map((tool) =>
            getStudyHistoryByTool(tool.toolType).catch((e) => {
              console.log(`Progress: failed to load ${tool.toolType}`, e);
              return [];
            }),
          ),
        ),
        getUserChatSessions('chat').catch((e) => {
          console.log('Progress: failed to load chat sessions', e);
          return [];
        }),
      ]);

      const nextCounts = {};
      TOOLS.forEach((tool, index) => {
        nextCounts[tool.toolType] = (toolResults[index] || []).length;
      });

      if (isManualRefresh) {
        const elapsed = Date.now() - startedAt;
        if (elapsed < MIN_REFRESH_VISIBLE_MS) {
          await wait(MIN_REFRESH_VISIBLE_MS - elapsed);
        }
      }

      setCounts(nextCounts);
      setChatCount((chatSessions || []).length);
    } catch (e) {
      console.log('Progress: load stats error', e);
      setError('Failed to load your progress.');
    } finally {
      setLoading(false);
      setRefreshing(false);
      inFlightRef.current = false;
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadStats();
    }, [loadStats]),
  );

  const handleRefresh = () => {
    setRefreshing(true);
    loadStats({ isManualRefresh: true });
  };

  const openToolHistory = (toolType, label) => {
    navigation.navigate('HistoryListScreen', { toolType, label });
  };

  const totalGenerated = counts
    ? Object.values(counts).reduce((sum, n) => sum + n, 0)
    : 0;

  const mostUsedTool = counts
    ? TOOLS.reduce(
        (best, tool) => {
          const count = counts[tool.toolType] || 0;
          if (!best || count > best.count) return { ...tool, count };
          return best;
        },
        null,
      )
    : null;

  // --- Sizing ---
  const horizontalPadding = width * 0.045;
  const headerTitleSize = f(17);
  const backIconSize = f(18);

  const heroNumberSize = f(38);
  const heroLabelSize = f(13);

  const cardGap = s(10);
  const statCardRadius = s(14);
  const statCardPadding = s(14);
  const statIconBadge = s(38);
  const statIconSize = f(18);
  const statCountSize = f(20);
  const statLabelSize = f(12);

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: BG }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={THEME} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: BG }}>
      <StatusBar barStyle="light-content" backgroundColor={BG} translucent={Platform.OS === 'android' ? false : undefined} />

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
        <Pressable onPress={() => navigation.goBack()} hitSlop={s(10)} style={{ paddingRight: s(12) }}>
          <BackArrowIcon width={backIconSize} height={backIconSize} />
        </Pressable>
        <Text style={{ color: '#FFFFFF', fontSize: headerTitleSize, fontWeight: '700' }}>Progress</Text>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: horizontalPadding,
          paddingTop: s(8),
          paddingBottom: s(28),
          flexGrow: 1,
        }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={THEME}
            colors={[THEME]}
            progressBackgroundColor={CARD_BG}
          />
        }
      >
        {error ? (
          <View
            style={{
              backgroundColor: CARD_BG,
              borderRadius: s(14),
              padding: s(16),
              borderWidth: 1,
              borderColor: BORDER,
              alignItems: 'center',
              marginTop: s(10),
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: f(14), fontWeight: '600', textAlign: 'center' }}>{error}</Text>
            <Text style={{ color: '#94A3B8', fontSize: f(12.5), marginTop: s(6), textAlign: 'center' }}>
              Pull down to try again.
            </Text>
          </View>
        ) : (
          <>
            {/* HERO — total generated across every tool */}
            <View
              style={{
                backgroundColor: CARD_BG,
                borderRadius: s(18),
                padding: s(20),
                borderWidth: 1,
                borderColor: BORDER,
                alignItems: 'center',
                marginTop: s(10),
              }}
            >
              <View
                style={{
                  width: s(48),
                  height: s(48),
                  borderRadius: s(24),
                  backgroundColor: `${THEME}22`,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: s(12),
                }}
              >
                <ProgressIcon width={f(22)} height={f(22)} />
              </View>

              <Text style={{ color: '#FFFFFF', fontSize: heroNumberSize, fontWeight: '800' }}>
                {totalGenerated}
              </Text>
              <Text style={{ color: '#94A3B8', fontSize: heroLabelSize, marginTop: s(4), textAlign: 'center' }}>
                {totalGenerated === 1 ? 'study item generated' : 'study items generated'}
              </Text>

              {mostUsedTool && mostUsedTool.count > 0 && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    marginTop: s(14),
                    paddingHorizontal: s(12),
                    paddingVertical: s(6),
                    borderRadius: s(20),
                    backgroundColor: `${THEME}18`,
                  }}
                >
                  <mostUsedTool.Icon width={f(13)} height={f(13)} style={{ marginRight: s(6) }} />
                  <Text style={{ color: THEME, fontSize: f(12), fontWeight: '600' }}>
                    Most used: {mostUsedTool.label}
                  </Text>
                </View>
              )}
            </View>

            {/* CHAT SESSIONS — separate from study-tool generation */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: CARD_BG,
                borderRadius: s(14),
                padding: s(14),
                borderWidth: 1,
                borderColor: BORDER,
                marginTop: s(14),
              }}
            >
              <View
                style={{
                  width: statIconBadge,
                  height: statIconBadge,
                  borderRadius: statIconBadge / 2,
                  backgroundColor: `${THEME}22`,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: s(12),
                }}
              >
                <NewChatIcon width={statIconSize} height={statIconSize} />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={{ color: '#FFFFFF', fontSize: f(14), fontWeight: '700' }}>{chatCount}</Text>
                <Text style={{ color: '#94A3B8', fontSize: f(11.5), marginTop: s(2) }}>
                  {chatCount === 1 ? 'chat started' : 'chats started'}
                </Text>
              </View>
            </View>

            {/* PER-TOOL BREAKDOWN — tap any card to see that tool's History list */}
            <Text
              style={{
                color: '#64748B',
                fontSize: f(11),
                fontWeight: '600',
                marginTop: s(20),
                marginBottom: s(10),
                marginLeft: s(2),
              }}
            >
              BY TOOL
            </Text>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -cardGap / 2 }}>
              {TOOLS.map((tool) => {
                const count = counts?.[tool.toolType] || 0;
                const Icon = tool.Icon;

                return (
                  <Pressable
                    key={tool.toolType}
                    onPress={() => openToolHistory(tool.toolType, tool.label)}
                    style={({ pressed }) => ({
                      width: '50%',
                      paddingHorizontal: cardGap / 2,
                      marginBottom: cardGap,
                      opacity: pressed ? 0.8 : 1,
                    })}
                  >
                    <View
                      style={{
                        backgroundColor: CARD_BG,
                        borderRadius: statCardRadius,
                        padding: statCardPadding,
                        borderWidth: 1,
                        borderColor: BORDER,
                      }}
                    >
                      <View
                        style={{
                          width: statIconBadge,
                          height: statIconBadge,
                          borderRadius: statIconBadge / 2,
                          backgroundColor: `${THEME}18`,
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginBottom: s(10),
                        }}
                      >
                        <Icon width={statIconSize} height={statIconSize} />
                      </View>

                      <Text style={{ color: '#FFFFFF', fontSize: statCountSize, fontWeight: '800' }}>
                        {count}
                      </Text>
                      <Text
                        style={{ color: '#94A3B8', fontSize: statLabelSize, marginTop: s(2) }}
                        numberOfLines={1}
                      >
                        {tool.label}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {/* EMPTY STATE — nothing generated yet */}
            {totalGenerated === 0 && (
              <View
                style={{
                  alignItems: 'center',
                  marginTop: s(10),
                  paddingHorizontal: s(10),
                }}
              >
                <Text style={{ color: '#94A3B8', fontSize: f(12.5), textAlign: 'center', lineHeight: f(12.5) * 1.5 }}>
                  Nothing generated yet — head to Chat to upload notes or paste a topic and create your first
                  summary, quiz, or flashcard set.
                </Text>

                <Pressable
                  onPress={() => navigation.navigate('Chat')}
                  style={({ pressed }) => ({
                    marginTop: s(14),
                    backgroundColor: THEME,
                    paddingVertical: s(12),
                    paddingHorizontal: s(24),
                    borderRadius: s(12),
                    opacity: pressed ? 0.85 : 1,
                  })}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: f(13.5) }}>Go to Chat</Text>
                </Pressable>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}