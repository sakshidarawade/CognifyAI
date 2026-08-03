import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  StatusBar,
  Platform,
} from 'react-native';

import AccountTab from './AccountTab';
import PreferencesTab from './PreferencesTab';
import DataControlsTab from './DataControlsTab';

const TABS = [
  { id: 'account', label: 'Account' },
  { id: 'preferences', label: 'Preferences' },
  { id: 'data', label: 'Data Controls' },
];

export default function Settings({ navigation }) {
  const [activeTab, setActiveTab] = useState('account');

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Settings</Text>

      </View>

      {/* Tabs */}
      <View style={styles.tabRow}>
        {TABS.map((tab) => (
          <TouchableOpacity
            key={tab.id}
            onPress={() => setActiveTab(tab.id)}
            style={[styles.tabButton, activeTab === tab.id && styles.tabButtonActive]}
          >
            <Text
              style={[styles.tabLabel, activeTab === tab.id && styles.tabLabelActive]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Content */}
      <ScrollView contentContainerStyle={styles.content}>
        {activeTab === 'account' && <AccountTab />}
        {activeTab === 'preferences' && <PreferencesTab />}
        {activeTab === 'data' && <DataControlsTab />}
      </ScrollView>
    </View>
  );
}

// Android's StatusBar.currentHeight is null on iOS, so fall back to 0 there —
// iOS spacing is instead handled by the header's own paddingTop below.
const STATUSBAR_HEIGHT = Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 0;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F172A' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    // This is the actual fix: SafeAreaView from 'react-native' does NOT add
    // top inset on Android, so the header was rendering under the status bar/clock.
    // Platform.select covers both: Android gets the measured status bar height,
    // iOS gets a fixed notch-safe value (44 covers Dynamic Island/notch devices;
    // swap for react-native-safe-area-context's useSafeAreaInsets().top if you
    // add that library for more precise per-device iOS values).
    paddingTop: Platform.select({
      android: STATUSBAR_HEIGHT + 16,
      ios: 54,
      default: 16,
    }),
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  headerTitle: { color: '#fff', fontSize: 17, fontWeight: '600' },
  closeIcon: { color: 'rgba(255,255,255,0.5)', fontSize: 18 },
  tabRow: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 16, gap: 6 },
  tabButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  tabButtonActive: { backgroundColor: 'rgba(255,255,255,0.1)' },
  tabLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 13, fontWeight: '500' },
  tabLabelActive: { color: '#fff' },
  content: { padding: 20 },
});