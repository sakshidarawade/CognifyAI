import { ID, Query } from 'appwrite';

import {
  account,
  databases,
  DATABASE_ID,
  COLLECTIONS,
} from './appwrite';

/**
 * Save a generated study tool result
 */
export const saveStudyHistory = async ({
  toolType,
  title,
  sourceType,
  sourceInput,
  response,
  tags = [], // ← new param, defaults to empty array
}) => {
  try {
    const user = await account.get();

    const document = await databases.createDocument(
      DATABASE_ID,
      COLLECTIONS.STUDY_HISTORY,
      ID.unique(),
      {
        userId: user.$id,
        toolType,
        title,
        sourceType,
        sourceInput,
        response,
        tags: Array.isArray(tags) ? tags.join(',') : tags, // ← join before saving
      }
    );

    return document;
  } catch (error) {
    console.log('SAVE STUDY HISTORY ERROR');
    console.log(error);
    throw error;
  }
};

/**
 * Fetch all study history
 */
export const getStudyHistory = async () => {
  try {
    const user = await account.get();

    const result = await databases.listDocuments(
      DATABASE_ID,
      COLLECTIONS.STUDY_HISTORY,
      [
        Query.equal('userId', user.$id),
        Query.orderDesc('$createdAt'),
      ]
    );

    return result.documents;
  } catch (error) {
    console.log('GET STUDY HISTORY ERROR');
    console.log(error);
    throw error;
  }
};

/**
 * Fetch history by tool
 */
export const getStudyHistoryByTool = async (toolType) => {
  try {
    const user = await account.get();

    const result = await databases.listDocuments(
      DATABASE_ID,
      COLLECTIONS.STUDY_HISTORY,
      [
        Query.equal('userId', user.$id),
        Query.equal('toolType', toolType),
        Query.orderDesc('$createdAt'),
      ]
    );

    return result.documents;
  } catch (error) {
    console.log('GET TOOL HISTORY ERROR');
    console.log(error);
    throw error;
  }
};

/**
 * Fetch counts per tool type — used by HistoryScreen so it can show
 * numbers on each category card without downloading every document.
 * Appwrite's listDocuments response includes `total` regardless of
 * `limit`, so Query.limit(1) keeps each request cheap.
 */
export const getHistoryCounts = async () => {
  try {
    const user = await account.get();

    const toolTypes = [
      'summary',
      'notes',
      'flashcards',
      'quiz',
      'fill_blanks',
      'web_sources',
    ];

    const counts = await Promise.all(
      toolTypes.map(async (toolType) => {
        const result = await databases.listDocuments(
          DATABASE_ID,
          COLLECTIONS.STUDY_HISTORY,
          [
            Query.equal('userId', user.$id),
            Query.equal('toolType', toolType),
            Query.limit(1),
          ]
        );
        return [toolType, result.total];
      })
    );

    return Object.fromEntries(counts);
  } catch (error) {
    console.log('GET HISTORY COUNTS ERROR');
    console.log(error);
    throw error;
  }
};

/**
 * Fetch one history item
 */
export const getStudyHistoryItem = async (documentId) => {
  try {
    return await databases.getDocument(
      DATABASE_ID,
      COLLECTIONS.STUDY_HISTORY,
      documentId
    );
  } catch (error) {
    console.log('GET HISTORY ITEM ERROR');
    console.log(error);
    throw error;
  }
};

/**
 * Delete one history item
 */
export const deleteStudyHistory = async (documentId) => {
  try {
    await databases.deleteDocument(
      DATABASE_ID,
      COLLECTIONS.STUDY_HISTORY,
      documentId
    );

    return true;
  } catch (error) {
    console.log('DELETE HISTORY ERROR');
    console.log(error);
    throw error;
  }
};

/**
 * Delete all study history
 */
export const clearStudyHistory = async () => {
  try {
    const history = await getStudyHistory();

    await Promise.all(
      history.map((item) =>
        databases.deleteDocument(
          DATABASE_ID,
          COLLECTIONS.STUDY_HISTORY,
          item.$id
        )
      )
    );

    return true;
  } catch (error) {
    console.log('CLEAR HISTORY ERROR');
    console.log(error);
    throw error;
  }
};