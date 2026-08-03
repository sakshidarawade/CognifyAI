import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';

import MicIcon from '../assests/icons/mic.svg';

export default function RecordContent({ recorder }) {
  if (!recorder) return null;

  const {
    isRecording,
    isPlaying,
    isUploading,

    audioUri,
    uploadedRecording,

    formattedTime,

    startRecording,
    stopRecording,
    playRecording,
    resetRecording,
  } = recorder;

  return (
    <View>
      <Text style={styles.title}>Record Audio</Text>

      <Text style={styles.subtitle}>
        Record lectures, meetings, explanations or study notes
      </Text>

      <View style={styles.timerContainer}>
        <Text style={styles.timer}>{formattedTime}</Text>
      </View>

      {/* RECORD BUTTON */}
      <TouchableOpacity
        activeOpacity={0.85}
        disabled={isUploading}
        style={[
          styles.recordCircle,
          isRecording && styles.recordCircleActive,
          isUploading && styles.disabled,
        ]}
        onPress={isRecording ? stopRecording : startRecording}
      >
        {isRecording ? (
          <Text style={styles.stopText}>■</Text>
        ) : (
          <MicIcon width={46} height={46} />
        )}
      </TouchableOpacity>

      {/* STATUS TEXT */}
      <Text style={styles.statusText}>
        {isRecording
          ? 'Recording... Tap to stop'
          : isUploading
          ? 'Uploading recording...'
          : audioUri
          ? 'Recording Ready'
          : 'Tap to Start Recording'}
      </Text>

      {/* AUDIO CARD */}
      {audioUri && (
        <View style={styles.audioCard}>
          {/* HEADER */}
          <View style={styles.audioHeader}>
            <Text style={styles.audioTitle}>
              {uploadedRecording
                ? 'Recording Synced'
                : 'Recording Ready'}
            </Text>

            <Text style={styles.audioDuration}>
              {formattedTime}
            </Text>
          </View>

          {/* UPLOADING STATE */}
          {isUploading && (
            <View style={styles.uploadContainer}>
              <ActivityIndicator size="small" color="#6366F1" />
              <Text style={styles.uploadText}>
                Uploading...
              </Text>
            </View>
          )}

          {/* ACTION BUTTONS */}
          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[
                styles.playButton,
                isUploading && styles.disabled,
              ]}
              disabled={isUploading}
              onPress={playRecording}
            >
              <Text style={styles.buttonText}>
                {isPlaying ? '⏹ Stop' : '▶ Play'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.deleteButton,
                isUploading && styles.disabled,
              ]}
              disabled={isUploading}
              onPress={resetRecording}
            >
              <Text style={styles.buttonText}>Delete</Text>
            </TouchableOpacity>
          </View>

          {/* ✅ SUCCESS MESSAGE (NEW) */}
          {uploadedRecording && (
            <Text style={styles.successText}>
              ✓ Saved securely.
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
  },

  subtitle: {
    color: '#B0B0B0',
    marginTop: 6,
    marginBottom: 25,
    lineHeight: 22,
  },

  timerContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },

  timer: {
    color: '#FFFFFF',
    fontSize: 36,
    fontWeight: '700',
    letterSpacing: 2,
  },

  recordCircle: {
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: '#6366F1',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    elevation: 10,
  },

  recordCircleActive: {
    backgroundColor: '#EF4444',
  },

  disabled: {
    opacity: 0.5,
  },

  stopText: {
    color: '#FFFFFF',
    fontSize: 42,
    fontWeight: '700',
  },

  statusText: {
    color: '#FFFFFF',
    textAlign: 'center',
    marginTop: 20,
    fontWeight: '600',
    fontSize: 16,
  },

  audioCard: {
    backgroundColor: '#252525',
    borderRadius: 16,
    padding: 16,
    marginTop: 28,
  },

  audioHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  audioTitle: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 16,
  },

  audioDuration: {
    color: '#9CA3AF',
    fontWeight: '600',
  },

  uploadContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
    marginBottom: 6,
  },

  uploadText: {
    color: '#FACC15',
    marginLeft: 10,
    fontWeight: '600',
    fontSize: 14,
  },

  buttonRow: {
    flexDirection: 'row',
    marginTop: 18,
  },

  playButton: {
    flex: 1,
    backgroundColor: '#6366F1',
    paddingVertical: 13,
    borderRadius: 12,
    marginRight: 10,
  },

  deleteButton: {
    flex: 1,
    backgroundColor: '#DC2626',
    paddingVertical: 13,
    borderRadius: 12,
  },

  buttonText: {
    color: '#FFFFFF',
    textAlign: 'center',
    fontWeight: '700',
    fontSize: 15,
  },

  // ✅ NEW STYLE
  successText: {
    color: '#22C55E',
    marginTop: 14,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
});