import React from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import Svg, { Circle } from 'react-native-svg';
import BackArrow from '../../assests/icons/back_arrow.svg';

// ---------------------------------------------------------
// Per-type config. Flashcards has no scoring — it's a
// completion/mastery message only. Quiz & fill-blanks show
// a real score with a progress ring and mastery-based copy.
// ---------------------------------------------------------
const RESULT_CONFIG = {
  flashcards: {
    kind: 'completion',
    title: 'Topic Mastered',
    subtitle: 'You reviewed every card in this set.',
    icon: 'ribbon-outline',
    message: "You've mastered this topic. Good to go!",
  },
  fillblanks: {
    kind: 'scored',
    title: 'Fill in the Blanks Completed',
    subtitle: 'You reconstructed the knowledge step by step.',
    icon: 'create-outline',
  },
  quiz: {
    kind: 'scored',
    title: 'Quiz Completed',
    subtitle: 'Great job testing your understanding.',
    icon: 'trophy-outline',
  },
};

// Mastery tiers for scored types — drives color + headline + label
function getMastery(percentage) {
  if (percentage >= 80) {
    return {
      color: '#22C55E',
      tint: 'rgba(34,197,94,0.12)',
      headline: 'Congratulations! Strong mastery.',
      label: 'Excellent mastery',
    };
  }
  if (percentage >= 50) {
    return {
      color: '#6366F1',
      tint: 'rgba(99,102,241,0.12)',
      headline: 'Nice work! Good progress.',
      label: 'Good mastery',
    };
  }
  return {
    color: '#F97316',
    tint: 'rgba(249,115,22,0.12)',
    headline: "Keep going — you'll get there.",
    label: 'Needs more study',
  };
}

export default function QuizResultScreen({ route, navigation }) {
  const score = route?.params?.score ?? 0;
  const total = route?.params?.total ?? 0;
  const type = route?.params?.type ?? 'quiz';
  // This screen only ever receives route.params — there is no `result`
  // or `meta` in scope here. The screens that navigate to ResultScreen
  // (FlashcardScreen, quiz, fill-blanks) are responsible for passing
  // `topic` in through navigation.navigate('ResultScreen', { topic: ... }).
  const topic = route?.params?.topic;

  const { width, height } = useWindowDimensions();

  // Scale relative to a 375x812 baseline so things shrink
  // gracefully on small emulators instead of overflowing.
  const scale = Math.min(width / 375, height / 700);
  const clampedScale = Math.max(0.78, Math.min(scale, 1.15));
  const s = (size) => Math.round(size * clampedScale);

  const config = RESULT_CONFIG[type] || RESULT_CONFIG.quiz;
  const isScored = config.kind === 'scored';
  const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
  const mastery = isScored ? getMastery(percentage) : null;

  // "Try Again" only makes sense for retryable exercises. Quiz results
  // specifically no longer show it — Back to Home is the only exit there.
  // Fill-blanks keeps "Try Again" and flashcards keeps "Review Again".
  const showSecondaryAction =
    type !== 'quiz' && type !== 'fillblanks';

  // Progress ring math (only used for scored types)
  const ringSize = s(180);
  const strokeWidth = s(12);
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - percentage / 100);

  const accentColor = isScored ? mastery.color : '#22C55E';
  const accentTint = isScored ? mastery.tint : 'rgba(34,197,94,0.12)';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Removed the `minHeight: height` + trailing flex-spacer combo that
          was forcing this content to fill the whole screen and pinning the
          buttons to the very bottom edge. Content now sits at its natural
          height and the buttons follow directly under the card with a
          fixed gap (styles.actions.marginTop below), scrolling only if the
          content genuinely doesn't fit. */}
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingVertical: s(24) }]}
        showsVerticalScrollIndicator={false}
      >
      {/* Back */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()}>
          <BackArrow width={24} height={24} />
        </Pressable>
      </View>

        {/* Icon badge */}
        <View
          style={[
            styles.iconBadge,
            {
              width: s(96),
              height: s(96),
              borderRadius: s(48),
              backgroundColor: accentTint,
            },
          ]}
        >
          <Icon name={config.icon} size={s(48)} color={accentColor} />
        </View>

        <Text style={[styles.title, { fontSize: s(26) }]}>{config.title}</Text>
        <Text style={[styles.subtitle, { fontSize: s(15) }]}>
          {topic ? `${config.subtitle} — ${topic}` : config.subtitle}
        </Text>

        {isScored ? (
          // ---------------- SCORED (quiz / fill-in-the-blanks) ----------------
          <View style={[styles.card, { padding: s(28), borderRadius: s(24) }]}>
            <Text style={[styles.headline, { fontSize: s(17), color: mastery.color }]}>
              {mastery.headline}
            </Text>

            <View
              style={{
                width: ringSize,
                height: ringSize,
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: s(20),
              }}
            >
              <Svg width={ringSize} height={ringSize}>
                <Circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  stroke="#1E293B"
                  strokeWidth={strokeWidth}
                  fill="none"
                />
                <Circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  stroke={mastery.color}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  fill="none"
                  rotation="-90"
                  origin={`${ringSize / 2}, ${ringSize / 2}`}
                />
              </Svg>

              <View style={styles.ringCenter}>
                <Text style={[styles.percent, { fontSize: s(30), color: mastery.color }]}>
                  {percentage}%
                </Text>
              </View>
            </View>

            <Text style={[styles.score, { fontSize: s(18), marginTop: s(16) }]}>
              {score} / {total} correct
            </Text>

            <View style={[styles.pill, { backgroundColor: mastery.tint, marginTop: s(10) }]}>
              <Icon
                name={
                  percentage >= 80
                    ? 'school-outline'
                    : percentage >= 50
                    ? 'trending-up'
                    : 'refresh-outline'
                }
                size={s(14)}
                color={mastery.color}
                style={{ marginRight: 6 }}
              />
              <Text style={[styles.pillLabel, { color: mastery.color, fontSize: s(13) }]}>
                {mastery.label}
              </Text>
            </View>
          </View>
        ) : (
          // ---------------- COMPLETION (flashcards) ----------------
          <View style={[styles.card, { padding: s(32), borderRadius: s(24) }]}>
            <Icon name="checkmark-circle" size={s(64)} color={accentColor} />
            <Text
              style={[
                styles.masteryMessage,
                { fontSize: s(19), marginTop: s(16) },
              ]}
            >
              {config.message}
            </Text>

            <View style={[styles.pill, { backgroundColor: accentTint, marginTop: s(16) }]}>
              <Icon name="ribbon-outline" size={s(14)} color={accentColor} style={{ marginRight: 6 }} />
              <Text style={[styles.pillLabel, { color: accentColor, fontSize: s(13) }]}>
                Topic complete
              </Text>
            </View>
          </View>
        )}

        <View style={[styles.actions, { marginTop: s(32) }]}>
          <Pressable
            style={({ pressed }) => [
              styles.button,
              { paddingVertical: s(16), borderRadius: s(16) },
              pressed && styles.buttonPressed,
            ]}
            onPress={() => navigation.navigate('Chat')}
          >
            <Icon name="home-outline" size={s(18)} color="#fff" style={{ marginRight: 8 }} />
            <Text style={[styles.buttonText, { fontSize: s(16) }]}>Back to Home</Text>
          </Pressable>

          {showSecondaryAction && (
            <Pressable
              style={({ pressed }) => [
                styles.secondaryButton,
                { paddingVertical: s(16), borderRadius: s(16), marginTop: s(12) },
                pressed && styles.secondaryButtonPressed,
              ]}
              onPress={() => navigation.goBack()}
            >
              <Icon name="refresh-outline" size={s(18)} color="#6366F1" style={{ marginRight: 8 }} />
              <Text style={[styles.secondaryButtonText, { fontSize: s(16) }]}>
                {config.kind === 'completion' ? 'Review Again' : 'Try Again'}
              </Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1220',
  },

  scrollContent: {
    paddingHorizontal: 24,
    alignItems: 'center',
  },

  header: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },

  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#111C35',
  },

  iconBadge: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },

  title: {
    color: '#F1F5F9',
    fontWeight: '800',
    marginTop: 20,
    textAlign: 'center',
  },

  subtitle: {
    color: '#94A3B8',
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 12,
  },

  card: {
    width: '100%',
    backgroundColor: '#111C35',
    alignItems: 'center',
    marginTop: 28,
  },

  headline: {
    fontWeight: '700',
    textAlign: 'center',
  },

  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },

  percent: {
    fontWeight: '800',
  },

  score: {
    color: '#E2E8F0',
    fontWeight: '600',
  },

  masteryMessage: {
    color: '#E2E8F0',
    fontWeight: '700',
    textAlign: 'center',
  },

  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },

  pillLabel: {
    fontWeight: '700',
  },

  actions: {
    width: '100%',
  },

  button: {
    width: '100%',
    backgroundColor: '#6366F1',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  buttonPressed: {
    opacity: 0.85,
  },

  buttonText: {
    color: '#fff',
    fontWeight: '700',
  },

  secondaryButton: {
    width: '100%',
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: '#6366F1',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  secondaryButtonPressed: {
    backgroundColor: 'rgba(99,102,241,0.08)',
  },

  secondaryButtonText: {
    color: '#6366F1',
    fontWeight: '700',
  },
});