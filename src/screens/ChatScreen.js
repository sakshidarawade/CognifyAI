import React, { useState, useRef, useEffect, useMemo } from 'react';
import { COLLECTIONS, BUCKET_ID } from '../services/appwrite';
import { ID } from 'appwrite';

import {
  View,
  Text,
  Pressable,
  ScrollView,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Animated,
  NativeModules,
  PermissionsAndroid,
  Alert,
  Modal,
  TextInput,
  StyleSheet,
  RefreshControl,
  useWindowDimensions,
  PixelRatio,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { runExtraction, } from '../services/extractionService';
import { extractTextFromImage } from '../services/ocrService';
import QuickAction from '../components/QuickAction';
import ExploreCarousel from '../components/Explore';
import InputBar from '../components/InputBar';
import Drawer from '../components/Drawer';
import FilePreviewModal from '../components/FilePreviewModal';
import ContentModal from '../components/ContentModal';
import {
  getUserChatSessions,
  renameChatSession,
  deleteChatSession,
  pinChatSession,
  backfillLastActivityAt, // TEMP — one-time migration, remove after running once
} from '../services/chatServices';
// ADD near your other service imports
import {
  generateSummary,
  generateNotes,
  generateFlashcards,
  generateQuiz,
  generateFillBlanks,
  generateWebSources,
  generateTitle, // <-- added: used in handleMethods to attach a real topic title
} from '../services/studyService';


import usePaste from '../hooks/usePaste';
import useAttachments from '../hooks/useAttachments';
import useRecorder from '../hooks/useRecorder';

import UploadIcon from '../assests/icons/upload.svg';
import PasteIcon from '../assests/icons/paste.svg';
import MicIcon from '../assests/icons/mic.svg';
import SidebarIcon from '../assests/icons/sidebar.svg';
import SearchIcon from '../assests/icons/search.svg';

import { SessionService } from '../services/sessionService';
import { uploadChatAttachment, deleteChatAttachment, } from '../services/chatAttachmentService';
import {
  uploadFileToStorage,
  createStudyMaterial,
  getRecording,
  getStudyMaterial, // ← added: needed to poll for extracted text after runExtraction
} from '../services/storageService';

// ------------------------------------------------------------------
// SCALING HELPERS
// Same clamped moderate-scale approach used on HistoryListScreen.js,
// so both screens feel consistent and neither one over-scales on
// tablet-sized emulators/foldables while still adapting correctly
// across small and large Android phones (S22, Pixel emulators, etc).
// ------------------------------------------------------------------
const guidelineBaseWidth = 375;
const MIN_SCALE_WIDTH = 320;
const MAX_SCALE_WIDTH = 480;

const getEffectiveWidth = (windowWidth) => {
  if (windowWidth < MIN_SCALE_WIDTH) return MIN_SCALE_WIDTH;
  if (windowWidth > MAX_SCALE_WIDTH) return MAX_SCALE_WIDTH;
  return windowWidth;
};

const scale = (size, windowWidth) =>
  (getEffectiveWidth(windowWidth) / guidelineBaseWidth) * size;

const moderateScale = (size, windowWidth, factor = 0.35) =>
  size + (scale(size, windowWidth) - size) * factor;

const normalizeFont = (size, windowWidth) => {
  const newSize = moderateScale(size, windowWidth, 0.3);
  return Math.round(PixelRatio.roundToNearestPixel(newSize));
};

// Pinned chats always float to the top, same as ChatGPT/Claude's sidebar.
// Array.prototype.sort is stable in modern JS engines (V8/Hermes), so
// chats with equal pinned status keep their existing relative order —
// this only reorders across the pinned/unpinned boundary, nothing else.
const sortWithPinnedFirst = (list) =>
  [...list].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

// ---------------- POLL HELPER ----------------
// Polls a study_materials document until extractedText is non-empty,
// or gives up after timeoutMs (default 30s) so the UI never hangs
// forever if extraction fails or the Function errors out silently.
// Mirrors the same pattern useRecorder.js already uses to poll
// getRecording() while waiting for transcription to complete.
const pollForExtractedText = (documentId, { intervalMs = 2000, timeoutMs = 30000 } = {}) => {
  return new Promise((resolve) => {
    const startedAt = Date.now();

    const tick = async () => {
      try {
        const doc = await getStudyMaterial(documentId);

        if (doc?.extractedText && doc.extractedText.trim()) {
          resolve(doc.extractedText);
          return;
        }

        if (Date.now() - startedAt >= timeoutMs) {
          console.log('Extraction poll timed out for', documentId);
          resolve(''); // give up gracefully — generate will show the "no content" alert
          return;
        }

        setTimeout(tick, intervalMs);
      } catch (error) {
        console.log('Extraction poll error:', error);
        resolve('');
      }
    };

    tick();
  });
};

// Keeps a pull-to-refresh spinner visible for at least this long so it
// never just "flashes" on fast connections/emulators — same pattern
// used on HistoryListScreen.js.
const MIN_REFRESH_VISIBLE_MS = 500;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ------------------------------------------------------------------
// STYLE BUILDERS (rename + search modals)
// These used to be static StyleSheet.create() objects. Turned into
// functions of `width` so every size in them scales the same way the
// rest of the screen does — computed once per width change via
// useMemo inside the component, not on every render.
// ------------------------------------------------------------------
const buildRenameStyles = (width) => {
  const s = (size) => moderateScale(size, width);
  const f = (size) => normalizeFont(size, width);

  return StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: s(30),
    },

    card: {
      width: '100%',
      backgroundColor: '#1E222B',
      borderRadius: s(16),
      padding: s(20),
    },

    title: {
      color: '#FFFFFF',
      fontSize: f(16),
      fontWeight: '700',
      marginBottom: s(14),
    },

    input: {
      backgroundColor: '#15181F',
      borderRadius: s(10),
      paddingHorizontal: s(14),
      paddingVertical: s(10),
      color: '#FFFFFF',
      fontSize: f(14.5),
      borderWidth: 1,
      borderColor: '#2A2F3A',
    },

    actionsRow: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      marginTop: s(18),
    },

    actionButton: {
      paddingVertical: s(9),
      paddingHorizontal: s(16),
      borderRadius: s(10),
      marginLeft: s(10),
    },

    cancelButton: {
      backgroundColor: 'transparent',
    },

    cancelText: {
      color: '#94A3B8',
      fontSize: f(14),
      fontWeight: '600',
    },

    saveButton: {
      backgroundColor: '#6366F1',
    },

    saveText: {
      color: '#FFFFFF',
      fontSize: f(14),
      fontWeight: '700',
    },
  });
};

const buildSearchStyles = (width) => {
  const s = (size) => moderateScale(size, width);
  const f = (size) => normalizeFont(size, width);

  return StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: '#0B1220',
    },

    card: {
      flex: 1,
      paddingHorizontal: s(16),
      paddingTop: s(12),
    },

    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#1E222B',
      borderRadius: s(12),
      paddingHorizontal: s(12),
      paddingVertical: s(10),
      borderWidth: 1,
      borderColor: '#2A2F3A',
    },

    input: {
      flex: 1,
      color: '#FFFFFF',
      fontSize: f(15),
      marginHorizontal: s(10),
    },

    cancelText: {
      color: '#6366F1',
      fontSize: f(14),
      fontWeight: '600',
    },

    resultsContent: {
      paddingTop: s(14),
      paddingBottom: s(40),
    },

    resultRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: s(13),
      paddingHorizontal: s(12),
      borderRadius: s(10),
    },

    resultRowPressed: {
      backgroundColor: 'rgba(255,255,255,0.04)',
    },

    pinDot: {
      fontSize: f(12),
      marginRight: s(8),
    },

    resultText: {
      flex: 1,
      color: '#E2E8F0',
      fontSize: f(15),
      fontWeight: '500',
    },

    emptyText: {
      color: '#475569',
      fontSize: f(14),
      textAlign: 'center',
      marginTop: s(40),
    },
  });
};

export default function ChatScreen({ navigation })
{
  const { width, height } = useWindowDimensions();
  const s = (size) => moderateScale(size, width);
  const f = (size) => normalizeFont(size, width);

  // Rebuilt only when the window width actually changes (rotation,
  // foldable unfold, split-screen resize) — not on every render.
  const renameStyles = useMemo(() => buildRenameStyles(width), [width]);
  const searchStyles = useMemo(() => buildSearchStyles(width), [width]);

  const animating = useRef(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState(null);
  const [selectedMethods, setSelectedMethods] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState(null);
  const [chatAttachments, setChatAttachments] = useState([]);
  const [recentUploadedFiles, setRecentUploadedFiles] = useState([]);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);
  const [previousModal, setPreviousModal] = useState(null);
  const [recentPastedMaterial, setRecentPastedMaterial] = useState(null);
  const [learningSource, setLearningSource] = useState(null);
  const [isChatUploading, setIsChatUploading] = useState(false);
  const [chatUploadStatus, setChatUploadStatus] = useState(null);
  const [chatHistory, setChatHistory] = useState([]);

  // --- Rename modal state (lightweight, self-contained — Alert.prompt is iOS-only) ---
  const [renameModalVisible, setRenameModalVisible] = useState(false);
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameText, setRenameText] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // --- Main-screen pull-to-refresh state. Separate from the Drawer's
  // `refreshing` above so the two spinners never fight over the same
  // flag — pulling down on the home screen and pulling down inside the
  // Drawer are different gestures on different scroll views. ---
  const [mainRefreshing, setMainRefreshing] = useState(false);
  // Bumped on every main-screen refresh and passed as ExploreCarousel's
  // `key`, forcing it to remount and re-run whatever fetch/logic it does
  // on mount — otherwise "refresh" would only ever touch chat history
  // and the Explore section would sit there stale forever.
  const [exploreKey, setExploreKey] = useState(0);
  const mainRefreshLockRef = useRef(false);

  // --- Search modal state — lets the user search across all of their
  // chat history (by title) and jump straight into a result, same as
  // ChatGPT/Claude's history search. ---
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  // ADD alongside your other useState declarations
  const [isGeneratingStudyContent, setIsGeneratingStudyContent] = useState(false);

  const {
    selectedFiles,
    attachedFiles,
    pickFile,
    removeFile,
    removeAttachment,
    handleNext,
    setSelectedFiles,
  } = useAttachments();

  const {
    websiteUrl,
    setWebsiteUrl,
    pastedText,
    setPastedText,
    savePaste,
    resetPaste,
    isSaving,
  } = usePaste();

  const recorder = useRecorder();

  const slideAnim = useRef(
    new Animated.Value(-280),
  ).current;

  // Real Appwrite-style id, generated once, reused for both the
  // attachment upload AND the message it will eventually belong to
  // once we navigate into AIUserChatScreen. This is what fixes the
  // attachment/message linking bug — previously handleChatUpload
  // invented its own throwaway id that nothing downstream ever used.
  const pendingMessageId = useRef(ID.unique());

   useEffect(() => {
      console.log("previewVisible:", previewVisible);
    }, [previewVisible]);

   useEffect(() => {
     loadChatHistory();
   }, []);

   // TEMP — one-time migration. Seeds lastActivityAt on every existing
   // chat_sessions row that predates the field (currently null → causing
   // the unpredictable ordering you're seeing). Remove this whole effect
   // after it runs successfully once — do NOT leave it running on every
   // app launch.
   useEffect(() => {
     backfillLastActivityAt().then(() => loadChatHistory());
   }, []);

  // ---------------- UPLOAD FLOW (fixed) ----------------
  //
  // Two bugs fixed here vs. the original:
  // 1. OCR'd extractedText (images) was computed but never included in
  //    the object pushed to uploadedResults, so resolveSourceText()
  //    always read undefined for uploads.
  // 2. runExtraction() triggers an ASYNC Appwrite Function execution
  //    (fire-and-forget) for PDF/DOCX/TXT — nothing waited for it to
  //    finish before the upload flow moved on. Now we poll
  //    getStudyMaterial() (same pattern useRecorder uses to poll
  //    getRecording() for transcription) until extractedText shows up
  //    or we time out.
  const uploadFilesToAppwrite = async () => {
    try {
      if (!selectedFiles?.length) return;

      const uploadedResults = [];

      for (const file of selectedFiles) {
        console.log('Uploading:', file.name);

        // 1. Upload to Storage
        const uploadedFile = await  uploadFileToStorage(file);

        // 2. Save DB record
        let extractedText = '';
        const isImage = file?.type?.startsWith('image/');

        if (isImage) {
          console.log(
            'Running ML KIT OCR...',
          );
          extractedText =
            await extractTextFromImage(
              file.uri,
            );

          console.log(
            'OCR Text:',
            extractedText,
          );
        }

        const document =
          await createStudyMaterial({
            fileId: uploadedFile.$id,
            fileName: file.name,
            fileType: file.type,
            fileSize: file.size,
            fileUri: file.uri,
            extractedText, // '' for non-images at this point — filled in below
          });

        if (!isImage) {
          // PDF/DOCX/TXT: extraction runs async server-side via the
          // Appwrite Function. Kick it off, then poll the same document
          // until the Function has written extractedText back.
          await runExtraction(
            document.$id,
            COLLECTIONS.STUDY_MATERIALS,
          );

          console.log('Waiting for extraction to finish...');
          extractedText = await pollForExtractedText(document.$id);
          console.log('Extraction resolved, length:', extractedText.length);
        }

        uploadedResults.push({
          ...file,
          documentId: document.$id,
          fileId: uploadedFile.$id,
          extractedText, // <-- the actual fix: this was missing before

          previewUrl: `https://cloud.appwrite.io/v1/storage/buckets/6a2ba49200258cb3dd35/files/${uploadedFile.$id}/view?project=6a2b9f30003ab34a5eec`,
        });
      }
      console.log('Upload completed');
      return uploadedResults;

    } catch (error) {
      console.log('Upload Error:', error);
      alert('Failed to upload file');
      return null;
    }
  };
  const handleUploadFlow = async () => {
    try {
      if (isUploading) {
        alert('Upload already in progress...');
        return;
      }

      if (!selectedFiles?.length) {
        alert('No files selected');
        return;
      }

      setIsUploading(true);
      setUploadStatus('uploading');

      const result = await uploadFilesToAppwrite();

      if (!result) {
        setUploadStatus('error');
        return;
      }
      // Save latest uploaded file(s)
      setRecentUploadedFiles(result);
      setLearningSource('upload');

      setUploadStatus('success');

      setTimeout(() => {
        setUploadStatus(null);
        setSelectedFiles([]);

        // Close upload modal
        setModalVisible(false);

        // Open learning tools modal
        setTimeout(() => {
          setModalType('methods');
          setModalVisible(true);
        }, 150);

      }, 1000);

    } catch (error) {
      console.log(error);
      setUploadStatus('error');
      alert('Upload failed');
    } finally {
      setIsUploading(false);
    }
  };
  const openSmartViewer = (url) => {
    if (!url) return;

    navigation.navigate('SmartViewer', {
      url,
    });
  };
  const openPreview = (file) => {
    console.log("Opening preview");

    setPreviousModal(modalType);

    // Hide ContentModal
    setModalVisible(false);

    setPreviewFile(file);

    // Open Preview
    setPreviewVisible(true);
  };

  const openDrawer = () => {
    if (animating.current) return;

    loadChatHistory(); // refresh Recents with the latest sessions

    slideAnim.setValue(-280);

    animating.current = true;
    setDrawerOpen(true);

    Animated.timing(slideAnim, {
      toValue: 0,
      duration: 250,
      useNativeDriver: true,
    }).start(() => {
      animating.current = false;
    });
  };

  const closeDrawer = () => {
    if (animating.current) return;
    animating.current = true;
    Animated.timing(slideAnim, {
      toValue: -280,
      duration: 250,
      useNativeDriver: true,
    }).start(() => {
      setDrawerOpen(false);
      animating.current = false;
    });
  };

  const openUploadModal = () => {
    clearLearningSourceData();
    setSelectedMethods([]);
    setModalType('upload');
    setModalVisible(true);
  };

  const toggleMethod = id => {
    setSelectedMethods([id]);
  };

  const openPasteModal = () => {
    clearLearningSourceData();
    setSelectedMethods([]);
    setModalType('paste');
    setModalVisible(true);
  };

  const openChatUploadModal = () => {
    setSelectedFiles([]);
    setModalType('chat-upload');
    setModalVisible(true);
  };
  const handleChatUpload = async () => {
    if (!selectedFiles?.length) {
      alert('Please select a file');
      return;
    }

    try {
      setIsChatUploading(true);
      setChatUploadStatus('uploading');

      // Use the SAME id that will become the chat_messages document id
      // once this reaches AIUserChatScreen — not an invented throwaway id.
      const messageId = pendingMessageId.current;
      const chatId = '';

      const uploadedAttachments = [];

      for (const file of selectedFiles) {
        console.log(
          'Uploading chat attachment:',
          file.name,
        );
        console.log(
          'Linked to messageId:',
          messageId,
        );

        const attachment =
          await uploadChatAttachment({
            file,
            chatId,
            messageId,
          });

        uploadedAttachments.push({
          // Database document
          documentId: attachment.$id,

          // Storage file
          fileId: attachment.fileId,

          // Metadata
          name: attachment.fileName,
          type: attachment.fileType,
          size: attachment.fileSize,

          // Extraction
          extractedText:
            attachment.extractedText || '',

          processingStatus:
            attachment.processingStatus,

          // Required for preview modal
          uri: file.uri,

          // Required for PDF/DOCX preview
          previewUrl:
            `https://cloud.appwrite.io/v1/storage/buckets/${BUCKET_ID}/files/${attachment.fileId}/view?project=6a2b9f30003ab34a5eec`,
        });
      }

      setChatAttachments(prev => [
        ...prev,
        ...uploadedAttachments,
      ]);

      console.log(
        'Chat attachments uploaded successfully',
      );

      setChatUploadStatus('success');

      setTimeout(() => {
        setSelectedFiles([]);

        setModalVisible(false);
        setModalType(null);

        setChatUploadStatus(null);
      }, 1000);

    } catch (error) {
      console.log(
        'Chat upload failed:',
        error,
      );

      setChatUploadStatus('error');

      alert(
        'Failed to upload attachment.',
      );
    } finally {
      setIsChatUploading(false);
    }
  };
  const handlePaste = async () => {
    try {
      const document = await savePaste();

      setRecentPastedMaterial({
        ...document,
        name:
          document.contentType === 'url'
            ? document.source
            : 'Pasted Content',
      });
      setLearningSource('paste');
      resetPaste();
      // Close Paste modal
      setModalVisible(false);
      // Open Choose Learning Tools
      setTimeout(() => {
        setModalType('methods');
        setModalVisible(true);
      }, 150);
    } catch (error) {
      console.log('Paste Error:', error);
    }
  };
  const openRecordModal = async (mode) => {
    try {
      clearLearningSourceData();

      setSelectedMethods([]);
      setModalType('record');
      setModalVisible(true);

      await SessionService.createSession(mode);
    } catch (e) {
      console.log('Session error:', e);
    }
  };

  const handleRecord = async () => {
    const session = SessionService.getActive();

    setModalVisible(false);
    setModalType(null);

    if (session?.mode === 'chat') {
      return;
    }

    if (session?.mode === 'study') {
      setLearningSource('record');
      setModalType('methods');
      setModalVisible(true);
    }
  };
  const clearLearningSourceData = () => {
    setRecentUploadedFiles([]);
    setRecentPastedMaterial(null);
    setLearningSource(null);

    recorder.resetRecording?.();
  };
  // AFTER

  // Pulls the resolved plain-text content for whichever source is active.
  // Website/YouTube pastes don't have extracted text yet — only plain
  // pasted text does — so those return '' until scraping is built.
  const resolveSourceText = () => {
    console.log("Learning Source:", learningSource);
    console.log("Recent Pasted Material:", recentPastedMaterial);

    if (learningSource === 'upload') {
      return recentUploadedFiles?.[0]?.extractedText || '';
    }

    if (learningSource === 'paste') {
      if (recentPastedMaterial?.contentType === 'text') {
        return recentPastedMaterial?.content || '';
      }

      if (
        recentPastedMaterial?.contentType === 'website' ||
        recentPastedMaterial?.contentType === 'youtube'
      ) {
        return recentPastedMaterial?.source || '';
      }

      return '';
    }

    if (learningSource === 'record') {
      return recorder?.uploadedRecording?.transcript || '';
    }

    return '';
  };

  const STUDY_SCREEN_BY_TOOL = {
    summary: 'Summary',
    notes: 'NotesScreen',
    flashcards: 'Flashcards',
    quiz: 'Quiz',
    blanks: 'FillBlanks',
    web: 'WebSources',
  };

  // Runs the tool-specific generation call (flashcards/quiz/summary/etc,
  // each with its own return shape — array or string) for whichever tool
  // was picked. Kept separate from title generation below so a title
  // failure never blocks the actual study content from coming back.
  const runToolGeneration = async (tool, sourceText) => {
    switch (tool) {
      case 'summary':
        return await generateSummary(sourceText);
      case 'notes':
        return await generateNotes(sourceText);
      case 'flashcards':
        return await generateFlashcards(sourceText);
      case 'quiz':
        return await generateQuiz(sourceText);
      case 'blanks':
        return await generateFillBlanks(sourceText);
      case 'web':
        return await generateWebSources(sourceText);
      default:
        return undefined;
    }
  };

  const handleMethods = async () => {
    if (!selectedMethods?.length) {
      alert('Please select a learning tool');
      return;
    }

    const tool = selectedMethods[0];

    if (!STUDY_SCREEN_BY_TOOL[tool]) {
      console.log('Unknown tool:', tool);
      return;
    }

    const sourceText = resolveSourceText();

    // Only reject if absolutely nothing was provided.
    if (!sourceText || !sourceText.trim()) {
      alert('Please provide some study material.');
      return;
    }

    setIsGeneratingStudyContent(true);

    try {
      // Fire the tool-specific generation and the title generation
      // together — title generation is non-fatal (.catch → null) so a
      // hiccup there never blocks the student from getting their actual
      // flashcards/quiz/etc. `title` is a single AI-generated name for
      // the source material, reused across every tool + their shared
      // ResultScreen (not regenerated per tool).
      const [result, title] = await Promise.all([
        runToolGeneration(tool, sourceText),
        generateTitle(sourceText).catch((titleError) => {
          console.log('Title generation failed (non-fatal):', titleError);
          return null;
        }),
      ]);

      setIsGeneratingStudyContent(false);
      setModalVisible(false);
      setModalType(null);

      clearLearningSourceData();
      setSelectedMethods([]);

      navigation.navigate(
        STUDY_SCREEN_BY_TOOL[tool],
        {
          result,
          sourceText,
          title,
        },
      );
    } catch (error) {
      console.log('Study generation error:', error);

      setIsGeneratingStudyContent(false);

      if (error?.response?.data?.detail) {
        alert(error.response.data.detail);
      } else {
        alert('Failed to generate content. Please try again.');
      }
    }
  };
  const handleSendToChat = () => {
    if (!message.trim() && chatAttachments.length === 0) return;

    // Hand off the SAME id used for any attachments uploaded on this
    // screen, so AIUserChatScreen saves the message under this exact id
    // instead of generating a new, disconnected one.
    const messageIdToPass = pendingMessageId.current;
    pendingMessageId.current = ID.unique(); // rotate for next new chat

    navigation.navigate('AIUserChatScreen', {
      initialMessage: message,
      initialAttachments: chatAttachments,
      initialMessageId: messageIdToPass,
    });

    setMessage('');
    setChatAttachments([]);
  };
  // Uses lastActivityAt (bumped only when a real message is sent — see
  // chatService.js) as the recency timestamp instead of Appwrite's system
  // $updatedAt, which used to bump on pin/rename too and made unpinned
  // chats jump to the top of Recents instead of returning to their real
  // chronological position. Falls back to $createdAt for any session that
  // predates the lastActivityAt field (or if it's ever missing).
  const loadChatHistory = async () => {
    try {
      const sessions = await getUserChatSessions('chat');
      setChatHistory(
        sortWithPinnedFirst(
          sessions.map(s => ({
            id: s.$id,
            title: s.title || 'Untitled chat',
            timestamp: new Date(s.lastActivityAt || s.$createdAt).getTime(),
            pinned: !!s.pinned,
          })),
        ),
      );
    } catch (e) {
      console.log('Load chat history error:', e);
    }
  };

  const handleRefreshChatHistory = async () => {
    setRefreshing(true);
    try {
      await loadChatHistory();
    } finally {
      setRefreshing(false);
    }
  };

  // ---------------- MAIN SCREEN PULL-TO-REFRESH ----------------
  // Dragging down on the home screen re-fetches chat history (so the
  // Drawer/search results are current the moment you open them) AND
  // remounts ExploreCarousel via `exploreKey` so its own recommendations
  // reload too. A lock guards against double-fires (e.g. flicking the
  // gesture twice fast), and a minimum visible time keeps the spinner
  // from just flashing on a fast connection.
  const handleMainRefresh = async () => {
    if (mainRefreshLockRef.current) return;
    mainRefreshLockRef.current = true;

    setMainRefreshing(true);
    const startedAt = Date.now();

    try {
      await loadChatHistory();
      setExploreKey((k) => k + 1);

      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_REFRESH_VISIBLE_MS) {
        await wait(MIN_REFRESH_VISIBLE_MS - elapsed);
      }
    } finally {
      setMainRefreshing(false);
      mainRefreshLockRef.current = false;
    }
  };

  // ---------------- RENAME ----------------

  const renameChat = (chat) => {
    setRenameTarget(chat);
    setRenameText(chat.title || '');
    setRenameModalVisible(true);
  };

  const closeRenameModal = () => {
    if (isRenaming) return; // don't let a dismiss race a pending save
    setRenameModalVisible(false);
    setRenameTarget(null);
    setRenameText('');
  };

  const confirmRename = async () => {
    if (!renameTarget) return;

    const newTitle = renameText.trim();
    if (!newTitle) {
      alert('Chat name cannot be empty.');
      return;
    }

    try {
      setIsRenaming(true);
      await renameChatSession(renameTarget.id, newTitle);

      setChatHistory(prev =>
        prev.map(c => (c.id === renameTarget.id ? { ...c, title: newTitle } : c)),
      );

      setRenameModalVisible(false);
      setRenameTarget(null);
      setRenameText('');
    } catch (e) {
      console.log('Rename chat error:', e);
      alert('Failed to rename chat.');
    } finally {
      setIsRenaming(false);
    }
  };

  // ---------------- DELETE ----------------

  const deleteChat = (chat) => {
    Alert.alert(
      'Delete chat?',
      `"${chat.title || 'Untitled chat'}" will be permanently deleted. This can't be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteChatSession(chat.id);
              setChatHistory(prev => prev.filter(c => c.id !== chat.id));
            } catch (e) {
              console.log('Delete chat error:', e);
              alert('Failed to delete chat.');
            }
          },
        },
      ],
    );
  };

  // ---------------- PIN ----------------
  // Optimistic pin/unpin — updates the flag AND immediately re-sorts so the
  // chat visibly jumps to (or out of) the Pinned section without waiting for
  // a drawer reopen / refetch. Rolled back (with re-sort) on failure.
  // Does NOT touch timestamp — pinning must never affect recency ordering.

  const pinChat = async (chat) => {
    const nextPinned = !chat.pinned;

    setChatHistory(prev =>
      sortWithPinnedFirst(
        prev.map(c => (c.id === chat.id ? { ...c, pinned: nextPinned } : c)),
      ),
    );

    try {
      await pinChatSession(chat.id, nextPinned);
    } catch (e) {
      console.log('Pin chat error:', e);
      setChatHistory(prev =>
        sortWithPinnedFirst(
          prev.map(c => (c.id === chat.id ? { ...c, pinned: chat.pinned } : c)),
        ),
      );
      alert('Failed to pin chat.');
    }
  };

  // ---------------- SEARCH ----------------
  // Opens the full-chat-history search modal. Refreshes chatHistory first
  // (same as openDrawer does) so search always runs against the latest
  // sessions, not a stale snapshot from whenever the screen first mounted.

  const openSearch = () => {
    loadChatHistory();
    setSearchQuery('');
    setSearchVisible(true);
  };

  const closeSearch = () => {
    setSearchVisible(false);
    setSearchQuery('');
  };

  const handleSearchResultPress = (chat) => {
    closeSearch();
    navigation.navigate('AIUserChatScreen', { sessionId: chat.id, mode: 'chat' });
  };

  // Case-insensitive match against the chat title. An empty query shows
  // the full history (most-recent/pinned-first order already applied by
  // loadChatHistory), matching how the Drawer's Recents list looks.
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const searchResults = normalizedQuery
    ? chatHistory.filter(chat =>
        (chat.title || '').toLowerCase().includes(normalizedQuery),
      )
    : chatHistory;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
      keyboardVerticalOffset={0}
    >
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: '#0B1220',
        }}
      >
        <StatusBar
          barStyle="light-content"
          backgroundColor="#0B1220"
          translucent={Platform.OS === 'android' ? false : undefined}
        />

        {/* HEADER */}

        <View
          style={{
            paddingHorizontal: s(20),
            paddingTop: s(7),
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <Pressable onPress={openDrawer} hitSlop={s(10)}>
            <SidebarIcon width={s(24)} height={s(24)} fill="#fff" />
          </Pressable>

          <Pressable onPress={openSearch} hitSlop={s(10)}>
            <SearchIcon width={s(22)} height={s(22)} fill="#fff" />
          </Pressable>
        </View>

        {/* MAIN CONTENT */}

        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={
            false
          }
          contentContainerStyle={{
            padding: s(20),
            paddingBottom: s(160),
          }}
          refreshControl={
            <RefreshControl
              refreshing={mainRefreshing}
              onRefresh={handleMainRefresh}
              tintColor="#6366F1"
              colors={['#6366F1']}
              progressBackgroundColor="#1E222B"
            />
          }
        >
          {/* HERO */}

          <View
            style={{
              alignItems: 'center',
              marginTop: s(10),
              marginBottom: s(8),
            }}
          >
            <Text
              style={{
                color: '#FFFFFF',
                fontSize: f(26),
                fontWeight: '700',
                textAlign: 'center',
              }}
            >
              What do you want
            </Text>

            <Text
              style={{
                color: '#FFFFFF',
                fontSize: f(26),
                fontWeight: '700',
                textAlign: 'center',
              }}
            >
              to learn today?
            </Text>

            <Text
              style={{
                color: '#94A3B8',
                fontSize: f(14),
                textAlign: 'center',
                marginTop: s(10),
                lineHeight: f(14) * 1.4,
                paddingHorizontal: s(20),
              }}
            >
              Upload notes, ask questions,
              generate quizzes and learn
              faster with AI.
            </Text>
          </View>

          {/* QUICK ACTIONS */}

          <QuickAction
            Icon={UploadIcon}
            title={
              attachedFiles.length >= 2
                ? 'Maximum Files Reached'
                : 'Upload'
            }
            subtitle={
              attachedFiles.length > 0
                ? `${attachedFiles.length}/2 Files Attached`
                : 'Upload study materials'
            }
            onPress={openUploadModal}
          />

          <QuickAction
            Icon={PasteIcon}
            title="Paste"
            subtitle="Youtube, Websites, Text"
            onPress={openPasteModal}
          />

          <QuickAction
            Icon={MicIcon}
            title="Record"
            subtitle="Ask using your voice"
            onPress={() => openRecordModal('study')}
          />

          {/* EXPLORE */}

          <ExploreCarousel key={exploreKey} navigation={navigation} />
        </ScrollView>

        <InputBar
          message={message}
          setMessage={setMessage}
          chatAttachments={chatAttachments}
          onAttachmentPress={(file) => {
            setPreviewFile(file);
            setPreviewVisible(true);
          }}
          onAttachmentRemove={async (index) => {
            const file = chatAttachments[index];
            try {
              await deleteChatAttachment(file);
              setChatAttachments(prev => prev.filter((_, i) => i !== index));
            } catch (e) {
              console.log(e);
              alert('Failed to delete attachment.');
            }
          }}
          onAttachPress={openChatUploadModal}
          onMicPress={() => {
            setModalType('chat-record');
            setModalVisible(true);
          }}
          onSend={handleSendToChat}
        />

        {/* MODAL */}

        <ContentModal
          visible={modalVisible}
          type={modalType}
          learningSource={learningSource}
          uploadStatus={uploadStatus}
          isUploading={isUploading}
          uploadedFiles={recentUploadedFiles}
          removeRecentUploadedFile= {() => setRecentUploadedFiles([])}
          setPreviewVisible={setPreviewVisible}
          setPreviewFile={setPreviewFile}
          openPreview={openPreview}
          navigation={navigation}
          openSmartViewer={openSmartViewer}
          recentPastedMaterial={recentPastedMaterial}
          recorder={recorder}
          setMessage={setMessage}
          isChatUploading={isChatUploading}
          chatUploadStatus={chatUploadStatus}
          // AFTER
          onClose={() => {
            if (isUploading || isGeneratingStudyContent) {
              return;
            }
            setModalVisible(false);
            setModalType(null);
          }}
          isGeneratingStudyContent={isGeneratingStudyContent}
          onUpload={pickFile}
          selectedFiles={selectedFiles}
          removeFile={removeFile}
          selectedMethods={selectedMethods}
          toggleMethod={toggleMethod}
          websiteUrl={websiteUrl}
          setWebsiteUrl={setWebsiteUrl}
          pastedText={pastedText}
          setPastedText={setPastedText}
          onNext={async () => {
            if (modalType === 'chat-upload') {
              handleChatUpload();
              return;
            }
            if (modalType === 'upload') {
              await handleUploadFlow();
              return;
            }
            if (modalType === 'paste') {
              await handlePaste();
              return;
            }
            if (modalType === 'record') {
              await handleRecord();
              return;
            }
            if (modalType === 'methods') {
              handleMethods();
              return;
            }
            handleNext(
              modalType,
              selectedMethods,
              setModalType,
              setModalVisible,
              navigation,
            );
          }}
        />
        {/* FILE PREVIEW MODAL */}
        <FilePreviewModal
          visible={previewVisible}
          file={previewFile}
          onClose={() => {
            console.log("Closing preview");

            // Close preview
            setPreviewVisible(false);
            setPreviewFile(null);

            // Restore previous modal
            if (previousModal) {
              setModalType(previousModal);
              setModalVisible(true);
            }
            setPreviousModal(null);
          }}
        />

        {/* RENAME MODAL — lightweight, self-contained (Alert.prompt is iOS-only) */}
        <Modal
          visible={renameModalVisible}
          transparent
          animationType="fade"
          onRequestClose={closeRenameModal}
        >
          <Pressable style={renameStyles.overlay} onPress={closeRenameModal}>
            <Pressable style={renameStyles.card} onPress={() => {}}>
              <Text style={renameStyles.title}>Rename chat</Text>

              <TextInput
                value={renameText}
                onChangeText={setRenameText}
                placeholder="Chat name"
                placeholderTextColor="#64748B"
                style={renameStyles.input}
                autoFocus
                maxLength={80}
                editable={!isRenaming}
                onSubmitEditing={confirmRename}
                returnKeyType="done"
              />

              <View style={renameStyles.actionsRow}>
                <Pressable
                  onPress={closeRenameModal}
                  disabled={isRenaming}
                  style={[renameStyles.actionButton, renameStyles.cancelButton]}
                >
                  <Text style={renameStyles.cancelText}>Cancel</Text>
                </Pressable>

                <Pressable
                  onPress={confirmRename}
                  disabled={isRenaming}
                  style={[renameStyles.actionButton, renameStyles.saveButton]}
                >
                  <Text style={renameStyles.saveText}>
                    {isRenaming ? 'Saving…' : 'Save'}
                  </Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </Modal>

        {/* SEARCH MODAL — searches across all chat history by title and
            jumps straight into the picked chat, same pattern as the
            Drawer's onChatPress. */}
        <Modal
          visible={searchVisible}
          transparent
          animationType="fade"
          onRequestClose={closeSearch}
        >
          <SafeAreaView style={searchStyles.overlay}>
            <View style={searchStyles.card}>
              <View style={searchStyles.inputRow}>
                <SearchIcon width={s(18)} height={s(18)} fill="#64748B" />

                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Search your chats..."
                  placeholderTextColor="#64748B"
                  style={searchStyles.input}
                  autoFocus
                  returnKeyType="search"
                />

                <Pressable onPress={closeSearch} hitSlop={10}>
                  <Text style={searchStyles.cancelText}>Cancel</Text>
                </Pressable>
              </View>

              <FlatList
                data={searchResults}
                keyExtractor={item => item.id}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={searchStyles.resultsContent}
                ListEmptyComponent={
                  <Text style={searchStyles.emptyText}>
                    {chatHistory.length === 0
                      ? 'No chats yet'
                      : 'No chats match your search'}
                  </Text>
                }
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => handleSearchResultPress(item)}
                    style={({ pressed }) => [
                      searchStyles.resultRow,
                      pressed && searchStyles.resultRowPressed,
                    ]}
                  >
                    {!!item.pinned && (
                      <Text style={searchStyles.pinDot}>📌</Text>
                    )}
                    <Text numberOfLines={1} style={searchStyles.resultText}>
                      {item.title || 'Untitled chat'}
                    </Text>
                  </Pressable>
                )}
              />
            </View>
          </SafeAreaView>
        </Modal>

        {/* DRAWER */}

        <Drawer
          drawerOpen={drawerOpen}
          openDrawer={openDrawer}
          closeDrawer={closeDrawer}
          slideAnim={slideAnim}
          navigation={navigation}
          chatHistory={chatHistory}
          refreshing={refreshing}
          onRefresh={handleRefreshChatHistory}
          onChatPress={(chat) => {
            navigation.navigate('AIUserChatScreen', { sessionId: chat.id, mode: 'chat' });
          }}
          onRenameChat={renameChat}
          onDeleteChat={deleteChat}
          onPinChat={pinChat}
        />
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}