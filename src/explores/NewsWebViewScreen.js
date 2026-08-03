// src/explores/NewsWebViewScreen.js

import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import BackArrow from '../assests/icons/back_arrow.svg';
import { moderateScale, normalizeFont, useScreenDimensions } from '../utils/responsive';

export default function NewsWebViewScreen({ route, navigation }) {
  const { url } = route.params;
  const { width, height } = useScreenDimensions();
  const styles = useMemo(() => createStyles(width, height), [width, height]);

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <StatusBar backgroundColor="#061128" barStyle="light-content" />

      <View style={styles.header}>
        <Pressable
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          android_ripple={{
            color: 'rgba(255,255,255,0.1)',
            borderless: true,
          }}
        >
          <BackArrow width={moderateScale(18, width)} height={moderateScale(18, width)} />
        </Pressable>

        <Text style={styles.title} numberOfLines={1}>
          News Reader
        </Text>

        <View style={styles.rightSpacer} />
      </View>

      <WebView
        source={{ uri: url }}
        startInLoadingState
        showsVerticalScrollIndicator={false}
        renderLoading={() => (
          <View style={styles.loader}>
            <ActivityIndicator size="large" color="#8B5CF6" />
            <Text style={styles.loadingText}>Loading article...</Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

function createStyles(width, height) {
  const ms = (size, factor) => moderateScale(size, width, factor);
  const nf = (size, factor) => normalizeFont(size, width, factor);

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: '#061128',
    },

    header: {
      height: ms(64),
      backgroundColor: '#061128',
      borderBottomWidth: 1,
      borderBottomColor: 'rgba(255,255,255,0.05)',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: ms(16),
    },

    backButton: {
      width: ms(42),
      height: ms(42),
      borderRadius: ms(21),
      backgroundColor: '#122240',
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.05)',
    },

    rightSpacer: {
      width: ms(42),
      height: ms(42),
    },

    title: {
      color: '#FFFFFF',
      fontSize: nf(18),
      fontWeight: '800',
      letterSpacing: 0.3,
    },

    loader: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: '#061128',
    },

    loadingText: {
      marginTop: ms(14),
      color: '#94A3B8',
      fontSize: nf(14),
      fontWeight: '600',
    },
  });
}