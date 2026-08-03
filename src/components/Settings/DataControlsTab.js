import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Adjust this path if your folder structure differs — assumes
// src/services/appwrite.js exports `functions` alongside account/databases.
import { functions } from '../../services/appwrite';

// Set this to the Function ID shown in your Appwrite Console after
// deploying the delete-account function (Functions → your function → ID).
const DELETE_ACCOUNT_FUNCTION_ID = '6a5db836002e307f3aa6';

export default function DataControlsTab() {
  const navigation = useNavigation();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      const execution = await functions.createExecution({
        functionId: DELETE_ACCOUNT_FUNCTION_ID,
        body: '', // no body needed — the function identifies the user from
                  // the authenticated request context, not from anything we send
        async: false, // wait for the result so we know if it actually worked
      });

      const result = JSON.parse(execution.responseBody);

      if (!result.success) {
        throw new Error(result.error || 'Account deletion failed.');
      }

      // Clear all local, on-device data tied to this account (profile
      // image, cached preferences, etc.) since the account no longer exists.
      await AsyncStorage.clear();

      Alert.alert('Account Deleted', 'Your account has been permanently deleted.');
      navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] });
    } catch (err) {
      console.error('Account deletion failed:', err);
      Alert.alert(
        'Error',
        err.message || 'Could not delete your account. Please try again.'
      );
      setConfirming(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <View>
      <Text style={styles.sectionTitle}>Data Controls</Text>
      <Text style={styles.sectionSubtitle}>
        Manage your data and account deletion.
      </Text>

      <TouchableOpacity style={styles.listButton}>
        <Text style={styles.listButtonText}>Export My Data</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.listButton}>
        <Text style={styles.listButtonText}>Manage Uploads</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.listButton}>
        <Text style={styles.listButtonText}>Clear Chat History</Text>
      </TouchableOpacity>

      <View style={styles.dangerZone}>
        <Text style={styles.dangerTitle}>Delete Account</Text>
        <Text style={styles.sectionSubtitle}>
          Permanently delete your account and all data.
        </Text>

        {!confirming ? (
          <TouchableOpacity
            style={styles.deleteButton}
            onPress={() => setConfirming(true)}
          >
            <Text style={styles.deleteButtonText}>Delete</Text>
          </TouchableOpacity>
        ) : (
          <View>
            <Text style={styles.confirmText}>This can't be undone. Are you sure?</Text>
            <View style={styles.confirmRow}>
              <TouchableOpacity
                style={[styles.secondaryButton, { flex: 1 }]}
                onPress={() => setConfirming(false)}
                disabled={deleting}
              >
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.deleteButton, { flex: 1 }, deleting && styles.buttonDisabled]}
                onPress={handleConfirmDelete}
                disabled={deleting}
              >
                {deleting ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.deleteButtonText}>Confirm Delete</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { color: '#fff', fontSize: 16, fontWeight: '600' },
  sectionSubtitle: { color: 'rgba(255,255,255,0.5)', fontSize: 13, marginTop: 4 },
  listButton: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginTop: 12,
  },
  listButtonText: { color: '#fff', fontSize: 14 },
  dangerZone: {
    marginTop: 32,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  dangerTitle: { color: '#f87171', fontSize: 14, fontWeight: '600' },
  deleteButton: {
    backgroundColor: '#dc2626',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  buttonDisabled: { opacity: 0.6 },
  deleteButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  confirmText: { color: 'rgba(255,255,255,0.6)', fontSize: 12, marginTop: 12 },
  confirmRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  secondaryButton: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryButtonText: { color: '#fff', fontSize: 13, fontWeight: '500' },
});