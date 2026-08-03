import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';

import { login } from '../services/authService';
import EyeIcon from '../assests/icons/visible.svg';
import EyeOffIcon from '../assests/icons/inVisible.svg';

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Error', 'Please enter email and password');
      return;
    }

    try {
      setLoading(true);

      console.log('Starting login...');
      console.log('Email:', email);

      const result = await login(
        email.trim().toLowerCase(),
        password
      );

      console.log('Login Response:', result);

      if (!result.success) {
        Alert.alert(
          'Login Failed',
          result.error || 'Invalid credentials'
        );
        return;
      }

      Alert.alert('Success', 'Login successful');

      navigation.replace('Chat');
    } catch (error) {
      console.log('Login Error:', error);

      Alert.alert(
        'Login Failed',
        error.message || 'Something went wrong'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.card}>
        <Text style={styles.title}>Welcome Back</Text>

        <Text style={styles.subtitle}>
          Login to continue
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor="#9CA3AF"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          value={email}
          onChangeText={setEmail}
        />

        <View style={styles.passwordContainer}>
          <TextInput
            placeholder="Password"
            placeholderTextColor="#9CA3AF"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            style={styles.passwordInput}
          />

          <Pressable
            hitSlop={10}
            onPress={() => setShowPassword(prev => !prev)}
          >
            {showPassword ? (
              <EyeOffIcon width={22} height={22} />
            ) : (
              <EyeIcon width={22} height={22} />
            )}
          </Pressable>
        </View>

        <Pressable
          style={[
            styles.button,
            loading && styles.disabledButton,
          ]}
          onPress={handleLogin}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>
              Login
            </Text>
          )}
        </Pressable>

        <Pressable
          onPress={() =>
            navigation.navigate('ForgotPassword')
          }
        >
          <Text style={styles.link}>
            Forgot Password?
          </Text>
        </Pressable>

        <Pressable
          onPress={() =>
            navigation.navigate('Signup')
          }
        >
          <Text style={styles.link}>
            Don't have an account? Sign up
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: '#0F172A',
    padding: 20,
  },

  card: {
    backgroundColor: '#FFFFFF',
    padding: 24,
    borderRadius: 18,
    elevation: 5,
  },

  title: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 6,
    color: '#111827',
  },

  subtitle: {
    color: '#6B7280',
    marginBottom: 20,
  },

  input: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    color: '#000',
    padding: 14,
    marginBottom: 12,
  },

  button: {
    backgroundColor: '#000',
    padding: 15,
    borderRadius: 10,
    marginTop: 8,
  },

  disabledButton: {
    opacity: 0.7,
  },

  buttonText: {
    color: '#fff',
    textAlign: 'center',
    fontWeight: '600',
    fontSize: 16,
  },

  link: {
    marginTop: 16,
    textAlign: 'center',
    color: '#2563EB',
    fontWeight: '500',
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    marginBottom: 12,
    paddingHorizontal: 12,
  },
  passwordInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 15,
    color: '#000',
  },
});