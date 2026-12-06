import express from "express";
import {
  login,
  register,
  logout,
  getUser,
  uploadResume,
  changePassword,
  deleteMe,
  updateProfile,
} from "../controllers/userController.js";
import { isAuthenticated } from "../middlewares/auth.js";

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.get("/logout", logout);
router.get("/getuser", isAuthenticated, getUser);
router.put("/update-profile", isAuthenticated, updateProfile);
router.post("/upload-resume", isAuthenticated, uploadResume);
router.put("/change-password", isAuthenticated, changePassword);
router.delete("/delete-me", isAuthenticated, deleteMe);

export default router;
