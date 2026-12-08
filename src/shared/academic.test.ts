import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultSchedule,
  buildDefaultSubjects,
  calculateGradeOverview,
  calculateSubjectTrimesterStats,
  computeTaskProgress,
  findSubjectByName,
  getDayAgenda,
  getGreetingByHour,
  resolveRelativeSpanishDate,
} from './academic';
import type { GradeEntry, TaskItem } from './types';

test('default subjects and fixed schedule match the exact Bachillerato timetable', () => {
  const subjects = buildDefaultSubjects('u1');
  assert.equal(subjects.length, 10);

  const schedule = buildDefaultSchedule('u1', subjects);
  assert.equal(schedule.length, 35); // 5 days * 7 slots (6 classes + 1 recreo)

  const lunes = schedule.filter((s) => s.day === 'lunes').map((s) => s.label);
  assert.deepEqual(lunes, [
    'Inglés',
    'Matemáticas',
    'Filosofía',
    'Recreo',
    'Tecnología',
    'Lengua',
    'Física y Química',
  ]);

  const viernes = schedule.filter((s) => s.day === 'viernes').map((s) => s.label);
  assert.deepEqual(viernes, [
    'Lengua',
    'Física y Química',
    'Filosofía',
    'Recreo',
    'Educación Física',
    'Tecnología',
    'Matemáticas',
  ]);
});

test('subject lookup handles accents and common Spanish abbreviations', () => {
  const subjects = buildDefaultSubjects('u1');
  assert.equal(findSubjectByName(subjects, 'matematicas')?.name, 'Matemáticas');
  assert.equal(findSubjectByName(subjects, 'Mates')?.name, 'Matemáticas');
  assert.equal(findSubjectByName(subjects, 'FyQ')?.name, 'Física y Química');
  assert.equal(findSubjectByName(subjects, 'tecno')?.name, 'Tecnología');
});

test('trimester 2 grade calculation ignores empty scores and marks missing weights as provisional', () => {
  const subjects = buildDefaultSubjects('u1');
  const math = subjects.find((s) => s.name === 'Matemáticas')!;

  const grades: GradeEntry[] = [
    {
      id: 'g1',
      userId: 'u1',
      subjectId: math.id,
      subjectName: math.name,
      trimester: 2,
      category: 'examen',
      title: 'Examen Tema 3',
      score: 8,
      weight: null,
      date: '2026-12-01',
      notes: '',
      createdAt: '2026-12-01T10:00:00Z',
    },
    {
      id: 'g2',
      userId: 'u1',
      subjectId: math.id,
      subjectName: math.name,
      trimester: 2,
      category: 'practica',
      title: 'Práctica pendiente',
      score: null, // Must NOT be treated as 0
      weight: null,
      date: '2026-12-05',
      notes: '',
      createdAt: '2026-12-05T10:00:00Z',
    },
  ];

  const stats = calculateSubjectTrimesterStats(math, 2, grades);
  assert.equal(stats.average, 8);
  assert.equal(stats.isProvisional, true);
  assert.equal(stats.weightStatus, 'unweighted');
  assert.equal(stats.missingScoreCount, 1);
});

test('trimester 2 weighted calculation becomes final only when all weights sum to 100%', () => {
  const subjects = buildDefaultSubjects('u1');
  const math = subjects.find((s) => s.name === 'Matemáticas')!;

  const partialGrades: GradeEntry[] = [
    {
      id: 'g1',
      userId: 'u1',
      subjectId: math.id,
      subjectName: math.name,
      trimester: 2,
      category: 'examen',
      title: 'Parcial 1',
      score: 9,
      weight: 60,
      date: '2026-12-01',
      notes: '',
      createdAt: '2026-12-01T10:00:00Z',
    },
  ];

  const partialStats = calculateSubjectTrimesterStats(math, 2, partialGrades);
  assert.equal(partialStats.average, 9);
  assert.equal(partialStats.isProvisional, true);
  assert.equal(partialStats.weightStatus, 'partial');
  assert.equal(partialStats.knownWeightSum, 60);

  const completeGrades: GradeEntry[] = [
    ...partialGrades,
    {
      id: 'g2',
      userId: 'u1',
      subjectId: math.id,
      subjectName: math.name,
      trimester: 2,
      category: 'trabajo',
      title: 'Trabajo',
      score: 7,
      weight: 40,
      date: '2026-12-03',
      notes: '',
      createdAt: '2026-12-03T10:00:00Z',
    },
  ];

  const finalStats = calculateSubjectTrimesterStats(math, 2, completeGrades);
  // 9 * 0.6 + 7 * 0.4 = 5.4 + 2.8 = 8.2
  assert.equal(finalStats.average, 8.2);
  assert.equal(finalStats.isProvisional, false);
  assert.equal(finalStats.weightStatus, 'complete');
});

test('grade overview ranks best and worst subjects accurately', () => {
  const subjects = buildDefaultSubjects('u1');
  const math = subjects.find((s) => s.name === 'Matemáticas')!;
  const eng = subjects.find((s) => s.name === 'Inglés')!;

  const grades: GradeEntry[] = [
    {
      id: 'g1',
      userId: 'u1',
      subjectId: math.id,
      subjectName: math.name,
      trimester: 1,
      category: 'final',
      title: 'Nota final 1.º Trimestre',
      score: 9.2,
      weight: 100,
      date: '2026-11-20',
      notes: '',
      createdAt: '2026-11-20T10:00:00Z',
    },
    {
      id: 'g2',
      userId: 'u1',
      subjectId: eng.id,
      subjectName: eng.name,
      trimester: 1,
      category: 'final',
      title: 'Nota final 1.º Trimestre',
      score: 6.4,
      weight: 100,
      date: '2026-11-20',
      notes: '',
      createdAt: '2026-11-20T10:00:00Z',
    },
  ];

  const overview = calculateGradeOverview(subjects, grades);
  assert.equal(overview.globalAverage, 7.8);
  assert.equal(overview.bestSubjects[0].subjectName, 'Matemáticas');
  assert.equal(overview.worstSubjects[0].subjectName, 'Inglés');
  assert.equal(
    overview.bestSubjects.some((b) =>
      overview.worstSubjects.some((w) => w.subjectName === b.subjectName)
    ),
    false
  );
});

test('relative Spanish date resolution and day agenda work accurately', () => {
  // 2026-12-08 is a Tuesday (martes)
  const tuesday = new Date(2026, 11, 8);
  assert.equal(resolveRelativeSpanishDate('hoy', tuesday), '2026-12-08');
  assert.equal(resolveRelativeSpanishDate('mañana', tuesday), '2026-12-09');
  assert.equal(resolveRelativeSpanishDate('viernes', tuesday), '2026-12-11');
  assert.equal(resolveRelativeSpanishDate('jueves', tuesday), '2026-12-10');

  const subjects = buildDefaultSubjects('u1');
  const schedule = buildDefaultSchedule('u1', subjects);
  const agenda = getDayAgenda('2026-12-09', schedule, [], []);
  assert.equal(agenda.weekday, 'miercoles');
  assert.equal(agenda.classes.length, 7);
  assert.equal(agenda.classes[0].label, 'Física y Química');
});

test('greeting and task progress helpers compute expected values', () => {
  assert.equal(getGreetingByHour(9), '¡Buenos días!');
  assert.equal(getGreetingByHour(16), '¡Buenas tardes!');
  assert.equal(getGreetingByHour(22), '¡Buenas noches!');

  const tasks: TaskItem[] = [
    {
      id: 't1',
      userId: 'u1',
      subjectId: null,
      subjectName: 'Matemáticas',
      title: 'Ejercicios',
      description: '',
      taskType: 'deberes',
      dueDate: '2026-12-10',
      priority: 'alta',
      completed: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 't2',
      userId: 'u1',
      subjectId: null,
      subjectName: 'Lengua',
      title: 'Comentario',
      description: '',
      taskType: 'trabajo',
      dueDate: '2026-12-11',
      priority: 'media',
      completed: false,
      createdAt: '',
      updatedAt: '',
    },
  ];

  assert.deepEqual(computeTaskProgress(tasks), {
    total: 2,
    completed: 1,
    pending: 1,
    percentage: 50,
  });
});
