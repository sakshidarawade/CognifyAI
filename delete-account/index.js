const sdk = require('node-appwrite');

// ─────────────────────────────────────────────────────────────────────────
// DEPLOY THIS AS AN APPWRITE FUNCTION (Node.js runtime), not inside your
// mobile app. It uses a privileged API key that must never ship client-side.
//
// Setup in Appwrite Console:
//   1. Functions → Create Function → Node.js runtime
//   2. Add environment variables (Function → Settings → Variables):
//        APPWRITE_API_KEY   = a server API key with scope: users.write
//        APPWRITE_ENDPOINT  = your Appwrite endpoint, e.g. https://cloud.appwrite.io/v1
//        APPWRITE_PROJECT_ID = your project ID
//        DATABASE_ID        = same value as DATABASE_ID in your app's appwrite.js
//        USERS_COLLECTION_ID = same value as COLLECTIONS.USERS in your app
//   3. Execute Access: set to "Users" (so only logged-in users can call it —
//      NOT "Any", since this is a destructive action)
//   4. Deploy this file as index.js (with node-appwrite in package.json)
// ─────────────────────────────────────────────────────────────────────────

module.exports = async ({ req, res, log, error }) => {
  const client = new sdk.Client()
    .setEndpoint(process.env.APPWRITE_ENDPOINT)
    .setProject(process.env.APPWRITE_PROJECT_ID)
    .setKey(process.env.APPWRITE_API_KEY);

  const users = new sdk.Users(client);
  const databases = new sdk.Databases(client);

  // Appwrite automatically passes the calling user's ID in this header when
  // the function's Execute Access is set to "Users" — this is what makes it
  // safe: a user can only ever trigger deletion of THEIR OWN account, never
  // an arbitrary userId passed in from the client request body.
  const userId = req.headers['x-appwrite-user-id'];

  if (!userId) {
    error('No authenticated user found in request context.');
    return res.json({ success: false, error: 'Unauthorized' }, 401);
  }

  try {
    log(`Starting account deletion for user: ${userId}`);

    // 1. Delete the user's profile document(s) from your USERS collection.
    try {
      const docs = await databases.listDocuments(
        process.env.DATABASE_ID,
        process.env.USERS_COLLECTION_ID,
        [sdk.Query.equal('userId', userId)]
      );
      for (const doc of docs.documents) {
        await databases.deleteDocument(
          process.env.DATABASE_ID,
          process.env.USERS_COLLECTION_ID,
          doc.$id
        );
      }
      log(`Deleted ${docs.documents.length} profile document(s).`);
    } catch (docErr) {
      error(`Failed to delete profile document(s): ${docErr.message}`);
      // Continue anyway — auth account deletion is the critical part.
    }

    // 2. TODO: delete any other user-owned data here (notes, flashcards,
    //    quiz history, uploaded files, chat history collections, etc.)
    //    Add a databases.listDocuments + deleteDocument block per collection,
    //    the same pattern as above, using whatever field links records to
    //    this userId in your schema.

    // 3. Delete all active sessions for this user.
    try {
      await users.deleteSessions(userId);
      log('Deleted all sessions.');
    } catch (sessErr) {
      error(`Failed to delete sessions: ${sessErr.message}`);
    }

    // 4. Delete the actual Appwrite auth account. This is the real,
    //    irreversible deletion — everything above is cleanup around it.
    await users.delete(userId);
    log(`Deleted auth account: ${userId}`);

    return res.json({ success: true });
  } catch (err) {
    error(`Account deletion failed: ${err.message}`);
    return res.json({ success: false, error: err.message }, 500);
  }
};