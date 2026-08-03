import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  TextInput,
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

const ROLES = [
  'Data Scientist',
  'Software Engineer',
  'Frontend Developer',
  'Backend Developer',
  'Full Stack Developer',
  'Data Analyst',
  'ML Engineer',
  'DevOps Engineer',
  'Other',
];

const ROUNDS = ['Technical', 'HR', 'Mixed'];
const EXPERIENCES = ['Fresher', '1-3 Years', '3+ Years'];
const QUESTION_COUNT = 10;

const SYSTEM_PROMPT = `You are an experienced technical interviewer. Generate realistic interview questions.

Respond with ONLY valid JSON — no markdown fences, no commentary, no text before or after.

Match this exact schema:
{
  "questions": ["question 1", "question 2", ...]
}

Generate exactly ${QUESTION_COUNT} questions. Order them from easier/warm-up to harder. If the round is "HR", focus on behavioral, motivational, and soft-skill questions rather than technical ones. If the round is "Technical", focus on role-specific technical knowledge appropriate to the stated experience level. If the round is "Mixed", blend both. Keep each question a single clear sentence.`;

const EVAL_SYSTEM_PROMPT = `You are an experienced technical interviewer grading a candidate's interview answers.

Respond with ONLY valid JSON — no markdown fences, no commentary, no text before or after.

Match this exact schema:
{
  "results": [
    { "score": 0, "feedback": "one or two sentence feedback" }
  ],
  "overallScore": 0,
  "overallFeedback": "two or three sentence summary of overall performance"
}

Score each answer from 0-10 based on correctness, clarity, and depth appropriate to the stated experience level. If an answer is empty, off-topic, or says "I don't know", score it low and say so plainly in the feedback. Return exactly one result per question, in the same order as the questions were given. overallScore should be roughly the average of the individual scores, rounded to the nearest whole number.`;

function buildInterviewPrompt({ role, round, experience }) {
  return `Generate interview questions for:
- Role: ${role}
- Round type: ${round}
- Candidate experience level: ${experience}

Return only the JSON object described in the system prompt.`;
}

function buildEvaluationPrompt({ role, round, experience, qaPairs }) {
  const transcript = qaPairs
    .map(
      (qa, i) =>
        `Q${i + 1}: ${qa.question}\nA${i + 1}: ${qa.answer || '(no answer given)'}`,
    )
    .join('\n\n');

  return `Candidate context:
- Role: ${role}
- Round type: ${round}
- Experience level: ${experience}

Here is the interview transcript:

${transcript}

Return only the JSON object described in the system prompt.`;
}

async function callGroq({ systemPrompt, userPrompt, temperature, maxTokens }) {
  if (!GROQ_API_KEY || GROQ_API_KEY === 'YOUR_GROQ_API_KEY_HERE') {
    throw new Error(
      'Add your free Groq API key in config/aiConfig.js to enable this feature.',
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
      temperature,
      max_tokens: maxTokens,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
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

  return raw.replace(/```json|```/g, '').trim();
}

async function generateQuestionsWithGroq(params) {
  const cleaned = await callGroq({
    systemPrompt: SYSTEM_PROMPT,
    userPrompt: buildInterviewPrompt(params),
    temperature: 0.7,
    maxTokens: 1200,
  });

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    throw new Error("Couldn't parse the questions — try again.");
  }

  if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
    throw new Error('No questions came back — try again.');
  }

  return parsed.questions;
}

async function evaluateAnswersWithGroq(params) {
  const cleaned = await callGroq({
    systemPrompt: EVAL_SYSTEM_PROMPT,
    userPrompt: buildEvaluationPrompt(params),
    temperature: 0.3,
    maxTokens: 1500,
  });

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    throw new Error("Couldn't parse the evaluation — try again.");
  }

  if (
    !Array.isArray(parsed.results) ||
    parsed.results.length !== params.qaPairs.length
  ) {
    throw new Error('Evaluation results did not match the number of questions.');
  }

  return parsed;
}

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

export default function InterviewPrepScreen() {
  // Reactive width/height — re-renders on rotation, foldable resize, or
  // split-screen, so `styles` below stays correct for whatever the device
  // is doing right now, not just at first mount.
  const { width, height } = useScreenDimensions();
  const styles = useMemo(() => createStyles(width, height), [width, height]);

  const [selectedRole, setSelectedRole] = useState('Data Scientist');
  const [selectedRound, setSelectedRound] = useState('Technical');
  const [selectedExperience, setSelectedExperience] = useState('Fresher');

  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState(null);

  const [questions, setQuestions] = useState([]);
  const [interviewStarted, setInterviewStarted] = useState(false);
  const [interviewCompleted, setInterviewCompleted] = useState(false);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answer, setAnswer] = useState('');
  const [answers, setAnswers] = useState([]);
  const [answerFocused, setAnswerFocused] = useState(false);
  const [customRole, setCustomRole] = useState('');

  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState(null);
  const [results, setResults] = useState(null);

  const isLastQuestion = currentQuestion === questions.length - 1;
  const finalRole =
    selectedRole === 'Other' ? customRole.trim() || 'Other' : selectedRole;

  const startInterview = async () => {
    setGenerating(true);
    setGenerateError(null);

    try {
      const generated = await generateQuestionsWithGroq({
        role: finalRole,
        round: selectedRound,
        experience: selectedExperience,
      });

      setQuestions(generated);
      setCurrentQuestion(0);
      setAnswer('');
      setAnswers([]);
      setResults(null);
      setInterviewCompleted(false);
      setInterviewStarted(true);
    } catch (err) {
      console.log(err);
      setGenerateError(err.message || 'Something went wrong.');
      Alert.alert('Could not start interview', err.message || 'Please try again.');
    } finally {
      setGenerating(false);
    }
  };

  const evaluateInterview = async finalAnswers => {
    setEvaluating(true);
    setEvalError(null);

    try {
      const qaPairs = questions.map((q, i) => ({
        question: q,
        answer: finalAnswers[i],
      }));

      const evalResult = await evaluateAnswersWithGroq({
        role: finalRole,
        round: selectedRound,
        experience: selectedExperience,
        qaPairs,
      });

      setResults(evalResult);
      setInterviewCompleted(true);
    } catch (err) {
      console.log(err);
      setEvalError(err.message || 'Could not evaluate your answers.');
      Alert.alert('Evaluation failed', err.message || 'Please try again.');
    } finally {
      setEvaluating(false);
    }
  };

  const nextQuestion = async () => {
    if (!answer.trim()) {
      Alert.alert('Answer required', 'Please type an answer before continuing.');
      return;
    }

    const updatedAnswers = [...answers];
    updatedAnswers[currentQuestion] = answer.trim();
    setAnswers(updatedAnswers);

    if (isLastQuestion) {
      await evaluateInterview(updatedAnswers);
      return;
    }

    setCurrentQuestion(prev => prev + 1);
    setAnswer(updatedAnswers[currentQuestion + 1] || '');
  };

  const restart = () => {
    setInterviewStarted(false);
    setInterviewCompleted(false);
    setQuestions([]);
    setCurrentQuestion(0);
    setAnswer('');
    setAnswers([]);
    setResults(null);
    setEvalError(null);
  };

  const showSetup = !interviewStarted;
  const showQuestion = interviewStarted && !interviewCompleted;
  const showCompleted = interviewStarted && interviewCompleted;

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
              <Ionicons name="briefcase" size={normalizeFont(22, width)} color="#A78BFA" />
            </View>

            <Text style={styles.title}>AI Interview Preparation</Text>

            <Text style={styles.subtitle}>
              Practice realistic interviews tailored to your role and
              experience.
            </Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.body}>
            {showSetup && (
              <>
                <Section title="Select Role" styles={styles}>
                  <View style={styles.chipRow}>
                    {ROLES.map(role => (
                      <Chip
                        key={role}
                        label={role}
                        selected={selectedRole === role}
                        styles={styles}
                        onPress={() => {
                          setSelectedRole(role);
                          if (role !== 'Other') {
                            setCustomRole('');
                          }
                        }}
                      />
                    ))}
                  </View>

                  {selectedRole === 'Other' && (
                    <TextInput
                      value={customRole}
                      onChangeText={setCustomRole}
                      placeholder="Enter your role..."
                      placeholderTextColor="#64748B"
                      style={styles.customRoleInput}
                    />
                  )}
                </Section>

                <Section title="Interview Round" styles={styles}>
                  <View style={styles.chipRow}>
                    {ROUNDS.map(round => (
                      <Chip
                        key={round}
                        label={round}
                        selected={selectedRound === round}
                        styles={styles}
                        onPress={() => setSelectedRound(round)}
                      />
                    ))}
                  </View>
                </Section>

                <Section title="Experience Level" styles={styles}>
                  <View style={styles.chipRow}>
                    {EXPERIENCES.map(exp => (
                      <Chip
                        key={exp}
                        label={exp}
                        selected={selectedExperience === exp}
                        styles={styles}
                        onPress={() => setSelectedExperience(exp)}
                      />
                    ))}
                  </View>
                </Section>

                <View style={styles.summaryCard}>
                  <Text style={styles.summaryTitle}>Interview Summary</Text>

                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Role</Text>
                    <Text style={styles.summaryValue} numberOfLines={1}>
                      {selectedRole === 'Other'
                        ? customRole.trim() || 'Other'
                        : selectedRole}
                    </Text>
                  </View>

                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Round</Text>
                    <Text style={styles.summaryValue}>{selectedRound}</Text>
                  </View>

                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Experience</Text>
                    <Text style={styles.summaryValue}>{selectedExperience}</Text>
                  </View>

                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Questions</Text>
                    <Text style={styles.summaryValue}>{QUESTION_COUNT}</Text>
                  </View>

                  <View style={[styles.summaryRow, { marginBottom: 0 }]}>
                    <Text style={styles.summaryKey}>Est. Duration</Text>
                    <Text style={styles.summaryValue}>15-20 mins</Text>
                  </View>
                </View>

                <Pressable
                  onPress={startInterview}
                  disabled={generating}
                  style={[
                    styles.primaryButton,
                    generating && styles.primaryButtonDisabled,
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
                  <Text style={styles.primaryButtonText}>
                    {generating
                      ? 'Preparing your interview...'
                      : 'Start Interview with AI'}
                  </Text>
                </Pressable>

                {generateError && !generating && (
                  <Text style={styles.errorText}>{generateError}</Text>
                )}
              </>
            )}

            {showQuestion && (
              <>
                <Text style={styles.progressLabel}>
                  Question {currentQuestion + 1} / {questions.length}
                </Text>

                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${
                          ((currentQuestion + 1) / questions.length) * 100
                        }%`,
                      },
                    ]}
                  />
                </View>

                <View style={styles.questionCard}>
                  <View style={styles.interviewerRow}>
                    <Ionicons name="person-circle" size={normalizeFont(16, width)} color="#A78BFA" />
                    <Text style={styles.interviewerLabel}>AI Interviewer</Text>
                  </View>

                  <Text style={styles.questionText}>
                    {questions[currentQuestion]}
                  </Text>
                </View>

                <TextInput
                  value={answer}
                  onChangeText={setAnswer}
                  onFocus={() => setAnswerFocused(true)}
                  onBlur={() => setAnswerFocused(false)}
                  multiline
                  editable={!evaluating}
                  placeholder="Type your answer here..."
                  placeholderTextColor="#64748B"
                  style={[styles.input, answerFocused && styles.inputFocused]}
                />

                <Pressable
                  onPress={nextQuestion}
                  disabled={evaluating}
                  style={[
                    styles.primaryButton,
                    evaluating && styles.primaryButtonDisabled,
                  ]}
                >
                  {evaluating ? (
                    <ActivityIndicator
                      size="small"
                      color="#FFFFFF"
                      style={{ marginRight: moderateScale(10, width) }}
                    />
                  ) : null}
                  <Text style={styles.primaryButtonText}>
                    {evaluating
                      ? 'Grading your answers...'
                      : isLastQuestion
                      ? 'Finish Interview'
                      : 'Submit & Next Question'}
                  </Text>
                </Pressable>

                {evalError && !evaluating && (
                  <Text style={styles.errorText}>{evalError}</Text>
                )}
              </>
            )}

            {showCompleted && results && (
              <View style={styles.completedCard}>
                <Text style={styles.completedEmoji}>🎉</Text>

                <Text style={styles.completedTitle}>Interview Complete</Text>

                <Text style={styles.overallScore}>
                  {results.overallScore}/10
                </Text>

                <Text style={styles.completedBody}>
                  {results.overallFeedback}
                </Text>

                <View style={{ width: '100%', marginTop: moderateScale(8, width) }}>
                  {questions.map((q, i) => (
                    <View key={i} style={styles.resultRow}>
                      <View style={styles.resultHeader}>
                        <Text style={styles.resultQuestion} numberOfLines={2}>
                          Q{i + 1}. {q}
                        </Text>
                        <Text style={styles.resultScore}>
                          {results.results[i]?.score ?? '-'}/10
                        </Text>
                      </View>
                      <Text style={styles.resultFeedback}>
                        {results.results[i]?.feedback}
                      </Text>
                    </View>
                  ))}
                </View>

                <Pressable onPress={restart} style={styles.restartButton}>
                  <Ionicons
                    name="refresh"
                    size={normalizeFont(16, width)}
                    color="#FFFFFF"
                    style={{ marginRight: moderateScale(8, width) }}
                  />
                  <Text style={styles.primaryButtonText}>
                    Start Another Interview
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// Styles are now a function of screen width/height instead of a static
// module-level object, so they can be recomputed (via useMemo above)
// whenever the device rotates or a foldable resizes — every S22/S23/
// tablet/emulator size gets a value scaled off your 375×812 baseline,
// clamped between MIN/MAX_SCALE_WIDTH in responsive.js.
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

    customRoleInput: {
      marginTop: ms(10),
      backgroundColor: '#102347',
      color: '#FFFFFF',
      borderRadius: ms(14),
      paddingHorizontal: ms(16),
      paddingVertical: ms(14),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.06)',
      fontSize: nf(14),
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

    primaryButton: {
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

    primaryButtonDisabled: {
      opacity: 0.7,
    },

    primaryButtonText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: nf(16),
    },

    errorText: {
      color: '#F87171',
      fontSize: nf(13),
      textAlign: 'center',
      marginTop: ms(12),
      lineHeight: ms(19),
    },

    progressLabel: {
      color: '#94A3B8',
      fontSize: nf(13),
      marginBottom: ms(10),
    },

    progressTrack: {
      height: ms(8),
      backgroundColor: '#102347',
      borderRadius: ms(10),
      overflow: 'hidden',
      marginBottom: ms(20),
    },

    progressFill: {
      height: '100%',
      backgroundColor: '#8B5CF6',
      borderRadius: ms(10),
    },

    questionCard: {
      backgroundColor: '#102347',
      borderRadius: ms(20),
      padding: ms(20),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.06)',
      marginBottom: ms(20),
    },

    interviewerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: ms(10),
      gap: ms(6),
    },

    interviewerLabel: {
      color: '#A78BFA',
      fontSize: nf(13),
      fontWeight: '700',
    },

    questionText: {
      color: '#FFFFFF',
      fontSize: nf(18),
      lineHeight: ms(27),
    },

    input: {
      minHeight: ms(150),
      backgroundColor: '#102347',
      color: '#FFFFFF',
      borderRadius: ms(20),
      padding: ms(18),
      textAlignVertical: 'top',
      borderWidth: 1.5,
      borderColor: 'rgba(255,255,255,0.06)',
      fontSize: nf(15),
      lineHeight: ms(22),
      marginBottom: ms(20),
    },

    inputFocused: {
      borderColor: '#8B5CF6',
    },

    completedCard: {
      backgroundColor: '#102347',
      borderRadius: ms(22),
      padding: ms(28),
      alignItems: 'center',
      borderWidth: 1,
      borderColor: 'rgba(34,197,94,0.2)',
    },

    completedEmoji: {
      fontSize: nf(46),
    },

    completedTitle: {
      color: '#4ADE80',
      fontSize: nf(22),
      fontWeight: '800',
      marginTop: ms(14),
    },

    overallScore: {
      color: '#FFFFFF',
      fontSize: nf(34),
      fontWeight: '900',
      marginTop: ms(6),
    },

    completedBody: {
      color: '#CBD5E1',
      textAlign: 'center',
      marginTop: ms(12),
      lineHeight: ms(24),
      marginBottom: ms(24),
    },

    resultRow: {
      backgroundColor: '#0B1B3B',
      borderRadius: ms(14),
      padding: ms(14),
      marginBottom: ms(10),
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.06)',
    },

    resultHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: ms(6),
      gap: ms(8),
    },

    resultQuestion: {
      color: '#E2E8F0',
      fontSize: nf(13),
      fontWeight: '600',
      flex: 1,
    },

    resultScore: {
      color: '#C4B5FD',
      fontSize: nf(13),
      fontWeight: '800',
    },

    resultFeedback: {
      color: '#94A3B8',
      fontSize: nf(12.5),
      lineHeight: ms(18),
    },

    restartButton: {
      flexDirection: 'row',
      backgroundColor: '#8B5CF6',
      paddingVertical: ms(14),
      paddingHorizontal: ms(24),
      borderRadius: ms(16),
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}