import axios from 'axios';
import { AI_BACKEND_URL } from './config';

export async function generateImage(prompt) {
  try {
    const response = await axios.post(
      `${AI_BACKEND_URL}/generate-image`,
      {
        prompt,
      },
      {
        headers: {
          'Content-Type': 'application/json',
        },
      },
    );

    return response.data;
  } catch (error) {
    console.log(error.response?.data || error.message);
    throw error;
  }
}