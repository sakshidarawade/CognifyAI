import {
  databases,
  DATABASE_ID,
  COLLECTIONS,
} from './appwrite';

import {
  ID,
  Query,
} from 'appwrite';

let activeSession = null;

export const SessionService = {
  // Tracks which mode ('chat' | 'study') the record modal was opened in,
  // so handleRecord() can later branch on session?.mode once recording
  // finishes.
  //
  // IMPORTANT: this used to call databases.createDocument() against
  // COLLECTIONS.CHAT_SESSIONS on every single call — i.e. every time the
  // record modal was opened, even if the user cancelled without ever
  // sending a message. That collection is the SAME one chatServices.js
  // uses for real chat threads (createChatSession/getUserChatSessions/
  // renameChatSession/etc), so every mic tap was silently creating a
  // throwaway "Chat Session" / "Study Session" row that then showed up
  // in the Drawer's Recents list and in chat search, mixed in with real
  // conversations and with no lastActivityAt set (so it sorted oddly).
  //
  // Nothing downstream ever actually needs this to be persisted — the
  // only thing read back from it is `.mode` via getActive(), which is
  // fine to keep purely in memory. So this no longer touches the
  // database at all.
  createSession(mode = 'chat') {
    activeSession = {
      mode,
      startedAt: Date.now(),
    };

    console.log('Session (local) started, mode:', mode);

    return activeSession;
  },

  getActive() {
    return activeSession;
  },

  setActive(session) {
    activeSession = session;
  },

  clear() {
    activeSession = null;
  },

  // NOTE: these still query the real chat_sessions collection by userId.
  // Kept as-is since nothing in the reviewed code calls them, but flagging
  // in case they were meant to read back the (now-removed) local-only
  // recording sessions above rather than actual chat threads — if you did
  // rely on these for something, let me know and we can revisit.
  async getLastSession(userId) {
    try {
      const result =
        await databases.listDocuments(
          DATABASE_ID,
          COLLECTIONS.CHAT_SESSIONS,
          [
            Query.equal(
              'userId',
              userId,
            ),
            Query.orderDesc('$createdAt'),
            Query.limit(1),
          ],
        );

      if (
        result.documents.length > 0
      ) {
        return result.documents[0];
      }

      return null;
    } catch (error) {
      console.log(
        'getLastSession error:',
        error,
      );
      return null;
    }
  },

  async getAllSessions(userId) {
    try {
      const result =
        await databases.listDocuments(
          DATABASE_ID,
          COLLECTIONS.CHAT_SESSIONS,
          [
            Query.equal(
              'userId',
              userId,
            ),
            Query.orderDesc('$createdAt'),
          ],
        );

      return result.documents;
    } catch (error) {
      console.log(
        'getAllSessions error:',
        error,
      );
      return [];
    }
  },
};