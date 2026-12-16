import { englishWords } from "./hindiEnglishWords.js";
import { urduWords } from "./urduWords.js";

/** Transcription services write spoken Urdu in Devanagari or in Urdu script. These helpers turn both into readable Roman Urdu. */
const foreignWord = /[ऀ-ॿ]+|[\u0600-\u06FF]+/gu;
const VIRAMA = "्";
const NUKTA = "़";

// Everyday words, spelled the way the rest of the product writes Roman Urdu.
const words: Readonly<Record<string, string>> = {
  मुझे: "mujhe", मैं: "main", मैंने: "maine", में: "mein", हम: "hum", आप: "aap", आपका: "aapka", आपकी: "aapki", आपके: "aapke",
  नहीं: "nahi", नही: "nahi", हाँ: "haan", हां: "haan", जी: "ji", पता: "pata", मालूम: "maloom", समझ: "samajh", सवाल: "sawal",
  जवाब: "jawab", जबाब: "jawab", अगला: "agla", अगले: "aglay", दोबारा: "dobara", दुबारा: "dobara", फिर: "phir", से: "se", बोल: "bol",
  आया: "aaya", आई: "aayi", आयी: "aayi", आ: "aa", रहा: "raha", रही: "rahi", रहे: "rahe", हूँ: "hoon", हूं: "hoon", है: "hai", हैं: "hain",
  था: "tha", थी: "thi", थे: "the", होता: "hota", होती: "hoti", होते: "hote", होगा: "hoga", होगी: "hogi", हो: "ho", गया: "gaya", गई: "gayi",
  का: "ka", की: "ki", के: "ke", को: "ko", पर: "par", और: "aur", या: "ya", तो: "to", भी: "bhi", ही: "hi", यह: "yeh", ये: "yeh", वह: "woh", वो: "woh",
  क्या: "kya", क्यों: "kyun", क्यूँ: "kyun", क्यूं: "kyun", कैसे: "kaise", कब: "kab", कहाँ: "kahan", कहां: "kahan", कौन: "kaun",
  क्योंकि: "kyunke", क्यूंकि: "kyunke", लेकिन: "lekin", मगर: "magar", अगर: "agar", जब: "jab", जैसे: "jaise", ताकि: "taake", इसलिए: "is liye", कि: "ke",
  मतलब: "matlab", यानी: "yani", यानि: "yani", एक: "ek", मिनट: "minute", सोच: "soch", सोचने: "sochne", दें: "dein", दे: "de", दीजिए: "dijiye",
  कर: "kar", करें: "karein", करते: "karte", करता: "karta", करती: "karti", करना: "karna", करेंगे: "karenge", बता: "bata", बताएं: "batayein", बताइए: "bataiye",
  बताएँ: "batayein", छोड़: "chhor", सही: "sahi", ठीक: "theek", अच्छा: "achha", कुछ: "kuch", कोई: "koi", इस: "is", उस: "us", इसमें: "is mein", उसमें: "us mein",
  इसका: "is ka", उसका: "us ka", ज़्यादा: "zyada", ज्यादा: "zyada", चाहिए: "chahiye", सकता: "sakta", सकती: "sakti", सकते: "sakte", लिए: "liye", बाद: "baad", पहले: "pehle",
  जाए: "jaye", जाएँ: "jayein", जाएं: "jayein", जाएगा: "jayega", जाएगी: "jayegi", जाएंगे: "jayenge", जाता: "jata", जाती: "jati", जाते: "jate", जाना: "jana",
  आए: "aaye", आएगा: "aayega", आएगी: "aayegi", आगे: "aage", पीछे: "peeche", ऊपर: "upar", नीचे: "neeche", वाला: "wala", वाली: "wali", वाले: "wale", वहाँ: "wahan", वहां: "wahan", यहाँ: "yahan", यहां: "yahan",
  हमें: "humein", हमारा: "hamara", हमारे: "hamare", हमारी: "hamari", उनको: "unko", उसको: "us ko", इसको: "is ko", उससे: "us se", इससे: "is se", उसके: "us ke", इसके: "is ke", उसकी: "us ki", इसकी: "is ki",
  करो: "karo", करके: "kar ke", किया: "kiya", किसी: "kisi", जिस: "jis", जिसमें: "jis mein", जो: "jo", सब: "sab", सारे: "saare", बहुत: "bohat", बार: "baar", तक: "tak", साथ: "saath", काम: "kaam", चीज़: "cheez", चीज: "cheez", तरह: "tarah", तरीका: "tareeqa", तरीक़ा: "tareeqa",
  खाली: "khali", ख़ाली: "khali", जगह: "jagah", ज़रूरत: "zaroorat", जरूरत: "zaroorat", वक़्त: "waqt", वक्त: "waqt", दो: "do", तीन: "teen", चार: "chaar", पाँच: "paanch", पांच: "paanch",
  जरूरी: "zaroori", ज़रूरी: "zaroori", ताका: "taake", आपने: "aap ne", हुआ: "hua", हुई: "hui", हुए: "hue", होना: "hona", नई: "nayi", नए: "naye", इनको: "in ko", उनका: "un ka", उनकी: "un ki", उनके: "un ke",
  // English words the service respells, needed to recognise requests.
  स्किप: "skip", नेक्स्ट: "next", रिपीट: "repeat", प्लीज: "please", प्लीज़: "please", क्वेश्चन: "question", आंसर: "answer", डोंट: "don't",
  उम: "umm", उम्म: "umm", हम्म: "hmm", आह: "ah",
};

const consonants: Readonly<Record<string, string>> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n", ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n", प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", ळ: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h",
};
const withNukta: Readonly<Record<string, string>> = { क: "q", ख: "kh", ग: "gh", ज: "z", ड: "r", ढ: "rh", फ: "f", झ: "zh" };
const vowels: Readonly<Record<string, string>> = {
  अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", ऍ: "a",
};
const vowelSigns: Readonly<Record<string, string>> = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "oo", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "a",
};
const nasals: Readonly<Record<string, string>> = { "ं": "n", "ँ": "n", "ः": "h" };

function spellOut(word: string): string {
  const letters = [...word.normalize("NFD")];
  const syllables: { text: string; inherent: boolean }[] = [];
  for (let index = 0; index < letters.length; index++) {
    const letter = letters[index];
    if (consonants[letter]) {
      const dotted = letters[index + 1] === NUKTA;
      if (dotted) index++;
      const text = dotted ? withNukta[letter] ?? consonants[letter] : consonants[letter];
      const next = letters[index + 1];
      if (next === VIRAMA) {
        index++;
        syllables.push({ text, inherent: false });
      } else if (next && vowelSigns[next]) {
        index++;
        syllables.push({ text: text + vowelSigns[next], inherent: false });
      } else syllables.push({ text, inherent: true });
    } else if (vowels[letter]) syllables.push({ text: vowels[letter], inherent: false });
    else if (nasals[letter] && syllables.length) {
      const last = syllables.at(-1)!;
      syllables[syllables.length - 1] = { text: last.text + (last.inherent ? "a" : "") + nasals[letter], inherent: false };
    } else if (/[०-९]/u.test(letter)) syllables.push({ text: String(letter.charCodeAt(0) - 0x966), inherent: false });
  }
  // The unwritten vowel is silent at the end of a word, and between two syllables that carry their own vowel.
  return syllables.map(({ text, inherent }, index) => {
    if (!inherent) return text;
    const last = index === syllables.length - 1;
    const silent = last ? index > 0 : index > 0 && !syllables[index + 1].inherent && /[aeiou]/u.test(syllables[index + 1].text)
      && (syllables[index - 1].inherent || /[aeiou]/u.test(syllables[index - 1].text));
    return silent ? text : `${text}a`;
  }).join("");
}

// Urdu words win over English ones that are spelled the same.
const normalizedWords = new Map([...englishWords, ...Object.entries(words)].map(([word, roman]) => [word.normalize("NFD"), roman]));

const urduConsonants: Readonly<Record<string, string>> = {
  ب: "b", پ: "p", ت: "t", ٹ: "t", ث: "s", ج: "j", چ: "ch", ح: "h", خ: "kh", د: "d", ڈ: "d", ذ: "z", ر: "r", ڑ: "r", ز: "z", ژ: "zh",
  س: "s", ش: "sh", ص: "s", ض: "z", ط: "t", ظ: "z", غ: "gh", ف: "f", ق: "q", ک: "k", گ: "g", ل: "l", م: "m", ن: "n", ں: "n", ہ: "h", ھ: "h",
};
const urduMarks = /[\u064B-\u065F\u0670\u0640]/gu;
const urduLetters: Readonly<Record<string, string>> = { ي: "ی", ى: "ی", ك: "ک", ه: "ہ", ۂ: "ہ", ۀ: "ہ", ة: "ہ", أ: "ا", إ: "ا" };
const urduPunctuation: Readonly<Record<string, string>> = { "۔": ".", "،": ",", "؟": "?", "؛": ";", "٪": "%", "٫": ".", "٬": "," };

/** A word that is not in the list. Urdu leaves out short vowels, so put an "a" where two consonants would meet. */
function spellOutUrdu(word: string): string {
  const letters = [...word];
  let roman = "";
  // Whether the last sound was a consonant without a written vowel after it.
  let open = false;
  letters.forEach((letter, index) => {
    const first = index === 0;
    const last = index === letters.length - 1;
    const beforeVowel = /[اآوےی]/u.test(letters[index + 1] ?? "");
    const add = (text: string, consonant = false) => { roman += text; open = consonant; };
    if (letter === "ھ") add("h", true);
    else if (letter === "ہ" && last && !first) add(open ? "a" : "h");
    else if (letter === "و") {
      if (first || (!open && !last) || /[اآےی]/u.test(letters[index + 1] ?? "")) add("w", true);
      else add("o");
    } else if (letter === "ی") {
      if (first || /[اآو]/u.test(letters[index + 1] ?? "")) add(first || !open ? "y" : "iy", first);
      else add(last ? "i" : "ee");
    } else if (letter === "ے") add("e");
    else if (letter === "ا" || letter === "آ") add(letter === "آ" ? "aa" : "a");
    else if (letter === "ع") { if (first && !beforeVowel || open && !last) add("a"); }
    else if (letter === "ئ") { if (last) add("i"); }
    else if (letter === "ؤ") add("o");
    else if (urduConsonants[letter]) {
      const aspirated = letters[index + 1] === "ھ";
      // Two consonants close a syllable when a vowel came before them or comes after them.
      const joins = !last && beforeVowel && /[aeiou][a-z]{1,2}$/u.test(roman);
      add((open && !joins && !(aspirated && first) ? "a" : "") + urduConsonants[letter], true);
    }
  });
  return roman;
}

function urduWord(written: string): string {
  const word = [...written.normalize("NFC").replace(urduMarks, "")].map(letter => urduLetters[letter] ?? letter).join("");
  return urduWords.get(written.normalize("NFC")) ?? urduWords.get(word) ?? spellOutUrdu(word);
}

function romanUrdu(text: string): string {
  return text.replace(/[۔،؟؛٪٫٬]|[٠-٩۰-۹]|[^۔،؟؛٪٫٬٠-٩۰-۹]+/gu, part =>
    urduPunctuation[part] ?? (/^[٠-٩۰-۹]$/u.test(part) ? String(part.charCodeAt(0) & 0xf) : urduWord(part)));
}

// "کیا" is both "kya" (what) and "kiya" (did). It is "kiya" after another word when the sentence goes on like this or ends.
const did = /(?<=[\p{L}\p{M}]\s+)کیا(?=\s*(?:[۔،.,]|$)|\s+(?:جا|گیا|گئے|ہے|ہو|تھا|کہ|اور|یا|تو|کرتے|کرتا)(?![\p{L}\p{M}]{3}))/gu;
// Nothing but the English "key" comes right before these words: "ki ko" and "ki mein" do not exist in Urdu.
const key = /(?<![\p{L}\p{M}])(?:की|کی)(?=\s+(?:को|में|से|पर|का|کو|میں|سے|پر|کا)(?![\p{L}\p{M}]))/gu;

/** Write Devanagari and Urdu script as readable Roman Urdu. Latin text is returned unchanged. */
export function toReadableText(text: string): string {
  return text.replace(/(?<=[\u0600-\u06FF])\u200C(?=[\u0600-\u06FF])/gu, " ").replace(did, "kiya").replace(key, "key").replace(foreignWord, word => {
    if (/^[\u0600-\u06FF]/u.test(word)) return romanUrdu(word);
    if (/^[।॥]+$/u.test(word)) return ".";
    const stop = /[।॥]+$/u.test(word) ? "." : "";
    const bare = word.replace(/[।॥]/gu, "");
    return (normalizedWords.get(bare.normalize("NFD")) ?? spellOut(bare)) + stop;
  }).replace(/\s+\.(?=\s|$)/gu, ".");
}

/** The same for an answer with marked parts: each part keeps covering the words it covered in the original. */
export function toReadableAnswer<Span extends { start: number; end: number }>(text: string, spans: readonly Span[]): { text: string; spans: Span[] } {
  const readable = toReadableText(text);
  if (readable === text) return { text, spans: [...spans] };
  const letters = [...text.matchAll(foreignWord)].map(({ index, 0: word }) => ({ start: index, end: index + word.length }));
  // Words change as a whole, so a boundary inside one moves to its edge before the text up to there is converted.
  const at = (offset: number, edge: "start" | "end") =>
    Math.min(readable.length, toReadableText(text.slice(0, letters.find(({ start, end }) => start < offset && offset < end)?.[edge] ?? offset)).length);
  return { text: readable, spans: spans.map(span => ({ ...span, start: at(span.start, "start"), end: at(span.end, "end") })) };
}

/** Words that show a speaker has more to say when an answer ends with one. Every script is converted before matching. */
const unfinishedEndings = new Set([
  "um", "umm", "uh", "uhh", "er", "erm", "hmm", "hm", "ah", "like",
  "and", "or", "but", "because", "so", "then", "if", "when", "which", "that", "the", "a", "an", "of", "to", "for", "with", "is", "are", "means", "basically", "actually",
  "matlab", "yani", "yaani", "aur", "ya", "lekin", "magar", "kyunke", "kyunki", "kyunkeh", "kyonke", "kyonki", "agar", "jab", "jaise", "taake", "ke", "keh", "ki", "ka", "ko", "mein", "phir", "jo", "woh", "toh",
  "آہ", "ہمم", "مطلب", "یعنی", "اور", "یا", "لیکن", "مگر", "کیونکہ", "اگر", "جب", "جیسے", "تاکہ", "کہ", "کی", "کا", "کے", "کو", "میں", "پھر", "جو", "وہ", "تو",
]);

/** Whether the last word suggests the sentence is still going ("because", "matlab", "umm"). */
export function endsUnfinished(text: string): boolean {
  const readable = toReadableText(text).normalize("NFKC").toLowerCase();
  // "Agar slot khali ho" and "jab load factor zyada ho" still need their second half, which starts with "to".
  const sentence = readable.split(/[.!?؟۔।]+\s*/u).findLast(part => part.trim()) ?? "";
  const condition = sentence.search(/(?:^|\s)(?:agar|jab|اگر|جب)\s/u);
  const mainPartFirst = /\b(?:hai|hain|hoon|tha|thi|the|hoga|hogi|ga|gi|ge)\b|ہے|ہیں/u.test(sentence.slice(0, Math.max(0, condition)));
  if (condition >= 0 && !mainPartFirst && !/(?:^|[\s,،])(?:to|toh|tou|phir|then|تو|پھر)(?=[\s,،])/u.test(sentence)
    && !/[?؟!]\s*$/u.test(text)) return true;
  const last = readable.match(/[\p{L}\p{N}]+(?=[^\p{L}\p{N}]*$)/u)?.[0];
  // A question mark or exclamation is a finished thought even after one of these words.
  return last !== undefined && !/[?؟!]\s*$/u.test(text) && unfinishedEndings.has(last);
}
