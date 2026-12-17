import type { GuideSpeechScript } from "../guide/guidePrompt.js";

export type ExaminerGender = "neutral" | "female" | "male";
export type ExaminerLanguageMode = "english" | "urdu_mix";
export type SpokenLanguage = "en" | "ur";

type GenderedLine = string | Record<ExaminerGender, string>;
type Variant = readonly [english: string, roman: GenderedLine, urdu: GenderedLine];

const variants = {
  greeting: [
    ["Hello{name}. Let’s talk about your assignment, one topic at a time. If a question is not clear, just tell me.", "Assalam o alaikum{name}. Hum aapki assignment ke har topic par baat karenge. Sawal samajh na aaye to bata dein.", "السلام علیکم{name}۔ ہم آپ کی اسائنمنٹ کے ہر موضوع پر بات کریں گے۔ سوال سمجھ نہ آئے تو بتا دیں۔"],
    ["Welcome{name}. We’ll talk about your assignment, one question at a time. Tell me if a question is not clear.", "Khush aamdeed{name}. Hum aapki assignment par ek ek sawal karke baat karenge. Sawal samajh na aaye to bata dein.", "خوش آمدید{name}۔ ہم آپ کی اسائنمنٹ پر ایک ایک سوال کر کے بات کریں گے۔ سوال سمجھ نہ آئے تو بتا دیں۔"],
    ["Hi{name}. I’d like to hear about your assignment. If you don’t get a question, I can ask it in easier words.", "Assalam o alaikum{name}. Hum aapki assignment par baat karenge. Sawal mushkil lagay to aasaan alfaaz mein poochenge.", "السلام علیکم{name}۔ ہم آپ کی اسائنمنٹ پر بات کریں گے۔ سوال مشکل لگے تو آسان الفاظ میں پوچھیں گے۔"],
  ],
  ack: [
    ["Okay.", "Achha.", "اچھا۔"],
    ["All right.", "Theek hai.", "ٹھیک ہے۔"],
    ["Hmm, okay.", "Hmm, achha.", "ہمم، اچھا۔"],
    ["I see.", "Ji.", "جی۔"],
  ],
  reassurance: [
    ["That’s okay. Let’s try an easier question.", "Koi baat nahi. Ek aasaan sawal se koshish karte hain.", "کوئی بات نہیں۔ ایک آسان سوال سے کوشش کرتے ہیں۔"],
    ["No worries. Let’s try a simpler question.", "Fikr na karein. Ek saada sawal se shuru karte hain.", "فکر نہ کریں۔ ایک سادہ سوال سے شروع کرتے ہیں۔"],
    ["It's fine if you’re unsure. Here’s a simpler question.", "Agar yaqeen nahi to koi baat nahi. Ek aasaan sawal karte hain.", "اگر یقین نہیں تو کوئی بات نہیں۔ ایک آسان سوال کرتے ہیں۔"],
  ],
  // Spoken at once when a student did not understand, while the easier wording is being written.
  simpler: [
    ["Sure. Let me ask it in an easier way.", "Zaroor. Yehi sawal aasaan tareeqay se poochte hain.", "ضرور۔ یہی سوال آسان طریقے سے پوچھتے ہیں۔"],
    ["No problem. Let me say it in other words.", "Koi masla nahi. Yehi baat doosray alfaaz mein kehte hain.", "کوئی مسئلہ نہیں۔ یہی بات دوسرے الفاظ میں کہتے ہیں۔"],
    ["Of course. Let me make the question clearer.", "Ji zaroor. Sawal ko thora aur saaf karte hain.", "جی ضرور۔ سوال کو تھوڑا اور صاف کرتے ہیں۔"],
  ],
  // Spoken when the question is still not clear after the last easier wording.
  move_on: [
    ["That’s okay. Let’s leave this one and talk about something else.", "Koi baat nahi. Isay yahin chhor kar kuch aur baat karte hain.", "کوئی بات نہیں۔ اسے یہیں چھوڑ کر کچھ اور بات کرتے ہیں۔"],
    ["No worries. We’ll go to another topic.", "Fikr na karein. Hum doosray topic par chalte hain.", "فکر نہ کریں۔ ہم دوسرے موضوع پر چلتے ہیں۔"],
    ["All fine. Let’s try a different topic.", "Sab theek hai. Ek aur topic dekhte hain.", "سب ٹھیک ہے۔ ایک اور موضوع دیکھتے ہیں۔"],
  ],
  transition: [
    ["Let’s move on to the next topic.", "Chaliye, aglay topic par chalte hain.", "چلیے، اگلے موضوع پر چلتے ہیں۔"],
    ["Now let’s talk about another topic.", "Ab kisi aur topic par baat karte hain.", "اب کسی اور موضوع پر بات کرتے ہیں۔"],
    ["Here’s a question on the next topic.", "Ab aglay topic se ek sawal.", "اب اگلے موضوع سے ایک سوال۔"],
  ],
  repeat: [
    ["I’ll repeat the question.", {
      neutral: "Sawal ek baar phir sun lijiye.",
      female: "Main sawal dobara poochti hoon.",
      male: "Main sawal dobara poochta hoon.",
    }, {
      neutral: "سوال ایک بار پھر سن لیجیے۔",
      female: "میں سوال دوبارہ پوچھتی ہوں۔",
      male: "میں سوال دوبارہ پوچھتا ہوں۔",
    }],
    ["Of course. Here’s the question again.", "Zaroor. Sawal dobara sun lijiye.", "ضرور۔ سوال دوبارہ سن لیجیے۔"],
    ["Let me say the question again.", "Chaliye, sawal ek baar phir sunte hain.", "چلیے، سوال ایک بار پھر سنتے ہیں۔"],
  ],
  think_time: [
    ["Of course. Take your time.", "Zaroor, aaram se sochiye.", "ضرور، آرام سے سوچیے۔"],
    ["Take a moment to think.", "Sochne ke liye thora waqt le lijiye.", "سوچنے کے لیے تھوڑا وقت لے لیجیے۔"],
    ["Sure. Start when you’re ready.", "Ji, jab tayyar hon to shuru kijiye.", "جی، جب تیار ہوں تو شروع کیجیے۔"],
  ],
  // Spoken while a reply is being prepared. These must not suggest anything about the answer.
  holding: [
    ["Okay, let me think about that for a second.", "Achha, ek second, is par sochne dein.", "اچھا، ایک سیکنڈ، اس پر سوچنے دیں۔"],
    ["Right, give me just a moment.", "Ji, bas ek lamha dijiye.", "جی، بس ایک لمحہ دیجیے۔"],
    ["Hmm, one second.", "Hmm, ek second.", "ہمم، ایک سیکنڈ۔"],
  ],
  // Spoken once when a student has said nothing for a while.
  gentle_prompt: [
    ["Take your time. Start whenever you’re ready.", "Aaram se sochiye. Jab tayyar hon to shuru kijiye.", "آرام سے سوچیے۔ جب تیار ہوں تو شروع کیجیے۔"],
    ["No rush. You can say whatever comes to mind.", "Koi jaldi nahi. Jo zehen mein aaye, woh keh sakte hain.", "کوئی جلدی نہیں۔ جو ذہن میں آئے، وہ کہہ سکتے ہیں۔"],
    ["I’m listening. Just begin when you’re ready.", "Hum sun rahe hain. Jab chahein shuru kijiye.", "ہم سن رہے ہیں۔ جب چاہیں شروع کیجیے۔"],
  ],
  // Spoken when the examiner comes back to an earlier topic.
  revisit: [
    ["I’d like to go back to something from earlier.", "Pehle wali ek baat par wapas aate hain.", "پہلے والی ایک بات پر واپس آتے ہیں۔"],
    ["Let’s return to an earlier topic for a moment.", "Thori dair ke liye ek pichlay topic par wapas chalte hain.", "تھوڑی دیر کے لیے ایک پچھلے موضوع پر واپس چلتے ہیں۔"],
    ["Earlier we talked about another part. Let’s pick that up again.", "Pehle hum ne ek aur hissay par baat ki thi. Usay dobara lete hain.", "پہلے ہم نے ایک اور حصے پر بات کی تھی۔ اسے دوبارہ لیتے ہیں۔"],
  ],
  decline: [
    ["I can’t share that during the interview. Please try in your own words.", {
      neutral: "Interview ke dauran yeh batana mumkin nahi. Aap apne alfaaz mein koshish karein.",
      female: "Yeh main abhi nahi bata sakti. Aap apne alfaaz mein koshish karein.",
      male: "Yeh main abhi nahi bata sakta. Aap apne alfaaz mein koshish karein.",
    }, {
      neutral: "انٹرویو کے دوران یہ بتانا ممکن نہیں۔ آپ اپنے الفاظ میں کوشش کریں۔",
      female: "یہ میں ابھی نہیں بتا سکتی۔ آپ اپنے الفاظ میں کوشش کریں۔",
      male: "یہ میں ابھی نہیں بتا سکتا۔ آپ اپنے الفاظ میں کوشش کریں۔",
    }],
    ["For now, please give your own answer.", "Filhaal apna jawab dein.", "فی الحال اپنا جواب دیں۔"],
    ["Please give the answer you think fits the question.", "Jo jawab sawal ke liye munasib lagay, woh apne alfaaz mein dein.", "جو جواب سوال کے لیے مناسب لگے، وہ اپنے الفاظ میں دیں۔"],
  ],
  process_time: [
    ["We can keep going until the interview time is up.", "Interview ka waqt poora hone tak hum jaari rakh sakte hain.", "انٹرویو کا وقت پورا ہونے تک ہم جاری رکھ سکتے ہیں۔"],
    ["We have until the end of the interview to finish the questions.", "Sawal mukammal karne ke liye interview ke aakhir tak ka waqt hai.", "سوال مکمل کرنے کے لیے انٹرویو کے آخر تک کا وقت ہے۔"],
    ["I’ll let you know when it’s time to finish.", "Jab khatam karne ka waqt hoga, aapko bata diya jayega.", "جب ختم کرنے کا وقت ہوگا، آپ کو بتا دیا جائے گا۔"],
  ],
  process_language: [
    ["Yes, you can answer in English, Urdu, or both.", "Ji, aap English, Urdu, ya dono mein jawab de sakte hain.", "جی، آپ انگریزی، اردو، یا دونوں میں جواب دے سکتے ہیں۔"],
    ["English is fine. You can also use Urdu or mix the two.", "English theek hai. Aap Urdu bhi bol sakte hain ya dono mila sakte hain.", "انگریزی ٹھیک ہے۔ آپ اردو بھی بول سکتے ہیں یا دونوں ملا سکتے ہیں۔"],
    ["Use whichever is easier for you, English or Urdu. You can mix them too.", "Jo aasaan lagay, English ya Urdu mein jawab dein. Dono bhi mila sakte hain.", "جو آسان لگے، انگریزی یا اردو میں جواب دیں۔ دونوں بھی ملا سکتے ہیں۔"],
  ],
  ask_again: [
    ["The audio wasn’t clear. Could you say your answer again?", "Awaaz saaf nahi thi. Apna jawab dobara keh dijiye.", "آواز صاف نہیں تھی۔ اپنا جواب دوبارہ کہہ دیجیے۔"],
    ["I missed part of your answer. Could you repeat it?", "Jawab ka kuch hissa sunai nahi diya. Dobara keh dijiye.", "جواب کا کچھ حصہ سنائی نہیں دیا۔ دوبارہ کہہ دیجیے۔"],
    ["Could you say that once more? I didn’t hear the whole answer.", "Ek baar phir keh dijiye. Poora jawab sunai nahi diya.", "ایک بار پھر کہہ دیجیے۔ پورا جواب سنائی نہیں دیا۔"],
  ],
  one_minute: [
    ["We have about a minute left.", "Taqreeban ek minute baaqi hai.", "تقریباً ایک منٹ باقی ہے۔"],
    ["There’s about one minute to go.", "Bas ek minute ke qareeb waqt reh gaya hai.", "بس ایک منٹ کے قریب وقت رہ گیا ہے۔"],
    ["The interview ends in about a minute.", "Interview taqreeban ek minute mein khatam hoga.", "انٹرویو تقریباً ایک منٹ میں ختم ہوگا۔"],
  ],
  closing: [
    ["Thanks for your time{name}. That’s the end of the interview.", "Aapke waqt ka shukriya{name}. Interview yahin khatam hota hai.", "آپ کے وقت کا شکریہ{name}۔ انٹرویو یہیں ختم ہوتا ہے۔"],
    ["Thank you{name}. We’re finished with the interview.", "Shukriya{name}. Hamara interview mukammal ho gaya.", "شکریہ{name}۔ ہمارا انٹرویو مکمل ہو گیا۔"],
    ["That’s all for today. Thank you for taking part{name}.", "Aaj ke liye itna hi. Hissa lene ka shukriya{name}.", "آج کے لیے اتنا ہی۔ حصہ لینے کا شکریہ{name}۔"],
  ],
} satisfies Record<string, readonly Variant[]>;

export type PhraseFamily = keyof typeof variants;
export const PHRASE_FAMILIES = Object.keys(variants) as PhraseFamily[];

const englishFirstKeys: Partial<Record<PhraseFamily, string>> = {
  greeting: "greeting", closing: "closing", repeat: "repeat_question", think_time: "take_your_time",
};

const forms = ["en", "roman", "urdu"] as const;
const genders = ["neutral", "female", "male"] as const;

type Phrase = { key: string; template: string };

function phraseVariant(family: PhraseFamily, index: number, form: typeof forms[number], gender: ExaminerGender): Phrase {
  const [english, roman, urdu] = variants[family][index];
  const line = form === "en" ? english : form === "roman" ? roman : urdu;
  const key = form === "en"
    ? (index === 0 ? englishFirstKeys[family] : undefined) ?? `${family}_${index + 1}`
    : `${family}_${form}_${index + 1}`;
  return typeof line === "string" ? { key, template: line } : { key: `${key}_${gender}`, template: line[gender] };
}

export function phraseText({ template }: Phrase, firstName?: string): string {
  return template.replace("{name}", () => firstName ? `, ${firstName}` : "");
}

export function phraseVariants(family: PhraseFamily, language: SpokenLanguage, script: GuideSpeechScript, gender: ExaminerGender) {
  return variants[family].map((_, index) => phraseVariant(family, index, language === "en" ? "en" : script, gender));
}

export const PHRASES: Readonly<Record<string, string>> = {
  ...Object.fromEntries(PHRASE_FAMILIES.flatMap(family => variants[family].flatMap((_, index) =>
    forms.flatMap(form => genders.map(gender => {
      const phrase = phraseVariant(family, index, form, gender);
      return [phrase.key, phraseText(phrase)];
    })),
  ))),
  time_closing: "Time is up. Thank you for taking part.",
  // The pre-spec-53 session still uses this storage and transcript key.
  generic_probe_why: "I couldn’t provide the next question.",
};
