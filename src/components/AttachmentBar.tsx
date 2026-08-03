import React from 'react';
import {
  ScrollView,
  View,
  Text,
  Pressable,
  StyleSheet,
} from 'react-native';

export default function AttachmentBar({
  files,
  onRemove,
  onPress,
}) {
  if (!files.length) {
    return null;
  }

  return (
    <View style={styles.wrapper}>
      <Text style={styles.heading}>
        Attached Files
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={
          styles.container
        }
      >
        {files.map((file, index) => (
          <Pressable
            key={`${file?.name || 'file'}-${index}`}
            style={styles.fileChip}
            onPress={() => {
              console.log('Attachment pressed:', file.name);
              onPress?.(file);
            }}
          >
            <Text
              numberOfLines={1}
              style={styles.fileName}
            >
              📄{' '}
              {String(
                file?.name ||
                `File ${index + 1}`
              )}
            </Text>

            <Pressable
              hitSlop={10}
              onPress={() =>
                onRemove?.(index)
              }
            >
              <Text style={styles.remove}>
                ✕
              </Text>
            </Pressable>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 20,
    marginBottom: 10,
  },

  heading: {
    color: '#94A3B8',
    fontSize: 13,
    marginLeft: 16,
    marginBottom: 10,
    fontWeight: '600',
  },

  container: {
    paddingHorizontal: 16,
  },

  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',

    backgroundColor: '#1E293B',

    borderWidth: 1,
    borderColor: '#334155',

    borderRadius: 16,

    paddingHorizontal: 14,
    paddingVertical: 12,

    marginRight: 10,

    maxWidth: 250,
  },

  fileName: {
    color: '#FFFFFF',
    fontSize: 14,
    flexShrink: 1,
  },

  remove: {
    color: '#EF4444',
    fontSize: 18,
    fontWeight: '700',
    marginLeft: 10,
  },
});