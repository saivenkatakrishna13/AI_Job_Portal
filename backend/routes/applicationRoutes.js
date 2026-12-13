import express from "express";
import {
  employerGetAllApplications,
  getApplicationResume,
  jobseekerGetAllApplications,
  postApplication,
  updateApplicationStatus,
  withdrawApplication,
} from "../controllers/applicationController.js";
import { isAuthenticated } from "../middlewares/auth.js";

const router = express.Router();

router.post("/post", isAuthenticated, postApplication);
router.get("/employer/getall", isAuthenticated, employerGetAllApplications);
router.get("/jobseeker/getall", isAuthenticated, jobseekerGetAllApplications);
// Withdrawal is a recorded transition. The old DELETE path maps to the same
// handler so it can never delete a record again.
router.post("/withdraw/:id", isAuthenticated, withdrawApplication);
router.delete("/delete/:id", isAuthenticated, withdrawApplication);
router.get("/:id/resume", isAuthenticated, getApplicationResume);
router.put("/status/:id", isAuthenticated, updateApplicationStatus);

export default router;
