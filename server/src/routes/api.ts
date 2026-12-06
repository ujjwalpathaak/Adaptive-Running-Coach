import { Router } from "express";
import {
  createGoogleSessionController,
  endGoogleSessionController,
  getCurrentSessionController,
} from "../controllers/authController.js";
import { getActivitiesController } from "../controllers/activityController.js";
import { getAthleteController } from "../controllers/athleteController.js";
import {
  clearGarminCacheController,
  connectGarminController,
  disconnectGarminController,
  getGarminRunDetailController,
  getGarminRunsController,
  getGarminStatusController,
} from "../controllers/garminController.js";
import {
  createPlanController,
  endPlanController,
  evaluatePlanRunController,
  getFitnessProfileController,
  getCurrentPlanController,
} from "../controllers/planController.js";
import { getCacheMode } from "../helpers/redisCache.js";
import { requireGoogleAuth } from "../helpers/googleAuth.js";
import { getFitnessWidgetController } from "../controllers/fitnessWidgetController.js";

export const apiRouter = Router();

apiRouter.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "adaptive-running-coach",
    cache: getCacheMode(),
    engine: { goalModel: "race_pace", adaptationStyle: "progressive" },
    googleAuthConfigured: Boolean(process.env.GOOGLE_CLIENT_ID?.trim()),
  });
});

apiRouter.post("/auth/session", createGoogleSessionController);
apiRouter.use(requireGoogleAuth);

apiRouter.get("/auth/session", getCurrentSessionController);
apiRouter.delete("/auth/session", endGoogleSessionController);
apiRouter.get("/athlete", getAthleteController);
apiRouter.get("/activities", getActivitiesController);
apiRouter.get("/garmin/status", getGarminStatusController);
apiRouter.put("/garmin/connection", connectGarminController);
apiRouter.delete("/garmin/connection", disconnectGarminController);
apiRouter.get("/garmin/runs", getGarminRunsController);
apiRouter.get("/garmin/runs/:id", getGarminRunDetailController);
apiRouter.post("/garmin/cache/clear", clearGarminCacheController);
apiRouter.get("/fitness/profile", getFitnessProfileController);
apiRouter.get("/fitness/widget", getFitnessWidgetController);
apiRouter.get("/plan/current", getCurrentPlanController);
apiRouter.post("/plan", createPlanController);
apiRouter.post("/plan/end", endPlanController);
apiRouter.post("/plan/evaluate", evaluatePlanRunController);
