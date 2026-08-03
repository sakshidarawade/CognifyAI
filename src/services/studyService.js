// services/studyService.js

import { AI_BACKEND_URL } from './config';

import RNBlobUtil from 'react-native-blob-util';
import RNFS from 'react-native-fs';
import { saveStudyHistory } from './studyHistoryService';

/**
 * Parses a fetch Response as JSON, but never throws a confusing "Unexpected
 * token <" style error when the server returns a non-JSON body (HTML error
 * page, empty body, plaintext, etc). Falls back to the raw text so callers
 * still get something useful to surface/log.
 *
 * Same helper as chatService.js — duplicated locally since it isn't
 * exported from there. If you'd rather share one copy, pull this into a
 * small `httpUtils.js` and import it in both places.
 */
const parseJsonResponse = async (response) => {
  const raw = await response.text();

  try {
    return raw ? JSON.parse(raw) : {};
  } catch (parseError) {
    return { detail: raw || `Request failed with status ${response.status}` };
  }
};

/**
 * Shared POST helper for every /generate-* study endpoint. Each endpoint
 * takes the same shape of request ({ source_text }) and is expected to
 * fail loudly (via HTTPException on the backend) rather than return
 * partial/malformed data, so this just surfaces whatever `detail` the
 * backend sent back.
 */
const postStudyRequest = async (path, sourceText) => {
  const response = await fetch(`${AI_BACKEND_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ source_text: sourceText }),
  });

  const data = await parseJsonResponse(response);

  if (!response.ok) {
    throw new Error(
      data.detail ||
        data.message ||
        `Request to ${path} failed (status ${response.status})`,
    );
  }

  return data;
};

const getSourceType = (text) => {
  if (!text) return 'text';

  if (
    text.includes('youtube.com') ||
    text.includes('youtu.be')
  ) {
    return 'youtube';
  }

  if (
    text.startsWith('http://') ||
    text.startsWith('https://')
  ) {
    return 'website';
  }

  return 'text';
};

const saveHistory = async ({
  toolType,
  title,
  sourceText,
  response,
}) => {
  try {
    await saveStudyHistory({
      toolType,
      title,
      sourceType: getSourceType(sourceText),
      sourceInput: sourceText,
      response: JSON.stringify(response),
    });
  } catch (error) {
    console.log('Failed to save study history:', error);
  }
};


/**
 * Every generate* function below takes the RESOLVED source text (already
 * extracted from an upload, pasted, or transcribed from a recording — see
 * ChatScreen's learningSource handling) — not a documentId or materialId.
 * The backend has no Appwrite access of its own for study mode, so the
 * text must already be resolved client-side before calling these.
 */

export const generateSummary = async (sourceText) => {
  try {
    if (!sourceText || !sourceText.trim()) {
      throw new Error('No source content to summarize.');
    }

    const data = await postStudyRequest('/generate-summary', sourceText);

    // Generate a smart title
    const title = await generateTitle(sourceText);

    await saveHistory({
      toolType: 'summary',
      title,
      sourceText,
      response: data.summary,
    });

    return data.summary;

  } catch (error) {
    console.log('Generate Summary Error:', error);
    throw error;
  }
};

export const generateNotes = async (sourceText) => {
  try {
    if (!sourceText || !sourceText.trim()) {
      throw new Error('No source content to generate notes from.');
    }

    const data = await postStudyRequest('/generate-notes', sourceText);

    const title = await generateTitle(sourceText);

    await saveHistory({
      toolType: 'notes',
      title,
      sourceText,
      response: data.notes,
    });

    return data.notes;

  } catch (error) {
    console.log('Generate Notes Error:', error);
    throw error;
  }
};

export const generateFlashcards = async (sourceText) => {
  try {
    if (!sourceText || !sourceText.trim()) {
      throw new Error('No source content to generate flashcards from.');
    }

    const data = await postStudyRequest('/generate-flashcards', sourceText);

    const title = await generateTitle(sourceText);

    await saveHistory({
      toolType: 'flashcards',
      title,
      sourceText,
      response: data.flashcards,
    });

    return data.flashcards;

  } catch (error) {
    console.log('Generate Flashcards Error:', error);
    throw error;
  }
};

export const generateQuiz = async (sourceText) => {
  try {
    if (!sourceText || !sourceText.trim()) {
      throw new Error('No source content to generate a quiz from.');
    }

    const data = await postStudyRequest('/generate-quiz', sourceText);

    const title = await generateTitle(sourceText);

    await saveHistory({
      toolType: 'quiz',
      title,
      sourceText,
      response: data.quiz,
    });

    return data.quiz;

  } catch (error) {
    console.log('Generate Quiz Error:', error);
    throw error;
  }
};

export const generateFillBlanks = async (sourceText) => {
  try {
    if (!sourceText || !sourceText.trim()) {
      throw new Error('No source content to generate fill-blanks from.');
    }

    const data = await postStudyRequest('/generate-fill-blanks', sourceText);

    const title = await generateTitle(sourceText);

    await saveHistory({
      toolType: 'fill_blanks',
      title,
      sourceText,
      response: data.blanks,
    });

    return data.blanks;

  } catch (error) {
    console.log('Generate Fill Blanks Error:', error);
    throw error;
  }
};

// ============================================================
// Add to services/studyService.js
// ============================================================
//
// I don't have the actual contents of studyService.js, so this is
// written to match the inferred pattern of your other generate*
// functions (POST to AI_BACKEND_URL, JSON body of { source_text }).
// Adjust the fetch/error-handling to match whatever generateSummary
// etc. actually do in your file — this should mirror them exactly.

export const generateWebSources = async (sourceText) => {
  try {
    if (!sourceText || !sourceText.trim()) {
      throw new Error('No source content to search.');
    }

    const data = await postStudyRequest(
      '/generate-web-sources',
      sourceText,
    );

    const title = await generateTitle(sourceText); // ← was missing

    await saveHistory({
      toolType: 'web_sources',
      title,
      sourceText,
      response: data,
    });

    return data;
  } catch (error) {
    console.log('Generate Web Sources Error:', error);
    throw error;
  }
};

export const generateTitle = async (message) => {
  const response = await fetch(`${AI_BACKEND_URL}/generate-title`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message,
    }),
  });

  const data = await parseJsonResponse(response);

  if (!response.ok) {
    throw new Error(data.detail || 'Failed to generate title');
  }

  return data.title;
};

export async function generateStudyPDF(data) {
  const response = await fetch(`${AI_BACKEND_URL}/generate-pdf`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    throw new Error('Failed to generate PDF');
  }

  const blob = await response.blob();

  const base64 = await new Promise((resolve) => {
    const reader = new FileReader();

    reader.onloadend = () => {
      resolve(reader.result.split(',')[1]);
    };

    reader.readAsDataURL(blob);
  });

  const path =
    `${RNFS.DownloadDirectoryPath}/CognifyAI_${Date.now()}.pdf`;

  await RNFS.writeFile(path, base64, 'base64');

  return path;
}