
import { Router } from "express";
import { interviews, me, onboardRole } from "../controllers/user.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { config } from "../config/env.js";


const router=Router();


router.use(authMiddleware);
router.get("/me",me);
router.post("/onboard-role",onboardRole);
if (config.ENABLE_LEGACY_CV) router.get("/interviews", interviews);


export default router
