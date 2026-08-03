import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Pressable,
  Alert,
} from 'react-native';

// This assumes react-native-svg-transformer is set up (standard for most
// RN/Expo projects that import .svg files as components). If importing
// SVGs this way isn't set up yet, let me know and I'll adjust.
import BackArrow from '../assests/icons/back_arrow.svg';
import FrontArrow from '../assests/icons/front_arrow.svg';

const AUTO_PLAY_INTERVAL = 3500; // ms between auto-advances

export default function Explore({
  navigation,
}) {
  const [currentExplore, setCurrentExplore] =
    useState(0);

  const intervalRef = useRef(null);

  const exploreItems = [
    {
      title: 'Interview Preparation',
      subtitle:
        'Practice interviews with AI and improve your confidence.',
      icon: '💼',
      screen: 'InterviewPrep',
    },
    {
      title: 'Skill Roadmaps',
      subtitle:
        'Get step-by-step learning paths for any skill.',
      icon: '📈',
      screen: 'SkillRoadmap',
    },
    {
      title: 'Daily Challenge',
      subtitle:
        'Solve a new challenge every day and keep your streak alive.',
      icon: '🧠',
      screen: 'DailyChallenge',
    },
    {
      title: 'Learn From News',
      subtitle:
        'Turn trending news into simple learning content.',
      icon: '📰',
      screen: 'LearnFromNews',
    },
    {
      title: 'Brain Teaser of the Day',
      subtitle:
        'Train your mind with a fresh puzzle every day.',
      icon: '🧩',
      screen: 'BrainTeaser',
    },
    {
      title: 'Topic of the Day',
      subtitle:
        'Discover something new and interesting every day.',
      icon: '🌟',
      screen: 'TopicOfTheDay',
    },
  ];

  const currentItem =
    exploreItems[currentExplore];

  // Loop helpers — wrap around instead of stopping at the ends
  const goNext = () => {
    setCurrentExplore(prev => (prev + 1) % exploreItems.length);
  };

  const goPrev = () => {
    setCurrentExplore(
      prev => (prev - 1 + exploreItems.length) % exploreItems.length,
    );
  };

  // Start/restart the auto-play timer
  const startAutoPlay = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    intervalRef.current = setInterval(goNext, AUTO_PLAY_INTERVAL);
  };

  useEffect(() => {
    startAutoPlay();
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reset the timer whenever the user manually navigates, so it doesn't
  // jump again right after a manual tap
  const handleManualPrev = () => {
    goPrev();
    startAutoPlay();
  };

  const handleManualNext = () => {
    goNext();
    startAutoPlay();
  };

  const handleOpenCard = () => {
    if (currentItem.screen) {
      navigation.navigate(
        currentItem.screen,
      );
      return;
    }

    Alert.alert(
      'Coming Soon 🚀',
      `${currentItem.title} will be available in a future update.`,
    );
  };

  return (
    <>
      {/* Heading */}
      <Text
        style={{
          color: '#FFFFFF',
          fontSize: 18,
          fontWeight: '700',
          marginTop: 24,
          marginBottom: 12,
        }}
      >
        Explore
      </Text>

      {/* Card */}
      <View
        style={{
          backgroundColor: '#111827',
          borderRadius: 16,
          paddingVertical: 18,
          paddingHorizontal: 16,
          borderWidth: 1,
          borderColor: '#1F2937',
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent:
              'space-between',
          }}
        >
          {/* Left Arrow */}
          <Pressable
            onPress={handleManualPrev}
            style={{
              padding: 8,
              width: 38,
              height: 38,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <BackArrow
              width={22}
              height={22}
            />
          </Pressable>

          {/* Content */}
          <View
            style={{
              flex: 1,
              alignItems: 'center',
              paddingHorizontal: 10,
            }}
          >
            <Text
              style={{
                fontSize: 34,
              }}
            >
              {currentItem.icon}
            </Text>

            <Text
              style={{
                color: '#FFFFFF',
                fontSize: 17,
                fontWeight: '700',
                marginTop: 10,
                textAlign: 'center',
              }}
            >
              {currentItem.title}
            </Text>

            <Text
              style={{
                color: '#94A3B8',
                fontSize: 13,
                textAlign: 'center',
                marginTop: 8,
                lineHeight: 18,
              }}
            >
              {currentItem.subtitle}
            </Text>

            {/* Open Button */}
            <Pressable
              onPress={handleOpenCard}
              style={{
                marginTop: 16,
                backgroundColor:
                  '#6366F1',
                paddingVertical: 10,
                paddingHorizontal: 24,
                borderRadius: 12,
              }}
            >
              <Text
                style={{
                  color: '#FFFFFF',
                  fontWeight: '700',
                  fontSize: 14,
                }}
              >
                Open
              </Text>
            </Pressable>
          </View>

          {/* Right Arrow */}
          <Pressable
            onPress={handleManualNext}
            style={{
              padding: 8,
              width: 38,
              height: 38,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <FrontArrow
              width={22}
              height={22}
            />
          </Pressable>
        </View>

        {/* Indicators */}
        <View
          style={{
            flexDirection: 'row',
            justifyContent:
              'center',
            marginTop: 18,
          }}
        >
          {exploreItems.map(
            (_, index) => (
              <View
                key={index}
                style={{
                  width:
                    currentExplore ===
                    index
                      ? 16
                      : 6,
                  height: 6,
                  borderRadius: 20,
                  marginHorizontal: 3,
                  backgroundColor:
                    currentExplore ===
                    index
                      ? '#6366F1'
                      : '#334155',
                }}
              />
            ),
          )}
        </View>
      </View>
    </>
  );
}