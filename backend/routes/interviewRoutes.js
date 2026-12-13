import express from "express";
import {
  cancelInterview,
  confirmInterview,
  getInterview,
  getInterviewForApplication,
  listMyInterviews,
  proposeInterview,
  requestInterviewChange,
  rescheduleInterview,
} from "../controllers/interviewController.js";
import { isAuthenticated } from "../middlewares/auth.js";

const router = express.Router();

router.post("/propose", isAuthenticated, proposeInterview);
router.get("/mine", isAuthenticated, listMyInterviews);
router.get("/application/:applicationId", isAuthenticated, getInterviewForApplication);
router.get("/:id", isAuthenticated, getInterview);
router.put("/:id/confirm", isAuthenticated, confirmInterview);
router.post("/:id/request-change", isAuthenticated, requestInterviewChange);
router.put("/:id/reschedule", isAuthenticated, rescheduleInterview);
router.put("/:id/cancel", isAuthenticated, cancelInterview);

export default router;
