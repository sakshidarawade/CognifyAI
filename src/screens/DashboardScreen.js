import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  View,
  Text,
  Pressable,
  RefreshControl,
  useWindowDimensions,
  StatusBar,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { account } from '../services/appwrite';
import { logout } from '../services/authService';
import { moderateScale, normalizeFont } from '../utils/responsive';

import SettingsIcon from '../assests/icons/settings.svg';

// Single theme, matching every other screen in the app.
const THEME = '#6366F1';
const BG = '#0F172A';
const CARD_BG = '#1E293B';
const BORDER = '#2A3548';

// Scaling now comes from the shared ../utils/responsive helper (same
// clamped moderate-scale approach used across the app — History
// screens, ChatScreen, SplashScreen, SmartViewer) instead of a local
// copy of this logic.

// Keeps the pull-to-refresh spinner visible for at least this long so
// it never just flashes on a fast connection — same pattern used on
// HistoryListScreen/ChatScreen.
const MIN_REFRESH_VISIBLE_MS = 500;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function DashboardScreen({ navigation }) {
  const { width } = useWindowDimensions();
  const s = (size) => moderateScale(size, width, 0.35);
  const f = (size) => normalizeFont(size, width, 0.3);

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const refreshLockRef = useRef(false);

  const fetchUser = useCallback(async () => {
    try {
      const currentUser = await account.get();
      setUser(currentUser);
    } catch (error) {
      console.log(error);
    }
  }, []);

  useEffect(() => {
    fetchUser().finally(() => setLoading(false));
  }, [fetchUser]);

  // Pull-to-refresh actually re-fetches the account session (name/email
  // shown in Your Profile) instead of just spinning for show. Locked
  // against overlapping calls and holds a minimum visible time so it
  // never just flashes on a fast connection.
  const handleRefresh = async () => {
    if (refreshLockRef.current) return;
    refreshLockRef.current = true;
    setRefreshing(true);

    const startedAt = Date.now();
    try {
      await fetchUser();
      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_REFRESH_VISIBLE_MS) {
        await wait(MIN_REFRESH_VISIBLE_MS - elapsed);
      }
    } finally {
      setRefreshing(false);
      refreshLockRef.current = false;
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigation.replace('Welcome');
    } catch (error) {
      console.log(error);
    }
  };

  const Card = ({ children }) => (
    <View
      style={{
        backgroundColor: CARD_BG,
        borderRadius: s(18),
        padding: s(18),
        marginTop: s(18),
        borderWidth: 1,
        borderColor: BORDER,
      }}
    >
      {children}
    </View>
  );

  const CheckItem = ({ text }) => (
    <Text style={{ color: '#FFFFFF', fontSize: f(13.5), marginTop: s(8) }}>
      <Text style={{ color: THEME }}>✓</Text>  {text}
    </Text>
  );

  const settingsIconSize = f(17);

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: BG, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ color: '#FFFFFF', fontSize: f(14) }}>Loading CognifyAI...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: BG }}>
      <StatusBar barStyle="light-content" backgroundColor={BG} translucent={Platform.OS === 'android' ? false : undefined} />

      <ScrollView
        contentContainerStyle={{
          padding: s(20),
          paddingBottom: s(80),
        }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={THEME}
            colors={[THEME]}
            progressBackgroundColor={CARD_BG}
          />
        }
      >
        {/* HEADER — logo sized down so it doesn't dominate the top of
            compact screens (S22 and similar), settings now a real SVG
            icon instead of an emoji glyph. */}
        <View
          style={{
            marginTop: s(6),
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: s(20),
          }}
        >
          <Text style={{ color: THEME, fontSize: f(20), fontWeight: '800' }}>CognifyAI 🧠</Text>

          <Pressable
            onPress={() => navigation.navigate('Settings')}
            hitSlop={s(10)}
            style={({ pressed }) => ({
              width: s(38),
              height: s(38),
              borderRadius: s(19),
              backgroundColor: CARD_BG,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <SettingsIcon width={settingsIconSize} height={settingsIconSize} />
          </Pressable>
        </View>

        {/* HERO */}
        <View style={{ alignItems: 'center', marginTop: s(10) }}>
          <Text style={{ color: '#FFFFFF', fontSize: f(30), fontWeight: '800', textAlign: 'center' }}>
            Learn Smarter,
          </Text>
          <Text style={{ color: THEME, fontSize: f(30), fontWeight: '800', textAlign: 'center' }}>
            Study Faster
          </Text>
          <Text
            style={{
              color: '#94A3B8',
              fontSize: f(13.5),
              textAlign: 'center',
              marginTop: s(15),
              lineHeight: f(13.5) * 1.6,
              paddingHorizontal: s(10),
            }}
          >
            Your AI-powered learning companion for notes, quizzes, summaries and instant doubt solving.
          </Text>

          <Pressable
            onPress={() => navigation.navigate('Chat')}
            style={({ pressed }) => ({
              marginTop: s(25),
              backgroundColor: THEME,
              paddingVertical: s(14),
              paddingHorizontal: s(40),
              borderRadius: s(14),
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: f(15) }}>Get Started</Text>
          </Pressable>
        </View>

        {/* ABOUT */}
        <Card>
          <Text style={{ color: THEME, fontSize: f(19), fontWeight: '700' }}>About CognifyAI 🧠</Text>
          <Text style={{ color: '#CBD5E1', fontSize: f(13.5), marginTop: s(12), lineHeight: f(13.5) * 1.6 }}>
            CognifyAI is an intelligent learning platform designed to help students understand concepts faster using
            Artificial Intelligence.
          </Text>
          <Text style={{ color: '#CBD5E1', fontSize: f(13.5), marginTop: s(10), lineHeight: f(13.5) * 1.6 }}>
            Upload notes, PDFs, images, ask questions, record audio doubts and generate quizzes instantly.
          </Text>
        </Card>

        {/* WHAT YOU CAN DO */}
        <Card>
          <Text style={{ color: '#FFFFFF', fontSize: f(19), fontWeight: '700' }}>What You Can Do</Text>

          <Text style={{ color: THEME, fontSize: f(13.5), marginTop: s(16), fontWeight: '600' }}>
            01 • AI Question Answering
          </Text>
          <Text style={{ color: '#CBD5E1', fontSize: f(13), marginTop: s(5) }}>
            Ask any study question and receive instant AI-powered explanations.
          </Text>

          <Text style={{ color: THEME, fontSize: f(13.5), marginTop: s(16), fontWeight: '600' }}>
            02 • Smart Notes Generator
          </Text>
          <Text style={{ color: '#CBD5E1', fontSize: f(13), marginTop: s(5) }}>
            Generate clean study notes from PDFs, lectures and documents.
          </Text>

          <Text style={{ color: THEME, fontSize: f(13.5), marginTop: s(16), fontWeight: '600' }}>
            03 • Quiz & Flashcards
          </Text>
          <Text style={{ color: '#CBD5E1', fontSize: f(13), marginTop: s(5) }}>
            Create quizzes and flashcards for active learning.
          </Text>

          <Text style={{ color: THEME, fontSize: f(13.5), marginTop: s(16), fontWeight: '600' }}>
            04 • Voice Learning
          </Text>
          <Text style={{ color: '#CBD5E1', fontSize: f(13), marginTop: s(5) }}>
            Speak your doubts instead of typing.
          </Text>
        </Card>

        {/* WHY CHOOSE */}
        <Card>
          <Text style={{ color: THEME, fontSize: f(19), fontWeight: '700' }}>Why CognifyAI 🧠</Text>

          <View style={{ marginTop: s(10) }}>
            <CheckItem text="AI-powered explanations" />
            <CheckItem text="Personalized learning" />
            <CheckItem text="Voice-based questions" />
            <CheckItem text="Quiz generation" />
            <CheckItem text="PDF understanding" />
            <CheckItem text="Available 24×7" />
          </View>
        </Card>

        {/* LOGOUT — kept, since this is the real backend-tied sign-out */}
        <Pressable
          onPress={handleLogout}
          style={({ pressed }) => ({
            marginTop: s(25),
            backgroundColor: '#DC2626',
            paddingVertical: s(15),
            borderRadius: s(14),
            alignItems: 'center',
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: f(15) }}>Logout</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}