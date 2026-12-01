import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer } from "expo-audio";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Image, Pressable, ScrollView, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppText from "../components/app-text";
import PracticeLoading from "../components/practice-loading";
import QuestionImage from "../components/question-type/question-image";
import { getGradeSubjects, getPracticeSession, getPracticeTopic, getUserMe, type PracticeAnswerInput, type PracticeSubject, type PracticeTopic } from "../lib/api";
import { useAudioPreferences } from "../lib/audio-preferences";
import { API_BASE } from "../lib/config";
import { useKidoLanguage } from "../lib/language-context";
import type { PracticeRoutePayload } from "../lib/practice-navigation";
import { takeStartedPractice } from "../lib/practice-navigation";
import { usePracticePressSound } from "../lib/practice-press-sound";
import { useDarkTheme } from "../lib/use-dark-theme";

const imageSource = (url?: string | null) => !url ? undefined : { uri: /^https?:\/\//i.test(url) ? url : `${API_BASE}${url.startsWith("/") ? "" : "/"}${url}` };
const correctAnswerSound = require("../assets/sound.effects/correct.mp3");
const wrongAnswerSound = require("../assets/sound.effects/wrong.mp3");

type PracticeZoomImageProps = {
  source: ImageSourcePropType;
  style: StyleProp<ViewStyle>;
};

function PracticeZoomImage({ source, style }: PracticeZoomImageProps) {
  const [zoomed, setZoomed] = useState(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={zoomed ? "Restore image size" : "Zoom image to two and a half times its size"}
      onPress={(event) => {
        event.stopPropagation();
        setZoomed((value) => !value);
      }}
      style={[style, zoomed && styles.zoomedPracticeImage]}
    >
      <QuestionImage source={source} style={StyleSheet.absoluteFill} resizeMode="contain" />
    </Pressable>
  );
}

function toErrorMessage(reason: unknown) {
  const status = Number((reason as any)?.status);
  if (status === 401) return "Please sign in to continue.";
  if (status === 404) return "This practice session has expired. Start a new one.";
  return reason instanceof Error ? reason.message : "Could not save your answer. Please try again.";
}

function unwrapPracticeTopic(response: any): any {
  return response?.topic ?? response?.data?.topic ?? response?.data ?? response;
}

function getTopicSubject(topic: any): PracticeSubject | null {
  const subject = topic?.subject ?? topic?.Subject;
  if (!subject || typeof subject !== "object" || subject.id == null || typeof subject.name !== "string") return null;
  return {
    id: subject.id,
    name: subject.name,
    swahiliName: typeof subject.swahiliName === "string"
      ? subject.swahiliName
      : typeof subject.translations?.SW?.name === "string" ? subject.translations.SW.name : undefined,
  };
}

function getTopicSubjectId(topic: any): string | null {
  const subjectId = topic?.subjectId ?? topic?.subject_id ?? topic?.subject?.id ?? topic?.Subject?.id;
  return subjectId == null ? null : String(subjectId);
}

function getLocalizedSubjectName(subject: PracticeSubject | null | undefined, language: string): string {
  if (!subject) return "";
  return language === "SW" ? subject.swahiliName?.trim() || subject.name.trim() : subject.name.trim();
}

function isEnglishSubjectName(...names: Array<string | undefined>): boolean {
  const englishSubjectNames = new Set(["english", "englishlanguage", "kiingereza", "kingereza"]);
  return names.some((name) => {
    if (!name) return false;
    const normalizedName = name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z]/g, "");
    return englishSubjectNames.has(normalizedName);
  });
}

function isSwahiliSubjectName(...names: Array<string | undefined>): boolean {
  const swahiliSubjectNames = new Set(["swahili", "swahililanguage", "kiswahili", "kiswahililanguage"]);
  return names.some((name) => {
    if (!name) return false;
    const normalizedName = name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z]/g, "");
    return swahiliSubjectNames.has(normalizedName);
  });
}

export default function PracticeGameScreen() {
  const router = useRouter();
  const darkTheme = useDarkTheme();
  const playPressSound = usePracticePressSound();
  const { soundEnabled, preferencesLoaded } = useAudioPreferences();
  const correctAnswerPlayer = useAudioPlayer(correctAnswerSound);
  const wrongAnswerPlayer = useAudioPlayer(wrongAnswerSound);
  const { sessionId } = useLocalSearchParams<{ sessionId?: string }>();
  const { language } = useKidoLanguage();
  const [payload, setPayload] = useState<PracticeRoutePayload | null>(null);
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [localFeedback, setLocalFeedback] = useState<{ correct: boolean; correctAnswer: string } | null>(null);
  const [answerRevealed, setAnswerRevealed] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectionKey, setSelectionKey] = useState(0);
  const [selectedOptionIndex, setSelectedOptionIndex] = useState<number | null>(null);
  const [answeredIds, setAnsweredIds] = useState<string[]>([]);
  const [advancing, setAdvancing] = useState(false);
  const [subjectsById, setSubjectsById] = useState<Record<string, PracticeSubject>>({});
  const [topicsById, setTopicsById] = useState<Record<string, PracticeTopic>>({});
  const [answerReveal] = useState(() => new Animated.Value(1));
  const pendingAnswers = useRef<PracticeAnswerInput[]>([]);
  const correctAnswers = useRef(0);
  const pointsEarned = useRef(0);
  const submittingQuestion = useRef<string | null>(null);

  const playAnswerSound = (correct: boolean) => {
    if (!preferencesLoaded || !soundEnabled) return;
    const player = correct ? correctAnswerPlayer : wrongAnswerPlayer;
    try {
      player.seekTo(0);
      player.play();
    } catch {
      // Keep answering if audio playback is unavailable.
    }
  };

  useEffect(() => {
    if (preferencesLoaded && soundEnabled) return;
    try {
      correctAnswerPlayer.pause();
      wrongAnswerPlayer.pause();
    } catch {
      // Ignore transient playback errors while sound preferences change.
    }
  }, [correctAnswerPlayer, preferencesLoaded, soundEnabled, wrongAnswerPlayer]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const started = sessionId ? takeStartedPractice(String(sessionId)) : null;
        if (started) {
          if (!active) return;
          setPayload(started);
          const answered = started.answeredQuestionIds ?? [];
          setAnsweredIds(answered);
          const nextIndex = started.questions.findIndex((item) => !answered.includes(item.id));
          if (nextIndex >= 0) setIndex(nextIndex);
          pendingAnswers.current = [];
          correctAnswers.current = started.session.correctAnswers;
          pointsEarned.current = started.session.pointsEarned;
          if (nextIndex < 0) {
            const result = {
              success: true as const,
              totalQuestions: started.session.totalQuestions,
              correctAnswers: started.session.correctAnswers,
              accuracy: Math.round((started.session.correctAnswers / started.session.totalQuestions) * 100),
              pointsEarned: started.session.pointsEarned,
              starsEarned: started.session.correctAnswers === started.session.totalQuestions ? 1 : 0,
            };
            router.replace({ pathname: "/practice-result", params: { result: JSON.stringify({ ...started, result, pendingAnswers: [], claimed: false }) } });
          }
          return;
        }
        const token = await AsyncStorage.getItem("kido.authToken");
        if (!sessionId || !token) throw new Error("This practice session has expired. Start a new one.");
        const resumed = await getPracticeSession(String(sessionId), token);
        if (!active) return;
        const next: PracticeRoutePayload = { session: resumed.session, questions: resumed.questions };
        if (resumed.session.completed && resumed.result) {
          router.replace({ pathname: "/practice-result", params: { result: JSON.stringify({ ...next, result: resumed.result, claimed: true }) } });
          return;
        }
        setPayload(next);
        pendingAnswers.current = [];
        correctAnswers.current = resumed.session.correctAnswers;
        pointsEarned.current = resumed.session.pointsEarned;
        const answered = resumed.answeredQuestionIds ?? [];
        setAnsweredIds(answered);
        const nextIndex = resumed.questions.findIndex((item) => !answered.includes(item.id));
        if (nextIndex >= 0) setIndex(nextIndex);
        else {
          const result = {
            success: true as const,
            totalQuestions: resumed.session.totalQuestions,
            correctAnswers: resumed.session.correctAnswers,
            accuracy: Math.round((resumed.session.correctAnswers / resumed.session.totalQuestions) * 100),
            pointsEarned: resumed.session.pointsEarned,
            starsEarned: resumed.session.correctAnswers === resumed.session.totalQuestions ? 1 : 0,
          };
          router.replace({ pathname: "/practice-result", params: { result: JSON.stringify({ ...next, result, pendingAnswers: [], claimed: false }) } });
        }
      } catch (reason) { if (active) setError(toErrorMessage(reason)); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [router, sessionId]);

  useEffect(() => {
    if (!payload) return;
    let active = true;

    void (async () => {
      const sessionSubjectId = payload.session.subjectId == null ? null : String(payload.session.subjectId);
      const questionTopicIds = [...new Set(payload.questions
        .map((item) => item.topicId == null ? null : String(item.topicId))
        .filter((topicId): topicId is string => Boolean(topicId)))];
      const topicMetadata = new Map<string, PracticeTopic>();
      const topicIdsToLoad = payload.session.mode === "SUBJECT" ? [] : questionTopicIds;

      await Promise.all(topicIdsToLoad.map(async (topicId) => {
        try {
          const topic = unwrapPracticeTopic(await getPracticeTopic(topicId));
          if (!topic || typeof topic !== "object") return;
          const subject = getTopicSubject(topic);
          const subjectId = getTopicSubjectId(topic);
          topicMetadata.set(topicId, {
            id: topic.id ?? topicId,
            subjectId: subjectId ?? subject?.id,
            subject,
          });
        } catch {
          // Subject labels are supplemental; a topic lookup must not block Practice.
        }
      }));

      const neededSubjectIds = new Set<string>();
      if (sessionSubjectId) neededSubjectIds.add(sessionSubjectId);
      for (const topic of topicMetadata.values()) {
        if (topic.subjectId != null && (language === "SW" || !getLocalizedSubjectName(topic.subject, language))) {
          neededSubjectIds.add(String(topic.subjectId));
        }
      }

      let subjects: PracticeSubject[] = [];
      if (neededSubjectIds.size > 0) {
        try {
          const token = await AsyncStorage.getItem("kido.authToken");
          if (token) {
            const userResponse: any = await getUserMe(token);
            const user = userResponse?.user ?? userResponse?.data?.user ?? userResponse?.data ?? userResponse;
            const gradeId = user?.gradeId ?? user?.grade?.id;
            if (gradeId != null) {
              const gradeResponse: any = await getGradeSubjects(gradeId);
              const items = Array.isArray(gradeResponse?.subjects)
                ? gradeResponse.subjects
                : Array.isArray(gradeResponse?.data)
                  ? gradeResponse.data
                  : Array.isArray(gradeResponse) ? gradeResponse : [];
              subjects = items.flatMap((item: any) => {
                const subject = item?.subject ?? item?.Subject ?? item?.subjectDetails ?? item;
                const id = item?.subjectId ?? subject?.id ?? item?.id;
                const name = subject?.name ?? item?.name ?? item?.subjectName ?? subject?.title ?? item?.title;
                if (id == null || typeof name !== "string" || !neededSubjectIds.has(String(id))) return [];
                const swahiliName = item?.translations?.SW?.name ?? subject?.translations?.SW?.name;
                return [{
                  id,
                  name,
                  swahiliName: typeof swahiliName === "string" ? swahiliName : undefined,
                }];
              });
            }
          }
        } catch {
          // Keep the question playable when subject metadata is unavailable.
        }
      }

      if (!active) return;
      setTopicsById(Object.fromEntries(topicMetadata));
      setSubjectsById(Object.fromEntries(subjects.map((subject) => [String(subject.id), subject])));
    })();

    return () => { active = false; };
  }, [language, payload]);

  const question = payload?.questions[index];
  const questionTopicId = question?.topicId == null ? null : String(question.topicId);
  const questionTopic = questionTopicId ? topicsById[questionTopicId] : undefined;
  const displayedSubject = payload?.session.subjectId == null
    ? undefined
    : subjectsById[String(payload.session.subjectId)];
  const questionSubjectName = getLocalizedSubjectName(questionTopic?.subject, language)
    || getLocalizedSubjectName(questionTopic?.subjectId == null ? undefined : subjectsById[String(questionTopic.subjectId)], language)
    || getLocalizedSubjectName(displayedSubject, language);
  const questionSubject = questionTopic?.subject
    ?? (questionTopic?.subjectId == null ? undefined : subjectsById[String(questionTopic.subjectId)])
    ?? displayedSubject;
  const isEnglishQuestion = isEnglishSubjectName(questionSubject?.name, questionSubject?.swahiliName, questionSubjectName);
  const isSwahiliQuestion = isSwahiliSubjectName(questionSubject?.name, questionSubject?.swahiliName, questionSubjectName);
  const trueFalseLabels = useMemo(
    () => isSwahiliQuestion ? ["Kweli", "Si kweli"] : isEnglishQuestion || language !== "SW" ? ["True", "False"] : ["Kweli", "Si kweli"],
    [isEnglishQuestion, isSwahiliQuestion, language],
  );
  const code = question?.gameType.code.toUpperCase();
  const options = useMemo(() => [...(question?.options ?? [])].sort((left, right) => left.order - right.order), [question]);
  const answerImages = useMemo(() => options.map((option) => {
    const images = option.images?.length ? option.images : option.image ? [{ url: option.image, count: 1 }] : [];
    return images.flatMap((item) => Array.from({ length: Math.min(Math.max(1, item.count), 12) }, () => imageSource(item.url))).filter((item): item is { uri: string } => Boolean(item));
  }), [options]);
  const allOptionsHaveImages = answerImages.length > 1 && answerImages.every((images) => images.length > 0);
  const questionType = code === "TRUE_FALSE" ? "true-false" : code === "IMAGE_CHOICE" && allOptionsHaveImages ? "image-choice" : "multiple-choice";
  const answers = useMemo(() => questionType === "true-false"
    ? trueFalseLabels
    : questionType === "image-choice" ? options.map((option) => option.id) : options.map((option) => option.text?.trim() || option.id), [options, questionType, trueFalseLabels]);
  const mediaImages = useMemo(() => (question?.media ?? []).filter((item) => item.type === "IMAGE").sort((a, b) => a.order - b.order).map((item) => imageSource(item.url)).filter((item): item is { uri: string } => Boolean(item)), [question]);

  useEffect(() => {
    Animated.timing(answerReveal, { toValue: 1, duration: 180, useNativeDriver: true }).start();
  }, [answerReveal, index]);

  const submit = async (selected: string, at: number) => {
    if (!question || !payload || saving || submittingQuestion.current === question.id) return;
    submittingQuestion.current = question.id;
    setSaving(true); setError("");
    setAnswerRevealed(false);
    setSelectedOptionIndex(at);
    try {
      let body: PracticeAnswerInput;
      if (questionType === "true-false") {
        body = { questionId: question.id, answer: at === 0 };
      } else {
        const option = options[at];
        if (!option) throw new Error("Choose an answer to continue.");
        body = { questionId: question.id, selectedOptionId: option.id };
      }
      const selectedOption = options[at];
      const hasLocalAnswer = questionType === "true-false"
        ? typeof question.trueFalseAnswer === "boolean"
        : typeof selectedOption?.isCorrect === "boolean";
      const localCorrect = questionType === "true-false"
        ? (typeof question.trueFalseAnswer === "boolean" ? question.trueFalseAnswer === (at === 0) : false)
        : selectedOption?.isCorrect === true;
      const correctOption = options.find((option) => option.isCorrect);
      const localCorrectAnswer = questionType === "true-false"
        ? trueFalseLabels[question.trueFalseAnswer ? 0 : 1]
        : questionType === "image-choice"
          ? correctOption?.id || ""
          : correctOption?.text?.trim() || correctOption?.id || "";
      setLocalFeedback(hasLocalAnswer ? { correct: localCorrect, correctAnswer: localCorrectAnswer } : null);
      if (hasLocalAnswer) playAnswerSound(localCorrect);
      pendingAnswers.current = [...pendingAnswers.current.filter((answer) => answer.questionId !== body.questionId), body];
      if (localCorrect) {
        correctAnswers.current += 1;
        pointsEarned.current += 5;
      }
      const answeredNext = [...answeredIds, question.id];
      setAnsweredIds(answeredNext);
      const nextIndex = payload.questions.findIndex((item) => item.id !== question.id && !answeredNext.includes(item.id));

      if (nextIndex < 0) {
        setAdvancing(true);
        if (hasLocalAnswer) await new Promise((resolve) => setTimeout(resolve, 850));
        const result = {
          success: true as const,
          totalQuestions: payload.session.totalQuestions,
          correctAnswers: correctAnswers.current,
          accuracy: Math.round((correctAnswers.current / payload.session.totalQuestions) * 100),
          pointsEarned: pointsEarned.current,
          starsEarned: correctAnswers.current === payload.session.totalQuestions ? 1 : 0,
        };
        router.replace({ pathname: "/practice-result", params: { result: JSON.stringify({ session: payload.session, questions: payload.questions, result, pendingAnswers: pendingAnswers.current, claimed: false }) } });
      } else {
        if (hasLocalAnswer) await new Promise((resolve) => setTimeout(resolve, 850));
        setIndex(nextIndex);
        setLocalFeedback(null);
        setAnswerRevealed(false);
        setSelectedOptionIndex(null);
        setSelectionKey((key) => key + 1);
        answerReveal.setValue(0);
      }
    } catch (reason) { setError(toErrorMessage(reason)); setSelectedOptionIndex(null); setSelectionKey((key) => key + 1); }
    finally {
      submittingQuestion.current = null;
      setSaving(false);
    }
  };

  if (loading) return <SafeAreaView style={[styles.loading, darkTheme && styles.darkSafe]}><PracticeLoading dark={darkTheme} title="Finding your next question…" /></SafeAreaView>;
  if (!payload) return <SafeAreaView style={[styles.loading, darkTheme && styles.darkSafe]}><AppText style={styles.error}>{error || "This practice session could not be opened."}</AppText><Pressable onPress={() => { playPressSound(); router.replace("/practice"); }}><AppText style={styles.done}>Practice home</AppText></Pressable></SafeAreaView>;
  if (!question) return <SafeAreaView style={[styles.loading, darkTheme && styles.darkSafe]}><AppText style={styles.error}>No questions yet! 🌱</AppText><Pressable onPress={() => { playPressSound(); router.replace("/practice"); }}><AppText style={styles.done}>Practice home</AppText></Pressable></SafeAreaView>;

  const hasInlineImages = /image\(\d+\)/i.test(question.text);
  const questionParts = question.text.split(/(image\(\d+\))/gi);
  const isImageEquation = hasInlineImages && (question.text.match(/image\(\d+\)/gi)?.length ?? 0) >= 2 && /[+=×÷]/.test(question.text);
  const correctOption = options.find((option) => option.isCorrect);
  const hasCorrectAnswer = questionType === "true-false"
    ? typeof question.trueFalseAnswer === "boolean"
    : Boolean(correctOption);
  const correctAnswer = (localFeedback?.correctAnswer ?? (answerRevealed
    ? questionType === "true-false"
      ? trueFalseLabels[question.trueFalseAnswer ? 0 : 1]
      : questionType === "image-choice" ? correctOption?.id ?? "" : correctOption?.text?.trim() || correctOption?.id || ""
    : "")).toLowerCase();
  const promptLength = question.text.length;
  const promptFontSize = promptLength > 240 ? 16 : promptLength > 150 ? 18 : promptLength > 90 ? 20 : 23;
  let leadingImageParts = 0;
  while (leadingImageParts < questionParts.length && (!questionParts[leadingImageParts].trim() || /^image\(\d+\)$/i.test(questionParts[leadingImageParts].trim()))) {
    leadingImageParts += 1;
  }
  const leadingImages = questionParts.slice(0, leadingImageParts)
    .map((part) => part.match(/^image\((\d+)\)$/i))
    .filter((match): match is RegExpMatchArray => Boolean(match))
    .map((match) => mediaImages[Number(match[1]) - 1])
    .filter((source): source is { uri: string } => Boolean(source));

  return (
    <SafeAreaView style={[styles.safe, darkTheme && styles.darkSafe]}>
      <View style={styles.screen}>
        <View style={styles.topRow}>
          <Pressable onPress={() => { playPressSound(); router.replace("/practice"); }} style={[styles.close, darkTheme && styles.darkCard]} accessibilityRole="button" accessibilityLabel="Return to practice">
            <AppText style={[styles.closeText, darkTheme && styles.darkText]}>‹</AppText>
          </Pressable>
          <View style={styles.progressWrap}>
            <View style={styles.progressLabelRow}>
              <AppText style={[styles.progress, darkTheme && styles.darkText]}>Question {index + 1} of {payload.questions.length}</AppText>
              <AppText style={[styles.progressPercent, darkTheme && styles.darkMutedText]}>{Math.round(((index + 1) / payload.questions.length) * 100)}%</AppText>
            </View>
            <View style={styles.track}><View style={[styles.fill, { width: `${((index + 1) / payload.questions.length) * 100}%` }]} /></View>
          </View>
        </View>

        <ScrollView style={styles.questionScroll} contentContainerStyle={styles.questionContent} showsVerticalScrollIndicator={false}>
        <View style={[styles.questionCard, darkTheme && styles.darkCard]}>
          <View style={styles.questionMeta}>
            <AppText translate={!questionSubjectName} style={styles.questionNumber}>{questionSubjectName || `QUESTION ${index + 1}`}</AppText>
          </View>
          {!hasInlineImages && mediaImages[0] ? <PracticeZoomImage source={mediaImages[0]} style={[styles.questionMedia, promptLength > 120 && styles.compactQuestionMedia]} /> : null}
          {!isImageEquation && leadingImages.length ? <View style={styles.leadingImageRow}>
            {leadingImages.map((source, imageIndex) => <PracticeZoomImage key={`leading-image-${imageIndex}`} source={source} style={styles.leadingQuestionImage} />)}
          </View> : null}
          {hasInlineImages ? (
            <View style={isImageEquation ? styles.equationRow : styles.questionTextFlow}>
              {(isImageEquation ? questionParts : questionParts.slice(leadingImageParts)).map((part, partIndex) => {
                const match = part.match(/^image\((\d+)\)$/i);
                const textPart = isImageEquation ? part.replace(/\s+/g, " ").trim() : partIndex === 0 ? part.trimStart() : part;
                if (!match) return textPart ? <AppText translate={false} key={`prompt-${partIndex}`} style={[isImageEquation ? styles.equationText : styles.questionTextPart, darkTheme && styles.darkText, { fontSize: promptFontSize, lineHeight: Math.round(promptFontSize * 1.3) }]}>{textPart}</AppText> : null;
                const image = mediaImages[Number(match[1]) - 1];
                return image ? <PracticeZoomImage key={`prompt-image-${partIndex}`} source={image} style={isImageEquation ? styles.equationImage : styles.inlineQuestionImage} /> : <AppText translate={false} key={`missing-image-${partIndex}`} style={[styles.equationText, darkTheme && styles.darkText, { fontSize: promptFontSize, lineHeight: Math.round(promptFontSize * 1.3) }]}>{part}</AppText>;
              })}
            </View>
          ) : (
            <AppText translate={false} style={[styles.questionText, darkTheme && styles.darkText, { fontSize: promptFontSize, lineHeight: Math.round(promptFontSize * 1.3) }]}>{question.text}</AppText>
          )}
        </View>

        <View style={styles.answerList}>
          {answers.map((answer, answerIndex) => {
            const option = options[answerIndex];
            const isSelected = selectedOptionIndex === answerIndex;
            const isCorrect = questionType === "true-false"
              ? ((correctAnswer === "true" || correctAnswer === "kweli") && answerIndex === 0) || ((correctAnswer === "false" || correctAnswer === "si kweli") && answerIndex === 1)
              : correctAnswer === answer.toLowerCase() || correctAnswer === option?.id.toLowerCase();
            const showCorrect = Boolean(localFeedback && (isCorrect || (isSelected && localFeedback.correct)));
            const showWrong = Boolean(localFeedback && isSelected && !localFeedback.correct);
            const showRevealedCorrect = answerRevealed && isCorrect;
            const showRevealedWrong = answerRevealed && !isCorrect;
            return (
              <Animated.View key={`${selectionKey}-${option?.id ?? answer}`} style={{ opacity: answerReveal, transform: [{ translateY: answerReveal.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
                <Pressable
                  accessibilityRole="button"
                  disabled={saving || Boolean(localFeedback) || answeredIds.includes(question.id)}
                  onPress={() => { void submit(answer, answerIndex); }}
                  style={({ pressed }) => [styles.answerButton, darkTheme && styles.darkCard, (showCorrect || showRevealedCorrect) && styles.correctAnswer, (showWrong || showRevealedWrong) && styles.wrongAnswer, pressed && styles.answerPressed, (saving || Boolean(localFeedback) || answerRevealed) && !showCorrect && !showWrong && !showRevealedCorrect && !showRevealedWrong && styles.answerDisabled]}
                >
                  <AppText style={[styles.answerLetter, darkTheme && styles.darkLetter, (showCorrect || showWrong) && styles.answerLetterActive]}>{String.fromCharCode(65 + answerIndex)}</AppText>
                  {questionType === "image-choice" && answerImages[answerIndex]?.length ? <View style={styles.answerImageGroup}>{answerImages[answerIndex].map((source, imageIndex) => <PracticeZoomImage key={`${option?.id ?? answer}-${imageIndex}`} source={source} style={styles.answerImage} />)}</View> : null}
                  {questionType !== "image-choice" || isSelected || answerRevealed ? <AppText translate={questionType !== "image-choice" && !(questionType === "true-false" && (isEnglishQuestion || isSwahiliQuestion))} style={[styles.answerText, darkTheme && styles.darkText]}>{questionType === "image-choice" ? (option?.text?.trim() || "") : answer}</AppText> : null}
                  {(showCorrect || showRevealedCorrect) ? <Image source={require("../assets/correct2.png")} style={styles.answerCheckImage} resizeMode="contain" /> : null}
                  {(showWrong || showRevealedWrong) ? <AppText style={[styles.answerCheck, styles.answerWrongMark]}>×</AppText> : null}
                </Pressable>
              </Animated.View>
            );
          })}
        </View>

        {localFeedback ? <View style={[styles.feedbackBox, localFeedback.correct ? styles.feedbackCorrect : styles.feedbackWrong]}><AppText style={styles.feedbackText}>{localFeedback.correct ? "Correct!" : "Not correct"}</AppText></View> : answerRevealed ? <View style={[styles.feedbackBox, styles.feedbackCorrect]}><AppText style={styles.feedbackText}>Correct answer</AppText></View> : null}
        {!localFeedback && !answeredIds.includes(question.id) && hasCorrectAnswer ? <Pressable
          accessibilityRole="button"
          onPress={() => { playPressSound(); setAnswerRevealed(true); }}
          style={[styles.showAnswerButton, darkTheme && styles.darkCard]}
        ><AppText style={styles.showAnswerText}>Show answer</AppText></Pressable> : null}
        {error ? <View style={styles.errorBox}><AppText style={styles.error}>{error}</AppText><Pressable disabled={saving} onPress={() => { playPressSound(); setError(""); setSelectedOptionIndex(null); setSelectionKey((key) => key + 1); }}><AppText style={styles.retry}>Try again</AppText></Pressable></View> : null}
        {advancing ? <AppText style={styles.wait}>{index + 1 >= payload.questions.length ? "Great job!" : "Next question..."}</AppText> : null}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f8c25a" },
  darkSafe: { backgroundColor: "#111827" }, darkCard: { backgroundColor: "#1f2937", borderColor: "rgba(148,163,184,0.3)" }, darkText: { color: "#f8fafc" }, darkMutedText: { color: "#cbd5e1" }, darkLetter: { backgroundColor: "#374151", color: "#e5e7eb" },
  screen: { flex: 1, width: "100%", maxWidth: 720, alignSelf: "center", paddingHorizontal: 18, paddingTop: 8, paddingBottom: 10 },
  loading: { flex: 1, backgroundColor: "#f8c25a", justifyContent: "center", alignItems: "center", gap: 20, padding: 24 },
  topRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
  close: { width: 46, height: 46, borderRadius: 16, backgroundColor: "#fff4d0", borderWidth: 1.5, borderColor: "#e8b84b", alignItems: "center", justifyContent: "center" },
  closeText: { fontFamily: "FredokaMedium", fontSize: 32, lineHeight: 35, color: "#503617", marginTop: -3 },
  progressWrap: { flex: 1 },
  progressLabelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  progress: { fontFamily: "FredokaBold", fontSize: 15, color: "#503617" },
  progressPercent: { fontFamily: "FredokaMedium", fontSize: 13, color: "#6b4a28" },
  track: { width: "100%", height: 9, backgroundColor: "rgba(80,54,23,0.15)", borderRadius: 8, marginTop: 8, overflow: "hidden" },
  fill: { height: "100%", backgroundColor: "#37875e", borderRadius: 8 },
  questionScroll: { flex: 1 },
  questionContent: { paddingBottom: 28, gap: 12 },
  questionCard: { width: "100%", maxWidth: 560, alignSelf: "center", backgroundColor: "#fffaf0", borderWidth: 1.5, borderColor: "#efd58f", borderRadius: 24, padding: 20, marginBottom: 2 },
  questionMeta: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  questionNumber: { maxWidth: "100%", flexShrink: 1, color: "#478943", backgroundColor: "#e8f3df", overflow: "hidden", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, fontFamily: "FredokaBold", letterSpacing: 0.6, fontSize: 11 },
  questionMedia: { width: "100%", height: 170, marginBottom: 14 },
  zoomedPracticeImage: { transform: [{ scale: 2.5 }], zIndex: 20, elevation: 20 },
  compactQuestionMedia: { height: 110, marginBottom: 10 },
  leadingImageRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", marginBottom: 10 },
  leadingQuestionImage: { width: 76, height: 76, marginRight: 6 },
  questionTextFlow: { width: "100%", flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", marginTop: 2 },
  equationRow: { width: "100%", flexDirection: "row", flexWrap: "nowrap", alignItems: "center", justifyContent: "center", marginTop: 2, minHeight: 76 },
  equationImage: { width: 64, height: 64, flexShrink: 0, marginHorizontal: 4 },
  equationText: { color: "#44331f", fontFamily: "FredokaBold", includeFontPadding: false, flexShrink: 0, textAlign: "center", marginHorizontal: 2 },
  inlineQuestionImage: { width: 38, height: 38, marginHorizontal: 2, marginVertical: 2 },
  questionTextPart: { color: "#44331f", fontFamily: "FredokaBold", includeFontPadding: false, textAlign: "center", textAlignVertical: "top", flexShrink: 1 },
  questionText: { width: "100%", color: "#44331f", fontFamily: "FredokaBold", fontSize: 23, lineHeight: 30, marginTop: 2, includeFontPadding: false, textAlign: "center", textAlignVertical: "top", flexShrink: 1 },
  answerList: { width: "100%", maxWidth: 560, alignSelf: "center", gap: 9 },
  answerButton: { minHeight: 58, flexDirection: "row", alignItems: "center", paddingHorizontal: 13, paddingVertical: 10, borderRadius: 17, borderWidth: 1.5, borderColor: "#eddfbd", backgroundColor: "#ffffff" },
  answerPressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  answerDisabled: { opacity: 0.68 },
  correctAnswer: { borderColor: "#68a765", backgroundColor: "#edf7e9" },
  wrongAnswer: { borderColor: "#d98270", backgroundColor: "#fff0eb" },
  answerLetter: { width: 32, height: 32, borderRadius: 11, overflow: "hidden", paddingTop: 6, marginRight: 11, textAlign: "center", backgroundColor: "#f5eedf", color: "#715d3d", fontFamily: "FredokaBold", fontSize: 13 },
  answerLetterActive: { backgroundColor: "#d8ebd1", color: "#286544" },
  answerImage: { width: 36, height: 36, marginRight: 4 },
  answerImageGroup: { flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  answerText: { flex: 1, color: "#44331f", fontFamily: "FredokaMedium", fontSize: 16 },
  answerCheckImage: { width: 23, height: 23, marginLeft: 8 },
  answerCheck: { fontSize: 20, color: "#37875e", fontFamily: "FredokaBold", marginLeft: 8 },
  answerWrongMark: { color: "#c95a43" },
  feedbackBox: { width: "100%", maxWidth: 560, alignSelf: "center", borderRadius: 16, paddingHorizontal: 14, paddingVertical: 13, marginTop: 2 },
  feedbackCorrect: { backgroundColor: "#e8f3df", borderColor: "#c8dfbd", borderWidth: 1 },
  feedbackWrong: { backgroundColor: "#fff0eb", borderColor: "#efd0c8", borderWidth: 1 },
  showAnswerButton: { alignSelf: "center", borderRadius: 14, borderWidth: 1, borderColor: "#d9c79e", backgroundColor: "#fff7df", paddingHorizontal: 18, paddingVertical: 10 },
  showAnswerText: { color: "#654d2d", fontFamily: "FredokaMedium", fontSize: 15 },
  feedbackText: { color: "#503617", fontFamily: "FredokaMedium", fontSize: 14, textAlign: "center" },
  errorBox: { alignSelf: "center", width: "100%", maxWidth: 560, backgroundColor: "#fff1ef", borderRadius: 16, padding: 14, marginTop: 2, borderColor: "#e8b6ad", borderWidth: 1 },
  error: { fontFamily: "FredokaMedium", color: "#873d31", fontSize: 15, textAlign: "center" },
  retry: { fontFamily: "FredokaBold", color: "#478943", fontSize: 16, textAlign: "center", marginTop: 7 },
  wait: { alignSelf: "center", fontFamily: "FredokaBold", fontSize: 17, color: "#503617", marginTop: 4 },
  done: { fontFamily: "FredokaBold", fontSize: 17, color: "#478943" }
});
