import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Dimensions,
  Modal,
} from 'react-native';
import { moderateScale } from '../utils/responsive';

const COLUMNS = 3;

const EMOJIS = [
  '🧠',
  '🤖',
  '📚',
  '🎓',
  '🚀',
  '💡',
];

const shuffleArray = array => {
  const copy = [...array];

  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(
      Math.random() * (i + 1),
    );

    [copy[i], copy[j]] = [
      copy[j],
      copy[i],
    ];
  }

  return copy;
};

const generateCards = () => {
  const pairs = [...EMOJIS, ...EMOJIS];

  return shuffleArray(pairs).map(
    (emoji, index) => ({
      id: index.toString(),
      emoji,
      flipped: false,
      matched: false,
    }),
  );
};

export default function MemoryMatch() {
  // Dimensions.get() is now read inside the component instead of at
  // module top-level, so it only runs once the native bridge is ready.
  const { width } = useMemo(() => Dimensions.get('window'), []);

  const BOARD_WIDTH = useMemo(
    () => Math.min(width - moderateScale(40), moderateScale(320)),
    [width],
  );
  const CARD_GAP = moderateScale(12);
  const CARD_SIZE =
    (BOARD_WIDTH - CARD_GAP * (COLUMNS - 1)) / COLUMNS;

  const styles = useMemo(
    () => makeStyles(BOARD_WIDTH, CARD_SIZE, CARD_GAP),
    [BOARD_WIDTH, CARD_SIZE, CARD_GAP],
  );

  const [cards, setCards] = useState(
    generateCards(),
  );

  const [selectedCards, setSelectedCards] =
    useState([]);

  const [moves, setMoves] = useState(0);

  const [matches, setMatches] =
    useState(0);

  const [showResult, setShowResult] =
    useState(false);

  useEffect(() => {
    if (selectedCards.length !== 2) {
      return;
    }

    const [firstId, secondId] =
      selectedCards;

    const firstCard = cards.find(
      card => card.id === firstId,
    );

    const secondCard = cards.find(
      card => card.id === secondId,
    );

    if (!firstCard || !secondCard) {
      return;
    }

    setMoves(prev => prev + 1);

    if (
      firstCard.emoji ===
      secondCard.emoji
    ) {
      setCards(prev =>
        prev.map(card =>
          card.id === firstId ||
          card.id === secondId
            ? {
                ...card,
                matched: true,
              }
            : card,
        ),
      );

      setMatches(prev => prev + 1);

      setSelectedCards([]);

      return;
    }

    const timeout = setTimeout(() => {
      setCards(prev =>
        prev.map(card =>
          card.id === firstId ||
          card.id === secondId
            ? {
                ...card,
                flipped: false,
              }
            : card,
        ),
      );

      setSelectedCards([]);
    }, 700);

    return () =>
      clearTimeout(timeout);
  }, [selectedCards]);

  useEffect(() => {
    if (matches === EMOJIS.length) {
      setTimeout(() => {
        setShowResult(true);
      }, 400);
    }
  }, [matches]);

  const onCardPress = card => {
    if (
      card.flipped ||
      card.matched ||
      selectedCards.length === 2
    ) {
      return;
    }

    setCards(prev =>
      prev.map(c =>
        c.id === card.id
          ? {
              ...c,
              flipped: true,
            }
          : c,
      ),
    );

    setSelectedCards(prev => [
      ...prev,
      card.id,
    ]);
  };

  const resetGame = () => {
    setCards(generateCards());
    setSelectedCards([]);
    setMoves(0);
    setMatches(0);
    setShowResult(false);
  };

  return (
    <View style={styles.container}>
      {/* Header */}

      <Text style={styles.title}>
        Memory Match
      </Text>

      <Text style={styles.subtitle}>
        Match all 6 pairs
      </Text>

      {/* Stats */}

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>
            {moves}
          </Text>

          <Text style={styles.statLabel}>
            Moves
          </Text>
        </View>

        <View style={styles.statCard}>
          <Text style={styles.statValue}>
            {matches}/6
          </Text>

          <Text style={styles.statLabel}>
            Matched
          </Text>
        </View>
      </View>

      {/* Game Grid */}

      <View style={styles.grid}>
        {cards.map(card => (
          <Pressable
            key={card.id}
            style={[
              styles.card,
              card.flipped &&
                styles.flippedCard,
              card.matched &&
                styles.matchedCard,
            ]}
            onPress={() =>
              onCardPress(card)
            }
          >
            <Text style={styles.cardText}>
              {card.flipped ||
              card.matched
                ? card.emoji
                : '?'}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* New Puzzle */}

      <Pressable
        style={styles.resetButton}
        onPress={resetGame}
      >
        <Text style={styles.resetText}>
          New Puzzle
        </Text>
      </Pressable>

      {/* Result Modal */}

      <Modal
        visible={showResult}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              Puzzle Complete 🎉
            </Text>

            <Text
              style={styles.modalSubtitle}
            >
              You matched all pairs
              successfully.
            </Text>

            <View style={styles.resultRow}>
              <Text
                style={styles.resultLabel}
              >
                Total Moves
              </Text>

              <Text
                style={styles.resultValue}
              >
                {moves}
              </Text>
            </View>

            <View style={styles.resultRow}>
              <Text
                style={styles.resultLabel}
              >
                Pairs Matched
              </Text>

              <Text
                style={styles.resultValue}
              >
                6 / 6
              </Text>
            </View>

            <Pressable
              style={
                styles.playAgainButton
              }
              onPress={resetGame}
            >
              <Text
                style={
                  styles.playAgainText
                }
              >
                Play Again
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// Styles are now built by a function that receives the layout constants
// derived from screen width, instead of being computed once at module
// load time against a (possibly stale/undefined) top-level `width`.
const makeStyles = (BOARD_WIDTH, CARD_SIZE, CARD_GAP) =>
  StyleSheet.create({
    container: {
      alignItems: 'center',
      paddingTop: moderateScale(8),
      paddingHorizontal: moderateScale(8),
    },

    title: {
      fontSize: moderateScale(26),
      fontWeight: '800',
      color: '#FFFFFF',
    },

    subtitle: {
      color: '#94A3B8',
      fontSize: moderateScale(14),
      marginTop: moderateScale(6),
      marginBottom: moderateScale(18),
    },

    statsRow: {
      width: BOARD_WIDTH,
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: moderateScale(18),
    },

    statCard: {
      width: '48%',
      backgroundColor: '#17233D',
      borderRadius: moderateScale(16),
      paddingVertical: moderateScale(14),
      alignItems: 'center',
    },

    statValue: {
      color: '#A78BFA',
      fontSize: moderateScale(20),
      fontWeight: '800',
    },

    statLabel: {
      color: '#94A3B8',
      marginTop: moderateScale(4),
      fontSize: moderateScale(12),
    },

    grid: {
      width: BOARD_WIDTH,
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent:
        'space-between',
    },

    card: {
      width: CARD_SIZE,
      height: CARD_SIZE,
      marginBottom: CARD_GAP,
      borderRadius: moderateScale(18),
      backgroundColor: '#1E293B',
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 2,
      borderColor: '#334155',
    },

    flippedCard: {
      backgroundColor: '#7C3AED',
      borderColor: '#A78BFA',
    },

    matchedCard: {
      backgroundColor: '#10B981',
      borderColor: '#34D399',
    },

    cardText: {
      color: '#FFFFFF',
      fontSize: moderateScale(34),
      fontWeight: '800',
    },

    resetButton: {
      width: BOARD_WIDTH,
      height: moderateScale(58),
      marginTop: moderateScale(16),
      backgroundColor: '#7C3AED',
      borderRadius: moderateScale(18),
      justifyContent: 'center',
      alignItems: 'center',

      shadowColor: '#7C3AED',
      shadowOffset: {
        width: 0,
        height: 5,
      },
      shadowOpacity: 0.35,
      shadowRadius: 12,

      elevation: 8,
    },

    resetText: {
      color: '#FFFFFF',
      fontSize: moderateScale(17),
      fontWeight: '800',
    },

    modalOverlay: {
      flex: 1,
      backgroundColor:
        'rgba(0,0,0,0.7)',
      justifyContent: 'center',
      alignItems: 'center',
    },

    modalCard: {
      width: moderateScale(300),
      backgroundColor: '#0F172A',
      borderRadius: moderateScale(24),
      padding: moderateScale(24),
      borderWidth: 1,
      borderColor: '#334155',
    },

    modalTitle: {
      color: '#FFFFFF',
      fontSize: moderateScale(24),
      fontWeight: '800',
      textAlign: 'center',
    },

    modalSubtitle: {
      color: '#94A3B8',
      textAlign: 'center',
      marginTop: moderateScale(10),
      marginBottom: moderateScale(24),
      lineHeight: moderateScale(20),
    },

    resultRow: {
      flexDirection: 'row',
      justifyContent:
        'space-between',
      marginBottom: moderateScale(12),
    },

    resultLabel: {
      color: '#94A3B8',
      fontSize: moderateScale(15),
    },

    resultValue: {
      color: '#A78BFA',
      fontSize: moderateScale(16),
      fontWeight: '800',
    },

    playAgainButton: {
      height: moderateScale(54),
      marginTop: moderateScale(18),
      borderRadius: moderateScale(16),
      backgroundColor: '#8B5CF6',
      justifyContent: 'center',
      alignItems: 'center',
    },

    playAgainText: {
      color: '#FFFFFF',
      fontWeight: '800',
      fontSize: moderateScale(16),
    },
  });