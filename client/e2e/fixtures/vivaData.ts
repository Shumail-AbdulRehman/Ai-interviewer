import type {
  TeacherAssignmentSummary, ClassView, PrepareStatus, StudentInterviews, StudentReport,
  TopicGuideView, InterviewRecording } from '../../src/lib/vivaTypes';

export const course = { id: 'c1', name: 'Data Structures', courseCode: 'CS-212', _count: { memberships: 4 } };
export const assignment: TeacherAssignmentSummary = {
  id: 'a1', title: 'Hash tables and collision resolution', classroomId: course.id,
  interviewFrom: '2030-12-16', interviewTo: '2030-12-17', topicCount: 5, prepareStatus: 'READY',
  deadline: '2030-12-17T18:00:00.000Z', deadlinePassed: true, participants: 4, taken: 2,
  inInterview: 0, notTaken: 2, belowFive: 1, toCheck: 1,
  done: 2, total: 4, missed: 2, median: 5.3, state: 'finished',
};

export const reportStudent = 'Hamza Raza';
export const wrongWords = 'search phir bhi chalti rahegi';
export const answer = `Slot ko empty kar do, ${wrongWords}.`;
export const correctIdea = 'Leave a tombstone so searches keep probing past the deleted key.';
export const opener = 'Linear probing table se ek key delete karni ho to aap kya karenge?';
export const probe = 'Ab C search karein. Empty slot pe pohanch kar kya hoga?';
export const nextQuestion = 'Load factor kya hai, aur resize kab karna chahiye?';

export const topicGuide: TopicGuideView = {
  pdfName: 'A3_hash_tables.pdf',
  topics: [
    {
      id: 'clustering', name: 'Primary clustering', kind: 'extra', source: { section: 'Section 3', page: 5 },
      understandingPoints: [
        { id: 'cluster-growth', text: 'Why runs form and grow in linear probing' },
        { id: 'cluster-cost', text: 'How runs slow inserts and searches' },
      ],
      reasoningChecks: ['Compare the cost of inserting at the start of a long run and in an empty region.'],
      wrongBeliefs: [{ id: 'only-when-full', text: 'Clusters only appear when the table is nearly full', wouldPredict: 'A large run cannot form in a mostly empty table.' }],
      modelExplanation: 'Keys that hash anywhere inside a run probe to its end, extending it. Longer runs attract more keys.',
      openingQuestion: 'Linear probing mein clusters kyun bante hain?',
    },
    {
      id: 'tombstones', name: 'Deletion with tombstones', kind: 'core', source: { section: 'Section 3', page: 4 },
      understandingPoints: [
        { id: 'empty-slot', text: 'Why emptying a slot breaks later searches' },
        { id: 'tombstone-rules', text: 'How search and insert treat a tombstone' },
      ],
      reasoningChecks: ['Trace a search for a colliding key after deleting the key ahead of it.'],
      wrongBeliefs: [{ id: 'delete-to-empty', text: 'Deleting just sets the slot to empty', wouldPredict: 'The next key can still be found.' }],
      modelExplanation: 'Search stops at a truly empty slot. A tombstone records that the probe chain may continue.',
      openingQuestion: opener,
    },
    {
      id: 'resizing', name: 'Load factor and resizing', kind: 'core', source: { section: 'Section 2', page: 3 },
      understandingPoints: [
        { id: 'load-performance', text: 'Why performance drops as load rises' },
        { id: 'rehash', text: 'Why every key must be rehashed after resizing' },
      ],
      reasoningChecks: ['Compute the index of the same hash before and after doubling capacity.'],
      wrongBeliefs: [{ id: 'keep-index', text: 'Keys keep their index in the bigger array', wouldPredict: 'A lookup with the new modulo still starts at the old index.' }],
      modelExplanation: 'Load factor is the number of stored keys divided by capacity. After resizing, keys use the new capacity.',
      openingQuestion: nextQuestion,
    },
    {
      id: 'collision-resolution', name: 'Chaining vs open addressing', kind: 'core', source: { section: 'Section 2', page: 2 },
      understandingPoints: [
        { id: 'collision-storage', text: 'How each strategy stores colliding keys' },
        { id: 'collision-tradeoffs', text: 'The trade-offs in memory and at high load' },
      ],
      reasoningChecks: ['Show where a third colliding key would go with each strategy.'],
      wrongBeliefs: [{ id: 'unlimited-probing', text: 'Open addressing never runs out of space', wouldPredict: 'Inserts succeed even with every slot occupied.' }],
      modelExplanation: 'Chaining groups colliding keys in buckets. Open addressing probes for a usable slot.',
      openingQuestion: 'Collision handle karne ke do tareeqe kaun se hain?',
    },
    {
      id: 'hash-functions', name: 'Hash functions', kind: 'core', source: { section: 'Section 1', page: 1 },
      understandingPoints: [
        { id: 'hash-distribution', text: 'What a good hash function does' },
        { id: 'hash-modulo', text: 'Why table size and modulo matter' },
      ],
      reasoningChecks: ['Explain what happens if all hashes share a factor with the capacity.'],
      wrongBeliefs: [{ id: 'any-number', text: 'Any function that returns a number is fine', wouldPredict: 'A constant hash works as well as an evenly distributed hash.' }],
      modelExplanation: 'A hash maps a key to a number. Reducing it modulo capacity produces an index.',
      openingQuestion: 'Hash function ka main kaam kya hota hai?',
    },
  ],
};

const topicOrder = ['tombstones', 'resizing', 'hash-functions', 'collision-resolution', 'clustering'];
const verdicts = {
  Hamza: ['not', 'partly', 'understood', 'understood', 'understood'],
  Ayesha: ['partly', 'not', 'not', 'understood', 'not_asked'],
  unasked: ['not_asked', 'not_asked', 'not_asked', 'not_asked', 'not_asked'],
} satisfies Record<string, ClassView['students'][number]['topicVerdicts']>;

export const slot = {
  slotStartsAt: '2030-12-16T05:00:00.000Z',
  opensAt: '2030-12-16T04:55:00.000Z',
  closesAt: '2030-12-16T05:15:00.000Z',
};

const students: ClassView['students'] = [
  { participantId: 'p1', attemptId: 'at1', name: reportStudent, roll: 'BSCS-22-041',
    slotStartsAt: null, takenAt: slot.slotStartsAt, retakeClosesAt: null, markingAttemptId: null, status: 'marked', needsReview: true, topicVerdicts: verdicts.Hamza, score: 6.5 },
  { participantId: 'p2', attemptId: 'at2', name: 'Ayesha Khan', roll: 'BSCS-22-018',
    slotStartsAt: null, takenAt: slot.closesAt, retakeClosesAt: null, markingAttemptId: null, status: 'marked', needsReview: false, topicVerdicts: verdicts.Ayesha, score: 4 },
  { participantId: 'p3', attemptId: null, name: 'Bilal Siddiqi', roll: null,
    slotStartsAt: null, takenAt: null, retakeClosesAt: null, markingAttemptId: null, status: 'missed_deadline', needsReview: false, topicVerdicts: verdicts.unasked, score: null },
  { participantId: 'p4', attemptId: null, name: 'Sara Ali', roll: null,
    slotStartsAt: null, takenAt: null, retakeClosesAt: null, markingAttemptId: null, status: 'missed_deadline', needsReview: false, topicVerdicts: verdicts.unasked, score: null },
];

export const classView: ClassView = {
  header: assignment, students,
  topics: topicOrder.map((id, index) => {
    const topic = topicGuide.topics.find(item => item.id === id)!;
    const marks = students.map(student => student.topicVerdicts[index]);
    return {
      id, name: topic.name, kind: topic.kind,
      understood: marks.filter(mark => mark === 'understood').length,
      partly: marks.filter(mark => mark === 'partly').length,
      notUnderstood: marks.filter(mark => mark === 'not').length,
      commonMistake: id === 'tombstones' ? { text: topic.wrongBeliefs[0].text, count: 1 } : null,
    };
  }),
  distribution: [0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0],
  median: 5.3, belowFive: 1, interviewed: 2, total: 4, avgDurationSec: 485,
};

const firstQuestion = { kind: 'Opening question', question: opener, answer: 'Slot ko empty kar do.', highlights: [], broke: false, questionSequence: 1, answerSequence: 2 };
export const urduAnswer = 'جب load factor بڑھ جائے تو table کو resize کرنا چاہیے';
const resizeQuestion = { kind: 'Opening question', question: nextQuestion, answer: urduAnswer, highlights: [], broke: false, questionSequence: 5, answerSequence: 6 };
const testClaim = {
  kind: 'Test their claim', question: probe, answer,
  highlights: [{ start: answer.indexOf(wrongWords), end: answer.indexOf(wrongWords) + wrongWords.length, tone: 'wrong' }],
  broke: true, questionSequence: 3, answerSequence: 4,
} satisfies StudentReport['topics'][number]['steps'][number];

export const report: StudentReport = {
  student: { name: reportStudent, roll: students[0].roll },
  attempt: { id: 'at1', assignmentId: assignment.id, participantId: 'p1', startedAt: slot.slotStartsAt, durationSec: 520, disconnections: { count: 0, offlineSec: 0 }, connectionLost: false, markingStatus: 'marked' },
  aiScore: 6.5, teacherScore: null, teacherReason: null, scoreStatus: 'SCORED',
  summary: 'Hamza explained collision handling but could not predict what a search returns after a deletion.',
  needsReview: true, reviewReasons: ['low_confidence'], earlierAttempts: [],
  topics: classView.topics.map(({ id, name, kind }, index) => ({
    id, name, kind, verdict: verdicts.Hamza[index],
    finding: ['Could state the deletion rule but could not apply it to a colliding key.', 'Knows when to resize, but not what happens to the old keys.'][index] ?? null,
    steps: index === 0 ? [firstQuestion, testClaim] : index === 1 ? [resizeQuestion] : [],
    whatsWrong: index === 0 ? 'An empty slot ends the search before it reaches the later key.' : null,
    correctIdea: index === 0 ? correctIdea : null,
    evidenceLine: index === 0 ? wrongWords : null,
  })),
  transcript: [opener, firstQuestion.answer, probe, answer, nextQuestion, urduAnswer].map((text, index) => ({
    sequence: index + 1, speaker: index % 2 === 0 ? 'examiner' : 'student',
    text, displayText: null, createdAt: new Date(Date.parse(slot.slotStartsAt) + index * 20_000).toISOString(),
  })),
};

/** Two questions and two answers. The second answer has the examiner's "Take your time" in the middle. */
export const recording: InterviewRecording = {
  pieces: ([['examiner', 1], ['student', 2], ['examiner', 3], ['student', 4], ['examiner', null], ['student', 4]] as const)
    .map(([speaker, sequence], index) => ({ id: `piece-${index + 1}`, speaker, sequence, startMs: index * 5_000, durationMs: 4_000 })),
  deletedOn: '2027-03-17T10:00:00.000Z',
};

export const openTime = '2030-12-16T05:00:00Z';
export const studentInterviews: StudentInterviews = [
  { slotStartsAt: null, opensAt: slot.opensAt, closesAt: assignment.deadline, isRetake: false,
    assignment: { id: assignment.id, title: assignment.title, course: course.name, classroomId: course.id }, state: 'open', durationSec: null },
  {
    slotStartsAt: '2030-12-09T05:00:00Z', opensAt: '2030-12-09T04:55:00Z', closesAt: '2030-12-09T05:15:00Z',
    assignment: { id: 'past', title: 'Queues and stacks', course: course.name, classroomId: course.id }, state: 'done', isRetake: false, durationSec: 480,
  },
];

const prepareSteps = [
  { key: 'READ_PDF', detail: '5 pages' },
  { key: 'BUILD_GUIDE', detail: '5 topics' },
  { key: 'MAKE_AUDIO', detail: '16 audio clips' },
  { key: 'SCHEDULE', detail: '4 slots' },
  { key: 'PUBLISH', detail: null },
] satisfies Pick<PrepareStatus['steps'][number], 'key' | 'detail'>[];

export function preparation(step: NonNullable<PrepareStatus['step']>, error: PrepareStatus['error'] = null): PrepareStatus {
  const active = step === 'DONE' ? prepareSteps.length : prepareSteps.findIndex(item => item.key === step);
  return {
    status: error ? 'FAILED' : step === 'DONE' ? 'READY' : 'PREPARING',
    step,
    steps: prepareSteps.map((item, index) => ({
      key: item.key, state: index < active ? 'done' : index === active ? 'active' : 'todo',
      detail: index < active ? item.detail : null,
    })),
    error,
  };
}
