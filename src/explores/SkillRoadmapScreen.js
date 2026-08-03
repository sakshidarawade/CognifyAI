import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';

import { GROQ_API_KEY, GROQ_MODEL, GROQ_ENDPOINT } from '../config/aiConfig';
import { moderateScale, normalizeFont, useScreenDimensions } from '../utils/responsive';

const SYSTEM_PROMPT = `You are an expert curriculum designer who creates clear, realistic learning roadmaps for any age and any skill level.

Respond with ONLY valid JSON — no markdown fences, no commentary, no text before or after the JSON object.

Match this exact schema:
{
  "overview": "2-3 sentence summary of the learning path and what the learner will be able to do by the end",
  "phases": [
    {
      "title": "short phase title, e.g. Foundations",
      "duration": "e.g. Weeks 1-2",
      "focus": "one sentence on what this phase is about",
      "topics": ["3-6 concrete topics or subskills"],
      "resources": ["2-4 concrete resource suggestions - real course names, docs, books, or project ideas, not just categories"]
    }
  ]
}

Scale the number of phases sensibly to the requested timeline (roughly 3-4 phases for 1 month, up to 6-8 for 12 months). Keep language appropriate for someone of any age learning this - clear and jargon-free where possible.`;

function buildUserPrompt({ skill, level, timeline, goal }) {
  return `Create a learning roadmap for:
- Skill: ${skill}
- Current level: ${level}
- Timeline: ${timeline}
- Goal: ${goal}

Return only the JSON object described in the system prompt.`;
}

async function generateRoadmapWithGroq(params) {
  if (!GROQ_API_KEY || GROQ_API_KEY === 'YOUR_GROQ_API_KEY_HERE') {
    throw new Error(
      'Add your free Groq API key in config/aiConfig.js (console.groq.com/keys) to enable generation.',
    );
  }

  const response = await fetch(GROQ_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      temperature: 0.6,
      max_tokens: 1800,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt(params) },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();

    if (response.status === 429) {
      throw new Error(
        "Hit Groq's free rate limit — wait a minute and try again.",
      );
    }

    throw new Error(`Groq request failed (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const raw = data?.choices?.[0]?.message?.content;

  if (!raw) {
    throw new Error('Groq returned an empty response.');
  }

  const cleaned = raw.replace(/```json|```/g, '').trim();

  try {
    return JSON.parse(cleaned);
  } catch (err) {
    throw new Error("Couldn't parse the roadmap — try generating again.");
  }
}

const POPULAR_SKILLS = [
  'Data Science',
  'Machine Learning',
  'AI Engineering',
  'React Native',
  'Full Stack',
  'DevOps',
  'Cybersecurity',
  'UI/UX Design',
];

const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
const TIMELINES = ['1 Month', '3 Months', '6 Months', '12 Months'];
const GOALS = ['Placement', 'Job Switch', 'Internship', 'Personal Learning'];

function Chip({ label, selected, onPress, styles }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

function Section({ title, children, styles }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>{title}</Text>
      {children}
    </View>
  );
}

// Full-page result view shown once a roadmap has been generated.
function RoadmapResultPage({ roadmap, meta, onBack, styles, width }) {
  return (
    <View style={styles.container}>
      <View style={styles.resultHeader}>
        <Pressable
          onPress={onBack}
          hitSlop={12}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={normalizeFont(22, width)} color="#FFFFFF" />
        </Pressable>

        <View style={{ flex: 1 }}>
          <Text style={styles.resultHeaderTitle} numberOfLines={1}>
            {meta.skill}
          </Text>
          <Text style={styles.resultHeaderSubtitle}>
            {meta.level} · {meta.timeline} · {meta.goal}
          </Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.resultScrollContent}
      >
        {roadmap.overview && (
          <View style={styles.overviewCard}>
            <Text style={styles.overviewText}>{roadmap.overview}</Text>
          </View>
        )}

        {(roadmap.phases || []).map((phase, index) => (
          <View key={index} style={styles.phaseCard}>
            <View style={styles.phaseHeaderRow}>
              <View style={styles.phaseNumberBadge}>
                <Text style={styles.phaseNumberText}>{index + 1}</Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.phaseTitle}>{phase.title}</Text>
                {phase.duration && (
                  <Text style={styles.phaseDuration}>{phase.duration}</Text>
                )}
              </View>
            </View>

            {phase.focus && (
              <Text style={styles.phaseFocus}>{phase.focus}</Text>
            )}

            {Array.isArray(phase.topics) && phase.topics.length > 0 && (
              <View style={styles.phaseChipRow}>
                {phase.topics.map((topic, i) => (
                  <View key={i} style={styles.topicChip}>
                    <Text style={styles.topicChipText}>{topic}</Text>
                  </View>
                ))}
              </View>
            )}

            {Array.isArray(phase.resources) &&
              phase.resources.length > 0 && (
                <View style={styles.resourceList}>
                  {phase.resources.map((resource, i) => (
                    <View key={i} style={styles.resourceRow}>
                      <Ionicons
                        name="link"
                        size={normalizeFont(13, width)}
                        color="#22C55E"
                        style={{ marginRight: moderateScale(8, width), marginTop: 3 }}
                      />
                      <Text style={styles.resourceText}>{resource}</Text>
                    </View>
                  ))}
                </View>
              )}
          </View>
        ))}

        <Pressable onPress={onBack} style={styles.newRoadmapButton}>
          <Ionicons
            name="refresh"
            size={normalizeFont(16, width)}
            color="#FFFFFF"
            style={{ marginRight: moderateScale(8, width) }}
          />
          <Text style={styles.newRoadmapButtonText}>
            Generate another roadmap
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

export default function SkillRoadmapScreen() {
  const { width, height } = useScreenDimensions();
  const styles = useMemo(() => createStyles(width, height), [width, height]);

  const [skill, setSkill] = useState('');
  const [skillFocused, setSkillFocused] = useState(false);
  const [selectedLevel, setSelectedLevel] = useState('Beginner');
  const [selectedTimeline, setSelectedTimeline] = useState('6 Months');
  const [selectedGoal, setSelectedGoal] = useState('Placement');

  const [generating, setGenerating] = useState(false);
  const [roadmap, setRoadmap] = useState(null);
  const [roadmapMeta, setRoadmapMeta] = useState(null);
  const [generateError, setGenerateError] = useState(null);

  const canGenerate = skill.trim().length > 0 && !generating;

  const handleGenerateRoadmap = async () => {
    if (!canGenerate) return;

    setGenerating(true);
    setGenerateError(null);

    try {
      const params = {
        skill,
        level: selectedLevel,
        timeline: selectedTimeline,
        goal: selectedGoal,
      };

      const result = await generateRoadmapWithGroq(params);

      setRoadmap(result);
      setRoadmapMeta(params);
    } catch (err) {
      console.log(err);
      setGenerateError(err.message || 'Something went wrong.');
      Alert.alert('Generation failed', err.message || 'Please try again.');
    } finally {
      setGenerating(false);
    }
  };

  const handleReset = () => {
    setRoadmap(null);
    setRoadmapMeta(null);
    setGenerateError(null);
  };

  if (roadmap && roadmapMeta) {
    return (
      <SafeAreaView edges={['top']} style={styles.container}>
        <StatusBar backgroundColor="#061128" barStyle="light-content" />
        <RoadmapResultPage
          roadmap={roadmap}
          meta={roadmapMeta}
          onBack={handleReset}
          styles={styles}
          width={width}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <StatusBar backgroundColor="#061128" barStyle="light-content" />

      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={styles.header}>
            <View style={styles.headerIconWrap}>
              <Ionicons name="trending-up" size={normalizeFont(22, width)} color="#A78BFA" />
            </View>

            <Text style={styles.title}>Skill Roadmaps</Text>

            <Text style={styles.subtitle}>
              Generate a personalized AI learning roadmap for any skill.
            </Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.body}>
            <Section title="Enter Skill" styles={styles}>
              <TextInput
                value={skill}
                onChangeText={setSkill}
                onFocus={() => setSkillFocused(true)}
                onBlur={() => setSkillFocused(false)}
                placeholder="e.g. Kubernetes, Flutter, AWS, React Native..."
                placeholderTextColor="#64748B"
                style={[
                  styles.input,
                  skillFocused && styles.inputFocused,
                ]}
              />
            </Section>

            <Section title="Popular Skills" styles={styles}>
              <View style={styles.chipRow}>
                {POPULAR_SKILLS.map(item => (
                  <Chip
                    key={item}
                    label={item}
                    selected={skill === item}
                    styles={styles}
                    onPress={() => setSkill(item)}
                  />
                ))}
              </View>
            </Section>

            <Section title="Experience Level" styles={styles}>
              <View style={styles.chipRow}>
                {LEVELS.map(level => (
                  <Chip
                    key={level}
                    label={level}
                    selected={selectedLevel === level}
                    styles={styles}
                    onPress={() => setSelectedLevel(level)}
                  />
                ))}
              </View>
            </Section>

            <Section title="Timeline" styles={styles}>
              <View style={styles.chipRow}>
                {TIMELINES.map(time => (
                  <Chip
                    key={time}
                    label={time}
                    selected={selectedTimeline === time}
                    styles={styles}
                    onPress={() => setSelectedTimeline(time)}
                  />
                ))}
              </View>
            </Section>

            <Section title="Goal" styles={styles}>
              <View style={styles.chipRow}>
                {GOALS.map(goal => (
                  <Chip
                    key={goal}
                    label={goal}
                    selected={selectedGoal === goal}
                    styles={styles}
                    onPress={() => setSelectedGoal(goal)}
                  />
                ))}
              </View>
            </Section>

            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>Roadmap Summary</Text>

              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Skill</Text>
                <Text style={styles.summaryValue} numberOfLines={1}>
                  {skill || 'Not selected'}
                </Text>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Level</Text>
                <Text style={styles.summaryValue}>{selectedLevel}</Text>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Timeline</Text>
                <Text style={styles.summaryValue}>{selectedTimeline}</Text>
              </View>

              <View style={[styles.summaryRow, { marginBottom: 0 }]}>
                <Text style={styles.summaryKey}>Goal</Text>
                <Text style={styles.summaryValue}>{selectedGoal}</Text>
              </View>
            </View>

            <Pressable
              onPress={handleGenerateRoadmap}
              disabled={!canGenerate}
              style={[
                styles.generateButton,
                !canGenerate && styles.generateButtonDisabled,
              ]}
            >
              {generating ? (
                <ActivityIndicator
                  size="small"
                  color="#FFFFFF"
                  style={{ marginRight: moderateScale(10, width) }}
                />
              ) : (
                <Ionicons
                  name="rocket"
                  size={normalizeFont(18, width)}
                  color="#FFFFFF"
                  style={{ marginRight: moderateScale(8, width) }}
                />
              )}
              <Text style={styles.generateButtonText}>
                {generating ? 'Generating your roadmap...' : 'Generate AI Roadmap'}
              </Text>
            </Pressable>

            {!skill.trim() && !generating && (
              <Text style={styles.helperText}>
                Enter or pick a skill to continue
              </Text>
            )}

            {generateError && !generating && (
              <Text style={styles.errorText}>{generateError}</Text>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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

    scrollContent: {
      paddingBottom: ms(40),
    },

    header: {
      alignItems: 'center',
      paddingTop: ms(10),
      paddingBottom: ms(20),
      paddingHorizontal: ms(20),
    },

    headerIconWrap: {
      width: ms(48),
      height: ms(48),
      borderRadius: ms(14),
      backgroundColor: '#122240',
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: ms(14),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.05)',
    },

    title: {
      color: '#FFFFFF',
      fontSize: nf(30),
      fontWeight: '900',
      letterSpacing: 0.5,
    },

    subtitle: {
      marginTop: ms(10),
      color: '#94A3B8',
      fontSize: nf(13),
      textAlign: 'center',
      lineHeight: ms(20),
      maxWidth: ms(280),
    },

    divider: {
      height: 1,
      backgroundColor: 'rgba(255,255,255,0.05)',
      marginHorizontal: ms(16),
      marginBottom: ms(20),
    },

    body: {
      paddingHorizontal: ms(12),
    },

    section: {
      marginBottom: ms(24),
    },

    sectionLabel: {
      color: '#FFFFFF',
      fontSize: nf(17),
      fontWeight: '700',
      marginBottom: ms(12),
    },

    input: {
      backgroundColor: '#102347',
      borderRadius: ms(18),
      padding: ms(16),
      color: '#FFFFFF',
      fontSize: nf(15),
      borderWidth: 1.5,
      borderColor: 'rgba(255,255,255,0.06)',
    },

    inputFocused: {
      borderColor: '#8B5CF6',
    },

    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },

    chip: {
      backgroundColor: '#102347',
      paddingHorizontal: ms(16),
      paddingVertical: ms(11),
      borderRadius: ms(14),
      marginRight: ms(10),
      marginBottom: ms(10),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.06)',
    },

    chipSelected: {
      backgroundColor: '#8B5CF6',
      borderColor: '#8B5CF6',
      shadowColor: '#8B5CF6',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
      elevation: 4,
    },

    chipText: {
      color: '#CBD5E1',
      fontWeight: '600',
      fontSize: nf(13),
    },

    chipTextSelected: {
      color: '#FFFFFF',
    },

    summaryCard: {
      backgroundColor: '#102347',
      borderRadius: ms(22),
      padding: ms(22),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.06)',
      marginBottom: ms(20),
    },

    summaryTitle: {
      color: '#FFFFFF',
      fontSize: nf(17),
      fontWeight: '700',
      marginBottom: ms(16),
    },

    summaryRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: ms(12),
      gap: ms(12),
    },

    summaryKey: {
      color: '#94A3B8',
      fontSize: nf(14),
    },

    summaryValue: {
      color: '#C4B5FD',
      fontSize: nf(14),
      fontWeight: '700',
      flexShrink: 1,
      textAlign: 'right',
    },

    generateButton: {
      flexDirection: 'row',
      backgroundColor: '#8B5CF6',
      padding: ms(18),
      borderRadius: ms(18),
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#8B5CF6',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 10,
      elevation: 6,
    },

    generateButtonDisabled: {
      backgroundColor: '#122240',
      opacity: 0.6,
      shadowOpacity: 0,
      elevation: 0,
    },

    generateButtonText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: nf(16),
    },

    helperText: {
      color: '#64748B',
      fontSize: nf(12),
      textAlign: 'center',
      marginTop: ms(10),
    },

    errorText: {
      color: '#F87171',
      fontSize: nf(13),
      textAlign: 'center',
      marginTop: ms(10),
      lineHeight: ms(19),
    },

    resultHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: ms(16),
      paddingTop: ms(10),
      paddingBottom: ms(16),
      gap: ms(14),
      borderBottomWidth: 1,
      borderBottomColor: 'rgba(255,255,255,0.05)',
    },

    backButton: {
      width: ms(40),
      height: ms(40),
      borderRadius: ms(12),
      backgroundColor: '#102347',
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.06)',
    },

    resultHeaderTitle: {
      color: '#FFFFFF',
      fontSize: nf(19),
      fontWeight: '800',
    },

    resultHeaderSubtitle: {
      color: '#A78BFA',
      fontSize: nf(12),
      fontWeight: '600',
      marginTop: 3,
    },

    resultScrollContent: {
      padding: ms(16),
      paddingBottom: ms(40),
    },

    overviewCard: {
      backgroundColor: 'rgba(139,92,246,0.1)',
      borderRadius: ms(18),
      padding: ms(16),
      borderWidth: 1,
      borderColor: 'rgba(139,92,246,0.25)',
      marginBottom: ms(16),
    },

    overviewText: {
      color: '#E9D5FF',
      fontSize: nf(14),
      lineHeight: ms(21),
    },

    phaseCard: {
      backgroundColor: '#102347',
      borderRadius: ms(20),
      padding: ms(18),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.06)',
      marginBottom: ms(14),
    },

    phaseHeaderRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      marginBottom: ms(10),
      gap: ms(12),
    },

    phaseNumberBadge: {
      width: ms(28),
      height: ms(28),
      borderRadius: ms(10),
      backgroundColor: '#8B5CF6',
      justifyContent: 'center',
      alignItems: 'center',
    },

    phaseNumberText: {
      color: '#FFFFFF',
      fontWeight: '800',
      fontSize: nf(13),
    },

    phaseTitle: {
      color: '#FFFFFF',
      fontSize: nf(16),
      fontWeight: '700',
    },

    phaseDuration: {
      color: '#A78BFA',
      fontSize: nf(12),
      fontWeight: '600',
      marginTop: 2,
    },

    phaseFocus: {
      color: '#CBD5E1',
      fontSize: nf(13.5),
      lineHeight: ms(20),
      marginBottom: ms(12),
    },

    phaseChipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      marginBottom: ms(10),
    },

    topicChip: {
      backgroundColor: '#122240',
      paddingHorizontal: ms(12),
      paddingVertical: ms(7),
      borderRadius: ms(10),
      marginRight: ms(8),
      marginBottom: ms(8),
    },

    topicChipText: {
      color: '#CBD5E1',
      fontSize: nf(12),
      fontWeight: '600',
    },

    resourceList: {
      marginTop: ms(4),
      gap: ms(6),
    },

    resourceRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
    },

    resourceText: {
      color: '#94A3B8',
      fontSize: nf(12.5),
      lineHeight: ms(18),
      flex: 1,
    },

    newRoadmapButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#102347',
      borderRadius: ms(16),
      paddingVertical: ms(14),
      marginTop: ms(8),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.06)',
    },

    newRoadmapButtonText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: nf(14),
    },
  });
}