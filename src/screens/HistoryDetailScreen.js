// screens/HistoryDetailScreen.js

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Alert,
  useWindowDimensions,
  PixelRatio,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Clipboard from '@react-native-clipboard/clipboard'; // adjust if you use a different clipboard lib

import {
  getStudyHistoryItem,
  deleteStudyHistory,
} from '../services/studyHistoryService';

import BackArrowIcon from '../assests/icons/back_arrow.svg';
import CopyIcon from '../assests/icons/copy.svg';
import ShareIcon from '../assests/icons/share.svg';
import DeleteIcon from '../assests/icons/delete.svg';
import SummaryIcon from '../assests/icons/summary.svg';
import NotesIcon from '../assests/icons/notes.svg';
import FlashcardsIcon from '../assests/icons/flashcards.svg';
import QuizIcon from '../assests/icons/quiz.svg';
import FillBlanksIcon from '../assests/icons/fillblanks.svg';
import WebIcon from '../assests/icons/web.svg';

// Single theme color + background across every History screen.
const THEME = '#6366F1';
const BG = '#0F172A';
const CARD_BG = '#1E293B'; // one step up from BG, keeps cards readable against it
const BORDER = '#2A3548';

// ------------------------------------------------------------------
// SCALING HELPERS
// ------------------------------------------------------------------
const guidelineBaseWidth = 375;

const scale = (size, windowWidth) => (windowWidth / guidelineBaseWidth) * size;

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

const SOURCE_BADGE_LABEL = {
  youtube: 'YouTube',
  website: 'Website',
  text: 'Text',
};

const formatFullDate = (isoString) => {
  const date = new Date(isoString);
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

const getDomain = (url) => {
  try {
    const { hostname } = new URL(url);
    return hostname.replace(/^www\./, '');
  } catch {
    return url || '';
  }
};

const parseWebSources = (response) => {
  if (!response) return [];

  let parsed = response;
  if (typeof response === 'string') {
    try {
      parsed = JSON.parse(response);
    } catch {
      return [];
    }
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed?.sources || parsed?.results || parsed?.data || [];

  if (!Array.isArray(list)) return [];

  return list
    .map((src) => ({
      title: src.title || src.name || src.headline || getDomain(src.url || src.link) || 'Untitled source',
      url: src.url || src.link || '',
      snippet: src.snippet || src.description || src.summary || '',
    }))
    .filter((src) => src.url);
};

const getFullText = (response, toolType) => {
  if (!response) return '';

  let parsed = response;
  if (typeof response === 'string') {
    try {
      parsed = JSON.parse(response);
    } catch {
      parsed = response;
    }
  }

  if (typeof parsed === 'string') {
    return parsed;
  }

  if (Array.isArray(parsed)) {
    if (toolType === 'flashcards') {
      return parsed
        .map((card, i) => `${i + 1}. Q: ${card.front || card.question || ''}\n   A: ${card.back || card.answer || ''}`)
        .join('\n\n');
    }

    if (toolType === 'quiz') {
      return parsed
        .map((q, i) => {
          const options = Array.isArray(q.options)
            ? q.options.map((opt, idx) => `   ${String.fromCharCode(65 + idx)}. ${opt}`).join('\n')
            : '';
          return `${i + 1}. ${q.question || ''}\n${options}${q.answer ? `\n   Answer: ${q.answer}` : ''}`;
        })
        .join('\n\n');
    }

    if (toolType === 'fill_blanks') {
      return parsed
        .map((item, i) => `${i + 1}. ${item.text || item.sentence || JSON.stringify(item)}`)
        .join('\n\n');
    }

    return parsed.map((item) => JSON.stringify(item)).join('\n\n');
  }

  if (typeof parsed === 'object') {
    return parsed.summary || parsed.text || JSON.stringify(parsed, null, 2);
  }

  return String(parsed);
};

// ------------------------------------------------------------------
// LIGHTWEIGHT MARKDOWN-ISH CONTENT RENDERER
// AI-generated summary/notes content routinely comes back with
// markdown — "- " / "* " bullets, "1. " numbered lists, "## " headings,
// "**bold**" spans. Dumping that string into one plain <Text> just
// shows the raw asterisks/hashes, so this parses it line-by-line into
// real bullet rows, headings, and bold spans instead. No new
// dependency — plain RN Text/View, so nothing to install.
// ------------------------------------------------------------------
const parseInlineBold = (line, keyPrefix) => {
  const parts = line.split(/(\*\*[^*]+\*\*)/g).filter((p) => p.length > 0);
  return parts.map((part, i) => {
    const boldMatch = part.match(/^\*\*([^*]+)\*\*$/);
    if (boldMatch) {
      return (
        <Text key={`${keyPrefix}-b-${i}`} style={{ fontWeight: '700' }}>
          {boldMatch[1]}
        </Text>
      );
    }
    return <Text key={`${keyPrefix}-t-${i}`}>{part}</Text>;
  });
};

const FormattedContent = ({ text, fontSize, color, headingColor, bulletColor }) => {
  if (!text) return null;

  const lineHeight = fontSize * 1.6;
  const lines = text.split('\n');

  return (
    <View>
      {lines.map((rawLine, index) => {
        const line = rawLine.trimEnd();

        // Blank line -> a bit of vertical breathing room, not a
        // rendered element (avoids literal empty <Text/> lines).
        if (!line.trim()) {
          return <View key={index} style={{ height: lineHeight * 0.5 }} />;
        }

        // "## Heading" / "# Heading"
        const headingMatch = line.match(/^(#{1,3})\s+(.*)/);
        if (headingMatch) {
          const level = headingMatch[1].length;
          return (
            <Text
              key={index}
              style={{
                color: headingColor,
                fontSize: fontSize + (4 - level) * 2,
                fontWeight: '700',
                marginTop: index === 0 ? 0 : lineHeight * 0.4,
                marginBottom: lineHeight * 0.2,
              }}
            >
              {parseInlineBold(headingMatch[2], `h-${index}`)}
            </Text>
          );
        }

        // "- item" / "* item" / "• item"
        const bulletMatch = line.match(/^[*\-•]\s+(.*)/);
        if (bulletMatch) {
          return (
            <View
              key={index}
              style={{ flexDirection: 'row', marginBottom: lineHeight * 0.25, paddingLeft: 2 }}
            >
              <Text style={{ color: bulletColor, fontSize, lineHeight, marginRight: 8 }}>{'\u2022'}</Text>
              <Text style={{ color, fontSize, lineHeight, flex: 1 }}>
                {parseInlineBold(bulletMatch[1], `bl-${index}`)}
              </Text>
            </View>
          );
        }

        // "1. item" / "1) item"
        const numberedMatch = line.match(/^(\d+)[.)]\s+(.*)/);
        if (numberedMatch) {
          return (
            <View
              key={index}
              style={{ flexDirection: 'row', marginBottom: lineHeight * 0.25, paddingLeft: 2 }}
            >
              <Text style={{ color: bulletColor, fontSize, lineHeight, fontWeight: '600', marginRight: 8 }}>
                {numberedMatch[1]}.
              </Text>
              <Text style={{ color, fontSize, lineHeight, flex: 1 }}>
                {parseInlineBold(numberedMatch[2], `n-${index}`)}
              </Text>
            </View>
          );
        }

        // Plain paragraph line — still gets inline **bold** parsing.
        return (
          <Text key={index} style={{ color, fontSize, lineHeight, marginBottom: lineHeight * 0.25 }}>
            {parseInlineBold(line, `p-${index}`)}
          </Text>
        );
      })}
    </View>
  );
};

export default function HistoryDetailScreen({ navigation, route }) {
  const { documentId, toolType, label } = route?.params || {};
  const { width } = useWindowDimensions();

  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const Icon = ICON_BY_TOOL[toolType];
  const isWebSources = toolType === 'web_sources';

  const loadItem = useCallback(async () => {
    if (!documentId) {
      setError('Missing item reference.');
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const result = await getStudyHistoryItem(documentId);
      setItem(result);
    } catch (e) {
      console.log('Load history detail error:', e);
      setError('Failed to load this item.');
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useFocusEffect(
    useCallback(() => {
      loadItem();
    }, [loadItem]),
  );

  const webSources = item && isWebSources ? parseWebSources(item.response) : [];
  const fullText = item && !isWebSources ? getFullText(item.response, toolType) : '';
  const tagsArray = item?.tags ? item.tags.split(',').filter(Boolean) : [];

  const shareableText = isWebSources
    ? webSources.map((src, i) => `${i + 1}. ${src.title}\n${src.url}`).join('\n\n')
    : fullText;

  const handleCopy = () => {
    if (!shareableText) return;
    Clipboard.setString(shareableText);
    Alert.alert('Copied', 'Content copied to clipboard.');
  };

  const handleShare = async () => {
    if (!shareableText) return;
    try {
      await Share.share({ message: shareableText, title: item?.title || label });
    } catch (e) {
      console.log('Share error:', e);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete this item?',
      `"${item?.title || 'This item'}" will be permanently deleted. This can't be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setDeleting(true);
              await deleteStudyHistory(documentId);
              navigation.goBack();
            } catch (e) {
              console.log('Delete history item error:', e);
              Alert.alert('Delete failed', 'Could not delete this item. Please try again.');
              setDeleting(false);
            }
          },
        },
      ],
    );
  };

  // In-app preview instead of leaving the app — same pattern ChatScreen.js
  // already uses via openSmartViewer(url) -> navigation.navigate('SmartViewer', { url }).
  const handleOpenLink = (url) => {
    if (!url) return;
    navigation.navigate('SmartViewer', { url });
  };

  // --- Sizing ---
  const s = (size) => moderateScale(size, width);
  const f = (size) => normalizeFont(size, width);

  const horizontalPadding = width * 0.045;
  const sectionRadius = s(14);
  const sectionPadding = s(14);
  const badgeIconSize = f(12);
  const headerTitleSize = f(17);
  const backIconSize = f(18);
  const titleSize = f(18);
  const labelSize = f(11);
  const valueSize = f(13);
  const contentSize = f(13.5);

  // Action pill sizing
  const actionIconSize = f(18);
  const actionLabelSize = f(11.5);
  const actionPillRadius = s(12);
  const actionPillPaddingV = s(11);

  // Web-source card specific sizing
  const sourceCardRadius = s(12);
  const sourceCardPadding = s(12);
  const sourceTitleSize = f(14);
  const sourceDomainSize = f(11.5);
  const sourceSnippetSize = f(12);
  const sourceFaviconBadge = s(30);
  const sourceFaviconIcon = f(14);
  const arrowBadgeSize = s(26);

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: BG }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={THEME} />
        </View>
      </SafeAreaView>
    );
  }

  if (error || !item) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: BG }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: horizontalPadding,
            paddingTop: s(6),
          }}
        >
          <Pressable onPress={() => navigation.goBack()} hitSlop={s(10)} style={{ paddingRight: s(12) }}>
            <BackArrowIcon width={backIconSize} height={backIconSize} />
          </Pressable>
          <Text style={{ color: '#FFFFFF', fontSize: headerTitleSize, fontWeight: '700' }}>
            {label || 'Details'}
          </Text>
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: horizontalPadding }}>
          <Text style={{ color: '#FFFFFF', fontSize: titleSize - 2, fontWeight: '700', textAlign: 'center' }}>
            {error || 'Item not found'}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const sourceLabel = SOURCE_BADGE_LABEL[item.sourceType] || 'Text';

  // Icon-based pill button — real SVGs for Copy/Share/Delete now.
  const ActionPill = ({ IconComponent, actionLabel, onPress, disabled, destructive }) => {
    const color = destructive ? '#EF4444' : THEME;
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled}
        style={({ pressed }) => ({
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingVertical: actionPillPaddingV,
          marginHorizontal: s(4),
          borderRadius: actionPillRadius,
          backgroundColor: `${color}18`,
          opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
        })}
      >
        <IconComponent width={actionIconSize} height={actionIconSize} style={{ marginBottom: s(4) }} />
        <Text style={{ color, fontSize: actionLabelSize, fontWeight: '600' }}>{actionLabel}</Text>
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
        <Pressable onPress={() => navigation.goBack()} hitSlop={s(10)} style={{ paddingRight: s(12) }}>
          <BackArrowIcon width={backIconSize} height={backIconSize} />
        </Pressable>
        <Text style={{ color: '#FFFFFF', fontSize: headerTitleSize, fontWeight: '700' }} numberOfLines={1}>
          {label || 'Details'}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: horizontalPadding,
          paddingTop: s(8),
          paddingBottom: s(24),
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* TITLE */}
        <Text
          style={{
            color: '#FFFFFF',
            fontSize: titleSize,
            fontWeight: '700',
            marginBottom: s(12),
          }}
        >
          {item.title || 'Untitled'}
        </Text>

        {/* META CARD */}
        <View
          style={{
            backgroundColor: CARD_BG,
            borderRadius: sectionRadius,
            padding: sectionPadding,
            borderWidth: 1,
            borderColor: BORDER,
            marginBottom: s(14),
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View>
              <Text style={{ color: '#64748B', fontSize: labelSize, marginBottom: s(2) }}>Created</Text>
              <Text style={{ color: '#E2E8F0', fontSize: valueSize, fontWeight: '500' }}>
                {formatFullDate(item.$createdAt)}
              </Text>
            </View>

            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: '#64748B', fontSize: labelSize, marginBottom: s(2) }}>Source</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                {Icon ? (
                  <Icon width={badgeIconSize} height={badgeIconSize} style={{ marginRight: s(4) }} />
                ) : null}
                <Text style={{ color: THEME, fontSize: valueSize, fontWeight: '600' }}>{sourceLabel}</Text>
              </View>
            </View>
          </View>

          {tagsArray.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: s(10) }}>
              {tagsArray.map((tag) => (
                <View
                  key={tag}
                  style={{
                    backgroundColor: `${THEME}22`,
                    borderRadius: s(6),
                    paddingHorizontal: s(8),
                    paddingVertical: s(3),
                    marginRight: s(6),
                    marginBottom: s(6),
                  }}
                >
                  <Text style={{ color: THEME, fontSize: labelSize, fontWeight: '600' }}>{tag}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* CONTENT: web sources get link cards, everything else gets text */}
        {isWebSources ? (
          <View style={{ marginBottom: s(14) }}>
            <Text
              style={{
                color: '#64748B',
                fontSize: labelSize,
                marginBottom: s(8),
                fontWeight: '600',
                marginLeft: s(2),
              }}
            >
              {webSources.length} SOURCE{webSources.length === 1 ? '' : 'S'} FOUND
            </Text>

            {webSources.length === 0 ? (
              <View
                style={{
                  backgroundColor: CARD_BG,
                  borderRadius: sectionRadius,
                  padding: sectionPadding,
                  borderWidth: 1,
                  borderColor: BORDER,
                }}
              >
                <Text style={{ color: '#94A3B8', fontSize: contentSize }}>
                  No sources available for this search.
                </Text>
              </View>
            ) : (
              webSources.map((src, index) => (
                <Pressable
                  key={`${src.url}-${index}`}
                  onPress={() => handleOpenLink(src.url)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: CARD_BG,
                    borderRadius: sourceCardRadius,
                    padding: sourceCardPadding,
                    borderWidth: 1,
                    borderColor: BORDER,
                    marginBottom: s(10),
                    opacity: pressed ? 0.75 : 1,
                  })}
                >
                  <View
                    style={{
                      width: sourceFaviconBadge,
                      height: sourceFaviconBadge,
                      borderRadius: sourceFaviconBadge / 2,
                      backgroundColor: `${THEME}22`,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginRight: s(10),
                    }}
                  >
                    <WebIcon width={sourceFaviconIcon} height={sourceFaviconIcon} />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        color: '#FFFFFF',
                        fontSize: sourceTitleSize,
                        fontWeight: '600',
                      }}
                      numberOfLines={2}
                    >
                      {src.title}
                    </Text>

                    <Text
                      style={{
                        color: THEME,
                        fontSize: sourceDomainSize,
                        marginTop: s(3),
                        fontWeight: '500',
                      }}
                      numberOfLines={1}
                    >
                      {getDomain(src.url)}
                    </Text>

                    {!!src.snippet && (
                      <Text
                        style={{
                          color: '#94A3B8',
                          fontSize: sourceSnippetSize,
                          marginTop: s(5),
                          lineHeight: sourceSnippetSize * 1.4,
                        }}
                        numberOfLines={2}
                      >
                        {src.snippet}
                      </Text>
                    )}
                  </View>

                  {/* Visible arrow badge — solid theme color circle */}
                  <View
                    style={{
                      width: arrowBadgeSize,
                      height: arrowBadgeSize,
                      borderRadius: arrowBadgeSize / 2,
                      backgroundColor: THEME,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginLeft: s(8),
                    }}
                  >
                    <Text
                      style={{
                        color: '#FFFFFF',
                        fontSize: f(14),
                        fontWeight: '700',
                      }}
                    >
                      →
                    </Text>
                  </View>
                </Pressable>
              ))
            )}
          </View>
        ) : (
          <View
            style={{
              backgroundColor: CARD_BG,
              borderRadius: sectionRadius,
              padding: sectionPadding,
              borderWidth: 1,
              borderColor: BORDER,
              marginBottom: s(14),
            }}
          >
            <Text style={{ color: '#64748B', fontSize: labelSize, marginBottom: s(8), fontWeight: '600' }}>
              GENERATED {label?.toUpperCase() || 'RESULT'}
            </Text>
            {fullText ? (
              <FormattedContent
                text={fullText}
                fontSize={contentSize}
                color="#E2E8F0"
                headingColor="#FFFFFF"
                bulletColor={THEME}
              />
            ) : (
              <Text style={{ color: '#94A3B8', fontSize: contentSize }}>No content available.</Text>
            )}
          </View>
        )}

        {/* ACTIONS — Copy / Share / Delete, real SVG icons, theme color */}
        <View style={{ flexDirection: 'row', marginHorizontal: -s(4) }}>
          <ActionPill IconComponent={CopyIcon} actionLabel="Copy" onPress={handleCopy} />
          <ActionPill IconComponent={ShareIcon} actionLabel="Share" onPress={handleShare} />
          <ActionPill
            IconComponent={DeleteIcon}
            actionLabel={deleting ? 'Deleting…' : 'Delete'}
            onPress={handleDelete}
            disabled={deleting}
            destructive
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}