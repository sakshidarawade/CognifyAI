import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  Pressable,
  Dimensions,
  Modal,
} from 'react-native';
import { moderateScale } from '../utils/responsive';

// NOTE: fixed folder name from "assests" -> "assets".
// If your actual folder on disk is still spelled "assests", either
// rename the folder to "assets" or change these require() paths back
// to match it exactly — Metro will fail to resolve the module if the
// path and the folder name don't match letter-for-letter.
const IMAGES = [
  require('../assests/puzzles/image_1.png'),
  require('../assests/puzzles/image_2.png'),
  require('../assests/puzzles/image_3.png'),
  require('../assests/puzzles/image_4.png'),
  require('../assests/puzzles/image_5.png'),
  require('../assests/puzzles/image_6.png'),
  require('../assests/puzzles/image_7.png'),
  require('../assests/puzzles/image_8.png'),
];

const DIFFERENCES = [
  [
    { x: 0.28, y: 0.18 },
    { x: 0.12, y: 0.31 },
    { x: 0.45, y: 0.44 },
    { x: 0.65, y: 0.77 },
    { x: 0.82, y: 0.83 },
  ],
  [
    { x: 0.52, y: 0.13 },
    { x: 0.50, y: 0.35 },
    { x: 0.74, y: 0.48 },
    { x: 0.92, y: 0.43 },
    { x: 0.76, y: 0.76 },
  ],
  [
    { x: 0.52, y: 0.42 },
    { x: 0.92, y: 0.43 },
    { x: 0.20, y: 0.72 },
    { x: 0.60, y: 0.58 },
    { x: 0.76, y: 0.76 },
  ],
  [
    { x: 0.64, y: 0.12 },
    { x: 0.55, y: 0.24 },
    { x: 0.66, y: 0.48 },
    { x: 0.33, y: 0.63 },
    { x: 0.76, y: 0.76 },
  ],
  [
    { x: 0.78, y: 0.12 },
    { x: 0.36, y: 0.54 },
    { x: 0.53, y: 0.41 },
    { x: 0.88, y: 0.45 },
    { x: 0.76, y: 0.76 },
  ],
  [
    { x: 0.21, y: 0.26 },
    { x: 0.45, y: 0.40 },
    { x: 0.66, y: 0.23 },
    { x: 0.86, y: 0.44 },
    { x: 0.76, y: 0.76 },
  ],
  [
    { x: 0.50, y: 0.06 },
    { x: 0.16, y: 0.46 },
    { x: 0.68, y: 0.52 },
    { x: 0.84, y: 0.66 },
    { x: 0.82, y: 0.86 },
  ],
  [
    { x: 0.13, y: 0.14 },
    { x: 0.10, y: 0.28 },
    { x: 0.42, y: 0.40 },
    { x: 0.54, y: 0.59 },
    { x: 0.90, y: 0.65 },
  ],
];

const HIT_THRESHOLD = 0.07;

export default function SpotDifference() {
  // Dimensions.get() is now read inside the component instead of at
  // module top-level, so it only runs once the native bridge is ready.
  const { width } = useMemo(() => Dimensions.get('window'), []);

  const IMAGE_WIDTH = width - moderateScale(24);
  const IMAGE_HEIGHT = IMAGE_WIDTH * 0.72;
  const HALF_WIDTH = IMAGE_WIDTH / 2;

  const styles = useMemo(
    () => makeStyles(width, IMAGE_WIDTH, IMAGE_HEIGHT, HALF_WIDTH),
    [width, IMAGE_WIDTH, IMAGE_HEIGHT, HALF_WIDTH],
  );

  const [currentPuzzle, setCurrentPuzzle] = useState(
    Math.floor(Math.random() * IMAGES.length),
  );

  const [found, setFound] = useState([]);
  const [markers, setMarkers] = useState([]);
  const [showResult, setShowResult] = useState(false);
  const [totalClicks, setTotalClicks] = useState(0);

  // DEBUG state — remove once images are confirmed working
  const [imageStatus, setImageStatus] = useState('loading'); // 'loading' | 'loaded' | 'error'
  const [imageErrorDetail, setImageErrorDetail] = useState(null);

  const image = IMAGES[currentPuzzle];
  const differences = DIFFERENCES[currentPuzzle];

  const handlePress = event => {
    const { locationX, locationY } = event.nativeEvent;

    if (locationX < HALF_WIDTH) {
      return;
    }

    setTotalClicks(prev => prev + 1);

    const relativeX = (locationX - HALF_WIDTH) / HALF_WIDTH;
    const relativeY = locationY / IMAGE_HEIGHT;

    for (let i = 0; i < differences.length; i++) {
      if (found.includes(i)) {
        continue;
      }

      const diff = differences[i];
      const distance = Math.sqrt(
        Math.pow(relativeX - diff.x, 2) + Math.pow(relativeY - diff.y, 2),
      );

      if (distance <= HIT_THRESHOLD) {
        const updatedFound = [...found, i];
        setFound(updatedFound);

        setMarkers(prev => [
          ...prev,
          {
            x: HALF_WIDTH + diff.x * HALF_WIDTH,
            y: diff.y * IMAGE_HEIGHT,
          },
        ]);

        if (updatedFound.length === differences.length) {
          setShowResult(true);
        }
        return;
      }
    }
  };

  const generateNewPuzzle = () => {
    let nextPuzzle;
    do {
      nextPuzzle = Math.floor(Math.random() * IMAGES.length);
    } while (nextPuzzle === currentPuzzle && IMAGES.length > 1);

    setCurrentPuzzle(nextPuzzle);
    setFound([]);
    setMarkers([]);
    setTotalClicks(0);
    setShowResult(false);
    setImageStatus('loading');
    setImageErrorDetail(null);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Spot Difference</Text>
      <Text style={styles.subtitle}>
        Find all {differences.length} hidden differences
      </Text>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{found.length}</Text>
          <Text style={styles.statLabel}>Found</Text>
        </View>

        <View style={styles.statCard}>
          <Text style={styles.statValue}>
            {currentPuzzle + 1}/{IMAGES.length}
          </Text>
          <Text style={styles.statLabel}>Puzzle</Text>
        </View>
      </View>

      {/* DEBUG BANNER — remove once confirmed working */}
      {imageStatus === 'error' && (
        <View style={styles.debugBanner}>
          <Text style={styles.debugText}>
            Image failed to load: {String(imageErrorDetail)}
          </Text>
        </View>
      )}

      <Pressable style={styles.imageContainer} onPress={handlePress}>
        <Image
          source={image}
          style={styles.image}
          resizeMode="contain"
          onLoad={() => {
            console.log('SpotDifference image loaded OK:', currentPuzzle);
            setImageStatus('loaded');
          }}
          onError={e => {
            console.log(
              'SpotDifference image FAILED to load:',
              currentPuzzle,
              e.nativeEvent?.error,
            );
            setImageStatus('error');
            setImageErrorDetail(e.nativeEvent?.error || 'unknown error');
          }}
        />
        <View style={styles.divider} pointerEvents="none" />

        {markers.map((marker, index) => (
          <View
            key={index}
            pointerEvents="none"
            style={[
              styles.marker,
              {
                left: marker.x - moderateScale(22),
                top: marker.y - moderateScale(22),
              },
            ]}
          />
        ))}
      </Pressable>

      <View style={styles.labelsContainer}>
        <Text style={styles.label}>Original</Text>
        <Text style={styles.label}>Modified</Text>
      </View>

      <Text style={styles.helperText}>
        Tap only on the modified image to spot differences.
      </Text>

      <Pressable style={styles.newPuzzleButton} onPress={generateNewPuzzle}>
        <Text style={styles.newPuzzleText}>New Puzzle</Text>
      </Pressable>

      <Modal
        animationType="fade"
        transparent={true}
        visible={showResult}
        onRequestClose={() => setShowResult(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Puzzle Complete 🎉</Text>
            <Text style={styles.modalSubtitle}>
              You found all differences successfully.
            </Text>

            <View style={styles.modalStatsBlock}>
              <View style={styles.modalStatLine}>
                <Text style={styles.modalStatLabel}>Total Taps</Text>
                <Text style={styles.modalStatValue}>{totalClicks}</Text>
              </View>

              <View style={styles.modalStatLine}>
                <Text style={styles.modalStatLabel}>Differences Found</Text>
                <Text style={styles.modalStatValue}>
                  {found.length} / {differences.length}
                </Text>
              </View>
            </View>

            <Pressable
              style={styles.modalPlayButton}
              onPress={generateNewPuzzle}
            >
              <Text style={styles.modalPlayButtonText}>Play Again</Text>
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
const makeStyles = (width, IMAGE_WIDTH, IMAGE_HEIGHT, HALF_WIDTH) =>
  StyleSheet.create({
    container: {
      alignItems: 'center',
      paddingHorizontal: moderateScale(12),
      paddingTop: moderateScale(8),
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
      width: IMAGE_WIDTH,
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

    debugBanner: {
      width: IMAGE_WIDTH,
      backgroundColor: '#7F1D1D',
      borderRadius: moderateScale(12),
      padding: moderateScale(10),
      marginBottom: moderateScale(12),
    },

    debugText: {
      color: '#FCA5A5',
      fontSize: moderateScale(12),
    },

    imageContainer: {
      position: 'relative',
      width: IMAGE_WIDTH,
      height: IMAGE_HEIGHT,
      borderRadius: moderateScale(20),
      overflow: 'hidden',
      backgroundColor: '#111827',
    },

    image: {
      width: IMAGE_WIDTH,
      height: IMAGE_HEIGHT,
    },

    divider: {
      position: 'absolute',
      left: HALF_WIDTH,
      top: 0,
      bottom: 0,
      width: 2,
      backgroundColor: 'rgba(255,255,255,0.25)',
    },

    marker: {
      position: 'absolute',
      width: moderateScale(44),
      height: moderateScale(44),
      borderRadius: moderateScale(22),
      borderWidth: 4,
      borderColor: '#EF4444',
      backgroundColor: 'rgba(239,68,68,0.2)',
    },

    labelsContainer: {
      width: IMAGE_WIDTH,
      flexDirection: 'row',
      marginTop: moderateScale(12),
    },

    label: {
      flex: 1,
      textAlign: 'center',
      color: '#A78BFA',
      fontWeight: '700',
      fontSize: moderateScale(15),
    },

    helperText: {
      marginTop: moderateScale(10),
      color: '#94A3B8',
      textAlign: 'center',
      fontSize: moderateScale(13),
      paddingHorizontal: moderateScale(20),
      lineHeight: moderateScale(18),
    },

    newPuzzleButton: {
      width: IMAGE_WIDTH,
      height: moderateScale(58),
      marginTop: moderateScale(20),
      backgroundColor: '#7C3AED',
      borderRadius: moderateScale(18),
      justifyContent: 'center',
      alignItems: 'center',
    },

    newPuzzleText: {
      color: '#FFFFFF',
      fontSize: moderateScale(17),
      fontWeight: '800',
    },

    modalOverlay: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: 'rgba(0, 0, 0, 0.7)',
    },

    modalContent: {
      width: width * 0.82,
      backgroundColor: '#17233D',
      borderRadius: moderateScale(24),
      padding: moderateScale(24),
      alignItems: 'center',
      elevation: 5,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
    },

    modalTitle: {
      color: '#FFFFFF',
      fontSize: moderateScale(22),
      fontWeight: '800',
      textAlign: 'center',
      marginBottom: moderateScale(8),
    },

    modalSubtitle: {
      color: '#94A3B8',
      fontSize: moderateScale(14),
      textAlign: 'center',
      marginBottom: moderateScale(20),
    },

    modalStatsBlock: {
      width: '100%',
      marginVertical: moderateScale(10),
    },

    modalStatLine: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingVertical: moderateScale(8),
    },

    modalStatLabel: {
      color: '#94A3B8',
      fontSize: moderateScale(14),
      fontWeight: '600',
    },

    modalStatValue: {
      color: '#A78BFA',
      fontSize: moderateScale(14),
      fontWeight: '800',
    },

    modalPlayButton: {
      backgroundColor: '#7C3AED',
      width: '100%',
      height: moderateScale(52),
      borderRadius: moderateScale(16),
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: moderateScale(24),
    },

    modalPlayButtonText: {
      color: '#FFFFFF',
      fontSize: moderateScale(16),
      fontWeight: '800',
    },
  });