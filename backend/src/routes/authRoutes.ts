import { Router } from "express";
import { getMe, postLogin, postLogout, postRegister } from "../controllers/authController.js";
import { loginAccountLimit, loginAddressLimit, registerLimit } from "../middleware/authRateLimits.js";
import { noStore } from "../middleware/noStore.js";

export const authRouter = Router();
authRouter.use(noStore);
authRouter.post("/register", registerLimit, postRegister);
authRouter.post("/login", loginAddressLimit, loginAccountLimit, postLogin);
authRouter.post("/logout", postLogout);
authRouter.get("/me", getMe);
