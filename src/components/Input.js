import React from 'react';
import { TextInput, StyleSheet } from 'react-native';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { radius } from '../theme/radius';
import { typography } from '../theme/typography';

export default function Input(props) {
  return <TextInput {...props} style={styles.input} />;
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: colors.card,
    padding: spacing.md,
    borderRadius: radius.md,
    color: colors.text,
    ...typography.body,
  },
});