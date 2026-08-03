import React from 'react';
import {
  Pressable,
  View,
  Text,
} from 'react-native';

export default function QuickAction({
  Icon,
  title,
  subtitle,
  onPress,
  disabled = false,
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      android_ripple={{
        color: '#1F2937',
      }}
      style={({ pressed }) => ({
        marginTop: 12,

        backgroundColor: '#111827',

        borderRadius: 14,

        paddingVertical: 15,
        paddingHorizontal: 16,

        borderWidth: 1,
        borderColor: '#1F2937',

        opacity: disabled
          ? 0.5
          : pressed
          ? 0.85
          : 1,

        transform: [
          {
            scale: pressed
              ? 0.98
              : 1,
          },
        ],
      })}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        {Icon && (
          <Icon
            width={22}
            height={22}
          />
        )}

        <View
          style={{
            marginLeft: 12,
            flex: 1,
          }}
        >
          <Text
            numberOfLines={1}
            style={{
              color: '#FFFFFF',
              fontSize: 16,
              fontWeight: '700',
            }}
          >
            {title}
          </Text>

          {!!subtitle && (
            <Text
              numberOfLines={2}
              style={{
                color: '#94A3B8',
                fontSize: 13,
                marginTop: 3,
                lineHeight: 18,
              }}
            >
              {subtitle}
            </Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}