import { account } from './appwrite';

export const checkUserSession = async () => {
  try {
    const user = await account.get();

    return {
      loggedIn: true,
      user,
    };

  } catch (error) {
    return {
      loggedIn: false,
      user: null,
    };
  }
};