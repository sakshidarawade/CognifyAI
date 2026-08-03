// screens/HistoryListScreen.js

import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  Pressable,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  useWindowDimensions,
  PixelRatio,
  StatusBar,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';

import { getStudyHistoryByTool } from '../services/studyHistoryService';

import BackArrowIcon from '../assests/icons/back_arrow.svg';
import SummaryIcon from '../assests/icons/summary.svg';
import NotesIcon from '../assests/icons/notes.svg';
import FlashcardsIcon from '../assests/icons/flashcards.svg';
import QuizIcon from '../assests/icons/quiz.svg';
import FillBlanksIcon from '../assests/icons/fillblanks.svg';
import WebIcon from '../assests/icons/web.svg';

// ------------------------------------------------------------------
// THEME
// ------------------------------------------------------------------
const THEME = {
  bg: '#0F172A',
  card: '#1E293B',
  cardBorder: '#2A3548',
  primary: '#6366F1',
  textPrimary: '#FFFFFF',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  chevron: '#475569',
};

// ------------------------------------------------------------------
// SCALING HELPERS
// Same damping-factor approach as HistoryScreen.js, but clamped so
// tablet-sized emulators / foldables / split-screen windows don't
// blow every dimension out of proportion. Real phones (S22, Pixel
// emulators, small/large Android phones) all fall inside the clamp
// range and scale exactly as before.
// ------------------------------------------------------------------
const guidelineBaseWidth = 375;
const MIN_SCALE_WIDTH = 320; // smallest phones (e.g. small Android/iPhone SE-class)
const MAX_SCALE_WIDTH = 480; // clamp so tablets/large emulators don't oversize text/spacing

const getEffectiveWidth = (windowWidth) => {
  'worklet';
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

const ICON_BY_TOOL = {
  summary: SummaryIcon,
  notes: NotesIcon,
  flashcards: FlashcardsIcon,
  quiz: QuizIcon,
  fill_blanks: FillBlanksIcon,
  web_sources: WebIcon,
};

// Same single accent color for every tool, matching HistoryDetailScreen —
// one consistent brand color across badges/text instead of a different
// hue per tool.
const ACCENT_BY_TOOL = {
  summary: THEME.primary,
  notes: THEME.primary,
  flashcards: THEME.primary,
  quiz: THEME.primary,
  fill_blanks: THEME.primary,
  web_sources: THEME.primary,
};

// Human-readable source label — same categories your resolveSourceText()
// in ChatScreen.js already produces (upload/paste/record), plus the
// finer sourceType saved by studyService.js (youtube/website/text).
const SOURCE_BADGE_LABEL = {
  youtube: 'YouTube',
  website: 'Website',
  text: 'Text',
};

// Formats a date the same way the design doc showed: "Today • 2:45 PM",
// "Yesterday", or a short date for anything older.
const formatRelativeDate = (isoString) => {
  const date = new Date(isoString);
  const now = new Date();

  const isToday = date.toDateString() === now.toDateString();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  const time = date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

  if (isToday) return `Today • ${time}`;
  if (isYesterday) return `Yesterday • ${time}`;

  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
};

// Strips the response down to a short 2-3 line preview. `response` is
// stored as-is from whatever the tool returned — a plain string for
// summary/notes, but an array/object for flashcards/quiz/blanks — so
// this normalizes whatever shape it finds into readable preview text.
const getPreviewText = (response) => {
  if (!response) return '';

  let parsed = response;

  if (typeof response === 'string') {
    // Might be a plain string (summary/notes) OR a JSON-stringified
    // array/object (flashcards/quiz/blanks) depending on toolType —
    // saveHistory() always stores response as JSON.stringify(...).
    try {
      parsed = JSON.parse(response);
    } catch {
      parsed = response; // genuinely plain text
    }
  }

  if (typeof parsed === 'string') {
    return parsed;
  }

  if (Array.isArray(parsed)) {
    // Flashcards/quiz/blanks: pull the first item's most relevant text
    // field so the preview shows something meaningful, not "[object]".
    const first = parsed[0];
    if (!first) return '';
    return (
      first.question ||
      first.front ||
      first.text ||
      first.title ||
      JSON.stringify(first)
    );
  }

  if (typeof parsed === 'object') {
    return parsed.summary || parsed.text || JSON.stringify(parsed);
  }

  return String(parsed);
};

// Keeps a pull-to-refresh spinner visible for at least this long so it
// never just "flashes" on fast connections/emulators — makes the
// refresh feel real even when the fetch resolves in a few ms.
const MIN_REFRESH_VISIBLE_MS = 500;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function HistoryListScreen({ navigation, route }) {
  const { toolType, label } = route.params;
  const { width, height } = useWindowDimensions();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Guards against overlapping loads (e.g. focus-refetch firing while a
  // manual pull-to-refresh is still in flight) so state updates can't
  // race and leave the spinner stuck or the list showing stale data.
  const inFlightRef = useRef(false);

  const Icon = ICON_BY_TOOL[toolType];
  const accent = ACCENT_BY_TOOL[toolType] || THEME.primary;

  const loadItems = useCallback(
    async ({ isManualRefresh = false } = {}) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;

      const startedAt = Date.now();
      try {
        setError(null);
        const result = await getStudyHistoryByTool(toolType);

        // Manual pull-to-refresh: guarantee a minimum visible spinner
        // time so the gesture always *feels* like it did something,
        // even when the request comes back near-instantly.
        if (isManualRefresh) {
          const elapsed = Date.now() - startedAt;
          if (elapsed < MIN_REFRESH_VISIBLE_MS) {
            await wait(MIN_REFRESH_VISIBLE_MS - elapsed);
          }
        }

        setItems(result || []);
      } catch (e) {
        console.log('Load history list error:', e);
        setError('Failed to load history.');
      } finally {
        setLoading(false);
        setRefreshing(false);
        inFlightRef.current = false;
      }
    },
    [toolType],
  );

  useFocusEffect(
    useCallback(() => {
      loadItems();
    }, [loadItems]),
  );

  const handleRefresh = () => {
    setRefreshing(true);
    loadItems({ isManualRefresh: true });
  };

  const openDetail = (documentId) => {
    navigation.navigate('HistoryDetailScreen', { documentId, toolType, label });
  };

  // --- Sizing ---
  const s = (size) => moderateScale(size, width);
  const f = (size) => normalizeFont(size, width);

  const horizontalPadding = width * 0.045;
  const cardGap = s(10);
  const cardPaddingV = s(12);
  const cardPaddingH = s(14);
  const cardRadius = s(14);
  const badgeIconSize = f(12);
  const titleSize = f(14.5);
  const metaSize = f(11);
  const previewSize = f(12.5);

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
            color: THEME.textPrimary,
            fontSize: titleSize + 2,
            fontWeight: '700',
            textAlign: 'center',
          }}
        >
          {error || `No ${label?.toLowerCase() || 'items'} yet`}
        </Text>
        <Text
          style={{
            color: THEME.textSecondary,
            fontSize: metaSize + 1,
            textAlign: 'center',
            marginTop: s(6),
            lineHeight: (metaSize + 1) * 1.5,
          }}
        >
          {error
            ? 'Pull down to try again.'
            : `Generated ${label?.toLowerCase() || 'results'} will show up here.`}
        </Text>
      </View>
    );
  };

  const renderCard = ({ item }) => {
    const preview = getPreviewText(item.response);
    const sourceLabel = SOURCE_BADGE_LABEL[item.sourceType] || 'Text';

    return (
      <Pressable
        onPress={() => openDetail(item.$id)}
        style={({ pressed }) => ({
          backgroundColor: THEME.card,
          borderRadius: cardRadius,
          paddingVertical: cardPaddingV,
          paddingHorizontal: cardPaddingH,
          marginBottom: cardGap,
          borderWidth: 1,
          borderColor: THEME.cardBorder,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        {/* TITLE ROW */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Text
            style={{
              color: THEME.textPrimary,
              fontSize: titleSize,
              fontWeight: '600',
              flex: 1,
              marginRight: s(8),
            }}
            numberOfLines={1}
          >
            {item.title || 'Untitled'}
          </Text>

          <Text style={{ color: THEME.chevron, fontSize: f(16) }}>›</Text>
        </View>

        {/* META ROW: source badge + date */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            marginTop: s(6),
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: `${accent}22`,
              borderRadius: s(6),
              paddingHorizontal: s(7),
              paddingVertical: s(2),
              marginRight: s(8),
            }}
          >
            {Icon ? (
              <Icon
                width={badgeIconSize}
                height={badgeIconSize}
                style={{ marginRight: s(4) }}
              />
            ) : null}
            <Text style={{ color: accent, fontSize: metaSize, fontWeight: '600' }}>
              {sourceLabel}
            </Text>
          </View>

          <Text style={{ color: THEME.textMuted, fontSize: metaSize }}>
            {formatRelativeDate(item.$createdAt)}
          </Text>
        </View>

        {/* PREVIEW */}
        {!!preview && (
          <Text
            style={{
              color: THEME.textSecondary,
              fontSize: previewSize,
              marginTop: s(8),
              lineHeight: previewSize * 1.4,
            }}
            numberOfLines={2}
          >
            {preview}
          </Text>
        )}
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: THEME.bg }}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={THEME.bg}
        translucent={Platform.OS === 'android' ? false : undefined}
      />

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
          style={{ paddingRight: s(10) }}
        >
          <BackArrowIcon width={f(18)} height={f(18)} />
        </Pressable>

        <Text
          style={{
            color: THEME.textPrimary,
            fontSize: f(17),
            fontWeight: '700',
          }}
        >
          {label || 'History'}
        </Text>
      </View>

      {/* CONTENT */}
      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={THEME.primary} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.$id}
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
              tintColor={THEME.primary}
              colors={[THEME.primary]}
              progressBackgroundColor={THEME.card}
            />
          }
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}