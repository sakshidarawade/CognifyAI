// src/explores/BrainTeaserScreen.js

import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  Pressable,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import MemoryMatch from '../components/MemoryMatch';
import SlidingPuzzle from '../components/SlidingPuzzle';
import SpotDifference from '../components/SpotDifference';
import { moderateScale, normalizeFont, useScreenDimensions } from '../utils/responsive';

const GAMES = [
  { id: 'memory', title: 'Memory Match', component: MemoryMatch },
  { id: 'sliding', title: 'Sliding Puzzle', component: SlidingPuzzle },
  { id: 'spot', title: 'Spot Difference', component: SpotDifference },
];

export default function BrainTeaserScreen() {
  const { width, height } = useScreenDimensions();
  const styles = useMemo(() => createStyles(width, height), [width, height]);

  const [selectedGame, setSelectedGame] = useState(0);

  const CurrentGame = GAMES[selectedGame].component;

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <StatusBar backgroundColor="#061128" barStyle="light-content" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Brain Teasers</Text>

          <Text style={styles.dateText}>
            {new Date().toLocaleDateString('en-IN', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </Text>

          <Text style={styles.subtitle}>
            Train memory, logic and observation skills with daily challenges.
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsContainer}
        >
          {GAMES.map((game, index) => (
            <Pressable
              key={game.id}
              onPress={() => setSelectedGame(index)}
              style={[
                styles.tab,
                selectedGame === index && styles.activeTab,
              ]}
            >
              <Text
                style={[
                  styles.tabText,
                  selectedGame === index && styles.activeTabText,
                ]}
                numberOfLines={1}
              >
                {game.title}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.divider} />

        <View style={styles.gameContainer}>
          <CurrentGame />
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
      paddingBottom: ms(32),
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

    subtitle: {
      marginTop: ms(10),
      color: '#94A3B8',
      fontSize: nf(13),
      textAlign: 'center',
      lineHeight: ms(20),
      maxWidth: ms(280),
    },

    dateText: {
      marginTop: ms(6),
      color: '#A78BFA',
      fontSize: nf(14),
      fontWeight: '700',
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
      shadowColor: '#8B5CF6',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 10,
      elevation: 6,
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

    gameContainer: {
      paddingHorizontal: ms(12),
      alignItems: 'center',
    },
  });
}