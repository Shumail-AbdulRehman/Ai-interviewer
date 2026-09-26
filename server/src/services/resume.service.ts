import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY!,
});


export const candidateContextSchema = z.object({
  name: z.string().nullable(),

  email: z.string().nullable(),

  summary: z.string().nullable(),

  education: z.array(
    z.object({
      degree: z.string().nullable(),
      institution: z.string().nullable(),
      startDate: z.string().nullable(),
      endDate: z.string().nullable(),
    })
  ),

  skills: z.array(z.string()),

  experience: z.array(
    z.object({
      company: z.string().nullable(),
      role: z.string().nullable(),
      startDate: z.string().nullable(),
      endDate: z.string().nullable(),

      responsibilities: z.array(z.string()),

      technologies: z.array(z.string()),
    })
  ),

  projects: z.array(
    z.object({
      name: z.string(),

      description: z.string().nullable(),

      technologies: z.array(z.string()),

      features: z.array(z.string()),
    })
  ),

  certifications: z.array(z.string()),
});


export type CandidateContext =
  z.infer<typeof candidateContextSchema>;


const candidateJsonSchema =
  z.toJSONSchema(candidateContextSchema);


// Models in priority order
const MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
];


const sleep = (ms: number) => {
  return new Promise((resolve) =>
    setTimeout(resolve, ms)
  );
};


export const analyzeResume = async (
  resumeText: string
): Promise<CandidateContext> => {

  const maxRetriesPerModel = 2;

  let lastError: unknown;


  for (const model of MODELS) {

    console.log(`Trying Gemini model: ${model}`);


    for (
      let attempt = 0;
      attempt < maxRetriesPerModel;
      attempt++
    ) {

      try {

        const response =
          await ai.models.generateContent({
            model,

            contents: `
You are analyzing a candidate resume.

Extract structured information from the resume.

Rules:

- Only extract information actually present in the resume.
- Never invent information.
- If a scalar value is missing, use null.
- If a list is missing, use an empty array.
- Preserve important technical details.
- Extract technologies used in projects.
- Extract meaningful project features.
- Extract technologies used in work experience when possible.
- Keep descriptions concise.

RESUME:

${resumeText}
`,

            config: {
              responseMimeType:
                "application/json",

              responseJsonSchema:
                candidateJsonSchema,
            },
          });


        if (!response.text) {
          throw new Error(
            "Gemini returned an empty response"
          );
        }


        const parsed =
          JSON.parse(response.text);


        const candidateContext =
          candidateContextSchema.parse(
            parsed
          );


        console.log(
          `Resume successfully analyzed using ${model}`
        );


        return candidateContext;

      } catch (error: any) {

        lastError = error;

        const status =
          error?.status ??
          error?.response?.status;


        console.error(
          `${model} attempt ${
            attempt + 1
          } failed`,
          status
        );


        const isTemporaryError =
          status === 429 ||
          status === 503 ||
          (status >= 500 &&
            status < 600);


        /*
          If this is NOT a temporary API error,
          don't keep retrying/falling back.
        */
        if (!isTemporaryError) {
          throw error;
        }


        /*
          Retry same model
        */
        if (
          attempt <
          maxRetriesPerModel - 1
        ) {
          const delay =
            1000 *
            Math.pow(2, attempt);

          console.log(
            `Retrying ${model} after ${delay}ms...`
          );

          await sleep(delay);

          continue;
        }


        /*
          Retries exhausted.
          Break inner loop and try next model.
        */
        console.log(
          `${model} unavailable. Trying fallback model...`
        );

        break;
      }
    }
  }


  console.error("All Gemini models failed.");


  throw new Error(
    "Unable to analyze resume because AI service is temporarily unavailable"
  );
};
