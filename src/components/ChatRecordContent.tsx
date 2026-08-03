import React, { useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';

import MicIcon from '../assests/icons/mic.svg';
import useChatRecorder from '../hooks/useChatRecorder';

export default function ChatRecordContent({
  onSend,
  onClose,
}) {
  const {
    isRecording,
    isTranscribing,
    transcript,
    formattedTime,
    startRecording,
    stopRecording,
    resetTranscript,
  } = useChatRecorder();

  // Automatically send transcript to InputBar
  useEffect(() => {
    if (!transcript?.trim()) return;

    onSend?.(transcript);

    resetTranscript();

    onClose?.();
  }, [
    transcript,
    onSend,
    onClose,
    resetTranscript,
  ]);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        Voice Input
      </Text>

      <Text style={styles.subtitle}>
        Speak naturally and your voice
        will be converted to text
      </Text>

      <Text style={styles.timer}>
        {formattedTime}
      </Text>

      <TouchableOpacity
        disabled={isTranscribing}
        style={[
          styles.recordButton,
          isRecording &&
            styles.recordButtonActive,
          isTranscribing &&
            styles.recordButtonDisabled,
        ]}
        onPress={
          isRecording
            ? stopRecording
            : startRecording
        }
      >
        {isTranscribing ? (
          <ActivityIndicator
            size="large"
            color="#FFFFFF"
          />
        ) : (
          <MicIcon
            width={42}
            height={42}
          />
        )}
      </TouchableOpacity>

      <Text style={styles.status}>
        {isRecording
          ? 'Listening...'
          : isTranscribing
          ? 'Converting speech to text...'
          : 'Tap to speak'}
      </Text>

      {transcript?.trim() && (
        <View style={styles.previewBox}>
          <Text style={styles.previewTitle}>
            Transcript
          </Text>

          <Text style={styles.previewText}>
            {transcript}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },

  title: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
  },

  subtitle: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 28,
    lineHeight: 22,
    paddingHorizontal: 10,
  },

  timer: {
    color: '#FFFFFF',
    fontSize: 38,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 24,
  },

  recordButton: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#6366F1',

    justifyContent: 'center',
    alignItems: 'center',

    alignSelf: 'center',

    shadowColor: '#6366F1',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },

  recordButtonActive: {
    backgroundColor: '#EF4444',
  },

  recordButtonDisabled: {
    opacity: 0.7,
  },

  status: {
    color: '#FFFFFF',
    textAlign: 'center',
    marginTop: 22,
    fontSize: 15,
    fontWeight: '500',
  },

  previewBox: {
    width: '100%',
    backgroundColor: '#252525',
    borderRadius: 14,
    padding: 14,
    marginTop: 24,
  },

  previewTitle: {
    color: '#6366F1',
    fontWeight: '700',
    marginBottom: 8,
  },

  previewText: {
    color: '#FFFFFF',
    lineHeight: 22,
  },
});