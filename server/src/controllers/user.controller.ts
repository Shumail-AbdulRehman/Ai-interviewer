import type { Response } from "express";
import { AuthRequest } from "../middlewares/auth.middleware.js";
import { prisma } from "../lib/prisma.js";
import { AccountRole } from "../generated/prisma/enums.js";
import { config } from "../config/env.js";
import { OFFLINE_TOTAL_MS, RETURNS } from "../viva/live/offlineTime.js";

export const me=async(req:AuthRequest,res:Response)=> {


     if (!req.user || !req.user.email) {
    res.status(401).json({
      error: "Unauthorized",
    })
    return
  }
   try {
        const user = await prisma.user.upsert({
  where: {
    id: req.user.id,
  },
  update: { email: req.user.email },
  create: {
    id: req.user.id,
    email: req.user.email,
    accountRole: req.user.accountRole === "TEACHER" ? AccountRole.TEACHER : AccountRole.STUDENT,
    roleConfirmedAt: req.user.onboardingRequired ? null : new Date(),
  },
})

res.status(200).json({
    data: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      accountRole: user.accountRole,
      onboardingRequired: !user.roleConfirmedAt,
      capabilities: { assignmentInterviews: config.ASSIGNMENT_INTERVIEWS_ENABLED },
      // How long and how often a student may lose the connection in one interview.
      offlineLimits: { totalSec: OFFLINE_TOTAL_MS / 1_000, returns: RETURNS },
      // The days a student's voice is kept. Null when interviews are not recorded.
      recordingDays: config.VIVA_RECORD_AUDIO ? config.VIVA_RECORDING_DAYS : null,
    },
    message:"user fetched sucessfully"
   });

 
   } catch (error) {
    
    res.status(500).json({
        error:"Internal Server Error"
    });
   }

}

export const onboardRole = async (req: AuthRequest, res: Response) => {
  if (!req.user) { res.status(401).json({ error: "Unauthorized", code: "UNAUTHORIZED" }); return; }
  const role = req.body?.role;
  if (role !== AccountRole.TEACHER && role !== AccountRole.STUDENT) { res.status(400).json({ error: "Choose teacher or student.", code: "VALIDATION_ERROR" }); return; }
  try {
    const claimed = await prisma.user.updateMany({ where: { id: req.user.id, roleConfirmedAt: null }, data: { accountRole: role, roleConfirmedAt: new Date() } });
    if (claimed.count !== 1) { res.status(409).json({ error: "Account role has already been selected. Reload your workspace.", code: "ROLE_ALREADY_SET" }); return; }
    res.json({ data: { accountRole: role, onboardingRequired: false } });
  } catch { res.status(503).json({ error: "Could not save your role. Please retry.", code: "ROLE_UNAVAILABLE" }); }
};

export const interviews = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const data = await prisma.interview.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        startedAt: true,
        completedAt: true,
        createdAt: true,
        messages: {
          orderBy: { createdAt: "asc" },
          select: { id: true, role: true, content: true, createdAt: true },
        },
      },
    });

    res.json({ data });
  } catch (error) {
    console.error("Could not load interview history.");
    res.status(500).json({ error: "Could not load interview history." });
  }
};
