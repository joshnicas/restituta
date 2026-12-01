import { useState } from "react";
import {
  Animated,
  Image,
  ImageSourcePropType,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import AppText from "../../app-text";
import QuestionImage from "../../question-type/question-image";

type AnswersProps = {
  answers?: string[];
  reveal?: Animated.Value;
  isWeb?: boolean;
  responsiveScale?: number;
  correctAnswer?: string;
  questionType?:
    | "multiple-choice"
    | "true-false"
    | "image-choice";
  answerImages?: any[];
  answerBoardSource?: ImageSourcePropType;
  onAnswer?: (isCorrect: boolean) => void;
  onAnswerSelected?: (answer: string, index: number) => void;
  serverFeedback?: boolean;
  mwanzaLayout?: boolean;
};

export default function Answers({
  answers = ["A", "B", "C"],
  reveal = new Animated.Value(1),
  isWeb = false,
  responsiveScale = 1,
  correctAnswer = undefined,
  questionType = "multiple-choice",
  answerImages,
  answerBoardSource,
  onAnswer = undefined,
  onAnswerSelected,
  serverFeedback = false,
  mwanzaLayout = false,
}: AnswersProps) {
  const { width } = useWindowDimensions();
  const mwanzaWeb = isWeb && mwanzaLayout;
  const compactWeb = isWeb && width <= 768;
  const gap = compactWeb ? -80 : isWeb ? -72 : 10;
  const [selected, setSelected] = useState<number | null>(null);
  const nativeAnswerWidth = 140;
  const nativeAnswerGap = width >= 500 ? 2 : -25;
  const nativeAnswerGroupWidth =
    answers.length * nativeAnswerWidth +
    Math.max(answers.length - 1, 0) * nativeAnswerGap;

  function handlePress(i: number) {
    if (selected !== null) return;
    const answer = answers[i];
    const isCorrect = correctAnswer
      ? answer.toLowerCase() === correctAnswer.toLowerCase()
      : false;
    setSelected(i);
    onAnswerSelected?.(answer, i);
    if (onAnswer) onAnswer(isCorrect);
  }

  const answerValues = answers.map((answer) =>
    answer.toLowerCase() === "true"
      ? "True"
      : answer.toLowerCase() === "false"
        ? "False"
        : answer,
  );
  const hasLongTextAnswer =
    questionType === "multiple-choice" &&
    answers.some((answer) => (answer.match(/[a-z]/gi) ?? []).length > 5);

  if (questionType === "true-false") {
    return (
      <View
        style={[
          styles.trueFalseContainer,
          isWeb && styles.trueFalseContainerWeb,
          compactWeb && !mwanzaWeb && styles.compactWebRowGap,
          compactWeb && !mwanzaWeb && styles.compactWebTrueFalseShift,
          mwanzaWeb && styles.mwanzaChoiceRow,
        ]}
      >
        {answerValues.map((answer, index) => {
          const isSelected = selected === index;
          const isCorrect =
            correctAnswer &&
            answer.toLowerCase() === correctAnswer.toLowerCase();
          const showCorrect = isSelected && isCorrect;
          const showWrong = isSelected && !isCorrect && (!serverFeedback || correctAnswer !== undefined);

          return (
            <Animated.View
              key={`${answer}-${index}`}
              style={{
                opacity: reveal,
                position: mwanzaWeb ? "relative" : undefined,
                top: mwanzaWeb ? 0 : undefined,
                marginTop: mwanzaWeb ? 0 : undefined,
                marginLeft: mwanzaWeb ? 0 : compactWeb && index > 0 ? -20 : 0,
                transform: [
                  { scale: (mwanzaWeb ? 1 : compactWeb ? 0.82 : 1) * responsiveScale },
                  {
                    translateY: reveal.interpolate({
                      inputRange: [0, 1],
                      outputRange: [26, 0],
                    }),
                  },
                ],
              }}
            >
              <Pressable
                onPress={() => handlePress(index)}
                style={({ pressed }) => [
                  styles.trueFalseButton,
                  isWeb && styles.trueFalseButtonWeb,
                  (pressed || selected !== null) && { opacity: 0.9 },
                ]}
                disabled={selected !== null}
              >
                <Image
                  source={
                    answerBoardSource ??
                    require("../../../assets/lands/kilimanjaro/answer-board.png")
                  }
                  style={styles.trueFalseBoard}
                  resizeMode="contain"
                />
                <AppText translate={false} style={styles.answerText}>{answer}</AppText>
                {showCorrect && (
                  <Image
                    source={require("../../../assets/lands/kilimanjaro/correct.png")}
                    style={styles.feedbackImage}
                    resizeMode="contain"
                  />
                )}
                {showWrong && (
                  <Image
                    source={require("../../../assets/lands/kilimanjaro/wrong.png")}
                    style={styles.feedbackImage}
                    resizeMode="contain"
                  />
                )}
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
    );
  }

  if (questionType === "image-choice") {
    const imageOptions =
      answerImages && answerImages.length ? answerImages : [];

    return (
      <View
        style={[
          styles.imageChoiceContainer,
          isWeb && styles.imageChoiceContainerWeb,
          compactWeb && !mwanzaWeb && styles.compactWebImageChoiceGap,
          compactWeb && !mwanzaWeb && styles.compactWebImageChoiceShift,
          mwanzaWeb && styles.mwanzaChoiceRow,
        ]}
      >
        {answers.map((answer, index) => {
          const optionImages = imageOptions[index] as Array<{ uri: string }> | undefined;
          const imageCount = optionImages?.length ?? 0;
          const imageSize = imageCount === 1 ? 92 : imageCount === 2 ? 64 : imageCount <= 4 ? 46 : imageCount <= 6 ? 36 : imageCount <= 12 ? 30 : imageCount <= 20 ? 24 : imageCount <= 30 ? 18 : 14;
          const isSelected = selected === index;
          const isCorrect = correctAnswer
            ? answer.toLowerCase() === correctAnswer.toLowerCase()
            : false;
          const showCorrect = isSelected && isCorrect;
          const showWrong = isSelected && !isCorrect && (!serverFeedback || correctAnswer !== undefined);

          return (
            <Animated.View
              key={`${answer}-${index}`}
              style={{
                opacity: reveal,
                position: mwanzaWeb ? "relative" : undefined,
                marginLeft: mwanzaWeb ? 0 : compactWeb && index > 0 ? -25 : 0,
                transform: [
                  { scale: (mwanzaWeb ? 1 : compactWeb ? 0.82 : 1) * responsiveScale },
                  {
                    translateY: reveal.interpolate({
                      inputRange: [0, 1],
                      outputRange: [26, 0],
                    }),
                  },
                ],
              }}
            >
              <Pressable
                onPress={() => handlePress(index)}
                style={({ pressed }) => [
                  styles.imageChoiceButton,
                  isWeb && styles.imageChoiceButtonWeb,
                  (pressed || selected !== null) && { opacity: 0.9 },
                ]}
                disabled={selected !== null}
              >
                {optionImages?.length ? <View style={styles.answerImageGroup}>
                  {optionImages.map((source, imageIndex) => <QuestionImage key={`${answer}-image-${imageIndex}`} source={source} style={{ width: imageSize, height: imageSize }} resizeMode="contain" />)}
                </View> : null}
                {showCorrect && (
                  <Image
                    source={require("../../../assets/lands/kilimanjaro/correct.png")}
                    style={styles.feedbackImage}
                    resizeMode="contain"
                  />
                )}
                {showWrong && (
                  <Image
                    source={require("../../../assets/lands/kilimanjaro/wrong.png")}
                    style={styles.feedbackImage}
                    resizeMode="contain"
                  />
                )}
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
    );
  }

  if (hasLongTextAnswer) {
    return (
      <View
        style={[
          styles.longAnswerContainer,
          isWeb && styles.longAnswerContainerWeb,
          compactWeb && !mwanzaWeb && styles.compactWebLongAnswerGap,
          compactWeb && !mwanzaWeb && styles.compactWebLongAnswerShift,
          mwanzaWeb && styles.mwanzaChoiceRow,
        ]}
      >
        {answers.map((answer, index) => {
          const isSelected = selected === index;
          const isCorrect = correctAnswer
            ? answer.toLowerCase() === correctAnswer.toLowerCase()
            : false;
          const showCorrect = isSelected && isCorrect;
          const showWrong = isSelected && !isCorrect && (!serverFeedback || correctAnswer !== undefined);

          return (
            <Animated.View
              key={`${answer}-${index}`}
              style={{
                opacity: reveal,
                position: mwanzaWeb ? "relative" : undefined,
                transform: [
                  { scale: (mwanzaWeb ? 1 : compactWeb ? 0.82 : 1) * responsiveScale },
                  {
                    translateY: reveal.interpolate({
                      inputRange: [0, 1],
                      outputRange: [14, 0],
                    }),
                  },
                ],
              }}
            >
              <Pressable
                accessibilityRole="button"
                disabled={selected !== null}
                onPress={() => handlePress(index)}
                style={({ pressed }) => [
                  styles.longAnswerButton,
                  showCorrect && styles.longAnswerCorrect,
                  showWrong && styles.longAnswerWrong,
                  pressed && styles.longAnswerPressed,
                  selected !== null && !showCorrect && !showWrong && styles.longAnswerDisabled,
                ]}
              >
                <AppText style={styles.longAnswerLetter}>
                  {String.fromCharCode(65 + index)}
                </AppText>
                <AppText translate={false} style={styles.longAnswerText}>
                  {answer}
                </AppText>
                {showCorrect || showWrong ? (
                  <AppText
                    style={[
                      styles.longAnswerMark,
                      showWrong && styles.longAnswerWrongMark,
                    ]}
                  >
                    {showCorrect ? "✓" : "×"}
                  </AppText>
                ) : null}
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        isWeb && styles.webContainer,
        compactWeb && !mwanzaWeb && styles.compactWebAnswerShift,
        mwanzaWeb && styles.mwanzaChoiceRow,
      ]}
    >
      {answers.map((answer, index) => {
        const isSelected = selected === index;
        const isCorrect = correctAnswer
          ? answer.toLowerCase() === correctAnswer.toLowerCase()
          : false;
        const showCorrect = isSelected && isCorrect;
        const showWrong = isSelected && !isCorrect && (!serverFeedback || correctAnswer !== undefined);

        return (
          <Animated.View
            key={`${answer}-${index}`}
            style={[
              styles.answerSlot,
              isWeb && styles.webAnswerSlot,
              {
                opacity: reveal,
                position: mwanzaWeb ? "relative" : "absolute",
                top: mwanzaWeb ? undefined : undefined,
                marginTop: mwanzaWeb ? 0 : undefined,
                transform: mwanzaWeb
                  ? [
                      { scale: responsiveScale },
                      {
                        translateY: reveal.interpolate({
                          inputRange: [0, 1],
                          outputRange: [26, 0],
                        }),
                      },
                    ]
                  : [
                      { scale: (compactWeb ? 0.82 : 1) * responsiveScale },
                      {
                        translateY: reveal.interpolate({
                          inputRange: [0, 1],
                          outputRange: [26, 0],
                        }),
                      },
                      { translateX: isWeb ? index * (140 + gap) : 0 },
                    ],
                left: mwanzaWeb
                  ? undefined
                  : isWeb ? undefined : "50%",
                marginLeft: mwanzaWeb
                  ? 0
                  : isWeb
                    ? 0
                    : -nativeAnswerGroupWidth / 2 +
                      index * (nativeAnswerWidth + nativeAnswerGap),
                bottom: mwanzaWeb ? undefined : isWeb ? undefined : -30 + index * 2,
                right: isWeb && !mwanzaWeb ? 140 + (2 - index) * (140 + gap) : undefined,
              },
            ]}
          >
            <Pressable
              onPress={() => handlePress(index)}
              style={({ pressed }) => [
                styles.pressable,
                (pressed || selected !== null) && { opacity: 0.85 },
              ]}
              disabled={selected !== null}
            >
              <Image
                source={
                  answerBoardSource ??
                  require("../../../assets/lands/kilimanjaro/answer-board.png")
                }
                style={styles.answerBoard}
                resizeMode="contain"
              />
              <AppText translate={false} style={styles.answerText}>{answer}</AppText>
              {showCorrect && (
                <Image
                  source={require("../../../assets/lands/kilimanjaro/correct.png")}
                  style={styles.feedbackImage}
                  resizeMode="contain"
                />
              )}
              {showWrong && (
                <Image
                  source={require("../../../assets/lands/kilimanjaro/wrong.png")}
                  style={styles.feedbackImage}
                  resizeMode="contain"
                />
              )}
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 100,
    zIndex: 20,
    display: "flex",
    justifyContent: "space-between",
  },
  answerSlot: {
    position: "absolute",
    width: 140,
    height: 106,
    alignItems: "center",
    bottom: 70,
  },
  webAnswerSlot: {
    width: 180,
    height: 106,
    top: "50%",
    marginTop: -53,
  },
  webContainer: {
    top: 0,
    bottom: 0,
  },
  mwanzaChoiceRow: {
    position: "absolute",
    top: "65%",
    left: 0,
    right: 0,
    bottom: undefined,
    width: undefined,
    height: undefined,
    marginTop: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 24,
  },
  compactWebAnswerShift: {
    transform: [{ translateX: 55 }, { translateY: 240 }],
  },
  compactWebTrueFalseShift: {
    transform: [{ translateX: 100 }, { translateY: 240 }],
  },
  compactWebImageChoiceShift: {
    transform: [{ translateX: 30 }, { translateY: 240 }],
  },
  compactWebLongAnswerShift: {
    transform: [{ translateX: 190 }, { translateY: 370 }],
  },
  compactWebRowGap: {
    gap: 0,
  },
  compactWebImageChoiceGap: {
    gap: 0,
  },
  compactWebLongAnswerGap: {
    gap: 6,
  },
  answerBoard: {
    position: "absolute",
    width: "100%",
    height: "100%",

  },
  answerText: {
    position: "relative",
    zIndex: 1,
    color: "#fff",
    fontSize: 24,
    fontFamily: "FredokaBold",
    textShadowColor: "rgba(0,0,0,0.35)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  pressable: {
    position: "absolute",
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  feedback: {
    position: "absolute",
    right: 8,
    top: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 5,
  },
  feedbackCorrect: {
    backgroundColor: "#2ecc71",
  },
  feedbackWrong: {
    backgroundColor: "#e74c3c",
  },
  feedbackText: {
    color: "#fff",
    fontSize: 18,
    lineHeight: 20,
  },
  feedbackImage: {
    position: "absolute",
    right: 20,
    top: 30,
    width: 28,
    height: 28,
    zIndex: 5,
    backgroundColor: "white",
    borderRadius: 14,
  },
  trueFalseContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 70,
    flexDirection: "row",
    justifyContent: "center",
    gap: 18,
    zIndex: 20,
  },
  trueFalseContainerWeb: {
    left: "auto",
    right: 70,
    width: 378,
    top: "50%",
    bottom: undefined,
    marginTop: -47,
    justifyContent: "flex-start",
    gap: 3,
  },
  trueFalseButton: {
    width: 150,
    height: 92,
    alignItems: "center",
    justifyContent: "center",
  },
  trueFalseButtonWeb: {
    width: 180,
    height: 94,
  },
  trueFalseBoard: {
    position: "absolute",
    width: "100%",
    height: "100%",
  },
  imageChoiceContainer: {
    position: "absolute",
    right: 20,
    gap: 5,
    bottom: 58,
    flexDirection: "row",
    justifyContent: "center",
    zIndex: 20,
  },
  imageChoiceContainerWeb: {
    right: 10,
    top: "50%",
    bottom: undefined,
    marginTop: -100,
    gap: 3,
  },
  imageChoiceButton: {
    width: 108,
    height: 190,

    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.96)",
    borderWidth: 3,
    borderColor: "#f3d789",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  imageChoiceButtonWeb: {
    width: 150,
    height: 200,
  },
  imageChoiceBoard: {
    position: "absolute",
    width: "100%",
    height: "100%",
  },
  imageChoiceOption: {
    zIndex: 1,
  },
  answerImageGroup: { maxWidth: "100%", maxHeight: 168, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center" },
  longAnswerContainer: {
    position: "absolute",
    left: "6%",
    right: "6%",
    bottom: 56,
    gap: 8,
    zIndex: 20,
  },
  longAnswerContainerWeb: {
    left: "auto",
    right: 100,
    top: "50%",
    bottom: undefined,
    width: 360,
    marginTop: -90,
  },
  longAnswerButton: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "#f4b942",
    backgroundColor: "rgba(255, 244, 208, 0.96)",
  },
  longAnswerLetter: {
    width: 30,
    height: 30,
    marginRight: 10,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#f4b942",
    color: "#503617",
    fontFamily: "FredokaBold",
    fontSize: 14,
    lineHeight: 30,
    textAlign: "center",
  },
  longAnswerText: {
    flex: 1,
    flexShrink: 1,
    color: "#503617",
    fontFamily: "FredokaMedium",
    fontSize: 16,
    lineHeight: 21,
    textAlign: "left",
  },
  longAnswerMark: {
    marginLeft: 8,
    color: "#37875e",
    fontFamily: "FredokaBold",
    fontSize: 20,
  },
  longAnswerCorrect: {
    borderColor: "#68a765",
    backgroundColor: "#edf7e9",
  },
  longAnswerWrong: {
    borderColor: "#d98270",
    backgroundColor: "#fff0eb",
  },
  longAnswerWrongMark: {
    color: "#c95a43",
  },
  longAnswerPressed: {
    opacity: 0.86,
  },
  longAnswerDisabled: {
    opacity: 0.8,
  },
});
