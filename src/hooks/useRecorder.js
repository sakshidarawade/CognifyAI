import { useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import AudioRecord from 'react-native-audio-record';
import Sound from 'react-native-sound';

import {
  uploadRecording,
  deleteRecording,
  getRecording,
} from '../services/storageService';
Sound.setCategory('Playback');

const recorderConfig = {
  sampleRate: 16000,
  channels: 1,
  bitsPerSample: 16,
  audioSource: 6,
};

export default function useRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const [audioUri, setAudioUri] = useState(null);
  const [uploadedRecording, setUploadedRecording] = useState(null);

  const [recordingTime, setRecordingTime] = useState(0);

  const timerRef = useRef(null);
  const soundRef = useRef(null);

  // ---------------- CLEANUP ----------------
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }

      try {
        AudioRecord.stop();
      } catch (e) {}

      if (soundRef.current) {
        soundRef.current.release();
        soundRef.current = null;
      }
    };
  }, []);

  // ---------------- PERMISSION ----------------
  const requestPermission = async () => {
    if (Platform.OS !== 'android') return true;

    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        {
          title: 'Microphone Permission',
          message:
            'CognifyAI needs microphone access to record audio.',
          buttonPositive: 'Allow',
        },
      );

      return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch (error) {
      console.log('Permission Error:', error);
      return false;
    }
  };

  // ---------------- START RECORDING ----------------
  const startRecording = async () => {
    try {
      if (isRecording) return;

      const granted = await requestPermission();
      if (!granted) return;

      // stop previous playback
      if (soundRef.current) {
        soundRef.current.stop();
        soundRef.current.release();
        soundRef.current = null;
      }

      if (timerRef.current) {
        clearInterval(timerRef.current);
      }

      setAudioUri(null);
      setUploadedRecording(null);
      setRecordingTime(0);
      setIsPlaying(false);

      AudioRecord.init({
        ...recorderConfig,
        wavFile: `recording_${Date.now()}.wav`,
      });

      AudioRecord.start();
      setIsRecording(true);

      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

      console.log('Recording Started');
    } catch (error) {
      console.log('Start Recording Error:', error);
    }
  };

  // ---------------- STOP + UPLOAD ----------------
  const stopRecording = async () => {
    try {
      if (!isRecording) return;

      const file = await AudioRecord.stop();

      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }

      setIsRecording(false);
      setAudioUri(file);

      console.log('Recording Saved:', file);

      // ---------------- UPLOAD FLOW ----------------
      let uploaded = null;

      try {
        setIsUploading(true);

        uploaded = await uploadRecording(file, recordingTime);

        if (uploaded) {
          setUploadedRecording(uploaded);

          console.log('Recording Saved in DB:', uploaded.$id);

          const interval = setInterval(async () => {
            try {
              const latest = await getRecording(uploaded.$id);

              console.log('Fetched recording:', latest);

              setUploadedRecording(latest);

              if (latest.transcriptStatus === 'completed') {
                clearInterval(interval);
              }
            } catch (error) {
              clearInterval(interval);
              console.log('Polling Error:', error);
            }
          }, 3000);
        }
      } catch (error) {
        console.log('Upload failed:', error);
      } finally {
        setIsUploading(false);
      }
    } catch (error) {
      console.log('Stop Recording Error:', error);
    }
  };

  // ---------------- PLAY ----------------
  const playRecording = () => {
    if (!audioUri) return;

    if (isPlaying) {
      soundRef.current?.stop(() => {
        setIsPlaying(false);
      });
      return;
    }

    if (soundRef.current) {
      soundRef.current.release();
      soundRef.current = null;
    }

    const sound = new Sound(audioUri, '', error => {
      if (error) {
        console.log('Playback Error:', error);
        return;
      }

      soundRef.current = sound;
      setIsPlaying(true);

      sound.play(success => {
        setIsPlaying(false);

        sound.release();
        soundRef.current = null;

        if (!success) {
          console.log('Playback Failed');
        }
      });
    });
  };

  // ---------------- RESET ----------------
  const resetRecording = async () => {
    // Keep a reference before clearing state
    const recording = uploadedRecording;

    // Stop playback
    if (soundRef.current) {
      soundRef.current.stop();
      soundRef.current.release();
      soundRef.current = null;
    }

    // Stop timer
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    // ✅ Reset UI immediately
    setIsRecording(false);
    setIsPlaying(false);
    setIsUploading(false);

    setAudioUri(null);
    setUploadedRecording(null);
    setRecordingTime(0);

    // ✅ Delete from backend in background
    if (recording) {
      try {
        console.log('Deleting recording:', recording);
        await deleteRecording(recording);
        console.log('Recording deleted successfully');
      } catch (error) {
        console.log('Delete backend error:', error);
      }
    }
  };

  // ---------------- FORMAT TIME ----------------
  const formattedTime = `${String(
    Math.floor(recordingTime / 60),
  ).padStart(2, '0')}:${String(recordingTime % 60).padStart(2, '0')}`;

  return {
    isRecording,
    isPlaying,
    isUploading,

    audioUri,
    uploadedRecording,
    setUploadedRecording,

    recordingTime,
    formattedTime,

    startRecording,
    stopRecording,
    playRecording,
    resetRecording,
  };
}