import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Image,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import { Query } from 'appwrite';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { launchImageLibrary } from 'react-native-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Adjust these two paths if your folder structure differs — they assume
// src/services/authService.js and src/services/appwrite.js, matching the
// relative imports used in your LoginScreen/SignupScreen.
import { getCurrentUser, logout } from '../../services/authService';
import { account, databases, DATABASE_ID, COLLECTIONS } from '../../services/appwrite';

// Local-only storage key for the profile photo. Deliberately NOT sent to
// Appwrite — this key is namespaced per-user so switching accounts on the
// same device doesn't show the previous user's photo.
const getImageStorageKey = (userId) => `profileImage:${userId}`;

// `standalone` controls whether this component supplies its own top/side
// spacing and a back button. When rendered inside Settings.js, the parent
// already handles the header, top inset, and horizontal padding — so keep
// the default false there. When registered as its own Stack.Screen (e.g.
// opened from a profile avatar tap), pass standalone={true} so it doesn't
// render under the status bar/notch and has a way to navigate back.
export default function AccountTab({ standalone = false }) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [userId, setUserId] = useState(null);
  const [profileDocId, setProfileDocId] = useState(null);
  const [imageUri, setImageUri] = useState(null); // local-only, never sent to Appwrite

  useEffect(() => {
    loadUser();
  }, []);

  const loadUser = async () => {
    try {
      const authUser = await getCurrentUser();

      if (!authUser) {
        navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
        return;
      }

      setUserId(authUser.$id);
      setFullName(authUser.name || '');
      setEmail(authUser.email || '');

      // Load the locally-stored image for this specific user, if any.
      const storedImage = await AsyncStorage.getItem(getImageStorageKey(authUser.$id));
      if (storedImage) {
        setImageUri(storedImage);
      }

      const res = await databases.listDocuments(
        DATABASE_ID,
        COLLECTIONS.USERS,
        [Query.equal('userId', authUser.$id)]
      );

      if (res.documents.length > 0) {
        setProfileDocId(res.documents[0].$id);
      }
    } catch (err) {
      console.error('Failed to load user:', err);
      Alert.alert('Error', 'Could not load your account details.');
    } finally {
      setLoading(false);
    }
  };

  const requestGalleryPermission = async () => {
    if (Platform.OS !== 'android') return true; // iOS handles this via Info.plist prompt automatically

    // Android 13+ (API 33+) requires the runtime READ_MEDIA_IMAGES prompt —
    // the manifest entry alone isn't enough. Older Android versions either
    // don't need it or are covered by READ_EXTERNAL_STORAGE at install time.
    if (Platform.Version >= 33) {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES,
        {
          title: 'Photo Access',
          message: 'Allow access to your photos to set a profile picture.',
          buttonPositive: 'Allow',
          buttonNegative: 'Deny',
        }
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    }

    return true;
  };

  const handleChangeImage = async () => {
    console.log('🖼️ Change Image tapped');

    const hasPermission = await requestGalleryPermission();
    console.log('🖼️ Permission result:', hasPermission);

    if (!hasPermission) {
      Alert.alert(
        'Permission Needed',
        'Photo access is required to change your profile picture.'
      );
      return;
    }

    console.log('🖼️ Calling launchImageLibrary...');

    launchImageLibrary(
      { mediaType: 'photo', quality: 0.7, selectionLimit: 1 },
      async (response) => {
        console.log('🖼️ Picker response:', JSON.stringify(response));

        if (response.didCancel) {
          console.log('🖼️ User cancelled picker');
          return;
        }

        if (response.errorCode) {
          console.log('🖼️ Picker error:', response.errorCode, response.errorMessage);
          Alert.alert('Error', response.errorMessage || 'Could not open photo library.');
          return;
        }

        const asset = response.assets?.[0];
        if (!asset?.uri || !userId) {
          console.log('🖼️ No asset or userId — asset:', asset, 'userId:', userId);
          return;
        }

        try {
          // Saved to AsyncStorage only — this never touches Appwrite or any
          // backend, so it stays local to this device.
          await AsyncStorage.setItem(getImageStorageKey(userId), asset.uri);
          setImageUri(asset.uri);
        } catch (err) {
          console.error('Failed to save local profile image:', err);
          Alert.alert('Error', 'Could not save the image on this device.');
        }
      }
    );
  };

  const handleSaveChanges = async () => {
    if (!fullName.trim()) {
      Alert.alert('Error', 'Name cannot be empty.');
      return;
    }

    setSaving(true);
    try {
      await account.updateName(fullName.trim());

      if (profileDocId) {
        await databases.updateDocument(
          DATABASE_ID,
          COLLECTIONS.USERS,
          profileDocId,
          { name: fullName.trim() }
        );
      }

      Alert.alert('Saved', 'Your changes have been saved.');
    } catch (err) {
      console.error('Failed to save changes:', err);
      Alert.alert('Error', err?.message || 'Could not save your changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          const result = await logout();
          if (result.success) {
            navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
          } else {
            Alert.alert('Error', result.error || 'Could not sign out.');
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View
        style={[
          styles.pageContainer,
          standalone && { paddingTop: insets.top },
        ]}
      >
        <View style={styles.loadingContainer}>
          <ActivityIndicator color="#8b5cf6" />
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.pageContainer,
        standalone && {
          paddingTop: insets.top + 16,
          paddingHorizontal: 20,
        },
      ]}
    >
      {standalone && (
        <View style={styles.standaloneHeaderRow}>
          <Text style={styles.standaloneHeaderTitle}>User Profile</Text>
        </View>
      )}

      <Text style={styles.sectionTitle}>Account</Text>
      <Text style={styles.sectionSubtitle}>
        Manage your account information and profile settings.
      </Text>

      <View style={styles.avatarRow}>
        <View style={styles.avatar}>
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={styles.avatarImage} />
          ) : (
            <Text style={styles.avatarText}>
              {fullName ? fullName.charAt(0).toUpperCase() : '?'}
            </Text>
          )}
        </View>
        <TouchableOpacity style={styles.secondaryButton} onPress={handleChangeImage}>
          <Text style={styles.secondaryButtonText}>Change Image</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>Full Name</Text>
        <TextInput
          value={fullName}
          onChangeText={setFullName}
          style={styles.input}
          placeholderTextColor="#666"
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>Email</Text>
        {/* Read-only: Appwrite's account.updateEmail() requires the current
            password to re-authenticate, so email changes need a separate
            "change email" flow (password prompt), not a plain text field. */}
        <View style={styles.inputDisabled}>
          <Text style={styles.inputDisabledText}>{email || 'No email found'}</Text>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.primaryButton, saving && styles.buttonDisabled]}
        onPress={handleSaveChanges}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color="#fff" size="small" />
        ) : (
          <Text style={styles.primaryButtonText}>Save Changes</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity style={styles.textOnlyButton} onPress={handleSignOut}>
        <Text style={styles.textOnlyButtonText}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  pageContainer: { flex: 1, backgroundColor: '#0F172A' },
  loadingContainer: { paddingVertical: 60, alignItems: 'center' },
  backButton: {
    paddingVertical: 6,
    paddingRight: 10,
  },
  backButtonText: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '500',
  },
  standaloneHeaderTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },
  sectionTitle: { color: '#fff', fontSize: 16, fontWeight: '600' },
  sectionSubtitle: { color: 'rgba(255,255,255,0.5)', fontSize: 13, marginTop: 4 },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 24 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#8b5cf6',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarText: { color: '#fff', fontSize: 20, fontWeight: '600' },
  fieldGroup: { marginTop: 20 },
  label: { color: 'rgba(255,255,255,0.5)', fontSize: 12, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#fff',
    fontSize: 14,
  },
  inputDisabled: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inputDisabledText: { color: 'rgba(255,255,255,0.7)', fontSize: 14 },
  primaryButton: {
    backgroundColor: '#4f46e5',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 24,
  },
  buttonDisabled: { opacity: 0.6 },
  primaryButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  textOnlyButton: { paddingVertical: 10, alignItems: 'center', marginTop: 8 },
  textOnlyButtonText: { color: 'rgba(255,255,255,0.5)', fontSize: 14 },
  secondaryButton: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryButtonText: { color: '#fff', fontSize: 13, fontWeight: '500' },
  standaloneHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },

});