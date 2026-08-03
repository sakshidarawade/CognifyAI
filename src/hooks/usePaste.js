import { useState } from 'react';

import { createPastedMaterial } from '../services/storageService';

export default function usePaste() {
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const savePaste = async () => {
    try {
      if (
        websiteUrl.trim() === '' &&
        pastedText.trim() === ''
      ) {
        throw new Error(
          'Please enter a website URL, YouTube URL, or paste some content.'
        );
      }

      setIsSaving(true);

      let contentType = 'text';

      if (websiteUrl.trim() !== '') {
        const url = websiteUrl.trim().toLowerCase();

        if (
          url.includes('youtube.com') ||
          url.includes('youtu.be')
        ) {
          contentType = 'youtube';
        } else {
          contentType = 'website';
        }
      }

      const document = await createPastedMaterial({
        contentType,
        source:
          websiteUrl.trim() !== ''
            ? websiteUrl.trim()
            : pastedText.trim(),
        content:
          websiteUrl.trim() === ''
            ? pastedText.trim()
            : '',
      });

      return document;
    } catch (error) {
      console.log('Paste Error:', error);
      throw error;
    } finally {
      setIsSaving(false);
    }
  };

  const resetPaste = () => {
    setWebsiteUrl('');
    setPastedText('');
  };

  return {
    websiteUrl,
    setWebsiteUrl,

    pastedText,
    setPastedText,

    isSaving,

    savePaste,
    resetPaste,
  };
}