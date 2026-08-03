import React, { useState, useEffect } from 'react';
import { View, Text, Switch, StyleSheet, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Local-only preference keys — these are device settings, not tied to the
// user's Appwrite account, so plain AsyncStorage (not a synced field) is
// the right place for them.
const PREFS_STORAGE_KEY = 'preferences';

const DEFAULT_PREFS = {
  soundEffects: false,
  reminders: true,
};

export default function PreferencesTab() {
  const [loading, setLoading] = useState(true);
  const [soundEffects, setSoundEffects] = useState(DEFAULT_PREFS.soundEffects);
  const [reminders, setReminders] = useState(DEFAULT_PREFS.reminders);

  useEffect(() => {
    loadPreferences();
  }, []);

  const loadPreferences = async () => {
    try {
      const stored = await AsyncStorage.getItem(PREFS_STORAGE_KEY);
      if (stored) {
        const prefs = JSON.parse(stored);
        setSoundEffects(prefs.soundEffects ?? DEFAULT_PREFS.soundEffects);
        setReminders(prefs.reminders ?? DEFAULT_PREFS.reminders);
      }
    } catch (err) {
      console.error('Failed to load preferences:', err);
    } finally {
      setLoading(false);
    }
  };

  // Persists the merged preferences object every time any single toggle
  // changes, so the change actually applies immediately rather than only
  // living in local component state until some later "Save" button.
  const persistPrefs = async (updates) => {
    try {
      const stored = await AsyncStorage.getItem(PREFS_STORAGE_KEY);
      const existing = stored ? JSON.parse(stored) : DEFAULT_PREFS;
      const merged = { ...existing, ...updates };
      await AsyncStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(merged));
    } catch (err) {
      console.error('Failed to save preferences:', err);
    }
  };

  const handleSoundEffectsChange = (value) => {
    setSoundEffects(value);
    persistPrefs({ soundEffects: value });
  };

  const handleRemindersChange = (value) => {
    setReminders(value);
    persistPrefs({ reminders: value });
  };

  if (loading) {
    return (
      <View style={styles.pageContainer}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator color="#8b5cf6" />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.pageContainer}>
      <Text style={styles.sectionTitle}>Preferences</Text>
      <Text style={styles.sectionSubtitle}>
        Customize your app experience and interface.
      </Text>

      <View style={styles.row}>
        <Text style={styles.rowLabel}>Theme</Text>
        <Text style={styles.rowValue}>Dark</Text>
      </View>

      <View style={styles.row}>
        <Text style={styles.rowLabel}>Language</Text>
        <Text style={styles.rowValue}>US English</Text>
      </View>

      <View style={styles.row}>
        <View>
          <Text style={styles.rowLabel}>Sound Effects</Text>
          <Text style={styles.rowSub}>Enable sound effects for interactions</Text>
        </View>
        <Switch
          value={soundEffects}
          onValueChange={handleSoundEffectsChange}
          trackColor={{ false: '#333', true: '#4f46e5' }}
          thumbColor="#fff"
        />
      </View>

      <View style={styles.row}>
        <View>
          <Text style={styles.rowLabel}>Study Reminders</Text>
          <Text style={styles.rowSub}>Get notified to keep your streak</Text>
        </View>
        <Switch
          value={reminders}
          onValueChange={handleRemindersChange}
          trackColor={{ false: '#333', true: '#4f46e5' }}
          thumbColor="#fff"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pageContainer: { flex: 1, backgroundColor: '#0F172A' },
  loadingContainer: { paddingVertical: 60, alignItems: 'center' },
  sectionTitle: { color: '#fff', fontSize: 16, fontWeight: '600' },
  sectionSubtitle: { color: 'rgba(255,255,255,0.5)', fontSize: 13, marginTop: 4 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 20,
  },
  rowLabel: { color: '#fff', fontSize: 14 },
  rowSub: { color: 'rgba(255,255,255,0.4)', fontSize: 11, marginTop: 2 },
  rowValue: { color: 'rgba(255,255,255,0.7)', fontSize: 14 },
});