import { Router } from "express";
import {
  getMe, patchMe, postForgotPassword, postLogin, postLogout, postRegister,
  postResendVerification, postResetPassword, postVerifyEmail,
} from "../controllers/authController.js";
import {
  linkLimit, loginAccountLimit, loginAddressLimit, registerLimit, resetEmailLimit, verificationEmailLimit,
} from "../middleware/authRateLimits.js";
import { noStore } from "../middleware/noStore.js";
import { requireAuth } from "../middleware/requireAuth.js";

export const authRouter = Router();
authRouter.use(noStore);
authRouter.post("/register", registerLimit, postRegister);
authRouter.post("/login", loginAddressLimit, loginAccountLimit, postLogin);
authRouter.post("/logout", postLogout);
authRouter.get("/me", getMe);
authRouter.patch("/me", requireAuth, patchMe);
authRouter.post("/verify-email", linkLimit, postVerifyEmail);
authRouter.post("/verify-email/resend", requireAuth, verificationEmailLimit, postResendVerification);
authRouter.post("/forgot-password", linkLimit, resetEmailLimit, postForgotPassword);
authRouter.post("/reset-password", linkLimit, postResetPassword);
