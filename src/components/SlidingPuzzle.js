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

const GOAL_STATE = [
  1, 2, 3,
  4, 5, 6,
  7, 8, null,
];

const shuffleBoard = () => {
  let board = [...GOAL_STATE];

  for (let i = 0; i < 200; i++) {
    const emptyIndex =
      board.indexOf(null);

    const possibleMoves = [];

    const row = Math.floor(
      emptyIndex / 3,
    );

    const col = emptyIndex % 3;

    if (row > 0)
      possibleMoves.push(
        emptyIndex - 3,
      );

    if (row < 2)
      possibleMoves.push(
        emptyIndex + 3,
      );

    if (col > 0)
      possibleMoves.push(
        emptyIndex - 1,
      );

    if (col < 2)
      possibleMoves.push(
        emptyIndex + 1,
      );

    const randomMove =
      possibleMoves[
        Math.floor(
          Math.random() *
            possibleMoves.length,
        )
      ];

    [
      board[emptyIndex],
      board[randomMove],
    ] = [
      board[randomMove],
      board[emptyIndex],
    ];
  }

  return board;
};

export default function SlidingPuzzle() {
  // Dimensions.get() is now called inside the component body instead of
  // at module top-level. Module-level calls run the instant this file is
  // require()'d by Metro, which can happen before the native Dimensions
  // bridge is ready — that was the root cause of the
  // "TypeError: undefined is not a function" crash on startup.
  const { width } = useMemo(() => Dimensions.get('window'), []);

  const BOARD_SIZE = useMemo(
    () => Math.min(width - moderateScale(60), moderateScale(330)),
    [width],
  );
  const TILE_GAP = moderateScale(8);
  const TILE_SIZE = (BOARD_SIZE - TILE_GAP * 4) / 3;

  const styles = useMemo(
    () => makeStyles(BOARD_SIZE, TILE_SIZE, TILE_GAP),
    [BOARD_SIZE, TILE_SIZE, TILE_GAP],
  );

  const [board, setBoard] = useState(
    [],
  );

  const [moves, setMoves] =
    useState(0);

  const [showResult, setShowResult] =
    useState(false);

  useEffect(() => {
    resetPuzzle();
  }, []);

  useEffect(() => {
    if (
      board.length > 0 &&
      JSON.stringify(board) ===
        JSON.stringify(GOAL_STATE)
    ) {
      setTimeout(() => {
        setShowResult(true);
      }, 400);
    }
  }, [board]);

  const resetPuzzle = () => {
    setBoard(shuffleBoard());
    setMoves(0);
    setShowResult(false);
  };

  const canMoveTile = index => {
    const emptyIndex =
      board.indexOf(null);

    const row = Math.floor(index / 3);
    const col = index % 3;

    const emptyRow = Math.floor(
      emptyIndex / 3,
    );

    const emptyCol =
      emptyIndex % 3;

    return (
      (Math.abs(row - emptyRow) ===
        1 &&
        col === emptyCol) ||
      (Math.abs(col - emptyCol) ===
        1 &&
        row === emptyRow)
    );
  };

  const moveTile = index => {
    if (
      board[index] === null ||
      !canMoveTile(index)
    ) {
      return;
    }

    const emptyIndex =
      board.indexOf(null);

    const updatedBoard = [...board];

    [
      updatedBoard[index],
      updatedBoard[emptyIndex],
    ] = [
      updatedBoard[emptyIndex],
      updatedBoard[index],
    ];

    setBoard(updatedBoard);
    setMoves(prev => prev + 1);
  };

  const correctTiles =
    board.filter(
      (tile, index) =>
        tile !== null &&
        tile === GOAL_STATE[index],
    ).length;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        Sliding Puzzle
      </Text>

      <Text style={styles.subtitle}>
        Arrange all numbers in order
      </Text>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text
            style={styles.statValue}
          >
            {moves}
          </Text>

          <Text
            style={styles.statLabel}
          >
            Moves
          </Text>
        </View>

        <View style={styles.statCard}>
          <Text
            style={styles.statValue}
          >
            {correctTiles}/8
          </Text>

          <Text
            style={styles.statLabel}
          >
            Correct
          </Text>
        </View>
      </View>

      <View style={styles.board}>
        {board.map(
          (tile, index) => (
            <Pressable
              key={index}
              onPress={() =>
                moveTile(index)
              }
              style={[
                styles.tile,

                tile === null &&
                  styles.emptyTile,

                canMoveTile(index) &&
                  tile !== null &&
                  styles.movableTile,
              ]}
            >
              {tile !== null && (
                <Text
                  style={
                    styles.tileText
                  }
                >
                  {tile}
                </Text>
              )}
            </Pressable>
          ),
        )}
      </View>

      <Pressable
        style={styles.button}
        onPress={resetPuzzle}
      >
        <Text
          style={styles.buttonText}
        >
          New Puzzle
        </Text>
      </Pressable>

      <Modal
        visible={showResult}
        transparent
        animationType="fade"
      >
        <View
          style={
            styles.modalOverlay
          }
        >
          <View
            style={styles.modalCard}
          >
            <Text
              style={
                styles.resultTitle
              }
            >
              Puzzle Solved!
            </Text>

            <Text
              style={
                styles.resultText
              }
            >
              Completed in {moves}{' '}
              moves
            </Text>

            <Pressable
              style={
                styles.resultButton
              }
              onPress={resetPuzzle}
            >
              <Text
                style={
                  styles.resultButtonText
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
const makeStyles = (BOARD_SIZE, TILE_SIZE, TILE_GAP) =>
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
      width: BOARD_SIZE,
      flexDirection: 'row',
      justifyContent:
        'space-between',
      marginBottom: moderateScale(18),
    },

    statCard: {
      width: '48%',
      backgroundColor: '#17233D',
      borderRadius: moderateScale(18),
      paddingVertical: moderateScale(14),
      alignItems: 'center',
      borderWidth: 1,
      borderColor:
        'rgba(255,255,255,0.05)',
    },

    statValue: {
      color: '#A78BFA',
      fontSize: moderateScale(22),
      fontWeight: '800',
    },

    statLabel: {
      color: '#94A3B8',
      marginTop: moderateScale(4),
      fontSize: moderateScale(12),
    },

    board: {
      width: BOARD_SIZE,
      height: BOARD_SIZE,
      backgroundColor: '#17233D',
      borderRadius: moderateScale(24),
      padding: TILE_GAP / 2,
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent:
        'space-between',
      marginBottom: moderateScale(22),
    },

    tile: {
      width: TILE_SIZE,
      height: TILE_SIZE,
      marginBottom: TILE_GAP,
      borderRadius: moderateScale(18),
      backgroundColor: '#7C3AED',
      justifyContent: 'center',
      alignItems: 'center',
    },

    movableTile: {
      borderWidth: 3,
      borderColor: '#22C55E',
    },

    emptyTile: {
      backgroundColor: '#0B1630',
      borderWidth: 1,
      borderColor:
        'rgba(255,255,255,0.05)',
    },

    tileText: {
      color: '#FFFFFF',
      fontSize: moderateScale(34),
      fontWeight: '800',
    },

    button: {
      width: BOARD_SIZE,
      height: moderateScale(56),
      borderRadius: moderateScale(18),
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: '#8B5CF6',

      shadowColor: '#8B5CF6',
      shadowOffset: {
        width: 0,
        height: 6,
      },
      shadowOpacity: 0.35,
      shadowRadius: 10,

      elevation: 8,
    },

    buttonText: {
      color: '#FFFFFF',
      fontWeight: '800',
      fontSize: moderateScale(16),
    },

    modalOverlay: {
      flex: 1,
      backgroundColor:
        'rgba(0,0,0,0.75)',
      justifyContent: 'center',
      alignItems: 'center',
    },

    modalCard: {
      width: moderateScale(300),
      padding: moderateScale(28),
      borderRadius: moderateScale(28),
      alignItems: 'center',
      backgroundColor: '#0F172A',
      borderWidth: 1,
      borderColor:
        'rgba(255,255,255,0.08)',
    },

    resultTitle: {
      color: '#FFFFFF',
      fontSize: moderateScale(26),
      fontWeight: '800',
      marginBottom: moderateScale(10),
    },

    resultText: {
      color: '#CBD5E1',
      fontSize: moderateScale(16),
      marginBottom: moderateScale(24),
    },

    resultButton: {
      width: '100%',
      height: moderateScale(54),
      borderRadius: moderateScale(18),
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: '#8B5CF6',
    },

    resultButtonText: {
      color: '#FFFFFF',
      fontWeight: '800',
      fontSize: moderateScale(16),
    },
  });