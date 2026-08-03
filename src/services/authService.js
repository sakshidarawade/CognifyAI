import { ID } from 'appwrite';
import {
  account,
  databases,
  DATABASE_ID,
  COLLECTIONS,
} from './appwrite';


export const signup = async (email, password, name) => {
  let authUser = null;

  try {
    console.log("SIGNUP START");

    authUser = await account.create(
      ID.unique(),
      email,
      password,
      name
    );

    console.log("AUTH USER CREATED:", authUser.$id);

    const profile = await databases.createDocument(
      DATABASE_ID,
      COLLECTIONS.USERS,
      ID.unique(),
      {
        userId: authUser.$id,
        name,
        email,
      }
    );

    console.log("PROFILE CREATED:", profile.$id);

    return {
      success: true,
      data: {
        authUser,
        profile,
      },
    };
  } catch (error) {
    console.log("SIGNUP ERROR");
    console.log(error);

    if (
      error?.message?.toLowerCase().includes('already exists') ||
      error?.code === 409
    ) {
      return {
        success: false,
        error: 'User already exists. Please login instead.',
      };
    }

    if (authUser?.$id) {
      try {
        await account.deleteSession('current');
      } catch (e) {
        console.log(
          " Cleanup session error (safe to ignore)"
        );
      }
    }

    return {
      success: false,
      error: error?.message || 'Signup failed',
    };
  }
};


export const login = async (email, password) => {
  try {
    console.log(" LOGIN START");
    console.log("EMAIL:", email);


    const session =
      await account.createEmailPasswordSession(
        email,
        password
      );

    console.log("✅ SESSION CREATED");
    console.log(
      JSON.stringify(session, null, 2)
    );


    const sessions =
      await account.listSessions();

    console.log("✅ ALL SESSIONS");
    console.log(
      JSON.stringify(sessions, null, 2)
    );


    const user = await account.get();

    console.log("✅ USER FETCHED");
    console.log(
      JSON.stringify(user, null, 2)
    );

    console.log(" LOGIN SUCCESS");

    return {
      success: true,
      data: {
        session,
        sessions,
        user,
      },
    };
  } catch (error) {
    console.log("LOGIN ERROR");
    console.log(error);

    try {
      console.log(
        JSON.stringify(error, null, 2)
      );
    } catch (e) {
      console.log(
        "Could not stringify error object"
      );
    }

    return {
      success: false,
      error: error?.message || 'Login failed',
    };
  }
};


export const forgotPassword = async (email) => {
  try {
    const response = await account.createRecovery(
      email,
      'https://project-wunmu.vercel.app'
    );

    return {
      success: true,
      data: response,
    };
  } catch (error) {
    return {
      success: false,
      error: error?.message,
    };
  }
};


export const logout = async () => {
  try {
    console.log("🚪 LOGOUT START");

    await account.deleteSession('current');

    console.log("✅ LOGOUT SUCCESS");

    return {
      success: true,
    };
  } catch (error) {
    console.log(
      " LOGOUT ERROR:",
      error
    );

    return {
      success: false,
      error:
        error?.message || 'Logout failed',
    };
  }
};


export const getCurrentUser = async () => {
  try {
    const user = await account.get();

    console.log(
      "✅ CURRENT USER:",
      user?.$id
    );

    return user;
  } catch (error) {
    console.log(
      "❌ GET CURRENT USER ERROR:",
      error
    );

    return null;
  }
};