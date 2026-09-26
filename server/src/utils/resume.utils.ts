
import { PDFParse } from "pdf-parse";

export const extractResumeText = async (
  buffer: Buffer
): Promise<string> => {
  const parser = new PDFParse({
    data: buffer,
  });

  try {
    const result = await parser.getText({ pageJoiner: "" });

    return result.text.trim();
  } finally {
    await parser.destroy();
  }
};