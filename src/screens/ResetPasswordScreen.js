import React, { useState, useEffect } from 'react';
import {
  View,
 Text,
  TextInput,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';

import { account } from '../services/appwrite';

export default function ResetPasswordScreen({
  route,
  navigation,
}) {
  const { userId, secret } = route.params || {};

  useEffect(() => {
    console.log('====================');
    console.log('RESET SCREEN OPENED');
    console.log('ROUTE PARAMS:', route?.params);
    console.log('USER ID:', userId);
    console.log('SECRET:', secret);
    console.log('====================');
  }, [route, userId, secret]);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] =
    useState('');
  const [loading, setLoading] = useState(false);

  const handleResetPassword = async () => {
    if (!password || !confirmPassword) {
      Alert.alert(
        'Error',
        'Please fill all fields'
      );
      return;
    }

    if (password.length < 8) {
      Alert.alert(
        'Error',
        'Password must be at least 8 characters'
      );
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert(
        'Error',
        'Passwords do not match'
      );
      return;
    }

    if (!userId || !secret) {
      Alert.alert(
        'Error',
        'Invalid or expired reset link'
      );
      return;
    }

    try {
      setLoading(true);

      await account.updateRecovery(
        userId,
        secret,
        password,
        confirmPassword
      );

      Alert.alert(
        'Success',
        'Password has been reset successfully',
        [
          {
            text: 'OK',
            onPress: () => {
              navigation.reset({
                index: 0,
                routes: [{ name: 'Login' }],
              });
            },
          },
        ]
      );
    } catch (error) {
      console.log(
        'RESET PASSWORD ERROR:',
        error
      );

      Alert.alert(
        'Error',
        error?.message ||
          'Failed to reset password'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={
        Platform.OS === 'ios'
          ? 'padding'
          : 'height'
      }
      style={styles.container}
    >
      <View style={styles.card}>
        <Text style={styles.title}>
          Reset Password
        </Text>

        <Text style={styles.subtitle}>
          Create a new password for your account
        </Text>

        <TextInput
          placeholder="New Password"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          style={styles.input}
        />

        <TextInput
          placeholder="Confirm Password"
          secureTextEntry
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          style={styles.input}
        />

        <Pressable
          style={styles.button}
          onPress={handleResetPassword}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {loading
              ? 'Resetting...'
              : 'Reset Password'}
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    elevation: 5,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: 'gray',
    marginBottom: 20,
  },
  input: {
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  button: {
    backgroundColor: '#000',
    padding: 14,
    borderRadius: 10,
    marginTop: 8,
  },
  buttonText: {
    color: '#FFF',
    textAlign: 'center',
    fontWeight: '600',
  },
});