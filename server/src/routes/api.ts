import { Router } from 'express';
import {
  clearGarminCache,
  createPlanController,
  endPlanController,
  evaluatePlanRun,
  getActivities,
  getAthlete,
  getCurrentPlan,
  getGarminRunDetail,
  getGarminRuns,
  getGarminStatus,
  getHealth,
} from '../controllers/apiController.js';

export const apiRouter = Router();

apiRouter.get('/health', getHealth);
apiRouter.get('/athlete', getAthlete);
apiRouter.get('/activities', getActivities);
apiRouter.get('/garmin/status', getGarminStatus);
apiRouter.get('/garmin/runs', getGarminRuns);
apiRouter.get('/garmin/runs/:id', getGarminRunDetail);
apiRouter.post('/garmin/cache/clear', clearGarminCache);
apiRouter.get('/plan/current', getCurrentPlan);
apiRouter.post('/plan', createPlanController);
apiRouter.post('/plan/end', endPlanController);
apiRouter.post('/plan/evaluate', evaluatePlanRun);
