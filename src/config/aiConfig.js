// src/config/aiConfig.js
//
// Groq powers the "Explores" AI generation (Skill Roadmap, Interview Prep,
// and anything similar you add later). It's kept separate from whatever
// you use for CognifyAI's core features, so Explores usage never eats
// into that quota.
//
// Get a free key (no credit card) at: https://console.groq.com/keys
//
// ⚠️ This key is bundled into the app as-is — anyone who decompiles the
// app can read it. Fine for now, but before real users install this,
// move the Groq calls behind a small backend so the key never ships
// on-device.

export const GROQ_API_KEY = '';

export const GROQ_MODEL = 'llama-3.3-70b-versatile';

export const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';