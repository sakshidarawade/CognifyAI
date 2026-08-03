import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import RecordContent from './RecordContent';
import ChatRecordContent from './ChatRecordContent';
import SummaryIcon from '../assests/icons/summary.svg';
import NotesIcon from '../assests/icons/notes.svg';
import FlashcardsIcon from '../assests/icons/flashcards.svg';
import QuizIcon from '../assests/icons/quiz.svg';
import FillBlanksIcon from '../assests/icons/fillblanks.svg';
import WebIcon from '../assests/icons/web.svg';
import MicIcon from '../assests/icons/mic.svg';

const methods = [
  {
    id: 'summary',
    Icon: SummaryIcon,
    title: 'Summaries',
  },
  {
    id: 'notes',
    Icon: NotesIcon,
    title: 'Notes',
  },
  {
    id: 'flashcards',
    Icon: FlashcardsIcon,
    title: 'Flashcards',
  },
  {
    id: 'quiz',
    Icon: QuizIcon,
    title: 'Quiz',
  },
  {
    id: 'blanks',
    Icon: FillBlanksIcon,
    title: 'Fill Blanks',
  },
  {
    id: 'web',
    Icon: WebIcon,
    title: 'Web Sources',
  },
];

// AFTER — add isGeneratingStudyContent
const ContentModal = ({
  visible,
  onClose,
  type,
  onUpload,
  selectedFiles,
  removeFile,
  onNext,
  selectedMethods,
  toggleMethod,
  uploadStatus,
  isUploading,
  uploadedFiles,
  removeRecentUploadedFile,
  previewVisible,
  setPreviewVisible,
  previewFile,
  setPreviewFile,
  openPreview,
  websiteUrl,
  setWebsiteUrl,
  pastedText,
  setPastedText,
  recentPastedMaterial,
  navigation,
  recorder,
  learningSource,
  chatUploadStatus,
  isChatUploading,
  setMessage,
  isGeneratingStudyContent,
}) => {
    const [expandedPaste, setExpandedPaste] = useState(false);
    const recording = recorder?.uploadedRecording;
    const isPlaying = recorder?.isPlaying;
    const playRecording = recorder?.playRecording;
    const currentUploadStatus =
      type === 'chat-upload'
        ? chatUploadStatus
        : uploadStatus;

    console.log(
        'Modal Render:',
        visible,
        type,
        selectedFiles?.length,
      );

  const sanitizeUrl = (url) => {
    if (!url) return null;

    if (
      url.startsWith('http://') ||
      url.startsWith('https://')
    ) {
      return url;
    }

    return `https://${url}`;
  };
  const openSmartViewer = (url) => {
    if (!url) return;

    navigation.navigate('SmartViewer', {
      url,
    });
  };

  const renderContent = () => {
      console.log('Render Content:', type);

      switch (type) {
      case 'upload':
      case 'chat-upload':
        console.log('Modal Files:', selectedFiles);

        return (
          <>
            <Text style={styles.title}>
              {type === 'chat-upload'
                ? 'Attach Files'
                : 'Please upload your file'}
            </Text>

            <Text style={styles.subtitle}>
              {type === 'chat-upload'
                ? 'Attach files to your message'
                : 'Turn your file into AI study material'}
            </Text>

            <TouchableOpacity
              style={styles.uploadBox}
              onPress={onUpload}
            >
              <Text style={styles.uploadIcon}>↑</Text>

              <Text style={styles.uploadText}>
                Click to upload
              </Text>

              <Text style={styles.supported}>
                PDF • DOCX • TXT • Images
              </Text>
            </TouchableOpacity>

            {currentUploadStatus === 'uploading' && (
              <View
                style={{
                  marginTop: 15,
                  alignItems: 'center',
                }}
              >
                <ActivityIndicator
                  size="large"
                  color="#6366F1"
                />

                <Text
                  style={{
                    color: '#FACC15',
                    marginTop: 10,
                    fontWeight: '600',
                  }}
                >
                  {type === 'chat-upload'
                    ? 'Uploading attachment...'
                    : 'Uploading file...'}
                </Text>
              </View>
            )}

            {currentUploadStatus === 'success' && (
              <Text
                style={{
                  color: '#22C55E',
                  marginTop: 12,
                  textAlign: 'center',
                  fontWeight: '600',
                }}
              >
                {type === 'chat-upload'
                  ? 'Attachment uploaded successfully'
                  : 'File uploaded successfully'}
              </Text>
            )}

            {currentUploadStatus === 'error' && (
              <Text
                style={{
                  color: '#EF4444',
                  marginTop: 12,
                  textAlign: 'center',
                  fontWeight: '600',
                }}
              >
                Upload failed. Please try again.
              </Text>
            )}

            {selectedFiles?.length > 0 && (
              <View style={{ marginTop: 18 }}>
                {selectedFiles.map((file, index) => (
                  <View
                    key={index.toString()}
                    style={styles.fileCard}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={1}
                        style={styles.fileName}
                      >
                        {file?.name || 'Selected File'}
                      </Text>

                      <Text style={styles.fileType}>
                        Ready to attach
                      </Text>
                    </View>

                    <TouchableOpacity
                      onPress={() => removeFile?.(index)}
                    >
                      <Text style={styles.removeBtn}>
                        ✕
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))}

                <Text style={styles.counter}>
                  {selectedFiles.length}/2 files selected
                </Text>
              </View>
            )}
          </>
        );

      case 'paste':
        return (
          <>
            <Text style={styles.title}>
              Add Content
            </Text>

            <Text style={styles.subtitle}>
              Paste notes or URL
            </Text>

            <TextInput
              value={websiteUrl}
              onChangeText={setWebsiteUrl}
              placeholder="Website or YouTube URL"
              placeholderTextColor="#666"
              style={styles.input}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Text style={styles.or}>
              OR
            </Text>

            <TextInput
              value={pastedText}
              onChangeText={setPastedText}
              multiline
              placeholder="Paste your notes here..."
              placeholderTextColor="#666"
              style={styles.notesInput}
              textAlignVertical="top"
            />
          </>
        );

      case 'record':
        return (
          <RecordContent
            recorder={recorder}
          />
        );

      case 'chat-record':
        return (
          <ChatRecordContent
            onClose={onClose}
            onSend={(text) => {
              setMessage?.(text);
            }}
          />
        );
    case 'methods':
      return (
        <>
          <Text style={styles.title}>
            Choose Learning Tools
          </Text>

          <Text style={styles.subtitle}>
            Select what CognifyAI should generate
          </Text>
          {learningSource === 'record' && recording && (
            <View
              style={{
                backgroundColor: '#252525',
                borderRadius: 12,
                padding: 14,
                marginBottom: 16,
              }}
            >
              <Text
                style={{
                  color: '#fff',
                  fontWeight: '700',
                  marginBottom: 8,
                }}
              >
                 Recorded Audio
              </Text>

              <TouchableOpacity
                onPress={playRecording}
                style={{
                  backgroundColor: '#6366F1',
                  paddingVertical: 10,
                  borderRadius: 10,
                  marginBottom: 12,
                }}
              >
                <Text
                  style={{
                    color: '#fff',
                    textAlign: 'center',
                    fontWeight: '600',
                  }}
                >
                  {isPlaying ? 'Stop' : 'Play Recording'}
                </Text>
              </TouchableOpacity>

              <Text
                style={{
                  color: '#fff',
                  fontWeight: '600',
                  marginBottom: 6,
                }}
              >
                Transcript
              </Text>

              <Text
                style={{
                  color: '#B0B0B0',
                  lineHeight: 22,
                }}
              >
                {recording.transcriptStatus === 'completed'
                    ? recording.transcript
                    : 'Transcribing...'}
              </Text>
            </View>
          )}
           {/* Paste Preview */}
                {learningSource === 'paste' && recentPastedMaterial && (
                  <View
                    style={{
                      backgroundColor: '#252525',
                      borderRadius: 12,
                      padding: 12,
                      marginBottom: 16,
                    }}
                  >
                    {recentPastedMaterial.contentType === 'website' && (
                      <>
                        <Text
                          style={{
                            color: '#fff',
                            fontWeight: '600',
                          }}
                        >
                          🌐 Website
                        </Text>

                        <TouchableOpacity
                          onPress={() =>
                            openSmartViewer(recentPastedMaterial.source)
                          }
                        >
                          <Text
                            numberOfLines={2}
                            style={{
                              color: '#6366F1',
                              marginTop: 6,
                              textDecorationLine: 'underline',
                            }}
                          >
                            {recentPastedMaterial.source}
                          </Text>
                        </TouchableOpacity>

                        <Text
                          style={{
                            color: '#888',
                            fontSize: 12,
                            marginTop: 6,
                          }}
                        >
                          Tap to open website
                        </Text>
                      </>
                    )}

                    {recentPastedMaterial.contentType === 'youtube' && (
                      <>
                        <Text
                          style={{
                            color: '#fff',
                            fontWeight: '600',
                          }}
                        >
                          ▶️ YouTube
                        </Text>

                        <TouchableOpacity
                          onPress={() =>
                            openSmartViewer(recentPastedMaterial.source)
                          }
                        >
                          <Text
                            numberOfLines={2}
                            style={{
                              color: '#6366F1',
                              marginTop: 6,
                              textDecorationLine: 'underline',
                            }}
                          >
                            {recentPastedMaterial.source}
                          </Text>
                        </TouchableOpacity>

                        <Text
                          style={{
                            color: '#888',
                            fontSize: 12,
                            marginTop: 6,
                          }}
                        >
                          Tap to watch video
                        </Text>
                      </>
                    )}
                    {recentPastedMaterial.contentType === 'text' && (
                      <>
                        <Text
                          style={{
                            color: '#fff',
                            fontWeight: '600',
                          }}
                        >
                          📝 Pasted Text
                        </Text>

                        <Text
                          numberOfLines={expandedPaste ? undefined : 3}
                          style={{
                            color: '#888',
                            marginTop: 5,
                            lineHeight: 20,
                          }}
                        >
                          {recentPastedMaterial.content}
                        </Text>

                        {recentPastedMaterial.content?.length > 150 && (
                          <TouchableOpacity
                            onPress={() =>
                              setExpandedPaste(!expandedPaste)
                            }
                          >
                            <Text
                              style={{
                                color: '#6366F1',
                                marginTop: 8,
                                fontWeight: '600',
                              }}
                            >
                              {expandedPaste
                                ? 'Show Less'
                                : '... More'}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </>
                    )}
                  </View>
                )}
          {learningSource === 'upload' && uploadedFiles?.length > 0 && (
            <TouchableOpacity
              style={{
                backgroundColor: '#252525',
                borderRadius: 12,
                padding: 12,
                marginBottom: 16,
                flexDirection: 'row',
                alignItems: 'center',
              }}
              onPress={() => {
                console.log("Opening preview");
                openPreview(uploadedFiles[0]);
              }}
            >
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    color: '#fff',
                    fontWeight: '600',
                  }}
                >
                  📄 {uploadedFiles[0]?.name}
                </Text>

                <Text
                  style={{
                    color: '#888',
                    marginTop: 4,
                    fontSize: 12,
                  }}
                >
                  Tap to preview
                </Text>
              </View>

              <TouchableOpacity
                onPress={(e) => {
                  e.stopPropagation?.();
                  removeRecentUploadedFile?.();
                }}
              >
                <Text
                  style={{
                    color: '#EF4444',
                    fontSize: 20,
                    fontWeight: '700',
                  }}
                >
                  ✕
                </Text>
              </TouchableOpacity>
            </TouchableOpacity>
          )}


          <View style={styles.methodsGrid}>
            {methods.map(item => {
              const selected =
                selectedMethods?.includes(
                  item.id,
                );

              const Icon = item.Icon;

              return (
                <TouchableOpacity
                  key={item.id}
                  style={[
                    styles.methodCard,
                    selected &&
                      styles.methodCardSelected,
                  ]}
                  onPress={() =>
                    toggleMethod?.(
                      item.id,
                    )
                  }
                >
                  <View
                    style={[
                      styles.iconBox,
                      selected && styles.iconBoxSelected,
                    ]}
                  >
                    <Icon
                      width={24}
                      height={24}
                      color="#F97316"
                    />
                  </View>

                  <Text
                    style={
                      styles.methodTitle
                    }
                  >
                    {item.title}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </>
      );

      default:
        return null;
    }
  };

  return (
    <Modal
      transparent
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
    <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={
          Platform.OS === 'ios'
            ? 'padding'
            : 'height'
        }
      >
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <TouchableOpacity
            onPress={onClose}
            style={styles.close}
            disabled={
              currentUploadStatus === 'uploading' ||
              (type === 'methods' && isGeneratingStudyContent)
            }
          >
            <Text
              style={{
                color: '#fff',
                fontSize: 18,
              }}
            >
              ✕
            </Text>
          </TouchableOpacity>

          <ScrollView
            contentContainerStyle={{
              paddingBottom: 20,
            }}
            showsVerticalScrollIndicator={false}
          >
            {renderContent()}
          </ScrollView>
          {type !== 'chat-record' && (
            <TouchableOpacity
              style={[
                styles.nextBtn,
                (
                  (
                    (type === 'upload' || type === 'chat-upload') &&
                    (selectedFiles?.length || 0) === 0
                  ) ||
                  (
                    type === 'methods' &&
                    (selectedMethods?.length === 0 || isGeneratingStudyContent)
                  ) ||
                  currentUploadStatus === 'uploading'
                ) && {
                  opacity: 0.5,
                },
              ]}
              disabled={
                (
                  (type === 'upload' || type === 'chat-upload') &&
                  (selectedFiles?.length || 0) === 0
                ) ||
                (
                  type === 'methods' &&
                  (selectedMethods?.length === 0 || isGeneratingStudyContent)
                ) ||
                currentUploadStatus === 'uploading'
              }
              onPress={onNext}
            >
              {type === 'methods' && isGeneratingStudyContent ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                  <ActivityIndicator size="small" color="#fff" style={{ marginRight: 8 }} />
                  <Text style={styles.nextText}>Generating...</Text>
                </View>
              ) : (
                <Text style={styles.nextText}>
                  {
                    currentUploadStatus === 'uploading'
                      ? 'Uploading...'
                      : type === 'methods'
                      ? 'Generate'
                      : type === 'chat-upload'
                      ? 'Attach'
                      : 'Next'
                  }
                </Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export default ContentModal;

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor:
      'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  methodsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 14,

    backgroundColor: 'rgba(99,102,241,0.12)',

    justifyContent: 'center',
    alignItems: 'center',

    marginBottom: 16,
  },

  iconBoxSelected: {
    backgroundColor: 'rgba(99,102,241,0.25)',
  },

  methodCard: {
    width: '48%',
    height: 135,
    backgroundColor: '#151515',
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#262626',
  },

  methodCardSelected: {
    backgroundColor: '#1D2235',
    borderColor: '#6366F1',
  },

  methodTitle: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 15,
    textAlign: 'center',
  },

  modal: {
    width: '90%',
    maxHeight: '80%',
    backgroundColor: '#1B1B1B',
    borderRadius: 24,
    padding: 20,
  },

  close: {
    alignSelf: 'flex-end',
    marginBottom: 5,
  },

  title: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '700',
  },

  subtitle: {
    color: '#B0B0B0',
    marginTop: 6,
    marginBottom: 20,
  },

  uploadBox: {
    borderWidth: 1,
    borderColor: '#333',
    borderStyle: 'dashed',
    borderRadius: 18,
    padding: 30,
    alignItems: 'center',
  },

  uploadIcon: {
    fontSize: 42,
    color: '#6366F1',
  },

  uploadText: {
    color: '#fff',
    marginTop: 10,
    fontWeight: '600',
    fontSize: 16,
  },

  supported: {
    color: '#888',
    marginTop: 8,
    textAlign: 'center',
  },

  fileCard: {
    backgroundColor: '#252525',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },

  fileName: {
    color: '#fff',
    fontWeight: '600',
  },

  fileType: {
    color: '#888',
    marginTop: 4,
    fontSize: 12,
  },

  removeBtn: {
    color: '#EF4444',
    fontSize: 20,
    fontWeight: '700',
    marginLeft: 15,
  },

  counter: {
    color: '#888',
    textAlign: 'center',
    marginTop: 5,
  },

  input: {
    backgroundColor: '#252525',
    color: '#fff',
    borderRadius: 12,
    paddingHorizontal: 15,
    height: 50,
  },

  notesInput: {
    backgroundColor: '#252525',
    color: '#fff',
    borderRadius: 12,
    minHeight: 140,
    padding: 15,
    textAlignVertical: 'top',
  },

  or: {
    color: '#888',
    alignSelf: 'center',
    marginVertical: 15,
  },

  recordCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: '#6366F1',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginTop: 20,
  },

  mic: {
    fontSize: 42,
  },

  ready: {
    color: '#fff',
    textAlign: 'center',
    marginTop: 15,
    fontWeight: '600',
    fontSize: 18,
  },

  recordHint: {
    color: '#888',
    textAlign: 'center',
    marginTop: 8,
  },

  nextBtn: {
    backgroundColor: '#6366F1',
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 20,
  },

  nextText: {
    color: '#fff',
    textAlign: 'center',
    fontWeight: '700',
    fontSize: 16,
  },
});