import {
  Client,
  Account,
  Databases,
  Storage,
  Functions,
} from 'appwrite';

const client = new Client();

client
  .setEndpoint('https://cloud.appwrite.io/v1')
  .setProject('6a2b9f30003ab34a5eec');

export const account = new Account(client);
export const databases = new Databases(client);
export const storage = new Storage(client);
export const functions = new Functions(client);

export const DATABASE_ID = '6a2b9f57001ea6a6ff91';

export const COLLECTIONS = {

    USERS: 'users',
    CHAT_SESSIONS: 'chat_sessions',
    CHAT_MESSAGES: 'chat_messages',
    DOCUMENTS: 'documents',
    STUDY_MATERIALS: 'study_materials',
    STUDY_HISTORY: 'study_history', // ← new collection, see steps below
    PASTED_MATERIALS: 'pasted_materials',
    RECORDINGS: 'recordings',
    CHAT_ATTACHMENTS: 'documents',
};

export const BUCKET_ID = '6a2ba49200258cb3dd35';


export default client;