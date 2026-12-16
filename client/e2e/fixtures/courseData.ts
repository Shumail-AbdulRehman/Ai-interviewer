import type { TeacherCourse, TeacherCourses } from '../../src/lib/courseTypes';
import type { ClassView, StudentInterviewCard, TeacherAssignmentSummary, TeacherHome } from '../../src/lib/vivaTypes';
import { assignment, course, report, slot } from './vivaData';

const earlier = [
  ['h1', 'Arrays and complexity', '2030-10-18', 6.4, [6.5, 8.5, 5, 7]],
  ['h2', 'Linked lists', '2030-11-01', 6.9, [6, 8, 5.5, 7.5]],
  ['h3', 'Stacks and queues', '2030-11-15', 6.0, [6.5, 7.5, 4.5, null]],
  ['h4', 'Binary trees', '2030-11-29', 7.2, [5, 9, 6, 8]],
] as const;

const earlierAssignments: TeacherAssignmentSummary[] = earlier.map(([id, title, day, median, marks]) => {
  const taken = marks.filter(mark => mark !== null).length;
  return {
    ...assignment, id, title, median, taken, done: taken, deadline: `${day}T18:00:00.000Z`, interviewFrom: day, interviewTo: day,
    toCheck: 0, belowFive: marks.filter(mark => mark !== null && mark < 5).length, missed: marks.length - taken, notTaken: marks.length - taken,
  };
});

export const secondCourse = { id: 'c2', name: 'Operating Systems', courseCode: 'CS-330' };

/** The class view is live in the fixture, so both course answers are built from it. */
export function teacherHome(view: ClassView, needsReview: boolean): TeacherHome {
  const missed = view.students.filter(student => student.status === 'missed_deadline');
  return {
    assignments: view.total ? [view.header, ...earlierAssignments.toReversed()] : [view.header],
    attention: [
      ...(missed.length ? [{ kind: 'missed_deadline' as const, assignmentId: assignment.id, count: missed.length, names: missed.map(({ name }) => name), text: '' }] : []),
      ...(needsReview ? [{ kind: 'review' as const, assignmentId: assignment.id, count: 1, names: [report.student.name], text: '' }] : []),
    ],
  };
}

export function teacherCourses(view: ClassView, needsReview: boolean, joinRequests: number): TeacherCourses {
  return {
    courses: [
      { id: course.id, name: course.name, courseCode: course.courseCode, timezone: 'Asia/Karachi', students: view.total, joinRequests, ...teacherHome(view, needsReview) },
      {
        ...secondCourse, timezone: 'Asia/Karachi', students: 31, joinRequests: 0, attention: [],
        assignments: [{
          ...assignment, id: 'o1', classroomId: 'c2', title: 'Process scheduling', state: 'open', deadlinePassed: false, deadline: '2030-12-22T18:59:00.000Z',
          participants: 31, taken: 12, notTaken: 17, inInterview: 2, missed: 0, toCheck: 0, median: 6.1,
        }],
      },
    ],
    interviewsPerDay: [2, 0, 4, 7, 12, 9, 3, 0, 1, 5, 8, 14, 11, 6].map((count, index) => ({ date: `2030-12-${String(index + 3).padStart(2, '0')}`, count })),
  };
}

export function teacherCourse(view: ClassView): TeacherCourse {
  const history = view.total ? earlier : [];
  return {
    course: { id: course.id, name: course.name, courseCode: course.courseCode, timezone: 'Asia/Karachi', students: view.total, joinRequests: 0 },
    assignments: [
      ...history.map(([id, title, , median]) => ({ id, title, median, middleHalf: { low: median - 1.1, high: median + 1.2 }, distribution: [0, 0, 0, 1, 2, 4, 7, 6, 3, 1, 0] })),
      { id: assignment.id, title: assignment.title, median: view.median, distribution: view.distribution, middleHalf: view.median === null ? null : { low: 4.6, high: 5.9 } },
    ],
    topics: view.total ? [
      { id: 't1', name: 'Deletion with tombstones', assignmentId: assignment.id, assignmentTitle: assignment.title, notUnderstood: 18, assessed: 31 },
      { id: 't2', name: 'Tree rotations', assignmentId: 'h4', assignmentTitle: 'Binary trees', notUnderstood: 14, assessed: 40 },
      { id: 't3', name: 'Amortised cost', assignmentId: 'h1', assignmentTitle: 'Arrays and complexity', notUnderstood: 11, assessed: 41 },
    ] : [],
    students: view.students.map(({ participantId, name, roll, attemptId, status, score, needsReview, takenAt }, index) => ({
      userId: participantId, membershipId: `member-${participantId}`, name, email: `${(roll ?? participantId).toLowerCase()}@example.test`, joinedAt: '2030-09-20T09:00:00.000Z',
      marks: [
        ...history.map(([id, , day, , marks]) => {
          const mark = marks[index] ?? null;
          return {
            assignmentId: id, attemptId: mark === null ? null : `${id}-${participantId}`, status: mark === null ? 'missed_deadline' as const : 'marked' as const,
            score: mark, needsReview: false, takenAt: mark === null ? null : `${day}T09:00:00.000Z`,
          };
        }),
        { assignmentId: assignment.id, attemptId, status, score, needsReview, takenAt },
      ],
    })),
  };
}

function finished(id: string, title: string, classroom: { id: string; name: string }, day: string, minutes: number): StudentInterviewCard {
  return {
    assignment: { id, title, course: classroom.name, classroomId: classroom.id }, slotStartsAt: null, opensAt: `${day}T04:00:00.000Z`, closesAt: `${day}T18:59:00.000Z`,
    isRetake: false, state: 'done', durationSec: minutes * 60,
  };
}

/** A student half way through a term, with every kind of interview. */
export const studentTerm: StudentInterviewCard[] = [
  { assignment: { id: assignment.id, title: assignment.title, course: course.name, classroomId: course.id }, slotStartsAt: null, opensAt: slot.opensAt, closesAt: '2030-12-18T18:59:00.000Z', isRetake: false, state: 'open', durationSec: null, estimatedDurationSec: 360 },
  { assignment: { id: 'o1', title: 'Process scheduling', course: secondCourse.name, classroomId: secondCourse.id }, slotStartsAt: null, opensAt: slot.opensAt, closesAt: '2030-12-23T18:59:00.000Z', isRetake: false, state: 'open', durationSec: null, estimatedDurationSec: 420 },
  { assignment: { id: 'h5', title: 'Heaps and priority queues', course: course.name, classroomId: course.id }, slotStartsAt: null, opensAt: null, closesAt: '2030-12-29T18:59:00.000Z', isRetake: false, state: 'preparing', durationSec: null },
  finished('h4', 'Binary trees', course, '2030-12-05', 9),
  finished('h3', 'Stacks and queues', course, '2030-11-20', 8),
  finished('o0', 'Threads', secondCourse, '2030-11-18', 6),
  { ...finished('o2', 'Memory paging', secondCourse, '2030-11-10', 0), state: 'closed', durationSec: null },
  finished('h2', 'Linked lists', course, '2030-11-06', 7),
  finished('h1', 'Arrays and complexity', course, '2030-10-22', 5),
];
