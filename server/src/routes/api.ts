import { Router } from "express";
import { getActivitiesController } from "../controllers/activityController.js";
import { getAthleteController } from "../controllers/athleteController.js";
import {
  clearGarminCacheController,
  getGarminRunDetailController,
  getGarminRunsController,
  getGarminStatusController,
} from "../controllers/garminController.js";
import {
  createPlanController,
  endPlanController,
  evaluatePlanRunController,
  getCurrentPlanController,
} from "../controllers/planController.js";
import { getCacheMode } from "../helpers/redisCache.js";

export const apiRouter = Router();

apiRouter.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "adaptive-running-coach",
    cache: getCacheMode(),
    engine: { goalModel: "race_pace", adaptationStyle: "progressive" },
  });
});

apiRouter.get("/athlete", getAthleteController);
apiRouter.get("/activities", getActivitiesController);
apiRouter.get("/garmin/status", getGarminStatusController);
apiRouter.get("/garmin/runs", getGarminRunsController);
apiRouter.get("/garmin/runs/:id", getGarminRunDetailController);
apiRouter.post("/garmin/cache/clear", clearGarminCacheController);
apiRouter.get("/plan/current", getCurrentPlanController);
apiRouter.post("/plan", createPlanController);
apiRouter.post("/plan/end", endPlanController);
apiRouter.post("/plan/evaluate", evaluatePlanRunController);
