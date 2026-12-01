import AsyncStorage from "@react-native-async-storage/async-storage";
import { getDeviceId, persistAuthResponse, refreshAccessToken } from "./auth-session";
import { API_BASE } from "./config";
import { getKidoLanguage, type KidoLanguage } from "./language-preferences";
import type { SelectedPlayer } from "./selected-player";

type RequestOptions = {
  method?: string;
  body?: any;
  token?: string;
  headers?: Record<string, string>;
};

async function safeFetch(url: string, options: RequestInit): Promise<Response> {
  try {
    return await fetch(url, options);
  } catch (err) {
    // Network-level failure (no connection, server unreachable, DNS failure, etc.)
    throw new Error("Unable to connect. Please check your internet connection and try again.");
  }
}

async function request<T = any>(
  path: string,
  opts: RequestOptions = {},
): Promise<T> {
  const url = `${API_BASE}${path}`;
  const { method = "GET", body, token, headers = {} } = opts;

  const fetchOptions: RequestInit = {
    method,
    headers: {
      Accept: "application/json",
      ...(headers || {}),
    },
  };

  // Attach body
  if (body !== undefined && body !== null) {
    // Allow FormData passthrough
    if (body instanceof FormData) {
      fetchOptions.body = body as any;
    } else {
      fetchOptions.headers = {
        ...(fetchOptions.headers as Record<string, string>),
        "Content-Type": "application/json",
      };
      fetchOptions.body = JSON.stringify(body);
    }
  }

  if (token) {
    (fetchOptions.headers as Record<string, string>)["Authorization"] =
      `Bearer ${token}`;
  }

  let res = await safeFetch(url, fetchOptions);
  const isSessionEndpoint = path === "/users/login" || path === "/users/register" || path === "/users/refresh";
  if (res.status === 401 && token && !isSessionEndpoint) {
    const refreshed = await refreshAccessToken().catch(() => null);
    if (refreshed) {
      (fetchOptions.headers as Record<string, string>)["Authorization"] = `Bearer ${refreshed}`;
      res = await safeFetch(url, fetchOptions);
    }
  }

  if (res.status === 204) return null as unknown as T;

  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const message = typeof data === "object" && data?.message ? data.message : `Request failed: ${res.status}`;
    throw Object.assign(new Error(message), { status: res.status, data });
  }
  return data as T;
}

// Public API helpers
export { request };
export const getPlayers = () => request("/players");
export const getUsers = (query?: { page?: number; limit?: number }) => {
  if (!query) return request("/users");
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  return request(`/users?${params.toString()}`);
};
export const getUserMe = (token: string) => request("/users/me", { token });
export const deleteUserAccount = (token: string) =>
  request<{ message?: string }>("/users/account", { method: "DELETE", token });
export type SubscriptionPlan = { id: string; code: string; name: string; price: number; currency: string; duration: number; durationUnit: "MONTH" };
export type PaymentStatus = "CREATED" | "PENDING" | "COMPLETED" | "FAILED" | "CANCELLED" | "EXPIRED" | "AMOUNT_MISMATCH";
export const getSubscriptionPlans = () => request<SubscriptionPlan[]>("/subscription/plans");
export const getMySubscription = (token: string) => request<{
  hasActiveSubscription: boolean;
  subscription: null | { id: string; plan: string; planName: string; duration: number; status: string; startedAt: string; expiresAt: string };
  trial: null | { startedAt: string; expiresAt: string; isActive: boolean };
}>("/subscription/me", { token });
export const createSubscriptionPayment = (planId: string, phoneNumber: string, token: string) =>
  request<{ paymentId: string; status: PaymentStatus; message: string }>("/subscription/pay", { method: "POST", body: { planId, phoneNumber }, token });
export const getSubscriptionPayment = (paymentId: string, token: string) =>
  request<{ paymentId: string; status: PaymentStatus; message?: string; phoneNumber?: string; subscription?: { status: string; expiresAt: string } }>(`/subscription/payments/${encodeURIComponent(paymentId)}`, { token });
export const getOpenSubscriptionPayment = (token: string) =>
  request<{ payment: null | { paymentId: string; status: "CREATED" | "PENDING"; phoneNumber: string } }>("/subscription/payments/current", { token });
export const cancelSubscriptionPayment = (paymentId: string, token: string) =>
  request<{ paymentId: string; status: PaymentStatus; message?: string }>(`/subscription/payments/${encodeURIComponent(paymentId)}/cancel`, { method: "POST", token });
export const updateUserLanguage = (language: KidoLanguage, token: string) =>
  request("/users/me/language", { method: "PATCH", body: { language }, token });
export const getUserById = (id: string | number, token?: string) =>
  request(`/users/${id}`, { token });
export const updateUserAccount = (
  body: { userID?: string; email?: string; phoneNumber?: string | null; DoB?: string; gradeId?: number; schoolCode?: string | null; selectedPlayer?: SelectedPlayer },
  token: string,
) => request("/users/account", { method: "PUT", body, token });

export type SchoolOption = {
  schoolCode: string;
  name: string;
  district: string;
  region: string;
  territory?: SchoolTerritory;
};

export type SchoolTerritory = "mainland" | "zanzibar";

export type Song = {
  id: number;
  title: string;
  subtitle: string | null;
  mediaType: "AUDIO" | "VIDEO";
  url: string;
  duration: string | null;
  sortOrder: number;
  active: boolean;
};

export const getSongs = () =>
  request<{ success: true; songs: Song[] }>("/songs");

export const getSchoolRegions = (territory: SchoolTerritory = "mainland") =>
  request<{ success: true; regions: string[] }>(`/schools/regions?territory=${territory}`);
export const getSchoolDistricts = (region: string, territory: SchoolTerritory = "mainland") =>
  request<{ success: true; districts: string[] }>(
    `/schools/districts?region=${encodeURIComponent(region)}&territory=${territory}`,
  );
export const getSchoolByCode = (schoolCode: string, territory: SchoolTerritory = "mainland") =>
  request<{ success: true; school: SchoolOption }>(
    `/schools/${encodeURIComponent(schoolCode)}?territory=${territory}`,
  );
export const searchSchools = (query: {
  search?: string;
  region?: string;
  district?: string;
  territory?: SchoolTerritory;
  page?: number;
  limit?: number;
}) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  return request<{
    success: true;
    schools: SchoolOption[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }>(`/schools?${params.toString()}`);
};

export type TeacherTerritory = "MAINLAND" | "ZANZIBAR";
export type TeacherSchool = { schoolCode: string; territory: TeacherTerritory; name?: string };
export type TeacherPupil = {
  id: string;
  userID: string;
  grade: { id: number; name: string } | null;
  xp?: number;
  rank?: number;
  stars?: number;
  currentStreak?: number;
  lastActivityDate?: string | null;
  levelsStarted?: number;
  levelsCompleted?: number;
};
export type TeacherAccount = { id: string; name: string; email: string; schoolCode: string | null; territory: TeacherTerritory | null };
export const registerTeacher = (body: { name: string; email: string; password: string }) =>
  request<{ token: string; teacher: TeacherAccount }>("/teachers/register", { method: "POST", body });
export const loginTeacher = (email: string, password: string) =>
  request<{ token: string; teacher: TeacherAccount }>("/teachers/login", { method: "POST", body: { email, password } });
export const getTeacherMe = (token: string) => request<{ teacher: TeacherAccount }>("/teachers/me", { token });
export const setTeacherSchool = (token: string, school: { schoolCode: string; territory: TeacherTerritory }) =>
  request<{ teacher: TeacherAccount; schools: TeacherSchool[] }>("/teachers/school", { method: "PATCH", token, body: school });
export const getTeacherSchools = (token: string) =>
  request<{ schools: TeacherSchool[] }>("/teachers/schools", { token });
export const selectTeacherSchool = (token: string, school: TeacherSchool) =>
  request<{ teacher: TeacherAccount }>("/teachers/schools/active", {
    method: "PATCH",
    token,
    body: { schoolCode: school.schoolCode, territory: school.territory },
  });
export const removeTeacherSchool = (token: string, school: TeacherSchool) =>
  request<{ teacher: TeacherAccount; schools: TeacherSchool[] }>("/teachers/schools", {
    method: "DELETE",
    token,
    body: { schoolCode: school.schoolCode, territory: school.territory },
  });
export const getTeacherGrades = (token: string) => request<{ grades: Array<{ id: number; name: string; code: string; level: number }> }>("/teachers/grades", { token });
export const getTeacherCandidates = (token: string, query: { search?: string; gradeId?: number; page?: number; limit?: number }) => {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => { if (value !== undefined && value !== "") params.set(key, String(value)); });
  return request<{ students: TeacherPupil[]; total: number; page: number; totalPages: number }>(`/teachers/candidates?${params.toString()}`, { token });
};
export const getTeacherRoster = (token: string, page = 1, gradeId?: number) => {
  const params = new URLSearchParams({ page: String(page), limit: "100" });
  if (gradeId) params.set("gradeId", String(gradeId));
  return request<{ students: TeacherPupil[]; total: number; page: number; totalPages: number }>(`/teachers/roster?${params.toString()}`, { token });
};
export const addTeacherPupils = (token: string, studentIds: string[]) =>
  request<{ added: number }>("/teachers/roster", { method: "POST", body: { studentIds: studentIds.map(Number) }, token });
export const addAllTeacherPupils = (token: string) =>
  request<{ added: number; total: number }>("/teachers/roster/all", { method: "POST", token });
export const removeTeacherPupil = (token: string, studentId: string) =>
  request("/teachers/roster/" + encodeURIComponent(studentId), { method: "DELETE", token });
export const getTeacherPupilPerformance = (token: string, studentId: string) =>
  request<{ student: TeacherPupil & { levels: Array<{ subject: string; name: string; levelNumber: number; requiredPoints: number; bestScore: number; attempts: number; completed: boolean; completedAt: string | null }> } }>(`/teachers/roster/${encodeURIComponent(studentId)}`, { token });

export type TeacherClass = { id: string; name: string; pupilCount: number; createdAt: string };
export type TeacherClassPupil = {
  id: string;
  type: "account";
  accountId?: string;
  name: string;
  userID: string;
  schoolCode: string | null;
  schoolName: string | null;
  grade: { id: number; name: string } | null;
  xp: number | null;
  stars: number | null;
  currentStreak: number | null;
  lastActivityDate: string | null;
  levelsCompleted: number | null;
  rank: number | null;
};
export type TeacherClassCandidate = {
  id: string;
  userID: string;
  schoolCode: string | null;
  schoolName: string | null;
  grade: { id: number; name: string } | null;
};
export const getTeacherClasses = (token: string) =>
  request<{ classes: TeacherClass[] }>("/teachers/classes", { token });
export const createTeacherClass = (token: string, name: string) =>
  request<{ classRoom: Omit<TeacherClass, "pupilCount"> }>("/teachers/classes", { method: "POST", token, body: { name } });
export const deleteTeacherClass = (token: string, classId: string) =>
  request(`/teachers/classes/${encodeURIComponent(classId)}`, { method: "DELETE", token });
export const getTeacherClassPupils = (token: string, classId: string) =>
  request<{ classRoom: { id: string; name: string }; pupils: TeacherClassPupil[] }>(`/teachers/classes/${encodeURIComponent(classId)}/pupils`, { token });
export const searchTeacherClassCandidates = (token: string, classId: string, query: { search?: string; schoolName?: string; gradeId?: number; page?: number; limit?: number }) => {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => { if (value !== undefined && value !== "") params.set(key, String(value)); });
  return request<{ students: TeacherClassCandidate[]; total: number; page: number; totalPages: number }>(`/teachers/classes/${encodeURIComponent(classId)}/candidates?${params.toString()}`, { token });
};
export const addTeacherClassStudents = (token: string, classId: string, studentIds: string[]) =>
  request<{ added: number }>(`/teachers/classes/${encodeURIComponent(classId)}/pupils/accounts`, { method: "POST", token, body: { studentIds: studentIds.map(Number) } });
export const removeTeacherClassPupil = (token: string, classId: string, membershipId: string) =>
  request(`/teachers/classes/${encodeURIComponent(classId)}/pupils/${encodeURIComponent(membershipId)}`, { method: "DELETE", token });

let loginInFlight: { key: string; promise: Promise<any> } | null = null;
export const postAuthLogin = async (body: {
  userID?: string;
  identifier?: string;
  password?: string;
}) => {
  const key = `${body.identifier ?? body.userID ?? ""}\u0000${body.password ?? ""}`;
  if (loginInFlight?.key === key) return loginInFlight.promise;
  const promise = (async () => {
    const deviceId = await getDeviceId();
    const result = await request<any>("/users/login", { method: "POST", body, headers: { "X-Device-ID": deviceId } });
    await persistAuthResponse(result);
    return result;
  })();
  loginInFlight = { key, promise };
  try { return await promise; }
  finally { if (loginInFlight?.promise === promise) loginInFlight = null; }
};

export const getCurrentAuthToken = async (): Promise<string | null> => {
  const storedToken = await AsyncStorage.getItem("kido.authToken");
  if (storedToken) return storedToken;

  const refreshedToken = await refreshAccessToken().catch(() => null);
  if (refreshedToken) return refreshedToken;

  const userID = await AsyncStorage.getItem("kido.userId");
  if (!userID) return null;
  try {
    const response = await postAuthLogin({ userID });
    const token = getAuthToken(response);
    return token ? String(token) : null;
  } catch {
    return null;
  }
};

export const getAuthToken = (response: any) =>
  response?.token ??
  response?.accessToken ??
  response?.data?.token ??
  response?.data?.accessToken ??
  response?.user?.token ??
  response?.user?.accessToken;

export const postAuthRegister = async (body: {
  userID: string;
  email?: string;
  phoneNumber?: string;
  DoB?: string;
  gradeId?: number | null;
}) => {
  const deviceId = await getDeviceId();
  const result = await request<any>("/users/register", { method: "POST", body, headers: { "X-Device-ID": deviceId } });
  await persistAuthResponse(result);
  return result;
};

export const addUserPassword = (password: string, token: string) =>
  request<{ message: string }>("/users/me/password", {
    method: "PUT",
    body: { password },
    token,
  });

export const changeUserPassword = (currentPassword: string, newPassword: string, token: string) =>
  request<{ message: string }>("/users/me/password", {
    method: "PATCH",
    body: { currentPassword, newPassword },
    token,
  });

export type UserGameProfileInput = {
  userId: string | number;
  key?: string | null;
  xp: number;
  coins: number;
  stars: number;
  currentStreak: number;
  longestStreak: number;
};

export type UserGameProfileGenreStat = {
  genreId: string;
  genreName: string;
  xp: number;
  stars: number;
};

export type UserGameProfile = UserGameProfileInput & {
  genreStats?: UserGameProfileGenreStat[];
};

export const postUserGameProfile = (body: UserGameProfileInput) =>
  request("/profiles", { method: "POST", body });

export const getUserGameProfile = (userId: string | number) =>
  request<{ success: boolean; profile: UserGameProfile }>(`/profiles/me?userId=${userId}`);

export type LeaderboardEntry = {
  rank: number;
  userId: string;
  userID: string;
  profilePic: string | null;
  xp: number;
  stars: number;
  longestStreak: number;
  school?: SchoolOption | null;
};

export type LeaderboardResponse = {
  success: boolean;
  period: "week" | "month" | "overall";
  metric: "xp" | "stars" | "longestStreak";
  entries: LeaderboardEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export const getLeaderboard = (query: {
  period?: "week" | "month" | "overall";
  metric?: "xp" | "stars" | "longestStreak";
  page?: number;
  limit?: number;
  schoolCode?: string;
  region?: string;
}) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  return request<LeaderboardResponse>(`/leaderboards?${params.toString()}`);
};

export const getGradeLeaderboard = (gradeId: string | number, query: {
  period?: "week" | "month" | "overall";
  metric?: "xp" | "stars" | "longestStreak";
  page?: number;
  limit?: number;
}) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  return request<LeaderboardResponse>(`/leaderboards/grades/${encodeURIComponent(String(gradeId))}?${params.toString()}`);
};

export type StreakWeekDay = {
  date: string;
  day: string;
  complete: boolean;
};

export type HistoricalStreak = {
  startDate: string;
  endDate: string;
  days: number;
};

export type UserStreakResponse = {
  success: true;
  currentStreak: number;
  longestStreak: number;
  lastActivityDate: string | null;
  week: StreakWeekDay[];
  historicalStreaks: HistoricalStreak[];
};

export type QuestionAttemptInput = {
  questionId: number;
  isCorrect: boolean;
  pointsEarned?: number;
  coinsEarned?: number;
  timeTaken?: number;
  answerData?: Record<string, unknown>;
};

export type QuestionAttemptResponse = {
  success: true;
  message: string;
  attempt: {
    id: string;
    questionId: number;
    isCorrect: boolean;
    pointsEarned?: number;
    coinsEarned?: number;
    timeTaken?: number;
    answerData?: Record<string, unknown>;
    attemptedAt: string;
  };
  streak: {
    currentStreak: number;
    longestStreak: number;
    lastActivityDate: string | null;
  };
};

export const getMyStreak = (token: string) =>
  request<UserStreakResponse>("/users/me/streak", { token });

export const postQuestionAttempt = (
  body: QuestionAttemptInput,
  token: string,
) => request<QuestionAttemptResponse>("/attempts", { method: "POST", body, token });

export const getGrades = () => request("/grades");
export const getGradeSubjects = (gradeId: string | number) =>
  request(`/grades/${gradeId}/subjects`);
export const getGradeSubjectLevels = (gradeSubjectId: string | number) =>
  request(`/grade-subjects/${gradeSubjectId}/levels`);
export const getUserLevelProgress = (token: string) =>
  request("/progress", { token });
export const postUserLevelProgress = (body: Record<string, unknown>, token: string) =>
  request("/progress", { method: "POST", body, token });
export const updateUserLevelProgress = (levelId: string | number, body: Record<string, unknown>, token: string) =>
  request(`/progress/${levelId}`, { method: "PUT", body, token });

export type OptionImage = { url: string; count: number; order: number };
export type GameQuestionOption = { id: string; text?: string | null; image?: string | null; images?: OptionImage[]; audio?: string | null; isCorrect: boolean; order: number };
export type GameQuestionMedia = { id: string; type: "IMAGE" | "AUDIO"; url: string; altText?: string | null; order: number };
export type GameQuestion = {
  id: string;
  gameLevelId?: string | number;
  text: string;
  active?: boolean;
  timeLimit?: number | null;
  gameType: { code: string; name: string };
  topicId?: string | number | null;
  options: GameQuestionOption[];
  trueFalseAnswer?: boolean | null;
  media: GameQuestionMedia[];
};
export type LevelQuestionsResponse = { level: { id: string; levelNumber: number; name: string }; questions: GameQuestion[]; count: number };
export const getLevelQuestions = async (
  levelId: string | number,
  language?: KidoLanguage,
  limit?: number,
) => {
  const selectedLanguage = language ?? await getKidoLanguage();
  const limitParam = Number.isInteger(limit) && Number(limit) > 0 ? `&limit=${Number(limit)}` : "";
  return request<LevelQuestionsResponse>(`/levels/${levelId}/questions?language=${selectedLanguage}${limitParam}`);
};

export type PracticeMode = "QUICK" | "SUBJECT" | "MISTAKES";
export type PracticeOption = { id: string; text?: string | null; image?: string | null; images?: OptionImage[]; audio?: string | null; isCorrect: boolean; order: number };
export type PracticeQuestion = {
  id: string;
  text: string;
  image?: string | null;
  audio?: string | null;
  timeLimit?: number | null;
  gameType: { code: string; name: string };
  topicId?: string | number | null;
  trueFalseAnswer: boolean | null;
  options: PracticeOption[];
  media: GameQuestionMedia[];
};
export type PracticeSession = {
  id: string;
  mode: PracticeMode;
  subjectId: string | null;
  topicId: string | null;
  totalQuestions: number;
  answeredQuestions: number;
  correctAnswers: number;
  pointsEarned: number;
  starsEarned: number;
  completed: boolean;
  startedAt: string;
  completedAt: string | null;
};
export type PracticeStartInput = { mode: "QUICK" | "MISTAKES" } | { mode: "SUBJECT"; subjectId: string; topicId?: string };
export type PracticeHomeResponse = {
  success: true;
  hasActiveSubscription?: boolean;
  usedSections?: string[];
  streak: number;
  quickPractice: { available: boolean; questionCount: number };
  mistakes: { questionCount: number; topic: { name: string; accuracy: number } | null; hasWeakTopics: boolean };
  subjects: { id: string; name: string; code: string; icon: string | null; accuracy: number | null; questionsAnswered: number; swahiliName?: string }[];
  stats: { questionsAnswered: number; accuracy: number | null; pointsEarned: number; starsEarned: number };
};
export type PracticeSubject = { id: string | number; name: string; swahiliName?: string };
export type PracticeTopic = {
  id: string | number;
  subjectId?: string | number | null;
  subject?: PracticeSubject | null;
};
export type PracticeSubjectResponse = {
  success: true;
  hasActiveSubscription?: boolean;
  usedSections?: string[];
  subject: { id: string; name: string; code: string; icon: string | null; swahiliName?: string };
  topics: { id: string; name: string; accuracy: number | null; questionsAnswered: number }[];
};
export type PracticeStartResponse = { success: true; session: PracticeSession; questions: PracticeQuestion[]; answeredQuestionIds?: string[]; result?: PracticeCompleteResponse };
export type PracticeAnswerResponse = {
  success: true;
  correct: boolean;
  correctAnswer: string;
  pointsEarned: number;
  starsEarned: number;
  answeredQuestions: number;
  totalQuestions: number;
};
export type PracticeCompleteResponse = {
  success: true;
  totalQuestions: number;
  correctAnswers: number;
  accuracy: number;
  pointsEarned: number;
  starsEarned: number;
};
export type PracticeAnswerInput = { questionId: string; selectedOptionId?: string; answer?: boolean };

export const getPracticeHome = (token: string) => request<PracticeHomeResponse>("/practice", { token });
export const getPracticeTopic = (topicId: string | number) =>
  request<any>(`/topics/${encodeURIComponent(String(topicId))}`);
export const getPracticeSubject = (subjectId: string, token: string) =>
  request<PracticeSubjectResponse>(`/practice/subjects/${encodeURIComponent(subjectId)}`, { token });
export const postStartPractice = (body: PracticeStartInput, token: string) =>
  request<PracticeStartResponse>("/practice/start", { method: "POST", body, token });
export const getPracticeSession = (sessionId: string, token: string) =>
  request<PracticeStartResponse>(`/practice/${encodeURIComponent(sessionId)}`, { token });
export const postPracticeAnswer = (
  sessionId: string,
  body: PracticeAnswerInput,
  token: string,
) => request<PracticeAnswerResponse>(`/practice/${encodeURIComponent(sessionId)}/answer`, { method: "POST", body, token });
export const postCompletePractice = (sessionId: string, token: string, answers?: PracticeAnswerInput[]) =>
  request<PracticeCompleteResponse>(`/practice/${encodeURIComponent(sessionId)}/complete`, { method: "POST", body: answers ? { answers } : undefined, token });


export type Gift = {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  type: string;
  pointsAwarded: number;
  starsAwarded: number;
};

export type UserGift = {
  id: string;
  awardedAt: string;
  isViewed: boolean;
  gift: Gift;
};

export type UserGiftsResponse = {
  success: true;
  userGifts: UserGift[];
  total: number;
  newCount: number;
  page: number;
  limit: number;
  totalPages: number;
};

export const getUserGifts = (userId: string | number, token: string, page = 1, limit = 20) =>
  request<UserGiftsResponse>(`/users/${encodeURIComponent(String(userId))}/gifts?page=${page}&limit=${limit}`, { token });

export const getAllUserGifts = async (userId: string | number, token: string) => {
  const firstPage = await getUserGifts(userId, token, 1, 100);
  if (firstPage.totalPages <= 1) return firstPage.userGifts;
  const remaining = await Promise.all(
    Array.from({ length: firstPage.totalPages - 1 }, (_, index) =>
      getUserGifts(userId, token, index + 2, 100),
    ),
  );
  return [...firstPage.userGifts, ...remaining.flatMap((page) => page.userGifts)];
};

export const getUserGift = (userId: string | number, userGiftId: string, token: string) =>
  request<{ success: true; userGift: UserGift }>(`/users/${encodeURIComponent(String(userId))}/gifts/${encodeURIComponent(userGiftId)}`, { token });

export const markUserGiftViewed = (userId: string | number, userGiftId: string, token: string) =>
  request<{ success: true; userGift: UserGift }>(`/users/${encodeURIComponent(String(userId))}/gifts/${encodeURIComponent(userGiftId)}/view`, { method: "PATCH", token });

export type ChallengeType = "DAILY" | "WEEKLY" | "SPECIAL" | "SPEED" | "PERFECT";

export type Challenge = {
  id: string;
  title: string;
  description?: string | null;
  type: ChallengeType;
  gradeId?: string | null;
  subjectId?: string | null;
  topicId?: string | null;
  targetQuestions: number;
  timeLimit?: number | null;
  pointsReward: number;
  starsReward: number;
  startsAt: string;
  endsAt?: string | null;
  isActive: boolean;
};

export type UserChallenge = {
  id: string;
  userId: string;
  challengeId: string;
  selectedGradeSubjectId?: string | null;
  periodKey: string;
  questionsAnswered: number;
  correctAnswers: number;
  completed: boolean;
  claimed: boolean;
  failed: boolean;
  completedAt?: string | null;
  pointsEarned: number;
  starsEarned: number;
  startedAt: string;
  updatedAt: string;
  challenge: Challenge;
};

export type ChallengeListResponse = {
  success: true;
  challenges: Challenge[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type UserChallengesResponse = {
  success: true;
  userChallenges: UserChallenge[];
};

export type UserChallengeProgressInput = {
  questionsAnswered?: number;
  correctAnswers?: number;
  selectedGradeSubjectId?: string;
};

export const getChallenges = (query: {
  type?: ChallengeType;
  gradeId?: string | number;
  subjectId?: string | number;
  topicId?: string | number;
  page?: number;
  limit?: number;
  language?: KidoLanguage;
} = {}) => {
  const search = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null) search.set(key, String(value));
  });
  const suffix = search.toString();
  return request<ChallengeListResponse>(`/challenges${suffix ? `?${suffix}` : ""}`);
};

export const joinChallenge = (challengeId: string, token: string) =>
  request<{ success: true; message: string; userChallenge: UserChallenge }>(
    `/challenges/${encodeURIComponent(challengeId)}/join`,
    { method: "POST", token },
  );

export const getUserChallenges = (token: string, language?: KidoLanguage) =>
  request<UserChallengesResponse>(`/user-challenges${language ? `?language=${language}` : ""}`, { token });

export const claimUserChallenge = (userChallengeId: string, token: string) =>
  request<{ success: true; message: string; userChallenge: UserChallenge }>(
    `/user-challenges/${encodeURIComponent(userChallengeId)}/claim`,
    { method: "POST", token },
  );

export const updateUserChallengeProgress = (
  userChallengeId: string,
  body: UserChallengeProgressInput,
  token: string,
) => request<{ success: true; message: string; userChallenge: UserChallenge }>(
  `/user-challenges/${encodeURIComponent(userChallengeId)}/progress`,
  { method: "PATCH", body, token },
);

export default {
  API_BASE,
  request,
  getPlayers,
  getUsers,
  getUserMe,
  getUserById,
  updateUserAccount,
  postAuthLogin,
  getAuthToken,
  postAuthRegister,
  postUserGameProfile,
  getMyStreak,
  postQuestionAttempt,
  getGrades,
  getGradeSubjects,
  getGradeSubjectLevels,
  getUserLevelProgress,
  postUserLevelProgress,
  updateUserLevelProgress,
  getLevelQuestions,
  getChallenges,
  joinChallenge,
  getUserChallenges,
  claimUserChallenge,
  updateUserChallengeProgress,
};
