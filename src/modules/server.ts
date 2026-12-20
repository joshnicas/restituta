import "dotenv/config";
import cors from "cors";
import express from "express";
import path from "path";
import { mediaDelivery } from "./storage/media";

import { pet } from "../data/pets";
import prisma from "../prisma";
import adminRoutes from "./admin/admin.routes";
import { seedDefaultAdmin } from "./admin/admin.service";
import attemptsRoutes from "./attempts/attempts.routes";
import audioCategoriesRoutes from "./audio-categories/audio-categories.routes";
import audiosRoutes from "./audios/audios.routes";
import challengesRoutes from "./challenges/challenges.routes";
import userChallengesRoutes from "./challenges/user-challenges.routes";
import competenciesRoutes from "./competencies/competencies.routes";
import gameTypesRoutes from "./game-types/game-types.routes";
import giftsRoutes from "./gifts/gifts.routes";
import userGiftsRoutes from "./gifts/user-gifts.routes";
import gradeSubjectsRoutes from "./grade-subjects/grade-subjects.routes";
import gradesRoutes from "./grades/grades.routes";
import imageCategoriesRoutes from "./image-categories/image-categories.routes";
import imagesRoutes from "./images/images.routes";
import leaderboardsRoutes from "./leaderboards/leaderboards.routes";
import levelsRoutes from "./levels/levels.routes";
import playerSkinsRoutes from "./player-skins/player-skins.routes";
import playersRoutes from "./players/players.routes";
import practiceRoutes from "./practice/practice.routes";
import profilesRoutes from "./profiles/profiles.routes";
import progressRoutes from "./progress/progress.routes";
import questionsRoutes from "./questions/questions.routes";
import schoolsRoutes from "./schools/schools.routes";
import subjectsRoutes from "./subjects/subjects.routes";
import themesRoutes from "./themes/themes.routes";
import topicsRoutes from "./topics/topics.routes";
import usersRoutes from "./users/users.routes";
import subscriptionsRoutes from "./subscriptions/subscriptions.routes";
import sayariRoutes from "./subscriptions/sayari.routes";
import { startPaymentReconciliationWorker } from "./subscriptions/payment-reconciliation.worker";
import songsRoutes from "./songs/songs.routes";
import teachersRoutes from "./teachers/teachers.routes";
import notificationsRoutes from "./notifications/notifications.routes";
import { ensureAutomaticNotificationRules, startAutomaticNotificationWorker } from "./notifications/automatic-notifications.worker";

const app = express();

app.use(cors());
// The provider signature covers the exact bytes, so mount this before express.json().
app.use("/webhooks/sayari", sayariRoutes);
app.use(express.json());
// Keep stable public URLs while reading new media from the private GCS bucket.
// The handler serves an existing legacy local file first, then streams GCS.
app.get("/images/*path", mediaDelivery("images", path.resolve(__dirname, "../../storage/app/public/images")));
app.get("/audios/*path", mediaDelivery("audios", path.resolve(__dirname, "../../storage/app/public/audios")));
app.get("/players/*path", mediaDelivery("players", path.resolve(__dirname, "../../storage/app/public/players")));
app.get("/skins/*path", mediaDelivery("skins", path.resolve(__dirname, "../../storage/app/public/skins")));
app.get("/songs/*path", (req, res, next) => {
  // `/songs/admin` is an API endpoint; do not treat `admin` as a GCS object.
  const requestedPath = Array.isArray(req.params.path) ? req.params.path.join("/") : req.params.path;
  if (requestedPath === "admin") return next();
  return mediaDelivery("songs", path.resolve(__dirname, "../../storage/app/public/songs"))(req, res, next);
});
app.get("/", (_req, res) => {
  res.json(pet);
});

app.use("/admin", adminRoutes);
app.use("/", notificationsRoutes);
app.use("/gifts", giftsRoutes);
app.use("/users", userGiftsRoutes);
app.use("/users", usersRoutes);
app.use("/teachers", teachersRoutes);
app.use("/subscription", subscriptionsRoutes);
app.use("/schools", schoolsRoutes);
app.use("/grades", gradesRoutes);
app.use("/grade-subjects", gradeSubjectsRoutes);
app.use("/game-types", gameTypesRoutes);
app.use("/subjects", subjectsRoutes);
app.use("/topics", topicsRoutes);
app.use("/levels", levelsRoutes);
app.use("/questions", questionsRoutes);
app.use("/competencies", competenciesRoutes);
app.use("/themes", themesRoutes);
app.use("/image-categories", imageCategoriesRoutes);
app.use("/images", imagesRoutes);
app.use("/players", playersRoutes);
app.use("/player-skins", playerSkinsRoutes);
app.use(
  "/players",
  express.static(path.resolve(__dirname, "../../storage/app/public/players")),
);
app.use(
  "/skins",
  express.static(path.resolve(__dirname, "../../storage/app/public/skins")),
);
app.use("/audio-categories", audioCategoriesRoutes);
app.use("/audios", audiosRoutes);
app.use("/songs", songsRoutes);
app.use("/profiles", profilesRoutes);
app.use("/attempts", attemptsRoutes);
app.use("/practice", practiceRoutes);
app.use("/api/v1/practice", practiceRoutes);
app.use("/progress", progressRoutes);
app.use("/leaderboards", leaderboardsRoutes);
app.use("/challenges", challengesRoutes);
app.use("/user-challenges", userChallengesRoutes);

async function bootstrap() {
  try {
    await prisma.$connect();

    const defaultPlans = [
      { code: "month", name: "1 month", duration: 1, price: 1000 },
      { code: "half-year", name: "6 months", duration: 6, price: 5000 },
      { code: "year", name: "1 year", duration: 12, price: 10000 },
    ];
    for (const plan of defaultPlans) {
      await prisma.subscriptionPlan.upsert({
        where: { code: plan.code },
        create: { ...plan, currency: "TZS", durationUnit: "MONTH" },
        update: {},
      });
    }

    await seedDefaultAdmin();
    startPaymentReconciliationWorker();
    await ensureAutomaticNotificationRules();
    startAutomaticNotificationWorker();

    const port = Number(process.env.PORT ?? 8000);

    app.listen(port, () => {
      console.log(`Server running on http://localhost:${port}`);
    });
  } catch (error) {
    if (error instanceof Error && "code" in error && (error as { code?: string }).code === "P1001") {
      console.error(
        "Server bootstrap failed: Prisma could not reach the database. Make sure Postgres is running and DATABASE_URL points to the correct host and port.",
      );
    } else {
      console.error("Server bootstrap failed:", error);
    }
    process.exit(1);
  }
}

void bootstrap();
