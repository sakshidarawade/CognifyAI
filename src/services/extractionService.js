import { functions } from './appwrite';

const FUNCTION_ID = '6a3a5d54003912441ed9';

/**
 * Trigger Appwrite Function to extract text
 *
 * @param {string} documentId
 * @param {string} collectionId
 */
export const runExtraction = async (
  documentId,
  collectionId,
) => {
  try {
    console.log('==============================');
    console.log('Starting Extraction');
    console.log('Document ID:', documentId);
    console.log('Collection ID:', collectionId);
    console.log('==============================');

    const execution =
      await functions.createExecution(
        FUNCTION_ID,
        JSON.stringify({
          documentId,
          collectionId,
        }),
      );

    console.log(
      'Extraction execution created:',
      execution.$id,
    );

    return execution;
  } catch (error) {
    console.log(
      'Extraction Error:',
      error,
    );

    return null;
  }
};