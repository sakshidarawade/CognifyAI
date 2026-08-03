import React from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { colors } from '../theme/colors';
import { typography } from '../theme/typography';
import { spacing } from '../theme/spacing';
import { radius } from '../theme/radius';

export default function Button({ title, onPress, type = 'primary' }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[
        styles.base,
        type === 'primary' && styles.primary,
        type === 'danger' && styles.danger,
      ]}
    >
      <Text style={typography.button}>{title}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: {
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
  },

  primary: {
    backgroundColor: colors.primary,
  },

  danger: {
    backgroundColor: colors.danger,
  },
});