import React, { useEffect } from 'react';
import { View, Text, useWindowDimensions, PixelRatio } from 'react-native';

import { account } from '../services/appwrite';

// ------------------------------------------------------------------
// SCALING HELPERS
// Same clamped moderate-scale approach used across the app (History
// screens, ChatScreen). Clamping the effective width (320–480px) is
// what stops this from rendering huge on a small/compact emulator
// window and keeps it sized right on the S22 and everything between.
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

export default function SplashScreen({ navigation }) {
  const { width } = useWindowDimensions();
  const s = (size) => moderateScale(size, width);
  const f = (size) => normalizeFont(size, width);

  useEffect(() => {
    let isMounted = true;

    const init = async () => {
      try {
        console.log(' Splash started');

        const user = await Promise.race([
          account.get(),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Request timeout')), 5000)
          ),
        ]);

        console.log('✅ Session found:', user?.$id);

        if (isMounted) {
          navigation.replace("Chat");
        }
      } catch (error) {
        console.log('❌ No session or timeout:', error?.message);

        if (isMounted) {
          navigation.replace('Welcome');
        }
      }
    };

    const timer = setTimeout(() => {
      init();
    }, 2000);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [navigation]);

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#0F172A',
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: s(24),
      }}
    >
      <Text
        style={{
          color: '#6366F1',
          fontSize: f(30),
          fontWeight: 'bold',
          textAlign: 'center',
        }}
      >
        CognifyAI 🧠
      </Text>
      <Text
        style={{
          color: '#94A3B8',
          fontSize: f(13),
          marginTop: s(10),
          textAlign: 'center',
        }}
      >
        Get Better Grades
      </Text>
    </View>
  );
}