import React from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import MicIcon from '../assests/icons/mic.svg';
import ArrowUpIcon from '../assests/icons/arrow_up.svg';
import AttachmentIcon from '../assests/icons/attach_file.svg';

export default function InputBar({
  message,
  setMessage,
  onAttachPress,
  onMicPress,
  onSend,
  isRecording,

  chatAttachments = [],
  onAttachmentPress,
  onAttachmentRemove,
}) {
  const insets = useSafeAreaInsets();

  const canSend =
    message.trim().length > 0 || chatAttachments.length > 0;

  return (
    <View
      style={{
        marginHorizontal: 15,
        marginBottom: insets.bottom > 0 ? 4 : 8,
      }}
    >

      {chatAttachments.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{
            marginBottom: 10,
          }}
        >
          {chatAttachments.map((file, index) => (
            <Pressable
              key={index}
              onPress={() => onAttachmentPress?.(file)}
              style={{
                backgroundColor: '#1E293B',
                borderWidth: 1,
                borderColor: '#334155',
                borderRadius: 14,
                paddingHorizontal: 12,
                paddingVertical: 8,
                marginRight: 8,
                flexDirection: 'row',
                alignItems: 'center',
                maxWidth: 180,
              }}
            >
              <Text
                numberOfLines={1}
                style={{
                  color: '#FFFFFF',
                  flexShrink: 1,
                }}
              >
                📄 {file.name}
              </Text>

              <Pressable
                onPress={() =>
                  onAttachmentRemove?.(index)
                }
              >
                <Text
                  style={{
                    color: '#EF4444',
                    marginLeft: 8,
                    fontWeight: '700',
                    fontSize: 16,
                  }}
                >
                  ✕
                </Text>
              </Pressable>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <View
        style={{
          backgroundColor: '#111827',
          borderRadius: 20,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 15,
          paddingVertical: 10,
          borderWidth: 1,
          borderColor: '#1F2937',
        }}
      >
        <Pressable onPress={onAttachPress}>
          <AttachmentIcon width={24} height={24} />
        </Pressable>

        <TextInput
          value={message}
          onChangeText={setMessage}
          placeholder="Ask anything..."
          placeholderTextColor="#64748B"
          style={{
            flex: 1,
            color: '#FFFFFF',
            marginHorizontal: 12,
          }}
        />

        <Pressable onPress={onMicPress}>
          <MicIcon
            width={24}
            height={24}
            style={{
              opacity: isRecording ? 0.4 : 1,
            }}
          />
        </Pressable>

        <Pressable
          disabled={!canSend}
          onPress={() => {
            if (!canSend) return;
            onSend?.();
          }}
          style={{
            opacity: canSend ? 1 : 0.35,
            marginLeft: 12,
          }}
        >
          <ArrowUpIcon
            width={28}
            height={28}
            color={canSend ? '#6366F1' : '#64748B'}
          />
        </Pressable>
      </View>
    </View>
  );
}