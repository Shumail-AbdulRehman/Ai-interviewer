import { prisma } from "../../lib/prisma.js";
import { ensureGlobalPhrases, prepareAssignmentAudio } from "../audio/preparedAudio.default.js";
import { createPrepareOtherVoice } from "./prepareOtherVoice.js";

const prepare = createPrepareOtherVoice({ db: prisma, now: () => new Date(), ensureGlobalPhrases, prepareAssignmentAudio });

export const prepareOtherVoice = prepare;
