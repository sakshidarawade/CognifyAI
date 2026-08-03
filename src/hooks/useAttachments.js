import { useState } from 'react';
import { pick } from '@react-native-documents/picker';

export default function useAttachments() {
  const [selectedFiles, setSelectedFiles] =
    useState([]);

  const [attachedFiles, setAttachedFiles] =
    useState([]);

  const pickFile = async () => {
    try {
      const result = await pick({
        allowMultiSelection: false,
      });

      const pickedFile = Array.isArray(result)
        ? result[0]
        : result;

      if (!pickedFile?.uri) return null;

      const file = {
        name:
          pickedFile?.name ||
          pickedFile?.fileName ||
          `File-${Date.now()}`,

        uri: pickedFile.uri,

        type:
          pickedFile?.mimeType ||
          pickedFile?.type ||
          'application/octet-stream',

        size: pickedFile?.size ?? 0,
      };

      console.log('Safe file:', file);

      setSelectedFiles(prev => [...prev, file]);

      return file; // 🔥 IMPORTANT
    } catch (e) {
      console.log(e);
      return null;
    }
  };

  const removeFile = index => {
    setSelectedFiles(prev =>
      prev.filter((_, i) => i !== index),
    );
  };

  const removeAttachment = index => {
    setAttachedFiles(prev =>
      prev.filter((_, i) => i !== index),
    );
  };

  const handleNext = (
    modalType,
    selectedMethods,
    setModalType,
    setModalVisible,
    navigation,
  ) => {
    if (
      modalType === 'upload' ||
      modalType === 'paste' ||
      modalType === 'record'
    ) {
      if (
        modalType === 'upload' &&
        selectedFiles.length === 0
      ) {
        alert(
          'Please upload a file first',
        );
        return;
      }

      setModalType('methods');
      return;
    }

    if (modalType === 'methods') {
      if (!selectedMethods?.length) {
        alert(
          'Please select at least one learning tool',
        );
        return;
      }

      if (selectedFiles.length > 0) {
        setAttachedFiles(prev => [
          ...prev,
          ...selectedFiles,
        ]);
      }

      setSelectedFiles([]);

      setModalVisible(false);
      setModalType(null);
    }
  };

  const clearAttachments = () => {
    setAttachedFiles([]);
  };

  const clearSelectedFiles = () => {
    setSelectedFiles([]);
  };

  return {
    selectedFiles,
    attachedFiles,

    pickFile,

    removeFile,
    removeAttachment,

    handleNext,

    clearAttachments,
    clearSelectedFiles,

    setAttachedFiles,
    setSelectedFiles,
  };
}