import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  Modal,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ActivityIndicator,
  Image,
  Alert,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import Markdown from 'react-native-markdown-display';
import { ID } from 'appwrite';
import Clipboard from '@react-native-clipboard/clipboard';
import { generateImage } from '../services/imageService';
import { exportTextAsFile } from '../services/fileExportService';
import BackArrowIcon from '../assests/icons/back_arrow.svg';

// Optional TTS — wrapped so the app doesn't crash if the package isn't
// installed yet. Run `npm install react-native-tts` (+ pod install on iOS)
// to enable the "read aloud" action.
let Tts = null;
try {
  Tts = require('react-native-tts').default;
} catch (e) {
  Tts = null;
}

import InputBar from '../components/InputBar';
import ContentModal from '../components/ContentModal';
import FilePreviewModal from '../components/FilePreviewModal';

import useAttachments from '../hooks/useAttachments';
import useRecorder from '../hooks/useRecorder';

import { SessionService } from '../services/sessionService';
import {
  uploadChatAttachment,
  deleteChatAttachment,
  getAttachmentsForMessages,
  uploadGeneratedImageAttachment,
} from '../services/chatAttachmentService';
import {
  createChatSession,
  getSessionMessages,
  saveUserMessage,
  saveAssistantMessage,
  requestAIReply,
  requestChatTitle,
  renameChatSession,
  // NOTE: add this export to chatServices.js — it should call
  // databases.deleteDocument(DB_ID, MESSAGES_COLLECTION_ID, messageId)
  deleteChatMessage,
} from '../services/chatServices';
import { BUCKET_ID } from '../services/appwrite';

let messageIdCounter = 0;
const nextId = () => {
  messageIdCounter += 1;
  return `msg_${Date.now()}_${messageIdCounter}`;
};

const formatTime = timestamp => {
  const d = new Date(timestamp);
  let hours = d.getHours();
  const minutes = d.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${ampm}`;
};

// How close to the bottom (in px) counts as "already at the bottom" —
// used to decide whether to auto-scroll on a new message.
const NEAR_BOTTOM_THRESHOLD = 120;

// Prefix used to trigger image generation from the plain text input until
// InputBar gets a dedicated "generate image" button. Typing
// "/image a labeled diagram of a plant cell" will call the image endpoint
// instead of the normal chat endpoint.
const IMAGE_COMMAND_PREFIX = '/image';

// Natural-language triggers for "export the last response as a file".
// Kept as a simple keyword check rather than a full NLU pass — Groq's
// text model has no file-generation ability of its own, so this has to
// be caught client-side BEFORE the message is sent to the AI at all.
const FILE_EXPORT_PATTERNS = [
  /generate.*(a )?file/i,
  /export (this|that|it)/i,
  /download (this|that|it)( as)?( a)? file/i,
  /save (this|that|it) as (a )?file/i,
  /make (this|that|it) (a )?file/i,
];

const isFileExportRequest = text =>
  FILE_EXPORT_PATTERNS.some(pattern =>
    pattern.test(text || ''),
  );

export default function AIUserChatScreen({ navigation, route }) {
  const {
    initialMessage,
    initialAttachments,
    initialMessageId,
    sessionId: routeSessionId,
    mode = 'chat',
    // Set by Drawer's "New Chat" item to Date.now() every time it's tapped.
    // Because React Navigation just re-focuses this screen instead of
    // remounting it when you navigate to a route you're already on, this
    // is the ONLY reliable signal that the user actually wants a fresh
    // conversation rather than continuing whatever's currently loaded.
    newChatKey,
    // Set by Drawer's "Generate Image" item to Date.now() every time it's
    // tapped — same pattern as newChatKey, since navigating to a route
    // you're already on doesn't remount the screen or fire a normal prop
    // change on its own. Watched below to auto-open the image prompt modal.
    openImageModal,
  } = route.params || {};

  const [sessionId, setSessionId] = useState(routeSessionId || null);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [chatAttachments, setChatAttachments] = useState([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState(null);
  const [isChatUploading, setIsChatUploading] = useState(false);
  const [chatUploadStatus, setChatUploadStatus] = useState(null);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(!!routeSessionId);

  // ---- New state: reply-to, long-press action sheet, feedback, speaking ----
  const [replyingTo, setReplyingTo] = useState(null); // { id, text, role }
  const [actionSheetMsg, setActionSheetMsg] = useState(null); // message the action sheet targets
  const [messageFeedback, setMessageFeedback] = useState({}); // { [msgId]: 'up' | 'down' }
  const [speakingId, setSpeakingId] = useState(null); // msgId currently being read aloud

  // ---- Image generation ----
  // isImageGenerating drives a "generating image..." typing-style row,
  // separate from isAiThinking so text replies and image replies never
  // fight over the same indicator.
  const [isImageGenerating, setIsImageGenerating] = useState(false);
  // Prompt dialog opened by Drawer's "Generate Image" menu item.
  const [imagePromptVisible, setImagePromptVisible] = useState(false);
  const [imagePromptText, setImagePromptText] = useState('');

  const seededRef = useRef(false);
  // If ChatScreen already uploaded an attachment before navigating here,
  // it hands off the real id it used (initialMessageId) so the message
  // we save below reuses the SAME id the attachment is linked to.
  // Otherwise, generate a fresh one for a chat started directly here.
  const pendingMessageId = useRef(initialMessageId || ID.unique());
  const messagesRef = useRef([]);
  // Tracks the last openImageModal value we already acted on, so this
  // screen only pops the modal open once per Drawer tap instead of
  // re-triggering on every re-render that still carries the same param.
  const lastImageModalKeyRef = useRef(null);

  const { selectedFiles, pickFile, removeFile, setSelectedFiles } =
    useAttachments();

  const recorder = useRecorder();

  // ---- Auto-scroll ----
  const flatListRef = useRef(null);
  const isNearBottomRef = useRef(true); // assume bottom until user scrolls up

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // ---- Reset all local state when a genuinely new chat is requested ----
  // Runs whenever Drawer's "New Chat" is tapped, including while this
  // screen is already focused (same-route navigate doesn't remount it,
  // so without this the OLD sessionId/messages/pendingMessageId would
  // silently keep being reused for every "new" conversation).
  useEffect(() => {
    if (!newChatKey) return;

    setSessionId(null);
    setMessages([]);
    setMessage('');
    setChatAttachments([]);
    setReplyingTo(null);
    setActionSheetMsg(null);
    setMessageFeedback({});
    setSpeakingId(null);
    setIsAiThinking(false);
    setIsImageGenerating(false);
    setImagePromptVisible(false);
    setImagePromptText('');
    setHistoryLoading(false);

    seededRef.current = false;
    pendingMessageId.current = ID.unique();
  }, [newChatKey]);

  // ---- Open the image-prompt modal when Drawer's "Generate Image" is tapped ----
  // Same reasoning as the newChatKey effect above: navigating to a route
  // you're already on doesn't remount the screen, so openImageModal (a
  // fresh Date.now() on every tap) is the only reliable signal that the
  // user wants the modal opened again.
  useEffect(() => {
    if (!openImageModal) return;
    if (lastImageModalKeyRef.current === openImageModal) return;
    lastImageModalKeyRef.current = openImageModal;

    openImagePromptModal();
  }, [openImageModal]);

  useEffect(() => {
      if (!routeSessionId) return;

      (async () => {
        try {
          const docs = await getSessionMessages(routeSessionId);

          const messageIds = docs.map(d => d.$id);
          const attachmentsByMessageId = await getAttachmentsForMessages(messageIds);

          setMessages(
            docs.map(d => {
              const base = {
                id: d.$id,
                role: d.role,
                attachments: attachmentsByMessageId[d.$id] || [],
                createdAt: new Date(d.$createdAt).getTime(),
                replyToId: d.replyToId || null,
                replyToText: d.replyToText || null,
              };

              if (d.type === 'file') {
                let file = null;
                try {
                  file = JSON.parse(d.content);
                } catch (e) {
                  file = null;
                }
                return { ...base, type: 'file', text: '', file };
              }

              return { ...base, text: d.content };
            }),
          );
        } catch (e) {
          console.log('Load history error:', e);
        } finally {
          setHistoryLoading(false);
        }
      })();
    }, [routeSessionId]);

  useEffect(() => {
    if (seededRef.current) return;
    if (!initialMessage && !initialAttachments?.length) return;

    seededRef.current = true;
    sendTurn(initialMessage || '', initialAttachments || []);
  }, [initialMessage, initialAttachments]);

  // Auto-scroll to bottom whenever the message list changes — but only if
  // the user was already near the bottom, so scrolling up to read history
  // doesn't get yanked back down mid-read.
  useEffect(() => {
    if (isNearBottomRef.current) {
      requestAnimationFrame(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      });
    }
  }, [messages, isAiThinking, isImageGenerating]);

  const handleScroll = e => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const distanceFromBottom =
      contentSize.height - layoutMeasurement.height - contentOffset.y;
    isNearBottomRef.current = distanceFromBottom < NEAR_BOTTOM_THRESHOLD;
  };

  const scrollToBottom = () => {
    isNearBottomRef.current = true;
    flatListRef.current?.scrollToEnd({ animated: true });
  };

  const appendMessage = ({
    id,
    role,
    type = 'text',
    text,
    file = null,
    attachments,
    isError,
    replyToId,
    replyToText,
  }) => {
    setMessages(prev => [
      ...prev,
      {
        id: id || nextId(),
        role,
        type,
        text: text || '',
        file,
        attachments: attachments || [],
        createdAt: Date.now(),
        isError: !!isError,
        replyToId: replyToId || null,
        replyToText: replyToText || null,
      },
    ]);
  };

  const ensureSession = async (firstText) => {
    if (sessionId) return sessionId;
    const session = await createChatSession(
      (firstText || 'New chat').slice(0, 40),
      mode,
    );
    setSessionId(session.$id);
    return session.$id;
  };

  // Finds the most recent non-error, non-typing user message id — used to
  // reattach the right message_id when retrying/regenerating so the backend
  // can still pull in any attachment context tied to that turn.
  const findPrecedingUserMessageId = (beforeIndex) => {
    for (let i = beforeIndex - 1; i >= 0; i -= 1) {
      const m = messagesRef.current[i];
      if (m && m.role === 'user' && !m.isError && !m.isTyping) {
        return m.id;
      }
    }
    return null;
  };

  const sendTurn = async (text, attachments, replyContext = null) => {
    const trimmed = (text || '').trim();
    if (!trimmed && attachments.length === 0) return;

    // Route to image generation if the message uses the /image command,
    // instead of sending it through the normal chat pipeline.
      if (trimmed.toLowerCase().startsWith(IMAGE_COMMAND_PREFIX)) {
        const imagePrompt = trimmed.slice(IMAGE_COMMAND_PREFIX.length).trim();
        await sendImageTurn(imagePrompt, replyContext);
        return;
      }
    // Route to file export if the message asks to export/download/generate
    // a file for the previous response, instead of sending it to the AI.
      if (isFileExportRequest(trimmed)) {
        await handleFileExportRequest(trimmed, replyContext);
        return;
      }

    const msgId = pendingMessageId.current;
    pendingMessageId.current = ID.unique();

    const wasNewSession = !sessionId; // capture BEFORE ensureSession creates one

    const priorHistory = messagesRef.current
      .filter(m => !m.isError && !m.isTyping)
      .map(m => ({ role: m.role, content: m.text }));

    appendMessage({
      id: msgId,
      role: 'user',
      text: trimmed,
      attachments,
      replyToId: replyContext?.id,
      replyToText: replyContext?.text,
    });
    scrollToBottom();

    try {
      const sid = await ensureSession(trimmed);
      const type = attachments.length > 0 ? 'attachment' : 'text';

      await saveUserMessage({
        messageId: msgId,
        sessionId: sid,
        content: trimmed,
        type,
        replyToId: replyContext?.id || null,
        replyToText: replyContext?.text || null,
      });

      setIsAiThinking(true);

      const historyForAI = [
        ...priorHistory,
        { role: 'user', content: trimmed || '(see attached file)' },
      ];

      const { reply } = await requestAIReply(historyForAI, msgId);

      await saveAssistantMessage({
        sessionId: sid,
        content: reply,
        replyToId: replyContext?.id || null,
        replyToText: replyContext?.text || null,
      });

      appendMessage({ role: 'assistant', text: reply, attachments: [] });

      // Generate a real title after the first exchange, ChatGPT/Claude-style,
      // instead of leaving the raw truncated first message as the title.
      // wasNewSession now correctly re-evaluates to true for EVERY new
      // conversation (not just the very first one ever) since sessionId
      // is properly reset by the newChatKey effect above.
      if (wasNewSession && trimmed) {
        requestChatTitle(trimmed).then(title => {
          if (title) {
            renameChatSession(sid, title).catch(e =>
              console.log('Rename session error:', e),
            );
          }
        });
      }
    } catch (e) {
      console.log('Send turn error:', e);
      appendMessage({
        role: 'assistant',
        text: "Sorry, I couldn't get a response. Tap to retry.",
        attachments: [],
        isError: true,
      });
    } finally {
      setIsAiThinking(false);
    }
  };

  // ---- Image generation turn ----
  // Appends the user's prompt as a normal user bubble, then calls the
  // image API and persists the result as a real chat_attachments row
  // linked to the assistant's message id, so it reloads from history.
  const sendImageTurn = async (prompt, replyContext = null) => {
    if (!prompt) {
      Alert.alert('Missing prompt', 'Add a description after /image, e.g. "/image a labeled diagram of the water cycle".');
      return;
    }

    const msgId = pendingMessageId.current;
    pendingMessageId.current = ID.unique();

    appendMessage({
      id: msgId,
      role: 'user',
      text: prompt,   // show only what the user actually meant, not the slash command
      attachments: [],
      replyToId: replyContext?.id,
      replyToText: replyContext?.text,
    });
    scrollToBottom();

    try {
      const sid = await ensureSession(prompt);

      await saveUserMessage({
        messageId: msgId,
        sessionId: sid,
        content: `/image ${prompt}`,
        type: 'text',
        replyToId: replyContext?.id || null,
        replyToText: replyContext?.text || null,
      });

      setIsImageGenerating(true);

      const res = await generateImage(prompt);

      if (!res?.success) {
        throw new Error('Image generation did not return a result.');
      }

      // Save the assistant turn FIRST so we have a real chat_messages id to
      // link the generated image's attachment row to. Without a real id,
      // the attachment has nothing durable to attach to and getting it
      // back on reload (via getAttachmentsForMessages) wouldn't work.
      const assistantDoc = await saveAssistantMessage({
        sessionId: sid,
        content: '',
      });

      const attachment = await uploadGeneratedImageAttachment({
        base64: res.image_base64,
        mimeType: res.mime_type,
        chatId: sid,
        messageId: assistantDoc.$id,
      });

      appendMessage({
        id: assistantDoc.$id,
        role: 'assistant',
        text: '',
        attachments: [attachment],
      });
    } catch (e) {
      console.log('Image generation error:', e);
      Alert.alert('Error', 'Failed to generate image.');
      appendMessage({
        role: 'assistant',
        text: "Sorry, I couldn't generate that image. Tap to retry.",
        attachments: [],
        isError: true,
      });
    } finally {
      setIsImageGenerating(false);
    }
  };
  const handleFileExportRequest = async (
    userText,
    replyContext = null,
  ) => {
    const msgId = pendingMessageId.current;
    pendingMessageId.current = ID.unique();

    appendMessage({
      id: msgId,
      role: 'user',
      text: userText,
      replyToId: replyContext?.id,
      replyToText: replyContext?.text,
    });

    scrollToBottom();

    const lastAssistant = [...messagesRef.current]
      .reverse()
      .find(
        m =>
          m.role === 'assistant' &&
          m.text &&
          !m.isError,
      );

    if (!lastAssistant) {
      appendMessage({
        role: 'assistant',
        text: 'Nothing to export.',
      });
      return;
    }

    try {
      const sid = await ensureSession(userText);

      await saveUserMessage({
        messageId: msgId,
        sessionId: sid,
        content: userText,
        type: 'text',
        replyToId: replyContext?.id || null,
        replyToText: replyContext?.text || null,
      });

      const generatedFile = await exportTextAsFile(lastAssistant.text);

      // Persist the generated file as the assistant's turn so it survives a
      // reload — content holds a JSON snapshot of the in-memory file object
      // (name/type/extractedText/size). There's still no real file on disk
      // and no share/export action anywhere in this path.
      const assistantDoc = await saveAssistantMessage({
        sessionId: sid,
        content: JSON.stringify(generatedFile),
        type: 'file',
      });

      appendMessage({
        id: assistantDoc.$id,
        role: 'assistant',
        type: 'file',
        file: generatedFile,
      });
    } catch (e) {
      console.log('File export error:', e);

      appendMessage({
        role: 'assistant',
        text: 'Unable to generate file.',
        isError: true,
      });
    }
  };

  const openImagePromptModal = () => {
    setImagePromptText('');
    setImagePromptVisible(true);
  };

  const closeImagePromptModal = () => {
    setImagePromptVisible(false);
    setImagePromptText('');
  };

  const handleSubmitImagePrompt = () => {
    const prompt = imagePromptText.trim();
    const replyContext = replyingTo;

    closeImagePromptModal();
    setReplyingTo(null);

    if (!prompt) return;
    sendImageTurn(prompt, replyContext);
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

      const msgId = pendingMessageId.current;
      const uploadedAttachments = [];

      for (const file of selectedFiles) {
        const attachment = await uploadChatAttachment({
          file,
          chatId: sessionId || '',
          messageId: msgId,
        });

        uploadedAttachments.push({
          documentId: attachment.$id,
          fileId: attachment.fileId,
          name: attachment.fileName,
          type: attachment.fileType,
          size: attachment.fileSize,
          extractedText: attachment.extractedText || '',
          processingStatus: attachment.processingStatus,
          uri: file.uri,
          previewUrl: `https://cloud.appwrite.io/v1/storage/buckets/${BUCKET_ID}/files/${attachment.fileId}/view?project=6a2b9f30003ab34a5eec`,
        });
      }

      setChatAttachments(prev => [...prev, ...uploadedAttachments]);
      setChatUploadStatus('success');

      setTimeout(() => {
        setSelectedFiles([]);
        setModalVisible(false);
        setModalType(null);
        setChatUploadStatus(null);
      }, 1000);
    } catch (error) {
      console.log('Chat upload failed:', error);
      setChatUploadStatus('error');
      alert('Failed to upload attachment.');
    } finally {
      setIsChatUploading(false);
    }
  };

  const openRecordModal = async () => {
    try {
      setModalType('chat-record');
      setModalVisible(true);
      await SessionService.createSession('chat');
    } catch (e) {
      console.log('Session error:', e);
    }
  };

  const handleRecord = async () => {
    setModalVisible(false);
    setModalType(null);

    const transcript = recorder?.transcript;

    if (transcript) {
      setMessage(prev => (prev ? `${prev} ${transcript}` : transcript));
    }

    recorder.resetRecording?.();
  };

  const handleSend = () => {
    const trimmed = message.trim();
    if (!trimmed && chatAttachments.length === 0) return;

    const attachmentsToSend = chatAttachments;
    const replyContext = replyingTo;
    setMessage('');
    setChatAttachments([]);
    setReplyingTo(null);

    sendTurn(trimmed, attachmentsToSend, replyContext);
  };

  const retryLastTurn = (failedMsg) => {
    setMessages(prev => prev.filter(m => m.id !== failedMsg.id));

    const failedIndex = messagesRef.current.findIndex(m => m.id === failedMsg.id);
    // Reattach whichever user message preceded this failed reply so the
    // backend can still pull in that turn's attachment context — without
    // this, retrying a failed reply silently drops any attached file.
    const precedingUserMessageId =
      failedIndex !== -1 ? findPrecedingUserMessageId(failedIndex) : null;

    const historyForAI = messagesRef.current
      .filter(m => m.id !== failedMsg.id && !m.isError && !m.isTyping)
      .map(m => ({ role: m.role, content: m.text }));

    if (!historyForAI.length) return;

    setIsAiThinking(true);

    requestAIReply(historyForAI, precedingUserMessageId)
      .then(async ({ reply }) => {
        if (sessionId) {
          await saveAssistantMessage({ sessionId, content: reply });
        }
        appendMessage({ role: 'assistant', text: reply, attachments: [] });
      })
      .catch(() =>
        appendMessage({
          role: 'assistant',
          text: "Still couldn't get a response. Tap to retry.",
          attachments: [],
          isError: true,
        }),
      )
      .finally(() => setIsAiThinking(false));
  };

  // ---- Message actions: long-press sheet, reply, copy, delete ----

  const openActionSheet = (item) => {
    if (item.isTyping) return;
    setActionSheetMsg(item);
  };

  const closeActionSheet = () => setActionSheetMsg(null);

  const handleReplyPress = (item) => {
    setReplyingTo({ id: item.id, text: item.text, role: item.role });
    closeActionSheet();
  };

  const handleCopyPress = (item) => {
    Clipboard.setString(item.text || '');
    closeActionSheet();
  };

  const handleDeletePress = async (item) => {
    closeActionSheet();
    // Optimistic local removal.
    setMessages(prev => prev.filter(m => m.id !== item.id));
    try {
      if (sessionId) {
        await deleteChatMessage(item.id);
      }
    } catch (e) {
      console.log('Delete message error:', e);
      // Re-add on failure so the user doesn't silently lose it.
      setMessages(prev => [...prev, item].sort((a, b) => a.createdAt - b.createdAt));
      alert('Could not delete that message. Please try again.');
    }
  };

  // ---- Assistant response toolbar: copy, read aloud, like/dislike, regenerate ----

  const handleReadAloud = (item) => {
    if (!Tts) {
      alert('Install react-native-tts to enable read aloud.');
      return;
    }
    if (speakingId === item.id) {
      Tts.stop();
      setSpeakingId(null);
      return;
    }
    Tts.stop();
    setSpeakingId(item.id);
    Tts.speak(item.text || '');
  };

  const handleFeedback = (item, type) => {
    setMessageFeedback(prev => ({
      ...prev,
      [item.id]: prev[item.id] === type ? null : type,
    }));
    // Optional: send this to your backend/analytics for quality tracking.
  };

  const handleRegenerate = async (item) => {
    // Find the user message that preceded this assistant reply, and
    // everything before it, then ask the AI again and replace this reply.
    const idx = messagesRef.current.findIndex(m => m.id === item.id);
    if (idx === -1) return;

    // Same fix as retryLastTurn: reattach the preceding user message id so
    // attachment context isn't silently dropped on regenerate.
    const precedingUserMessageId = findPrecedingUserMessageId(idx);

    const historyForAI = messagesRef.current
      .slice(0, idx)
      .filter(m => !m.isError && !m.isTyping)
      .map(m => ({ role: m.role, content: m.text }));

    if (!historyForAI.length) return;

    setMessages(prev => prev.filter(m => m.id !== item.id));
    setIsAiThinking(true);

    try {
      const { reply } = await requestAIReply(historyForAI, precedingUserMessageId);
      if (sessionId) {
        await saveAssistantMessage({ sessionId, content: reply });
      }
      appendMessage({ role: 'assistant', text: reply, attachments: [] });
    } catch (e) {
      console.log('Regenerate error:', e);
      appendMessage({
        role: 'assistant',
        text: "Couldn't regenerate a response. Tap to retry.",
        attachments: [],
        isError: true,
      });
    } finally {
      setIsAiThinking(false);
    }
  };

  const renderAttachmentChip = (file, index) => (
    <Pressable
      key={index}
      onPress={() => {
        setPreviewFile(file);
        setPreviewVisible(true);
      }}
      style={styles.attachmentChip}
    >
      <View style={styles.attachmentIconWrap}>
        <MaterialIcons name="description" size={14} color="#93A5FF" />
      </View>
      <Text numberOfLines={1} style={styles.attachmentText}>
        {file.name}
      </Text>
    </Pressable>
  );

  const renderReplyQuote = (item) => {
    if (!item.replyToText) return null;
    return (
      <View style={styles.replyQuote}>
        <Text style={styles.replyQuoteText} numberOfLines={2}>
          {item.replyToText}
        </Text>
      </View>
    );
  };

  const renderMessage = ({ item }) => {
    const isUser = item.role === 'user';
    const isTyping = item.isTyping;
    const isImageTyping = item.isImageTyping;

    if (isTyping) {
      return (
        <View style={styles.assistantRow}>
          <View style={styles.avatarAssistant}>
            <MaterialIcons name="auto-awesome" size={14} color="#0B1220" />
          </View>
          <View style={styles.typingDotsWrap}>
            <ActivityIndicator size="small" color="#8B93A7" />
          </View>
        </View>
      );
    }

    if (isImageTyping) {
      return (
        <View style={styles.assistantRow}>
          <View style={styles.avatarAssistant}>
            <MaterialIcons name="image" size={14} color="#0B1220" />
          </View>
          <View style={styles.typingDotsWrap}>
            <ActivityIndicator size="small" color="#8B93A7" />
            <Text style={styles.imageGeneratingText}>Generating image...</Text>
          </View>
        </View>
      );
    }

    if (isUser) {
      return (
        <View style={styles.userRow}>
          <View style={styles.userBubbleWrap}>
            <Pressable
              onLongPress={() => openActionSheet(item)}
              delayLongPress={280}
              style={styles.userBubble}
            >
              {renderReplyQuote(item)}
              {!!item.text && (
                <Text style={styles.userBubbleText}>{item.text}</Text>
              )}
              {item.attachments?.map(renderAttachmentChip)}
            </Pressable>
            <Text style={styles.timestampUser}>{formatTime(item.createdAt)}</Text>
          </View>
        </View>
      );
    }

    const feedback = messageFeedback[item.id];

    return (
      <View style={styles.assistantRow}>
        <View style={styles.avatarAssistant}>
          <MaterialIcons name="auto-awesome" size={14} color="#0B1220" />
        </View>
        <View style={styles.assistantColumn}>
          <Pressable
            disabled={!item.isError}
            onPress={() => item.isError && retryLastTurn(item)}
            onLongPress={() => openActionSheet(item)}
            delayLongPress={280}
            style={[styles.assistantContent, item.isError && styles.assistantContentError]}
          >
            {renderReplyQuote(item)}

            {item.attachments
              ?.filter(file => file.type?.startsWith('image/'))
              .map((file, idx) => (
                <View key={file.documentId || idx}>
                  <Image
                    source={{ uri: file.previewUrl }}
                    style={styles.generatedImage}
                    resizeMode="cover"
                  />

                  <Text style={styles.generatedImageName}>
                    {file.name}
                  </Text>
                </View>
              ))}

            {item.type === 'file' && item.file && (
              <Pressable
                style={styles.attachmentChip}
                onPress={() => {
                  setPreviewFile(item.file);
                  setPreviewVisible(true);
                }}
              >
                <View style={styles.attachmentIconWrap}>
                  <MaterialIcons
                    name="description"
                    size={16}
                    color="#93A5FF"
                  />
                </View>

                <Text style={styles.attachmentText}>
                  {item.file.name}
                </Text>
              </Pressable>
            )}

            {!!item.text && (
              <Markdown style={markdownStyles}>
                {item.text}
              </Markdown>
            )}

            {item.attachments
              ?.filter(file => !file.type?.startsWith('image/'))
              .map(renderAttachmentChip)}

            {item.isError && (
              <Text style={styles.retryHint}>Tap to retry</Text>
            )}
          </Pressable>

          {!item.isError && (
            <View style={styles.actionRow}>
              <Pressable
                onPress={() => handleCopyPress(item)}
                hitSlop={8}
                style={styles.actionIcon}
              >
                <MaterialIcons name="content-copy" size={16} color="#8B93A7" />
              </Pressable>

              <Pressable
                onPress={() => handleReadAloud(item)}
                hitSlop={8}
                style={styles.actionIcon}
              >
                <MaterialIcons
                  name={speakingId === item.id ? 'volume-up' : 'volume-up'}
                  size={16}
                  color={speakingId === item.id ? '#93A5FF' : '#8B93A7'}
                />
              </Pressable>

              <Pressable
                onPress={() => handleFeedback(item, 'up')}
                hitSlop={8}
                style={styles.actionIcon}
              >
                <MaterialIcons
                  name="thumb-up"
                  size={16}
                  color={feedback === 'up' ? '#93A5FF' : '#8B93A7'}
                />
              </Pressable>

              <Pressable
                onPress={() => handleFeedback(item, 'down')}
                hitSlop={8}
                style={styles.actionIcon}
              >
                <MaterialIcons
                  name="thumb-down"
                  size={16}
                  color={feedback === 'down' ? '#F87171' : '#8B93A7'}
                />
              </Pressable>

              <Pressable
                onPress={() => handleRegenerate(item)}
                hitSlop={8}
                style={styles.actionIcon}
              >
                <MaterialIcons name="refresh" size={16} color="#8B93A7" />
              </Pressable>
            </View>
          )}
        </View>
      </View>
    );
  };

  let listData = messages;
  if (isAiThinking) {
    listData = [...listData, { id: '__typing__', isTyping: true }];
  }
  if (isImageGenerating) {
    listData = [...listData, { id: '__image_typing__', isImageTyping: true }];
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
      keyboardVerticalOffset={0}
    >
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={10} style={styles.backButton}>
            <BackArrowIcon width={20} height={20} fill="#E7E9EE" />
          </Pressable>

          <View style={styles.headerTitleWrap}>
            <Text style={styles.headerTitle}>CognifyAI 🧠</Text>
            <Text style={styles.headerSubtitle}>
              {mode === 'study' ? 'Study mode' : 'Chat mode'}
            </Text>
          </View>

          <View style={styles.headerRightSpacer} />
        </View>

        {historyLoading ? (
          <View style={styles.emptyState}>
            <ActivityIndicator size="small" color="#8B93A7" />
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={listData}
            keyExtractor={item => item.id}
            renderItem={renderMessage}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            onScroll={handleScroll}
            scrollEventThrottle={16}
            onContentSizeChange={() => {
              if (isNearBottomRef.current) {
                flatListRef.current?.scrollToEnd({ animated: true });
              }
            }}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <View style={styles.emptyIconWrap}>
                  <MaterialIcons name="auto-awesome" size={24} color="#0B1220" />
                </View>
                <Text style={styles.emptyTitle}>How can I help today?</Text>
                <Text style={styles.emptySubtitle}>
                  Upload notes, paste a link, or just start typing —
                  I'll help you understand it faster. Try "/image" followed
                  by a description to generate an illustration.
                </Text>
              </View>
            }
          />
        )}

        {replyingTo && (
          <View style={styles.replyBar}>
            <View style={styles.replyBarAccent} />
            <View style={styles.replyBarTextWrap}>
              <Text style={styles.replyBarLabel}>
                Replying to {replyingTo.role === 'user' ? 'yourself' : 'CognifyAI'}
              </Text>
              <Text style={styles.replyBarText} numberOfLines={1}>
                {replyingTo.text}
              </Text>
            </View>
            <Pressable
              onPress={() => setReplyingTo(null)}
              hitSlop={10}
              style={styles.replyBarClose}
            >
              <MaterialIcons name="close" size={16} color="#8B93A7" />
            </Pressable>
          </View>
        )}

        <View style={styles.inputWrap}>
          <InputBar
            message={message}
            setMessage={setMessage}
            chatAttachments={chatAttachments}
            onAttachmentPress={file => {
              setPreviewFile(file);
              setPreviewVisible(true);
            }}
            onAttachmentRemove={async index => {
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
            onMicPress={openRecordModal}
            onSend={handleSend}
          />
        </View>

        <ContentModal
          visible={modalVisible}
          type={modalType}
          isChatUploading={isChatUploading}
          chatUploadStatus={chatUploadStatus}
          onClose={() => {
            setModalVisible(false);
            setModalType(null);
          }}
          onUpload={pickFile}
          selectedFiles={selectedFiles}
          removeFile={removeFile}
          setMessage={setMessage}
          recorder={recorder}
          navigation={navigation}
          onNext={async () => {
            if (modalType === 'chat-upload') {
              await handleChatUpload();
              return;
            }
            if (modalType === 'chat-record') {
              await handleRecord();
              return;
            }
          }}
        />

        <FilePreviewModal
          visible={previewVisible}
          file={previewFile}
          onClose={() => {
            setPreviewVisible(false);
            setPreviewFile(null);
          }}
        />

        {/* Long-press action sheet: Reply / Copy / Delete */}
        <Modal
          visible={!!actionSheetMsg}
          transparent
          animationType="fade"
          onRequestClose={closeActionSheet}
        >
          <Pressable style={styles.sheetOverlay} onPress={closeActionSheet}>
            <Pressable style={styles.sheetCard} onPress={() => {}}>
              <Pressable
                style={styles.sheetRow}
                onPress={() => actionSheetMsg && handleReplyPress(actionSheetMsg)}
              >
                <MaterialIcons name="reply" size={18} color="#E7E9EE" />
                <Text style={styles.sheetRowText}>Reply</Text>
              </Pressable>

              <Pressable
                style={styles.sheetRow}
                onPress={() => actionSheetMsg && handleCopyPress(actionSheetMsg)}
              >
                <MaterialIcons name="content-copy" size={18} color="#E7E9EE" />
                <Text style={styles.sheetRowText}>Copy</Text>
              </Pressable>

              <Pressable
                style={styles.sheetRow}
                onPress={() => actionSheetMsg && handleDeletePress(actionSheetMsg)}
              >
                <MaterialIcons name="delete-outline" size={18} color="#F87171" />
                <Text style={[styles.sheetRowText, { color: '#F87171' }]}>Delete</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>

        {/* Image generation prompt dialog — opened via the openImageModal
            effect above, triggered from Drawer's "Generate Image" item.

            FIX: behavior is now 'height' on Android (was `undefined`, which
            meant KeyboardAvoidingView did nothing on Android and the
            keyboard just covered the Generate button). Also added a
            keyboardVerticalOffset since this view lives inside a Modal
            (its own native window), and switched the overlay to anchor
            near the top instead of dead-center so the card's position
            doesn't depend on how much space the keyboard leaves below it. */}
        <Modal
          visible={imagePromptVisible}
          transparent
          animationType="fade"
          onRequestClose={closeImagePromptModal}
        >
          <KeyboardAvoidingView
            style={styles.imageModalOverlay}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
          >
            <Pressable
              style={styles.imageModalOverlay}
              onPress={closeImagePromptModal}
            >
              <Pressable style={styles.imageModalCard} onPress={() => {}}>
                <View style={styles.imageModalHeader}>
                  <MaterialIcons name="image" size={18} color="#93A5FF" />
                  <Text style={styles.imageModalTitle}>Generate an image</Text>
                </View>

                <TextInput
                  value={imagePromptText}
                  onChangeText={setImagePromptText}
                  placeholder="Describe the image, e.g. a labeled diagram of the water cycle"
                  placeholderTextColor="#64748B"
                  style={styles.imageModalInput}
                  multiline
                  autoFocus
                />

                <View style={styles.imageModalActions}>
                  <Pressable
                    onPress={closeImagePromptModal}
                    style={styles.imageModalCancelBtn}
                  >
                    <Text style={styles.imageModalCancelText}>Cancel</Text>
                  </Pressable>

                  <Pressable
                    onPress={handleSubmitImagePrompt}
                    disabled={!imagePromptText.trim()}
                    style={[
                      styles.imageModalGenerateBtn,
                      !imagePromptText.trim() && styles.imageModalGenerateBtnDisabled,
                    ]}
                  >
                    <Text style={styles.imageModalGenerateText}>Generate</Text>
                  </Pressable>
                </View>
              </Pressable>
            </Pressable>
          </KeyboardAvoidingView>
        </Modal>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const markdownStyles = {
  body: { color: '#E7E9EE', fontSize: 15.5, lineHeight: 23 },
  heading1: { color: '#FFFFFF', fontSize: 20, fontWeight: '700', marginTop: 4, marginBottom: 8 },
  heading2: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', marginTop: 4, marginBottom: 6 },
  heading3: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', marginTop: 4, marginBottom: 6 },
  strong: { color: '#FFFFFF', fontWeight: '700' },
  bullet_list: { marginVertical: 4 },
  ordered_list: { marginVertical: 4 },
  list_item: { marginVertical: 2 },
  code_inline: {
    backgroundColor: '#1B2436',
    color: '#93A5FF',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    fontSize: 14,
  },
  code_block: {
    backgroundColor: '#12182A',
    color: '#D7DCE8',
    padding: 12,
    borderRadius: 10,
    fontSize: 13.5,
    borderWidth: 1,
    borderColor: '#232D45',
  },
  fence: {
    backgroundColor: '#12182A',
    color: '#D7DCE8',
    padding: 12,
    borderRadius: 10,
    fontSize: 13.5,
    borderWidth: 1,
    borderColor: '#232D45',
  },
  link: { color: '#93A5FF' },
  blockquote: {
    backgroundColor: '#12182A',
    borderLeftWidth: 3,
    borderLeftColor: '#4F5CFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginVertical: 6,
  },
};

const styles = StyleSheet.create({
  flex: { flex: 1 },

  container: {
    flex: 1,
    backgroundColor: '#0F172A',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#171E30',
  },

  backButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },

  headerTitleWrap: {
    flex: 1,
    alignItems: 'center',
  },

  headerTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },

  headerSubtitle: {
    color: '#6B7488',
    fontSize: 11.5,
    marginTop: 1,
  },

  headerRightSpacer: {
    width: 34,
  },

  listContent: {
    flexGrow: 1,
    paddingVertical: 20,
    paddingHorizontal: 16,
  },

  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 80,
    paddingHorizontal: 40,
  },

  emptyIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#93A5FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
  },

  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '600',
    marginBottom: 8,
  },

  emptySubtitle: {
    color: '#6B7488',
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
  },

  userRow: {
    width: '100%',
    marginBottom: 22,
    alignItems: 'flex-end',
  },

  userBubbleWrap: {
    maxWidth: '85%',
    alignItems: 'flex-end',
  },

  userBubble: {
    backgroundColor: '#232E4B',
    borderRadius: 20,
    borderBottomRightRadius: 6,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },

  userBubbleText: {
    color: '#F1F3F8',
    fontSize: 15.5,
    lineHeight: 22,
  },

  timestampUser: {
    color: '#4B5468',
    fontSize: 10.5,
    marginTop: 5,
    marginRight: 4,
  },

  assistantRow: {
    width: '100%',
    marginBottom: 26,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },

  assistantColumn: {
    flex: 1,
  },

  avatarAssistant: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: '#93A5FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    marginTop: 2,
  },

  assistantContent: {
    paddingTop: 2,
  },

  assistantContentError: {
    borderWidth: 1,
    borderColor: '#4A2530',
    borderRadius: 12,
    padding: 10,
    backgroundColor: '#1A1116',
  },

  retryHint: {
    color: '#F87171',
    fontSize: 12,
    marginTop: 6,
    fontWeight: '500',
  },

  typingDotsWrap: {
    paddingTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },

  imageGeneratingText: {
    color: '#8B93A7',
    fontSize: 12.5,
    marginLeft: 8,
  },

  generatedImage: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 14,
    marginBottom: 8,
    backgroundColor: '#12182A',
  },

  attachmentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 8,
  },

  attachmentIconWrap: {
    width: 18,
    height: 18,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  attachmentText: {
    color: '#E7E9EE',
    fontSize: 12.5,
    marginLeft: 7,
    maxWidth: 160,
    fontWeight: '500',
  },

  inputWrap: {
    paddingHorizontal: 12,
    paddingBottom: 10,
    paddingTop: 6,
  },

  // Reply quote shown inline inside a bubble
  replyQuote: {
    borderLeftWidth: 2,
    borderLeftColor: '#93A5FF',
    paddingLeft: 8,
    marginBottom: 6,
  },

  replyQuoteText: {
    color: '#8B93A7',
    fontSize: 12.5,
  },

  // Reply bar above the input
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#141B2C',
    marginHorizontal: 12,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },

  replyBarAccent: {
    width: 3,
    height: 28,
    borderRadius: 2,
    backgroundColor: '#93A5FF',
    marginRight: 10,
  },

  replyBarTextWrap: {
    flex: 1,
  },

  replyBarLabel: {
    color: '#93A5FF',
    fontSize: 11,
    fontWeight: '600',
  },

  replyBarText: {
    color: '#B7BECC',
    fontSize: 12.5,
    marginTop: 1,
  },

  replyBarClose: {
    padding: 4,
  },

  // Assistant response toolbar (copy / speak / like / dislike / regenerate)
  actionRow: {
    flexDirection: 'row',
    marginTop: 8,
  },

  actionIcon: {
    marginRight: 16,
  },

  // Long-press action sheet
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },

  sheetCard: {
    backgroundColor: '#141B2C',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingVertical: 8,
    paddingBottom: 24,
  },

  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
  },

  sheetRowText: {
    color: '#E7E9EE',
    fontSize: 15,
    marginLeft: 14,
    fontWeight: '500',
  },

  // Image generation prompt dialog
  // NOTE: justifyContent changed from 'center' to 'flex-start' with a fixed
  // paddingTop, so the card always renders the same distance from the top
  // of the screen — its position no longer depends on how much room the
  // keyboard leaves below it. This is what actually keeps the Generate
  // button on-screen once the keyboard is open.
  imageModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 100,
  },

  imageModalCard: {
    width: '100%',
    backgroundColor: '#141B2C',
    borderRadius: 18,
    padding: 18,
  },

  imageModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },

  imageModalTitle: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '600',
    marginLeft: 8,
  },

  imageModalInput: {
    color: '#E7E9EE',
    fontSize: 14.5,
    backgroundColor: '#0F1524',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#232D45',
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 80,
    textAlignVertical: 'top',
  },

  imageModalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 14,
  },

  imageModalCancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },

  imageModalCancelText: {
    color: '#8B93A7',
    fontSize: 14.5,
    fontWeight: '500',
  },

  imageModalGenerateBtn: {
    backgroundColor: '#4F5CFF',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 18,
    marginLeft: 8,
  },

  imageModalGenerateBtnDisabled: {
    backgroundColor: '#2A3352',
  },

  imageModalGenerateText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '600',
  },
  generatedImageName: {
    color: '#E7E9EE',
    fontSize: 12,
    marginTop: 4,
    marginBottom: 8,
  },
});