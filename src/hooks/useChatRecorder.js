import { useEffect, useRef, useState } from 'react';
import {
  PermissionsAndroid,
  Platform,
} from 'react-native';

import AudioRecord from 'react-native-audio-record';

import {
  uploadRecording,
  getRecording,
  deleteRecording,
} from '../services/storageService';

const recorderConfig = {
  sampleRate: 16000,
  channels: 1,
  bitsPerSample: 16,
  audioSource: 6,
};

export default function useChatRecorder() {
  const [isRecording, setIsRecording] =
    useState(false);

  const [isTranscribing, setIsTranscribing] =
    useState(false);

  const [recordingTime, setRecordingTime] =
    useState(0);

  const [transcript, setTranscript] =
    useState('');

  const timerRef = useRef(null);
  const pollingRef = useRef(null);

  // -----------------------------
  // Cleanup
  // -----------------------------
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }

      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }

      try {
        AudioRecord.stop();
      } catch (e) {}
    };
  }, []);

  // -----------------------------
  // Permission
  // -----------------------------
  const requestPermission =
    async () => {
      if (Platform.OS !== 'android') {
        return true;
      }

      const granted =
        await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS
            .RECORD_AUDIO,
          {
            title:
              'Microphone Permission',
            message:
              'CognifyAI needs microphone access.',
            buttonPositive: 'Allow',
          },
        );

      return (
        granted ===
        PermissionsAndroid.RESULTS.GRANTED
      );
    };

  // -----------------------------
  // Start Recording
  // -----------------------------
  const startRecording =
    async () => {
      try {
        if (isRecording) return;

        const granted =
          await requestPermission();

        if (!granted) return;

        setTranscript('');
        setRecordingTime(0);

        AudioRecord.init({
          ...recorderConfig,
          wavFile: `chat_${Date.now()}.wav`,
        });

        AudioRecord.start();

        setIsRecording(true);

        timerRef.current =
          setInterval(() => {
            setRecordingTime(
              prev => prev + 1,
            );
          }, 1000);

        console.log(
          'Chat recording started',
        );
      } catch (error) {
        console.log(
          'Start chat recording error:',
          error,
        );
      }
    };

  // -----------------------------
  // Stop Recording
  // -----------------------------
  const stopRecording =
    async () => {
      try {
        if (!isRecording) return;

        const file =
          await AudioRecord.stop();

        setIsRecording(false);

        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }

        console.log(
          'Uploading chat audio...',
        );

        setIsTranscribing(true);

        const uploaded =
          await uploadRecording(
            file,
            recordingTime,
          );

        if (!uploaded) {
          setIsTranscribing(false);
          return;
        }

        pollingRef.current =
          setInterval(async () => {
            try {
              const latest =
                await getRecording(
                  uploaded.$id,
                );

              if (
                latest
                  ?.transcriptStatus ===
                  'completed' &&
                latest?.transcript
              ) {
                clearInterval(
                  pollingRef.current,
                );

                setTranscript(
                  latest.transcript,
                );

                setIsTranscribing(
                  false,
                );

                // cleanup backend
                await deleteRecording(
                  latest,
                );
              }
            } catch (e) {
              clearInterval(
                pollingRef.current,
              );

              setIsTranscribing(false);

              console.log(
                'Polling error:',
                e,
              );
            }
          }, 3000);
      } catch (error) {
        console.log(
          'Stop chat recording error:',
          error,
        );

        setIsRecording(false);
        setIsTranscribing(false);
      }
    };

  const resetTranscript = () => {
    setTranscript('');
  };

  const formattedTime = `${String(
    Math.floor(recordingTime / 60),
  ).padStart(2, '0')}:${String(
    recordingTime % 60,
  ).padStart(2, '0')}`;

  return {
    isRecording,
    isTranscribing,

    transcript,

    recordingTime,
    formattedTime,

    startRecording,
    stopRecording,
    resetTranscript,
  };
}