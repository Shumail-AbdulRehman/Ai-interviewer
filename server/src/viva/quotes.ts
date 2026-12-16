export type TranscriptMessage = {
  sequence: number;
  role: "USER" | "ASSISTANT";
  content: string;
};

/** Half-open UTF-16 offsets into the original answer, suitable for String.slice. */
export type QuoteOffsets = { start: number; end: number };
export type QuoteMatch = ({ found: true } & QuoteOffsets) | { found: false };
export type HighlightQuote = { text: string; tone: "wrong" | "right" };
export type HighlightSpan = QuoteOffsets & Pick<HighlightQuote, "tone">;

type QuoteToken = QuoteOffsets & { text: string };

function tokens(text: string): QuoteToken[] {
  // Punctuation separates words, with an exception for apostrophes within a word.
  return Array.from(text.matchAll(/[^\s\p{P}]+(?:['’][^\s\p{P}]+)*/gu), match => ({
    text: match[0].replace(/['’]/g, "").toLowerCase().normalize("NFC"),
    start: match.index,
    end: match.index + match[0].length,
  }));
}

function findQuote(answer: readonly QuoteToken[], quote: string): QuoteMatch {
  const words = tokens(quote);
  if (words.length === 0) return { found: false };

  for (let index = 0; index <= answer.length - words.length; index++) {
    if (words.every((word, offset) => word.text === answer[index + offset].text)) {
      return { found: true, start: answer[index].start, end: answer[index + words.length - 1].end };
    }
  }
  return { found: false };
}

export function verifyQuote(
  transcript: readonly TranscriptMessage[],
  answerSequence: number,
  quote: string,
): QuoteMatch {
  const answer = transcript.find(message => message.sequence === answerSequence && message.role === "USER");
  return answer ? findQuote(tokens(answer.content), quote) : { found: false };
}

export function highlightSpans(answerText: string, quotes: readonly HighlightQuote[]): HighlightSpan[] {
  const answer = tokens(answerText);
  const highlights: HighlightSpan[] = [];
  for (const { text, tone } of quotes) {
    const match = findQuote(answer, text);
    if (match.found) highlights.push({ start: match.start, end: match.end, tone });
  }
  return highlights.sort((left, right) => left.start - right.start || left.end - right.end);
}
