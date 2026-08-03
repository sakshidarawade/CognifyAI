import { databases, DATABASE_ID, COLLECTIONS } from './appwrite';
import { ID, Query } from 'appwrite';
import { SessionService } from './sessionService';

/**
 * Add a new message to a session
 */
export const addMessage = async ({
  sessionId,
  userId,
  role = 'user',
  type = 'text',
  content,
}) => {
  try {
    if (!sessionId) {
      console.log('No sessionId provided');
      return null;
    }

    const message = await databases.createDocument(
      DATABASE_ID,
      COLLECTIONS.CHAT_MESSAGES,
      ID.unique(),
      {
        sessionId,
        userId,
        role, // 'user' | 'assistant'
        type, // 'text' | 'audio' | 'file'
        content,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    );

    return message;
  } catch (error) {
    console.log(' addMessage error:', error);
    return null;
  }
};

/**
 * Get messages for a session
 */
export const getMessages = async (sessionId) => {
  try {
    if (!sessionId) return [];

    const res = await databases.listDocuments(
      DATABASE_ID,
      COLLECTIONS.CHAT_MESSAGES,
      [
        Query.equal('sessionId', sessionId),
        Query.orderAsc('createdAt'),
      ]
    );

    return res.documents;
  } catch (error) {
    console.log(' getMessages error:', error);
    return [];
  }
};

/**
 * Send user message using active session
 */
export const sendUserMessage = async (content, type = 'text') => {
  try {
    const session = SessionService.getActive();

    if (!session) {
      console.log('No active session');
      return null;
    }

    return await addMessage({
      sessionId: session.$id,
      userId: session.userId,
      role: 'user',
      type,
      content,
    });
  } catch (error) {
    console.log('sendUserMessage error:', error);
    return null;
  }
};

/**
 * Send assistant (AI) message
 */
export const sendAssistantMessage = async (content, type = 'text') => {
  try {
    const session = SessionService.getActive();

    if (!session) {
      console.log(' No active session');
      return null;
    }

    return await addMessage({
      sessionId: session.$id,
      userId: session.userId,
      role: 'assistant',
      type,
      content,
    });
  } catch (error) {
    console.log('sendAssistantMessage error:', error);
    return null;
  }
};