import { Platform } from 'react-native';
import { ID, Query } from 'appwrite';

import {
  databases,
  DATABASE_ID,
  COLLECTIONS,
  BUCKET_ID,
} from './appwrite';

import { getCurrentUser } from './authService';

// ----------------------------------
// FastAPI Backend URL
// ----------------------------------

// Add this import instead, alongside your other imports at the top:
import { AI_BACKEND_URL } from './config';

//
// ---------------- FILE UPLOAD ----------------
//

export const uploadFileToStorage = async (file) => {
  try {
    console.log('Uploading:', file.name);

    const formData = new FormData();

    formData.append('fileId', 'unique()');

    formData.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.type || 'application/octet-stream',
    });

    const response = await fetch(
      `https://cloud.appwrite.io/v1/storage/buckets/${BUCKET_ID}/files`,
      {
        method: 'POST',
        headers: {
          'X-Appwrite-Project': '6a2b9f30003ab34a5eec',
        },
        body: formData,
      },
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.message || 'Upload failed',
      );
    }

    console.log(
      'Upload Success:',
      result.$id,
    );

    return result;
  } catch (error) {
    console.log(
      'Upload File Error:',
      error,
    );

    throw error;
  }
};

//
// ---------------- RECORDING UPLOAD ----------------
//

export const uploadRecording = async (audioPath, recordingTime = 0) => {
  try {
    console.log('Uploading Recording...');
    console.log('Audio Path:', audioPath);

    const fileName = `recording_${Date.now()}.wav`;

    const formData = new FormData();

    formData.append('fileId', 'unique()');

    formData.append('file', {
      uri: audioPath.startsWith('file://')
        ? audioPath
        : `file://${audioPath}`,
      name: fileName,
      type: 'audio/wav',
    });

    // ----------------------------------
    // 1. Upload Audio to Appwrite Storage
    // ----------------------------------

    const response = await fetch(
      `https://cloud.appwrite.io/v1/storage/buckets/${BUCKET_ID}/files`,
      {
        method: 'POST',
        headers: {
          'X-Appwrite-Project': '6a2b9f30003ab34a5eec',
        },
        body: formData,
      },
    );

    const fileResult = await response.json();

    if (!response.ok) {
      throw new Error(fileResult.message || 'Recording upload failed');
    }

    console.log('Recording Uploaded:', fileResult.$id);

    // ----------------------------------
    // 2. Get Current User
    // ----------------------------------

    const user = await getCurrentUser();

    if (!user) {
      throw new Error('User not found');
    }

    // ----------------------------------
    // 3. Create Recording Document
    // ----------------------------------

    const document = await databases.createDocument(
      DATABASE_ID,
      COLLECTIONS.RECORDINGS,
      ID.unique(),
      {
        userId: user.$id,
        storageFileId: fileResult.$id,

        fileName,
        fileType: 'audio/wav',

        duration: recordingTime,

        transcript: '',
        language: '',

        // Recording upload status
        status: 'uploaded',

        // AI transcription status
        transcriptStatus: 'pending',
      },
    );

    console.log('Recording DB Row Created:', document.$id);

    // ----------------------------------
    // 4. Trigger FastAPI Transcription
    // ----------------------------------

    try {
      console.log('Calling AI Backend...');

      const aiResponse = await fetch(`${AI_BACKEND_URL}/transcribe`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          recording_id: document.$id,
        }),
      });

      console.log('HTTP Status:', aiResponse.status);

      const responseText = await aiResponse.text();
      console.log('Backend Response:', responseText);

    } catch (error) {
      console.log('AI Backend Error:', error);
    }

      return document;

    } catch (error) {
      console.log('Upload Recording Error:', error);
      throw error;
    }
};

export const deleteRecording = async (recording) => {
  try {
    if (!recording) {
      throw new Error('Recording not found');
    }

    const response = await fetch(`${AI_BACKEND_URL}/delete-recording`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        storageFileId: recording.storageFileId,
        documentId: recording.$id,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.detail || 'Delete failed');
    }

    console.log('Recording deleted successfully');

    return result;
  } catch (error) {
    console.log('Delete Recording Error:', error);
    throw error;
  }
};

export const getRecording = async (recordingId) => {
  try {
    const document = await databases.getDocument(
      DATABASE_ID,
      COLLECTIONS.RECORDINGS,
      recordingId,
    );

    return document;
  } catch (error) {
    console.log('Get Recording Error:', error);
    throw error;
  }
};

//
// ---------------- STUDY MATERIALS ----------------
//

export const createStudyMaterial = async ({
  fileId = '',
  fileName = '',
  fileType = '',
  fileSize = 0,
  fileUri = '',
  extractedText = '',
}) => {
  try {
    const user = await getCurrentUser();

    if (!user) {
      throw new Error('User not found');
    }

    const document = await databases.createDocument(
      DATABASE_ID,
      COLLECTIONS.STUDY_MATERIALS,
      ID.unique(),
      {
        userId: user.$id,
        fileId,
        fileName,
        fileType,
        fileSize,
        fileUri,
        extractedText,
        status: 'uploaded',
      },
    );

    console.log('Material Saved:', document.$id);

    return document;
  } catch (error) {
    console.log('Save Material Error:', error);
    throw error;
  }
};

export const getStudyMaterial = async (materialId) => {
  return databases.getDocument(
    DATABASE_ID,
    COLLECTIONS.STUDY_MATERIALS,
    materialId,
  );
};

export const getUserMaterials = async () => {
  try {
    const user = await getCurrentUser();

    const result = await databases.listDocuments(
      DATABASE_ID,
      COLLECTIONS.STUDY_MATERIALS,
      [Query.equal('userId', user.$id)],
    );

    return result.documents;
  } catch (error) {
    console.log(error);
    return [];
  }
};

export const deleteStudyMaterial = async (documentId) => {
  try {
    await databases.deleteDocument(
      DATABASE_ID,
      COLLECTIONS.STUDY_MATERIALS,
      documentId,
    );

    console.log('Material Deleted');
  } catch (error) {
    console.log(error);
  }
};

//
// ---------------- PASTED MATERIALS ----------------
//

export const createPastedMaterial = async ({
  contentType,
  source = '',
  content = '',
}) => {
  try {
    const user = await getCurrentUser();

    if (!user) {
      throw new Error('User not found');
    }

    const document = await databases.createDocument(
      DATABASE_ID,
      COLLECTIONS.PASTED_MATERIALS,
      ID.unique(),
      {
        userId: user.$id,
        contentType,
        source,
        content,
      },
    );

    console.log('Pasted Material Saved:', document.$id);

    return document;
  } catch (error) {
    console.log('Create Pasted Material Error:', error);
    throw error;
  }
};

export const getPastedMaterial = async (id) => {
  try {
    return await databases.getDocument(
      DATABASE_ID,
      COLLECTIONS.PASTED_MATERIALS,
      id,
    );
  } catch (error) {
    console.log(error);
    throw error;
  }
};

export const getUserPastedMaterials = async () => {
  try {
    const user = await getCurrentUser();

    const result = await databases.listDocuments(
      DATABASE_ID,
      COLLECTIONS.PASTED_MATERIALS,
      [Query.equal('userId', user.$id)],
    );

    return result.documents;
  } catch (error) {
    console.log(error);
    return [];
  }
};

export const deletePastedMaterial = async (documentId) => {
  try {
    await databases.deleteDocument(
      DATABASE_ID,
      COLLECTIONS.PASTED_MATERIALS,
      documentId,
    );

    console.log('Pasted Material Deleted');
  } catch (error) {
    console.log(error);
  }
};