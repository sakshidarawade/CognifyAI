import React, { useMemo, useRef, useState } from 'react';
import {
  View,
  ActivityIndicator,
  Pressable,
  Text,
  useWindowDimensions,
  PixelRatio,
  StatusBar,
  Platform,
  Linking,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import YoutubePlayer from 'react-native-youtube-iframe';

import RefreshIcon from '../assests/icons/refresh.svg';
import ArrowOutwardIcon from '../assests/icons/arrow_outward.svg';

// Single theme, matching History/Chat/Splash screens across the app.
const THEME = '#6366F1';
const BG = '#0F172A';
const CARD_BG = '#1E293B';
const BORDER = '#2A3548';

// ------------------------------------------------------------------
// SCALING HELPERS — same clamped moderate-scale approach used
// everywhere else (History screens, ChatScreen, SplashScreen), so
// this screen doesn't render oversized on a small emulator/S22 or
// undersized on a larger phone.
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

const getYouTubeId = (link) => {
  const regex = /(?:youtube\.com.*v=|youtu\.be\/)([^&?/]+)/;
  const match = link?.match(regex);
  return match ? match[1] : null;
};

const getDomain = (link) => {
  try {
    const { hostname } = new URL(link);
    return hostname.replace(/^www\./, '');
  } catch {
    return link || '';
  }
};

export default function SmartViewerScreen({ route, navigation }) {
  const { url } = route.params || {};
  const { width } = useWindowDimensions();

  const s = (size) => moderateScale(size, width);
  const f = (size) => normalizeFont(size, width);

  const webviewRef = useRef(null);
  const [loadProgress, setLoadProgress] = useState(0);
  const [webError, setWebError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const isYouTube = useMemo(() => {
    if (!url) return false;
    return url.includes('youtube.com') || url.includes('youtu.be');
  }, [url]);

  const videoId = useMemo(() => (isYouTube ? getYouTubeId(url) : null), [isYouTube, url]);
  const domain = useMemo(() => getDomain(url), [url]);

  // 16:9 aspect ratio based on the actual screen width, so the player
  // is never cropped/tiny on a small phone or comically small on a
  // wider one — a fixed 250px height couldn't adapt to either.
  const videoHeight = (width * 9) / 16;

  const handleOpenExternally = () => {
    if (!url) return;
    Linking.openURL(url).catch(() => {});
  };

  const handleReload = () => {
    setWebError(false);
    setLoadProgress(0);
    setReloadKey((k) => k + 1);
    webviewRef.current?.reload?.();
  };

  const headerTitleSize = f(15.5);
  const headerSubtitleSize = f(11.5);
  const iconButtonSize = s(36);
  // Slightly smaller than the button itself so the close (X) glyph
  // doesn't feel oversized inside its circle.
  const closeIconSize = f(14);
  const actionIconSize = f(15);

  const renderCenter = (children) => (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: BG }}>
      {children}
    </View>
  );

  const HeaderButton = ({ children, onPress }) => (
    <Pressable
      onPress={onPress}
      hitSlop={s(8)}
      style={({ pressed }) => ({
        width: iconButtonSize,
        height: iconButtonSize,
        borderRadius: iconButtonSize / 2,
        backgroundColor: CARD_BG,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {children}
    </Pressable>
  );

  if (!url) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: BG }}>
        {renderCenter(<ActivityIndicator size="large" color={THEME} />)}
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
          justifyContent: 'space-between',
          paddingHorizontal: s(16),
          paddingVertical: s(10),
          borderBottomWidth: 1,
          borderBottomColor: BORDER,
          backgroundColor: BG,
        }}
      >
        <HeaderButton onPress={() => navigation.goBack()}>
          <Text style={{ color: '#FFFFFF', fontSize: closeIconSize, fontWeight: '700' }}>✕</Text>
        </HeaderButton>

        <View style={{ flex: 1, marginHorizontal: s(10), alignItems: 'center' }}>
          <Text
            numberOfLines={1}
            ellipsizeMode="middle"
            style={{ color: '#FFFFFF', fontSize: headerTitleSize, fontWeight: '700' }}
          >
            {isYouTube ? 'YouTube Video' : 'Website'}
          </Text>
          {!!domain && (
            <Text
              numberOfLines={1}
              ellipsizeMode="middle"
              style={{ color: THEME, fontSize: headerSubtitleSize, fontWeight: '500', marginTop: s(1) }}
            >
              {domain}
            </Text>
          )}
        </View>

        <View style={{ flexDirection: 'row' }}>
          {!isYouTube && (
            <HeaderButton onPress={handleReload}>
              <RefreshIcon width={actionIconSize} height={actionIconSize} />
            </HeaderButton>
          )}
          <View style={{ width: s(8) }} />
          <HeaderButton onPress={handleOpenExternally}>
            <ArrowOutwardIcon width={actionIconSize} height={actionIconSize} />
          </HeaderButton>
        </View>
      </View>

      {/* PROGRESS BAR — thin, only visible while a page is actively loading */}
      {!isYouTube && loadProgress > 0 && loadProgress < 1 && !webError && (
        <View style={{ height: s(2.5), backgroundColor: BORDER }}>
          <View
            style={{
              height: '100%',
              width: `${Math.max(loadProgress * 100, 6)}%`,
              backgroundColor: THEME,
            }}
          />
        </View>
      )}

      {/* CONTENT */}
      <View style={{ flex: 1, backgroundColor: BG }}>
        {isYouTube ? (
          videoId ? (
            <View style={{ paddingTop: s(16) }}>
              <YoutubePlayer height={videoHeight} play={false} videoId={videoId} />
            </View>
          ) : (
            renderCenter(
              <>
                <Text style={{ color: '#94A3B8', fontSize: f(13.5), textAlign: 'center', paddingHorizontal: s(24) }}>
                  Couldn't read this YouTube link.
                </Text>
                <Pressable
                  onPress={handleOpenExternally}
                  style={{
                    marginTop: s(14),
                    paddingHorizontal: s(18),
                    paddingVertical: s(10),
                    borderRadius: s(10),
                    backgroundColor: THEME,
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: f(13.5), fontWeight: '600' }}>Open in browser</Text>
                </Pressable>
              </>,
            )
          )
        ) : webError ? (
          renderCenter(
            <>
              <Text style={{ color: '#94A3B8', fontSize: f(13.5), textAlign: 'center', paddingHorizontal: s(24) }}>
                This page couldn't load.
              </Text>
              <View style={{ flexDirection: 'row', marginTop: s(14) }}>
                <Pressable
                  onPress={handleReload}
                  style={{
                    paddingHorizontal: s(16),
                    paddingVertical: s(10),
                    borderRadius: s(10),
                    backgroundColor: CARD_BG,
                    marginRight: s(10),
                    borderWidth: 1,
                    borderColor: BORDER,
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: f(13.5), fontWeight: '600' }}>Retry</Text>
                </Pressable>
                <Pressable
                  onPress={handleOpenExternally}
                  style={{
                    paddingHorizontal: s(16),
                    paddingVertical: s(10),
                    borderRadius: s(10),
                    backgroundColor: THEME,
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: f(13.5), fontWeight: '600' }}>Open in browser</Text>
                </Pressable>
              </View>
            </>,
          )
        ) : (
          <WebView
            key={reloadKey}
            ref={webviewRef}
            source={{ uri: url }}
            style={{ flex: 1, backgroundColor: BG }}
            startInLoadingState
            onLoadProgress={({ nativeEvent }) => setLoadProgress(nativeEvent.progress)}
            onError={() => setWebError(true)}
            onHttpError={({ nativeEvent }) => {
              if (nativeEvent.statusCode >= 400) setWebError(true);
            }}
            renderLoading={() => renderCenter(<ActivityIndicator size="large" color={THEME} />)}
          />
        )}
      </View>
    </SafeAreaView>
  );
}