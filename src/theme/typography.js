import { normalizeFont } from '../utils/responsive';

export const typography = {
  h1: {
    fontSize: normalizeFont(28),
    lineHeight: normalizeFont(34),
    fontWeight: '700',
    color: '#FFFFFF',
  },

  h2: {
    fontSize: normalizeFont(22),
    lineHeight: normalizeFont(28),
    fontWeight: '700',
    color: '#FFFFFF',
  },

  h3: {
    fontSize: normalizeFont(18),
    lineHeight: normalizeFont(24),
    fontWeight: '600',
    color: '#FFFFFF',
  },

  body: {
    fontSize: normalizeFont(16),
    lineHeight: normalizeFont(24),
    fontWeight: '400',
    color: '#FFFFFF',
  },

  bodySmall: {
    fontSize: normalizeFont(14),
    lineHeight: normalizeFont(20),
    fontWeight: '400',
    color: '#FFFFFF',
  },

  small: {
    fontSize: normalizeFont(13),
    lineHeight: normalizeFont(18),
    fontWeight: '400',
    color: '#9CA3AF',
  },

  caption: {
    fontSize: normalizeFont(12),
    lineHeight: normalizeFont(16),
    fontWeight: '400',
    color: '#9CA3AF',
  },

  button: {
    fontSize: normalizeFont(15),
    lineHeight: normalizeFont(20),
    fontWeight: '600',
    color: '#FFFFFF',
  },

  buttonLarge: {
    fontSize: normalizeFont(16),
    lineHeight: normalizeFont(22),
    fontWeight: '700',
    color: '#FFFFFF',
  },
};