// Shared design system for the study-mode result screens
// (Summary, Notes, Flashcards, Quiz, Fill Blanks).
//
// Signature idea: every screen keeps the same dark shell, but carries
// one accent color that identifies its tool — a colored eyebrow chip
// in the header and a matching left-accent stripe on the content card.
// It's the one consistent "tell" that ties the five screens together
// as one family while still telling them apart at a glance.

export const COLORS = {
  bg: '#0B1220',
  surface: '#111827',
  surfaceRaised: '#151F32',
  border: '#1E293B',

  textPrimary: '#F1F5F9',
  textBody: '#CBD5E1',
  textMuted: '#94A3B8',
  textFaint: '#64748B',

  success: '#22C55E',
  danger: '#EF4444',

  // Global primary action color (matches ChatScreen / ContentModal)
  primary: '#6366F1',

  // One accent per study tool
  accents: {
    summary: '#6366F1',
    notes: '#38BDF8',
    flashcards: '#F97316',
    quiz: '#A855F7',
    blanks: '#EAB308',
  },
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 36,
};

export const RADIUS = {
  sm: 10,
  md: 16,
  lg: 20,
  xl: 24,
  pill: 999,
};

export const TYPE = {
  display: { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  h1: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary },
  h2: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  body: { fontSize: 15, lineHeight: 23, fontWeight: '400', color: COLORS.textBody },
  caption: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: COLORS.textMuted,
  },
};

// Small chip that identifies which tool generated this screen's content.
// icon is a plain emoji so it needs no extra asset/font loading.
export const TOOL_META = {
  summary: {
    label: 'Summary',
    icon: '📝',
    accent: COLORS.accents.summary,
  },

  notes: {
    label: 'Notes',
    icon: '🗒️',
    accent: COLORS.accents.notes,
  },

  flashcards: {
    label: 'Flashcards',
    icon: '🃏',
    accent: COLORS.accents.flashcards,
  },

  quiz: {
    label: 'Quiz',
    icon: '❓',
    accent: COLORS.accents.quiz,
  },

  blanks: {
    label: 'Fill Blanks',
    icon: '✏️',
    accent: COLORS.accents.blanks,
  },

  web: {
    label: 'Web Sources',
    icon: '🌐',
    accent: '#22C55E', // or '#3B82F6' if you prefer blue
  },
};

// ---------------------------------------------------------------
// Defensive result normalizers.
//
// The backend for summary/notes returns { summary } / { notes } as a
// plain string; flashcards/quiz/blanks return { flashcards / quiz /
// blanks: [...] }. Depending on what studyService.js's generate*
// helpers unwrap before returning to the screen, `result` may arrive
// already-unwrapped (a bare string or array) or still wrapped in its
// object. These helpers accept either shape so the screens don't
// break if that contract shifts.
// ---------------------------------------------------------------

export const normalizeText = (result, key) => {
  if (typeof result === 'string') return result;
  if (result && typeof result[key] === 'string') return result[key];
  return '';
};

export const normalizeList = (result, key) => {
  if (Array.isArray(result)) return result;
  if (result && Array.isArray(result[key])) return result[key];
  return [];
};