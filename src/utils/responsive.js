import { Dimensions, PixelRatio } from 'react-native';
import { useState, useEffect } from 'react';

const BASE_WIDTH = 375;
const BASE_HEIGHT = 812;

// Clamp the effective width used for scaling so things don't scale too
// far down on tiny screens or too far up on tablets/large phones.
const MIN_SCALE_WIDTH = 320;
const MAX_SCALE_WIDTH = 480;

// Dimensions.get() is only ever called inside these functions, never at
// module top-level, so it only runs at render/call time, once the
// native Dimensions bridge is guaranteed ready.
const getScreen = () => {
  const { width, height } = Dimensions.get('window');
  return { width, height };
};

const getEffectiveWidth = (windowWidth) => {
  const w = windowWidth ?? getScreen().width;
  if (w < MIN_SCALE_WIDTH) return MIN_SCALE_WIDTH;
  if (w > MAX_SCALE_WIDTH) return MAX_SCALE_WIDTH;
  return w;
};

// Linear horizontal scale — good for widths tied directly to screen size.
// Pass windowWidth (e.g. from useWindowDimensions()) if you have it so
// this stays reactive to rotation/foldable resizing; otherwise it falls
// back to a fresh Dimensions.get() read.
export const scale = (size, windowWidth) =>
  (getEffectiveWidth(windowWidth) / BASE_WIDTH) * size;

// Linear vertical scale — good for heights.
export const verticalScale = (size, windowHeight) => {
  const h = windowHeight ?? getScreen().height;
  return (h / BASE_HEIGHT) * size;
};

// Dampened scale — use this for font sizes, padding, margins, and radii.
// factor 0 = no scaling at all, factor 1 = full linear scaling.
export const moderateScale = (size, windowWidth, factor = 0.5) =>
  size + (scale(size, windowWidth) - size) * factor;

export const moderateVerticalScale = (size, windowHeight, factor = 0.5) =>
  size + (verticalScale(size, windowHeight) - size) * factor;

// Font-specific helper: moderate-scales then snaps to the nearest
// physical pixel so text stays crisp.
export const normalizeFont = (size, windowWidth, factor = 0.3) => {
  const newSize = moderateScale(size, windowWidth, factor);
  return Math.round(PixelRatio.roundToNearestPixel(newSize));
};

// Percentage-of-screen helpers, handy for full-bleed containers.
export const wp = (percent, windowWidth) =>
  (percent / 100) * (windowWidth ?? getScreen().width);
export const hp = (percent, windowHeight) =>
  (percent / 100) * (windowHeight ?? getScreen().height);

// One-off, non-reactive snapshot of screen size. Fine inside a
// component body (e.g. in a useMemo), but won't update on rotation —
// use useScreenDimensions() below if you need that.
export const getScreenDimensions = () => getScreen();

// Reactive hook — returns the current window dimensions and re-renders
// the component automatically when they change (rotation, foldable
// resize, split-screen).
export const useScreenDimensions = () => {
  const [dims, setDims] = useState(() => Dimensions.get('window'));

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setDims(window);
    });
    return () => subscription?.remove();
  }, []);

  return dims;
};
