import { Router } from "express";
import {
  activateInvitedAdmin,
  adminLogin,
  adminLogout,
  getAdminMe,
  issueSseToken,
  requestPasswordResetOtp,
  resetPasswordWithOtp,
  verifyPasswordResetOtp,
} from "../controllers/authController";
import { authenticateAdmin } from "../middleware/auth";
import { authLoginLimiter, otpRequestLimiter, otpVerifyLimiter } from "../middleware/rateLimit";

const router = Router();

router.post("/login", authLoginLimiter, adminLogin);
router.post("/logout", authenticateAdmin, adminLogout);
router.get("/me", authenticateAdmin, getAdminMe);
router.post("/sse-token", authenticateAdmin, issueSseToken);

router.post("/forgot-password/request-otp", otpRequestLimiter, requestPasswordResetOtp);
router.post("/forgot-password/verify-otp", otpVerifyLimiter, verifyPasswordResetOtp);
router.post("/forgot-password/reset-password", otpVerifyLimiter, resetPasswordWithOtp);
router.post("/activate-account", authLoginLimiter, activateInvitedAdmin);

export default router;
