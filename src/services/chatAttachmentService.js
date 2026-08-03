import { ID, Query, Permission, Role } from 'appwrite';
import RNFS from 'react-native-fs';

import {
  databases,
  storage,
  DATABASE_ID,
  BUCKET_ID,
  COLLECTIONS,
} from './appwrite';

import {
  uploadFileToStorage,
} from './storageService';

import {
  getCurrentUser,
} from './authService';

import {
  runExtraction,
} from './extractionService';

import {
  extractTextFromImage,
} from './ocrService';

/**
 * Standard per-user document permissions. Without these, if "Document
 * Security" is enabled on chat_attachments, an attachment created via the
 * client SDK has NO read permission for the owning user — listDocuments()
 * would then silently return an empty array on reload, same as the
 * chat_sessions bug fixed earlier.
 */
const ownerPermissions = (userId) => [
  Permission.read(Role.user(userId)),
  Permission.update(Role.user(userId)),
  Permission.delete(Role.user(userId)),
];

/**
 * Upload attachment for AI Chat
 */
export const uploadChatAttachment = async ({
  file,
  chatId = '',
  messageId = '',
}) => {
  try {
    // ----------------------------------
    // Get current user
    // ----------------------------------
    const user = await getCurrentUser();

    if (!user) {
      throw new Error('User not found');
    }

    console.log('==============================');
    console.log('Uploading Chat Attachment');
    console.log('Name:', file.name);
    console.log('Type:', file.type);
    console.log('Size:', file.size);
    console.log('==============================');

    // ----------------------------------
    // Upload file to Appwrite Storage
    // ----------------------------------
    const uploadedFile =
      await uploadFileToStorage(file);

    console.log(
      'Storage Upload Success:',
      uploadedFile.$id,
    );

    const fileType = file.type || '';

    const isImage =
      fileType.startsWith('image/');

    let extractedText = '';
    let processingStatus = 'pending';

    // ----------------------------------
    // Local OCR for Images
    // ----------------------------------
    if (isImage) {
      try {
        console.log(
          'Running local OCR...',
        );

        extractedText =
          await extractTextFromImage(
            file.uri,
          );

        extractedText =
          extractedText || '';

        processingStatus =
          extractedText.trim().length > 0
            ? 'processed'
            : 'pending_ocr';

        console.log(
          'OCR Completed'
        );

        console.log(
          'Characters Extracted:',
          extractedText.length,
        );
      } catch (ocrError) {
        console.log(
          'OCR Error:',
          ocrError,
        );

        extractedText = '';

        processingStatus =
          'pending_ocr';
      }
    }

    // ----------------------------------
    // Save metadata in database
    // ----------------------------------
    const document =
      await databases.createDocument(
        DATABASE_ID,
        COLLECTIONS.CHAT_ATTACHMENTS,
        ID.unique(),
        {
          userId: user.$id,

          chatId,
          messageId,

          fileId: uploadedFile.$id,

          fileName: file.name,
          fileType: fileType,
          fileSize: file.size || 0,

          extractedText,

          processingStatus,
        },
        ownerPermissions(user.$id),
      );

    console.log(
      'Chat Attachment Saved:',
      document.$id,
    );

    // ----------------------------------
    // Backend Extraction
    // Only for text-based files
    // ----------------------------------
    const requiresExtraction = [
      'application/pdf',

      'text/plain',

      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];

    if (
      requiresExtraction.includes(
        fileType,
      )
    ) {
      console.log(
        'Triggering Extraction Function...',
      );

      await runExtraction(
        document.$id,
        COLLECTIONS.CHAT_ATTACHMENTS,
      );

      console.log(
        'Extraction Triggered:',
        document.$id,
      );
    }

    console.log(
      'Upload Complete'
    );

    return document;
  } catch (error) {
    console.log(
      'Upload Chat Attachment Error:',
      error,
    );

    throw error;
  }

};

/**
 * Persists an AI-generated image (raw base64, not a picked file) as a real
 * chat_attachments row + Storage file, so it reloads from history exactly
 * like a user-uploaded attachment does via getAttachmentsForMessages.
 *
 * Generated images only exist as base64 in memory — uploadFileToStorage's
 * FormData part needs a real uri (file://, content://, http(s)://; RN's
 * networking layer cannot read a data: uri directly) — so this writes the
 * base64 to a temp file in the cache dir first, uploads that, then cleans
 * the temp file up in `finally` regardless of success/failure.
 *
 * messageId should be the REAL assistant chat_messages document id (i.e.
 * the id returned by saveAssistantMessage), not a locally-generated one —
 * that's what lets getAttachmentsForMessages find it again on reload.
 */
export const uploadGeneratedImageAttachment = async ({
  base64,
  mimeType = 'image/png',
  chatId = '',
  messageId = '',
}) => {
  const user = await getCurrentUser();

  if (!user) {
    throw new Error('User not found');
  }

  const extension = mimeType.split('/')[1] || 'png';
  const fileName = `generated-image-${Date.now()}.${extension}`;
  const tempPath = `${RNFS.CachesDirectoryPath}/${fileName}`;

  try {
    console.log('Writing generated image to temp file:', tempPath);

    await RNFS.writeFile(tempPath, base64, 'base64');

    const stat = await RNFS.stat(tempPath);

    const uploadedFile = await uploadFileToStorage({
      uri: `file://${tempPath}`,
      name: fileName,
      type: mimeType,
    });

    console.log('Generated Image Storage Upload Success:', uploadedFile.$id);

    const document = await databases.createDocument(
      DATABASE_ID,
      COLLECTIONS.CHAT_ATTACHMENTS,
      ID.unique(),
      {
        userId: user.$id,
        chatId,
        messageId,
        fileId: uploadedFile.$id,
        fileName,
        fileType: mimeType,
        fileSize: Number(stat.size) || 0,
        extractedText: '',
        processingStatus: 'processed',
      },
      ownerPermissions(user.$id),
    );

    console.log('Generated Image Attachment Saved:', document.$id);

    return {
      documentId: document.$id,
      fileId: uploadedFile.$id,
      name: fileName,
      type: mimeType,
      size: Number(stat.size) || 0,
      extractedText: '',
      processingStatus: 'processed',
      previewUrl: `https://cloud.appwrite.io/v1/storage/buckets/${BUCKET_ID}/files/${uploadedFile.$id}/view?project=6a2b9f30003ab34a5eec`,
    };
  } catch (error) {
    console.log('Upload Generated Image Attachment Error:', error);
    throw error;
  } finally {
    RNFS.unlink(tempPath).catch(() => {
      // Best-effort cleanup — a leftover temp file in the cache dir isn't
      // worth failing the whole upload over.
    });
  }
};

export const deleteChatAttachment = async (
  attachment,
) => {
  try {
    console.log(
      'Deleting storage file:',
      attachment.fileId,
    );

    await storage.deleteFile(
      BUCKET_ID,
      attachment.fileId,
    );

    console.log(
      'Deleting database document:',
      attachment.documentId,
    );

    await databases.deleteDocument(
      DATABASE_ID,
      COLLECTIONS.CHAT_ATTACHMENTS,
      attachment.documentId,
    );

    console.log(
      'Attachment deleted successfully'
    );

    return true;

  } catch (error) {
    console.log(
      'Delete attachment error:',
      error,
    );

    return false;
  }
};

/**
 * Fetches every chat_attachments document whose messageId is in the given
 * list, in a single query (Appwrite's Query.equal accepts an array for an
 * OR/IN-style match) — used when reopening a past chat, so previously
 * uploaded files render again exactly like they did live, instead of
 * being silently dropped.
 *
 * Returns a map: { [messageId]: attachment[] }, where each attachment is
 * already shaped to match what the live chat UI expects (same shape
 * ChatScreen/AIUserChatScreen build right after a fresh upload), so it can
 * be dropped straight into a message's `attachments` array.
 *
 * messageId is used (not chatId) because chatId can be an empty string —
 * ChatScreen's handleChatUpload uploads attachments before a session
 * exists for a brand-new chat, so chatId isn't reliably set on early
 * attachments. messageId, on the other hand, is always the real id the
 * message row will be saved under.
 */
export const getAttachmentsForMessages = async (messageIds) => {
  const validIds = (messageIds || []).filter(Boolean);

  if (!validIds.length) {
    return {};
  }

  try {
    const result = await databases.listDocuments(
      DATABASE_ID,
      COLLECTIONS.CHAT_ATTACHMENTS,
      [
        Query.equal('messageId', validIds),
        Query.limit(200), // generous cap — attachments per session are typically few
      ],
    );

    const byMessageId = {};

    for (const doc of result.documents) {
      const shaped = {
        documentId: doc.$id,
        fileId: doc.fileId,
        name: doc.fileName,
        type: doc.fileType,
        size: doc.fileSize,
        extractedText: doc.extractedText || '',
        processingStatus: doc.processingStatus,
        // No local `uri` — the file only lives in Storage once reloaded
        // from history, so previews rely on previewUrl instead.
        previewUrl: `https://cloud.appwrite.io/v1/storage/buckets/${BUCKET_ID}/files/${doc.fileId}/view?project=6a2b9f30003ab34a5eec`,
      };

      if (!byMessageId[doc.messageId]) {
        byMessageId[doc.messageId] = [];
      }
      byMessageId[doc.messageId].push(shaped);
    }

    return byMessageId;
  } catch (error) {
    console.log('Get Attachments For Messages Error:', error);
    return {};
  }
};