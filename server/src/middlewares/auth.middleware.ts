import type {
  NextFunction,
  Request,
  Response,
} from "express"
import { supabase } from "../lib/supabase.js"
import { prisma } from "../lib/prisma.js"
import { AccountRole } from "../generated/prisma/enums.js"

export interface AuthRequest extends Request {
  user?: {
    id: string
    email?: string
    accountRole: "TEACHER" | "STUDENT"
    onboardingRequired: boolean
  }
}

export async function authenticateAccessToken(token: string) {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token)

  if (error || !user || !user.email) return null

  const metadataRole = user.user_metadata?.account_role;
  const requestedRole = metadataRole === "TEACHER" ? AccountRole.TEACHER : AccountRole.STUDENT;
  const roleProvided = metadataRole === "TEACHER" || metadataRole === "STUDENT";
  const localUser = await prisma.user.upsert({
    where: { id: user.id },
    create: { id: user.id, email: user.email, accountRole: requestedRole, roleConfirmedAt: roleProvided ? new Date() : null },
    update: { email: user.email },
    select: { accountRole: true, roleConfirmedAt: true },
  });
  return {
    id: user.id,
    email: user.email,
    accountRole: localUser.accountRole,
    onboardingRequired: !localUser.roleConfirmedAt,
  }
}

export const authMiddleware= async( req:AuthRequest,res:Response,next: NextFunction)=> {

      const authHeader = req.headers.authorization

      if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({
      error: "Unauthorized",
    })

    return
  }

  const token = authHeader.split(" ")[1]

  let user: Awaited<ReturnType<typeof authenticateAccessToken>>;
  try {
    user = await authenticateAccessToken(token);
  } catch {
    res.status(503).json({ error: "Authentication is temporarily unavailable.", code: "AUTH_UNAVAILABLE" });
    return;
  }

  if (!user) {
    res.status(401).json({
      error: "Invalid or expired token",
    })

    return
  }

  req.user = user

  next()
}
