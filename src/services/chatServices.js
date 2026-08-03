// services/chatService.js

import { ID, Query, Permission, Role } from 'appwrite';
import {
  databases,
  storage,
  DATABASE_ID,
  BUCKET_ID,
  COLLECTIONS,
} from './appwrite';
import { getCurrentUser } from './authService';

// ----------------------------------
// FastAPI Backend URL
// ----------------------------------
// NOTE: pull this from env config instead of hardcoding a LAN IP so it
// doesn't break on other networks / production builds. Falls back to the
// Add this import instead, alongside your other imports at the top:
import { AI_BACKEND_URL } from './config';

// Appwrite's list queries are capped per request, so any collection that
// could grow past that cap needs to be paged through rather than assumed
// to fit in one call.
const LIST_PAGE_LIMIT = 100;

/**
 * Standard per-user document permissions. Without these, if "Document
 * Security" is enabled on a collection, a document created via the client
 * SDK has NO read permission for the owning user — listDocuments() will
 * then silently return an empty array for them (not an error). This is
 * what causes "I have chats but the drawer/history shows nothing."
 */
const ownerPermissions = (userId) => [
  Permission.read(Role.user(userId)),
  Permission.update(Role.user(userId)),
  Permission.delete(Role.user(userId)),
];

/**
 * Fetches every document matching `queries` from `collectionId`, paging
 * through with a cursor so callers never silently miss rows beyond a
 * single page's limit.
 */
const listAllDocuments = async (collectionId, queries) => {
  const documents = [];
  let cursor = null;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const pageQueries = [...queries, Query.limit(LIST_PAGE_LIMIT)];
    if (cursor) {
      pageQueries.push(Query.cursorAfter(cursor));
    }

    const result = await databases.listDocuments(
      DATABASE_ID,
      collectionId,
      pageQueries,
    );

    documents.push(...result.documents);

    if (result.documents.length < LIST_PAGE_LIMIT) {
      break;
    }

    cursor = result.documents[result.documents.length - 1].$id;
  }

  return documents;
};

/**
 * Parses a fetch Response as JSON, but never throws a confusing "Unexpected
 * token <" style error when the server returns a non-JSON body (HTML error
 * page, empty body, plaintext, etc). Falls back to the raw text so callers
 * still get something useful to surface/log.
 */
const parseJsonResponse = async (response) => {
  const raw = await response.text();

  try {
    return raw ? JSON.parse(raw) : {};
  } catch (parseError) {
    return { detail: raw || `Request failed with status ${response.status}` };
  }
};

//
// ---------------- CHAT SESSIONS ----------------
//

/**
 * Creates a new chat_sessions row.
 * mode: 'chat' | 'study'
 *
 * lastActivityAt is stamped at creation too, so a brand-new empty chat
 * still sorts by "when it actually happened" rather than falling back to
 * $createdAt inconsistently with sessions that already have messages.
 */
export const createChatSession = async (title, mode = 'chat') => {
  try {
    const user = await getCurrentUser();

    if (!user) {
      throw new Error('User not found');
    }

    const session = await databases.createDocument(
      DATABASE_ID,
      COLLECTIONS.CHAT_SESSIONS,
      ID.unique(),
      {
        userId: user.$id,
        title: title?.trim() || 'New chat',
        mode,
        lastActivityAt: new Date().toISOString(),
      },
      ownerPermissions(user.$id),
    );

    console.log('Chat Session Created:', session.$id);

    return session;
  } catch (error) {
    console.log('Create Chat Session Error:', error);
    throw error;
  }
};

/**
 * Returns the current user's chat sessions, ordered by REAL recency
 * (lastActivityAt — only touched when a message is actually sent), NOT
 * Appwrite's system $updatedAt (which bumps on ANY field edit, including
 * pin/unpin and rename — that mismatch was causing unpinned chats to jump
 * to the top of Recents instead of returning to their real position).
 *
 * Pass mode ('chat' | 'study') to filter for the dashboard tabs.
 */
export const getUserChatSessions = async (mode = null) => {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return [];
    }

    const queries = [
      Query.equal('userId', user.$id),
      Query.orderDesc('lastActivityAt'),
      Query.orderDesc('$createdAt'), // tiebreaker if lastActivityAt ever matches/is equal
      Query.limit(50),
    ];

    if (mode) {
      queries.push(Query.equal('mode', mode));
    }

    // Sort pinned chats to the top IF the collection has a 'pinned'
    // attribute. Some environments don't have it yet (Appwrite will throw
    // "Attribute not found in schema: pinned" and, before this fix, that
    // 400 wiped out the ENTIRE history list, not just the pin-sorting).
    // Try with it first, and silently fall back without it so history
    // still renders even on a collection that's missing this field.
    try {
      const result = await databases.listDocuments(
        DATABASE_ID,
        COLLECTIONS.CHAT_SESSIONS,
        [Query.orderDesc('pinned'), ...queries],
      );
      return result.documents;
    } catch (pinnedError) {
      if (pinnedError?.type !== 'general_query_invalid') {
        throw pinnedError;
      }
      console.log('"pinned" attribute missing — add it in Appwrite for pin-sorting; falling back for now.');

      try {
        const result = await databases.listDocuments(
          DATABASE_ID,
          COLLECTIONS.CHAT_SESSIONS,
          queries,
        );
        return result.documents;
      } catch (activityError) {
        // lastActivityAt attribute not added yet either — fall all the way
        // back to $updatedAt so history still renders (just with the old
        // pin/rename-disturbs-order bug) until both attributes exist.
        if (activityError?.type !== 'general_query_invalid') {
          throw activityError;
        }
        console.log('"lastActivityAt" attribute missing — add it in Appwrite; falling back to $updatedAt for now.');

        const fallbackQueries = [
          Query.equal('userId', user.$id),
          Query.orderDesc('$updatedAt'),
          Query.orderDesc('$createdAt'),
          Query.limit(50),
        ];
        if (mode) fallbackQueries.push(Query.equal('mode', mode));

        const result = await databases.listDocuments(
          DATABASE_ID,
          COLLECTIONS.CHAT_SESSIONS,
          fallbackQueries,
        );
        return result.documents;
      }
    }
  } catch (error) {
    console.log('Get User Chat Sessions Error:', error);
    return [];
  }
};

export const getChatSession = async (sessionId) => {
  try {
    return await databases.getDocument(
      DATABASE_ID,
      COLLECTIONS.CHAT_SESSIONS,
      sessionId,
    );
  } catch (error) {
    console.log('Get Chat Session Error:', error);
    throw error;
  }
};


//
// ---------------- MESSAGES ----------------
//

/**
 * Returns all messages for a session, oldest first.
 */
export const getSessionMessages = async (sessionId) => {
  try {
    const result = await databases.listDocuments(
      DATABASE_ID,
      COLLECTIONS.CHAT_MESSAGES,
      [
        Query.equal('sessionId', sessionId),
        Query.orderAsc('$createdAt'),
        Query.limit(500),
      ],
    );

    return result.documents;
  } catch (error) {
    console.log('Get Session Messages Error:', error);
    return [];
  }
};

/**
 * Saves the user's turn using a PRE-GENERATED messageId (passed in from the
 * screen) so that any chat_attachments uploaded before send already carry
 * the correct messageId and link up to this row once it exists.
 *
 * type: 'text' | 'attachment' | 'voice'
 */
export const saveUserMessage = async ({
  messageId,
  sessionId,
  content,
  type = 'text',
  replyToId = null,
  replyToText = null,
}) => {
  try {
    const user = await getCurrentUser();

    if (!user) {
      throw new Error('User not found');
    }

    const doc = await databases.createDocument(
      DATABASE_ID,
      COLLECTIONS.CHAT_MESSAGES,
      messageId,
      {
        userId: user.$id,
        sessionId,
        role: 'user',
        content,
        type,
        replyToId,
        replyToText,
      },
      ownerPermissions(user.$id),
    );

    console.log('User Message Saved:', doc.$id);

    // Update dashboard preview fields on the parent session.
    // `content` isn't guaranteed to be a string for attachment/voice
    // messages, so coerce it before slicing.
    const previewText = String(content ?? '').slice(0, 150);

    // lastActivityAt is stamped HERE — this is real conversation activity,
    // unlike pin/rename which must never touch this field.
    await databases.updateDocument(
      DATABASE_ID,
      COLLECTIONS.CHAT_SESSIONS,
      sessionId,
      {
        lastMessage: previewText,
        lastMessageRole: 'user',
        lastActivityAt: new Date().toISOString(),
      },
    );

    return doc;
  } catch (error) {
    console.log('Save User Message Error:', error);
    throw error;
  }
};

/**
 * Saves the assistant's reply as a chat_messages row.
 * The FastAPI backend is stateless (it only returns a reply string), so
 * persisting the assistant's turn is the frontend's responsibility.
 */
// AFTER
export const saveAssistantMessage = async ({
  sessionId,
  content,
  type = 'text',
  replyToId = null,
  replyToText = null,
}) => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      throw new Error('User not found');
    }

    const doc = await databases.createDocument(
      DATABASE_ID,
      COLLECTIONS.CHAT_MESSAGES,
      ID.unique(),
        {
          userId: user.$id,
          sessionId,
          role: 'assistant',
          content,
          type,
          replyToId,
          replyToText,
        },
      ownerPermissions(user.$id),
    );

    console.log('Assistant Message Saved:', doc.$id);

    const previewText = String(content ?? '').slice(0, 150);

    // lastActivityAt is stamped HERE too — the assistant's reply is also
    // real conversation activity.
    await databases.updateDocument(
      DATABASE_ID,
      COLLECTIONS.CHAT_SESSIONS,
      sessionId,
      {
        lastMessage: previewText,
        lastMessageRole: 'assistant',
        lastActivityAt: new Date().toISOString(),
      },
    );

    return doc;
  } catch (error) {
    console.log('Save Assistant Message Error:', error);
    throw error;
  }
};

//
// ---------------- AI CALL ----------------
//

/**
 * Calls the FastAPI backend directly with the full conversation history.
 * Matches the backend's ChatRequest model: { messages: [{ role, content }] }
 *
 * messages: [{ role: 'user' | 'assistant', content: string }, ...]
 * Returns: { success: true, reply: string }
 */
export const requestAIReply = async (messages, messageId = null) => {
  try {
    const payload = {
      messages,
      message_id: messageId,
    };

    const response = await fetch(`${AI_BACKEND_URL}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await parseJsonResponse(response);

    if (!response.ok) {
      throw new Error(
        data.detail ||
          data.message ||
          `AI backend error (status ${response.status})`,
      );
    }

    return data;
  } catch (error) {
    console.log('Request AI Reply Error:', error);
    throw error;
  }
};

/**
 * Asks the backend to generate a short, ChatGPT/Claude-style title
 * from the user's first message in a session.
 */

export const requestChatTitle = async (message) => {
  try {
    const response = await fetch(`${AI_BACKEND_URL}/generate-title`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });

    const data = await parseJsonResponse(response);

    if (!response.ok) {
      throw new Error(data.detail || `Title generation failed (status ${response.status})`);
    }

    return data.title;
  } catch (error) {
    console.log('Request Chat Title Error:', error);
    return null; // fail quietly — keep the fallback title rather than break the chat
  }
};

/**
 * Renames a session. Only touches `title` — must NEVER touch
 * lastActivityAt, or renaming would incorrectly bump a chat's recency.
 */
export const renameChatSession = async (sessionId, title) => {
  try {
    const session = await databases.updateDocument(
      DATABASE_ID,
      COLLECTIONS.CHAT_SESSIONS,
      sessionId,
      {
        title: title?.trim() || 'New Chat',
      },
    );

    console.log('Chat Renamed:', session.$id);

    return session;
  } catch (error) {
    console.log('Rename Chat Session Error:', error);
    throw error;
  }
};

/**
 * Pins/unpins a session. Only touches `pinned` — must NEVER touch
 * lastActivityAt, or unpinning would incorrectly bump a chat back to the
 * top of Recents instead of returning it to its real chronological spot.
 */
export const pinChatSession = async (sessionId, pinned) => {
  try {
    const session = await databases.updateDocument(
      DATABASE_ID,
      COLLECTIONS.CHAT_SESSIONS,
      sessionId,
      {
        pinned,
      },
    );

    console.log(pinned ? 'Chat Pinned' : 'Chat Unpinned', session.$id);

    return session;
  } catch (error) {
    console.log('Pin Chat Session Error:', error);
    throw error;
  }
};

/**
 * ONE-TIME MIGRATION — run this once (e.g. a temporary button, or call it
 * manually from a debug screen / console) to backfill lastActivityAt on
 * every existing chat_sessions row that predates the field. Without this,
 * old sessions have lastActivityAt = null, and sorting by a field that's
 * null on some rows produces unpredictable order — NOT real recency —
 * which is why old chats can look "frozen" or "random" until each one
 * gets a fresh message and finally earns a real lastActivityAt.
 *
 * Seeds lastActivityAt from each session's existing $updatedAt, which is
 * the best available proxy for "when it was last active" pre-migration.
 * Safe to run multiple times — skips rows that already have the field set.
 */
export const backfillLastActivityAt = async () => {
  const user = await getCurrentUser();
  if (!user) return { updated: 0, skipped: 0 };

  const sessions = await listAllDocuments(COLLECTIONS.CHAT_SESSIONS, [
    Query.equal('userId', user.$id),
  ]);

  let updated = 0;
  let skipped = 0;

  for (const session of sessions) {
    if (session.lastActivityAt) {
      skipped += 1;
      continue;
    }

    await databases.updateDocument(
      DATABASE_ID,
      COLLECTIONS.CHAT_SESSIONS,
      session.$id,
      { lastActivityAt: session.$updatedAt },
    );
    updated += 1;
  }

  console.log(`Backfill done — updated: ${updated}, already set: ${skipped}`);
  return { updated, skipped };
};

export const deleteChatSession = async (sessionId) => {
  try {
    //----------------------------------
    // Get Attachments (paginated — a session can have more than one page)
    //----------------------------------

    const attachments = await listAllDocuments(COLLECTIONS.CHAT_ATTACHMENTS, [
      Query.equal('chatId', sessionId),
    ]);

    //----------------------------------
    // Delete Storage + Attachment Docs
    //----------------------------------

    for (const attachment of attachments) {
      try {
        if (attachment.fileId) {
          await storage.deleteFile(BUCKET_ID, attachment.fileId);
        }
      } catch (storageError) {
        console.log('Storage delete skipped:', storageError);
      }

      await databases.deleteDocument(
        DATABASE_ID,
        COLLECTIONS.CHAT_ATTACHMENTS,
        attachment.$id,
      );
    }

    //----------------------------------
    // Get Messages (paginated — a session can have more than one page)
    //----------------------------------

    const messages = await listAllDocuments(COLLECTIONS.CHAT_MESSAGES, [
      Query.equal('sessionId', sessionId),
    ]);

    //----------------------------------
    // Delete Messages
    //----------------------------------

    await Promise.all(
      messages.map((message) =>
        databases.deleteDocument(DATABASE_ID, COLLECTIONS.CHAT_MESSAGES, message.$id),
      ),
    );

    //----------------------------------
    // Delete Chat Session
    //----------------------------------

    await databases.deleteDocument(DATABASE_ID, COLLECTIONS.CHAT_SESSIONS, sessionId);

    console.log('Chat Session Deleted:', sessionId);

    return true;
  } catch (error) {
    console.log('Delete Chat Session Error:', error);
    throw error;
  }
};
export const deleteChatMessage = async (messageId) => {
  try {
    const attachments = await listAllDocuments(
      COLLECTIONS.CHAT_ATTACHMENTS,
      [
        Query.equal('messageId', messageId),
      ],
    );

    for (const attachment of attachments) {
      try {
        if (attachment.fileId) {
          await storage.deleteFile(
            BUCKET_ID,
            attachment.fileId,
          );
        }
      } catch (e) {}

      await databases.deleteDocument(
        DATABASE_ID,
        COLLECTIONS.CHAT_ATTACHMENTS,
        attachment.$id,
      );
    }

    await databases.deleteDocument(
      DATABASE_ID,
      COLLECTIONS.CHAT_MESSAGES,
      messageId,
    );
  } catch (error) {
    console.log('Delete Chat Message Error:', error);
    throw error;
  }
};