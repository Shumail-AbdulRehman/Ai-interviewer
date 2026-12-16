/**
 * English words the transcription service spells in Devanagari, back in their own spelling.
 * Leave out spellings that are also Urdu words: "की" is "ki" long before it is "key".
 */
const spellings: Readonly<Record<string, string>> = {
  // Data structures and algorithms
  hash: "हैश हॅश हेश", hashing: "हैशिंग", table: "टेबल टेबिल", tables: "टेबल्स", key: "कीय", keys: "कीज़ कीज", value: "वैल्यू वेल्यू", values: "वैल्यूज़ वैल्यूज",
  slot: "स्लॉट स्लाट स्लोट", slots: "स्लॉट्स", bucket: "बकेट", buckets: "बकेट्स", index: "इंडेक्स इन्डेक्स", collision: "कोलिजन कोलीजन कॉलिजन कोलिज़न कलिजन कलिज़न", collisions: "कोलिजन्स",
  probing: "प्रोबिंग", linear: "लीनियर लिनियर", quadratic: "क्वाड्रेटिक", tombstone: "टॉम्बस्टोन टूमस्टोन टोम्बस्टोन टूमस्टॉन", load: "लोड", factor: "फैक्टर फ़ैक्टर", resize: "रिसाइज़ रिसाइज रीसाइज़ रीसाइज", resizing: "रिसाइज़िंग रिसाइजिंग",
  chain: "चेन", chaining: "चेनिंग", array: "एरे ऐरे अरे", arrays: "एरेज़ एरेज", list: "लिस्ट", linked: "लिंक्ड", node: "नोड", nodes: "नोड्स", pointer: "पॉइंटर प्वाइंटर पॉइन्टर", pointers: "पॉइंटर्स",
  head: "हेड", tail: "टेल", stack: "स्टैक स्टेक", queue: "क्यू", push: "पुश", pop: "पॉप", tree: "ट्री", trees: "ट्रीज़ ट्रीज", binary: "बाइनरी बाइनारी", root: "रूट", leaf: "लीफ लीफ़", graph: "ग्राफ ग्राफ़", edge: "एज", heap: "हीप",
  search: "सर्च", searching: "सर्चिंग", sort: "सॉर्ट", sorting: "सॉर्टिंग", sorted: "सॉर्टेड सिर्टिड सोर्टेड", insert: "इन्सर्ट इंसर्ट इनसर्ट", insertion: "इन्सर्शन इंसर्शन", delete: "डिलीट डिलिट", deletion: "डिलीशन", update: "अपडेट", merge: "मर्ज", quick: "क्विक",
  algorithm: "एल्गोरिदम एल्गोरिथम अल्गोरिदम", algorithms: "एल्गोरिदम्स", complexity: "कॉम्प्लेक्सिटी कॉम्पलेक्सिटी कम्प्लेक्सिटी कम्पलेक्सिटी", constant: "कॉन्स्टेंट कांस्टेंट", average: "एवरेज", worst: "वर्स्ट", case: "केस", best: "बेस्ट", log: "लॉग लाग", n: "एन",
  // Programming and computing
  data: "डेटा डाटा", structure: "स्ट्रक्चर", structures: "स्ट्रक्चर्स", function: "फंक्शन फ़ंक्शन फन्क्शन", functions: "फंक्शन्स", variable: "वेरिएबल वैरिएबल", variables: "वेरिएबल्स", loop: "लूप", recursion: "रिकर्शन रिकर्जन", recursive: "रिकर्सिव",
  code: "कोड", program: "प्रोग्राम", class: "क्लास", object: "ऑब्जेक्ट", objects: "ऑब्जेक्ट्स", method: "मेथड", inheritance: "इनहेरिटेंस", interface: "इंटरफेस इंटरफ़ेस", string: "स्ट्रिंग", integer: "इंटीजर", number: "नंबर नम्बर", numbers: "नंबर्स",
  memory: "मेमोरी मेमरी", address: "एड्रेस", process: "प्रोसेस", processes: "प्रोसेसेस", thread: "थ्रेड", threads: "थ्रेड्स", scheduling: "शेड्यूलिंग", deadlock: "डेडलॉक", page: "पेज", paging: "पेजिंग", cache: "कैश", file: "फाइल फ़ाइल",
  computer: "कंप्यूटर कम्प्यूटर", system: "सिस्टम", operating: "ऑपरेटिंग", operation: "ऑपरेशन", operations: "ऑपरेशन्स", server: "सर्वर", client: "क्लाइंट", network: "नेटवर्क", request: "रिक्वेस्ट", response: "रिस्पॉन्स रिस्पांस",
  database: "डेटाबेस डाटाबेस डेटबेस", query: "क्वेरी", queries: "क्वेरीज़ क्वेरीज", row: "रो", column: "कॉलम", columns: "कॉलम्स", primary: "प्राइमरी", foreign: "फॉरेन फ़ॉरेन", join: "जॉइन", normalization: "नॉर्मलाइजेशन नॉर्मलाइज़ेशन", transaction: "ट्रांजैक्शन ट्रांज़ैक्शन",
  input: "इनपुट", output: "आउटपुट", error: "एरर", test: "टेस्ट", testing: "टेस्टिंग", model: "मॉडल", API: "एपीआई", software: "सॉफ्टवेयर सॉफ़्टवेयर", design: "डिज़ाइन डिजाइन", user: "यूज़र यूजर", version: "वर्ज़न वर्जन",
  // Everyday English in answers
  empty: "एम्प्टी एंप्टी एम्टी एमटी", full: "फुल फ़ुल", size: "साइज़ साइज", space: "स्पेस", time: "टाइम", fast: "फास्ट फ़ास्ट फेस्ट फैस्ट", slow: "स्लो", first: "फर्स्ट फ़र्स्ट", last: "लास्ट", second: "सेकंड सेकेंड", next: "नेक्स्ट", previous: "प्रीवियस",
  start: "स्टार्ट", stop: "स्टॉप", store: "स्टोर", add: "ऐड एड", remove: "रिमूव", change: "चेंज", check: "चेक", find: "फाइंड फ़ाइंड", use: "यूज़ यूज", same: "सेम", different: "डिफरेंट डिफ़रेंट", example: "एग्जांपल एग्ज़ाम्पल एग्जाम्पल",
  problem: "प्रॉब्लम", solution: "सॉल्यूशन सोल्यूशन", simple: "सिंपल", order: "ऑर्डर", condition: "कंडीशन", true: "ट्रू", false: "फॉल्स फ़ॉल्स", step: "स्टेप", steps: "स्टेप्स", type: "टाइप", mark: "मार्क", position: "पोज़िशन पोजीशन पोजिशन",
  performance: "परफॉर्मेंस परफॉरमेंस", compare: "कंपेयर", direct: "डायरेक्ट", access: "एक्सेस", unique: "यूनिक", point: "पॉइंट प्वाइंट", level: "लेवल", left: "लेफ्ट लेफ़्ट", right: "राइट", sir: "सर", okay: "ओके", sorry: "सॉरी", yes: "यस", no: "नो",
  // Words AssemblyAI writes in Devanagari
  call: "कॉल", base: "बेस", out: "आउट",
};

export const englishWords: readonly (readonly [devanagari: string, english: string])[] =
  Object.entries(spellings).flatMap(([english, list]) => list.split(" ").map(word => [word, english] as const));
