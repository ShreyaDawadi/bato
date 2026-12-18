import { Router } from "express";
import { getMe, postLogin, postLogout, postRegister } from "../controllers/authController.js";
import { loginAccountLimit, loginAddressLimit, registerLimit } from "../middleware/authRateLimits.js";

export const authRouter = Router();
// Answers about who is logged in must never be stored by a cache.
authRouter.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
authRouter.post("/register", registerLimit, postRegister);
authRouter.post("/login", loginAddressLimit, loginAccountLimit, postLogin);
authRouter.post("/logout", postLogout);
authRouter.get("/me", getMe);
