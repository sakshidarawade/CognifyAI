import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  StatusBar,
  SafeAreaView,
  Linking,
} from 'react-native';

import { WebView } from 'react-native-webview';

// ==========================
// URL helpers
// ==========================

// Matches youtube.com/watch?v=, youtu.be/, youtube.com/embed/, youtube.com/shorts/
const YOUTUBE_REGEX =
  /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/;

const getYoutubeId = (url) => {
  if (!url) return null;
  const match = url.match(YOUTUBE_REGEX);
  return match ? match[1] : null;
};

// Very loose "is this a link" check — used as a fallback when file.type
// isn't explicitly tagged as 'url'/'link'. Anything starting with http(s)
// that isn't already caught by the image/pdf/docx/txt checks counts.
const isHttpUrl = (value) =>
  typeof value === 'string' && /^https?:\/\//i.test(value);

export default function FilePreviewModal({
  visible,
  file,
  onClose,
}) {
  const [loading, setLoading] = useState(false);
  const [textContent, setTextContent] = useState('');
  const [webviewError, setWebviewError] = useState(false);

  useEffect(() => {
    if (visible) {
      setWebviewError(false);
      loadPreview();
    }
  }, [visible, file]);

  const loadPreview = async () => {
    try {
      if (!file) return;

      setLoading(true);
      setTextContent('');

      if (
        file?.type === 'text/plain' ||
        file?.name?.toLowerCase().endsWith('.txt')
      ) {
        setTextContent(
          file?.extractedText || 'Text preview unavailable.'
        );
      }

      if (file?.name?.toLowerCase().endsWith('.docx')) {
        setTextContent('Opening document...');
      }
    } catch (e) {
      console.log('Preview error:', e);
    } finally {
      setLoading(false);
    }
  };

  const openExternally = (url) => {
    if (url) Linking.openURL(url);
  };

  const renderPreview = () => {
    if (!file) {
      return (
        <View style={styles.center}>
          <Text style={{ color: '#fff' }}>
            No file selected
          </Text>
        </View>
      );
    }

    // Resolve the best candidate URL/uri once — used by several branches below.
    const rawLink =
      file.url || file.uri || file.previewUrl || file.link || null;

    // ==========================
    // YOUTUBE
    // ==========================
    // Checked before the generic image/pdf/docx/txt checks and before the
    // generic URL check, since a youtube link carries no file extension
    // and would otherwise fall through to "Preview not available".
    const youtubeSource =
      file?.type === 'youtube'
        ? rawLink
        : getYoutubeId(rawLink)
        ? rawLink
        : null;

    const youtubeId = getYoutubeId(youtubeSource);

    if (youtubeId) {
      const embedUrl = `https://www.youtube.com/embed/${youtubeId}?playsinline=1`;

      return (
        <View style={styles.center}>
          <WebView
            source={{ uri: embedUrl }}
            style={styles.webview}
            startInLoadingState
            allowsFullscreenVideo
            mediaPlaybackRequiresUserAction={false}
            javaScriptEnabled
            domStorageEnabled
            onError={() => setWebviewError(true)}
            renderLoading={() => (
              <View style={styles.center}>
                <ActivityIndicator size="large" color="#6366F1" />
              </View>
            )}
          />

          {webviewError && (
            <TouchableOpacity
              style={styles.openExternalBtn}
              onPress={() => openExternally(rawLink)}
            >
              <Text style={styles.openExternalText}>
                Couldn't load video — open in browser
              </Text>
            </TouchableOpacity>
          )}
        </View>
      );
    }

    // ==========================
    // IMAGE
    // ==========================
    if (file?.type?.startsWith('image/')) {
      // `uri` only exists for a file picked from the device THIS session.
      // Attachments reloaded from chat history never have a local uri —
      // the file only lives in Appwrite Storage — so they only carry
      // previewUrl. Without this fallback, Image got `{ uri: undefined }`
      // and silently rendered nothing (a blank screen with just the
      // filename showing in the header).
      const imageSource = file.uri || file.previewUrl;

      if (!imageSource) {
        return (
          <View style={styles.center}>
            <Text style={styles.fallbackTitle}>
              Preview not available
            </Text>

            <Text style={styles.fallbackSubtitle}>
              {file?.name}
            </Text>
          </View>
        );
      }

      return (
        <View style={styles.center}>
          <Image
            source={{ uri: imageSource }}
            resizeMode="contain"
            style={styles.image}
          />
        </View>
      );
    }

    // ==========================
    // PDF
    // ==========================
    if (
      file?.type === 'application/pdf' ||
      file?.name?.toLowerCase().endsWith('.pdf')
    ) {
      const url = `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(
        file.previewUrl || file.uri,
      )}`;

      return (
        <WebView
          source={{ uri: url }}
          style={styles.webview}
          startInLoadingState
          onError={() => setWebviewError(true)}
          renderLoading={() => (
            <View style={styles.center}>
              <ActivityIndicator
                size="large"
                color="#6366F1"
              />
            </View>
          )}
        />
      );
    }

    // ==========================
    // DOCX
    // ==========================
    if (
      file?.name?.toLowerCase().endsWith('.docx')
    ) {
      const url = `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(
        file.previewUrl || file.uri,
      )}`;

      return (
        <WebView
          source={{ uri: url }}
          style={styles.webview}
          startInLoadingState
          onError={() => setWebviewError(true)}
          renderLoading={() => (
            <View style={styles.center}>
              <ActivityIndicator
                size="large"
                color="#6366F1"
              />
            </View>
          )}
        />
      );
    }

    // ==========================
    // TXT
    // ==========================
    if (
      file?.type === 'text/plain' ||
      file?.name?.toLowerCase().endsWith('.txt')
    ) {
      return (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={{
            padding: 20,
          }}
        >
          <Text style={styles.textPreview}>
            {textContent}
          </Text>
        </ScrollView>
      );
    }

    // ==========================
    // WEBSITE / GENERIC URL
    // ==========================
    // Catches file.type === 'url' / 'link' explicitly, or anything whose
    // resolved link is a bare http(s) URL that didn't match image/pdf/docx/txt
    // above (e.g. a shared article link, a docs link, any website).
    const isGenericUrl =
      file?.type === 'url' ||
      file?.type === 'link' ||
      file?.type === 'website' ||
      isHttpUrl(rawLink);

    if (isGenericUrl && rawLink) {
      return (
        <View style={styles.center}>
          <WebView
            source={{ uri: rawLink }}
            style={styles.webview}
            startInLoadingState
            javaScriptEnabled
            domStorageEnabled
            onError={() => setWebviewError(true)}
            renderLoading={() => (
              <View style={styles.center}>
                <ActivityIndicator size="large" color="#6366F1" />
              </View>
            )}
          />

          {webviewError && (
            <TouchableOpacity
              style={styles.openExternalBtn}
              onPress={() => openExternally(rawLink)}
            >
              <Text style={styles.openExternalText}>
                Couldn't load page — open in browser
              </Text>
            </TouchableOpacity>
          )}
        </View>
      );
    }

    // ==========================
    // FALLBACK
    // ==========================
    return (
      <View style={styles.center}>
        <Text style={styles.fallbackTitle}>
          Preview not available
        </Text>

        <Text style={styles.fallbackSubtitle}>
          {file?.name}
        </Text>

        {!!rawLink && (
          <TouchableOpacity
            style={styles.openExternalBtn}
            onPress={() => openExternally(rawLink)}
          >
            <Text style={styles.openExternalText}>
              Open externally
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>

        {/* Header */}

        <View style={styles.header}>
          <Text
            numberOfLines={1}
            ellipsizeMode="middle"
            style={styles.title}
          >
            {file?.name || 'Preview'}
          </Text>

          <TouchableOpacity
            style={styles.closeButton}
            onPress={onClose}
          >
            <Text style={styles.closeText}>
              ✕
            </Text>
          </TouchableOpacity>
        </View>

        {/* Body */}

        <View style={styles.body}>
          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator
                size="large"
                color="#6366F1"
              />
            </View>
          ) : (
            renderPreview()
          )}
        </View>

      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#111827',
  },

  header: {
    paddingTop: StatusBar.currentHeight || 0,
    height: 64 + (StatusBar.currentHeight || 0),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#111827',
    borderBottomWidth: 1,
    borderBottomColor: '#2C2C2C',
  },

  title: {
    flex: 1,
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
    marginRight: 12,
  },

  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#2A2A2A',
    justifyContent: 'center',
    alignItems: 'center',
  },

  closeText: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '700',
  },

  body: {
    flex: 1,
  },

  webview: {
    flex: 1,
    width: '100%',
    backgroundColor: '#111827',
  },

  image: {
    width: '100%',
    height: '100%',
  },

  scroll: {
    flex: 1,
    backgroundColor: '#111827',
  },

  textPreview: {
    color: '#fff',
    fontSize: 15,
    lineHeight: 24,
  },

  fallbackTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },

  fallbackSubtitle: {
    color: '#888',
    marginTop: 10,
    fontSize: 14,
  },

  openExternalBtn: {
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    backgroundColor: '#6366F1',
  },

  openExternalText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },

  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#111827',
  },
});