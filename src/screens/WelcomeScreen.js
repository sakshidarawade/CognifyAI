import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';

import { colors } from '../theme/colors';
import { typography } from '../theme/typography';
import { spacing } from '../theme/spacing';
import { radius } from '../theme/radius';

export default function WelcomeScreen({ navigation }) {
  const features = [
    'Chat. Learn. Practice. Master with AI.',
    'Your personal AI that teaches and tests you.',
    'Turn notes into real understanding.',
    'Smarter studying that adapts to you.',
  ];

  return (
    <View style={styles.container}>
      <Text style={styles.logo}>CognifyAI 🧠</Text>

      <Text style={styles.tagline}>
        AI-Powered Study Assistant
      </Text>

      <View style={styles.features}>
        {features.map((item, index) => (
          <View key={index} style={styles.featureRow}>
            <Text style={styles.icon}>🎓</Text>

            <Text style={styles.featureText}>
              {item}
            </Text>
          </View>
        ))}
      </View>

      <TouchableOpacity
        style={styles.primaryButton}
        onPress={() => navigation.navigate('Signup')}
      >
        <Text style={styles.primaryButtonText}>
          Get Started
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => navigation.navigate('Login')}
      >
        <Text style={styles.loginText}>
          Already have an account? Log In
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },

  logo: {
    ...typography.h1,
    color: colors.primary,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },

  tagline: {
    ...typography.body,
    color: colors.muted,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },

  features: {
    marginBottom: spacing.xl,
  },

  featureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
  },

  icon: {
    width: 24,
    fontSize: 16,
    marginTop: 2,
  },

  featureText: {
    ...typography.body,
    color: colors.text,
    flex: 1,
  },

  primaryButton: {
    backgroundColor: colors.primary,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
    marginBottom: spacing.lg,
  },

  primaryButtonText: {
    ...typography.button,
  },

  loginText: {
    ...typography.small,
    textAlign: 'center',
    color: colors.muted,
  },
});