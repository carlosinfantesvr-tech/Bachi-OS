import type {
  ExamItem,
  GradeEntry,
  ScheduleSlot,
  Subject,
  TaskItem,
  Trimester,
  WeekdayKey,
} from './types';

export const WEEKDAYS: Array<{ key: WeekdayKey; label: string; short: string }> = [
  { key: 'lunes', label: 'Lunes', short: 'Lun' },
  { key: 'martes', label: 'Martes', short: 'Mar' },
  { key: 'miercoles', label: 'Miércoles', short: 'Mié' },
  { key: 'jueves', label: 'Jueves', short: 'Jue' },
  { key: 'viernes', label: 'Viernes', short: 'Vie' },
];

export const DEFAULT_SUBJECTS_SEED: Array<{
  id: string;
  name: string;
  shortName: string;
  color: string;
}> = [
  { id: 'subj-ingles', name: 'Inglés', shortName: 'ING', color: '#38bdf8' },
  { id: 'subj-matematicas', name: 'Matemáticas', shortName: 'MAT', color: '#a855f7' },
  { id: 'subj-filosofia', name: 'Filosofía', shortName: 'FIL', color: '#f472b6' },
  { id: 'subj-tecnologia', name: 'Tecnología', shortName: 'TEC', color: '#2dd4bf' },
  { id: 'subj-lengua', name: 'Lengua', shortName: 'LEN', color: '#818cf8' },
  { id: 'subj-fyq', name: 'Física y Química', shortName: 'FyQ', color: '#60a5fa' },
  { id: 'subj-ef', name: 'Educación Física', shortName: 'EF', color: '#34d399' },
  { id: 'subj-creacion', name: 'Creación Digital', shortName: 'CD', color: '#c084fc' },
  { id: 'subj-software', name: 'Software Matemático', shortName: 'SM', color: '#22d3ee' },
  { id: 'subj-religion', name: 'Religión', shortName: 'REL', color: '#fbbf24' },
];

export const FIXED_WEEKLY_TIMETABLE: Record<WeekdayKey, string[]> = {
  lunes: [
    'Inglés',
    'Matemáticas',
    'Filosofía',
    'Recreo',
    'Tecnología',
    'Lengua',
    'Física y Química',
  ],
  martes: [
    'Inglés',
    'Educación Física',
    'Creación Digital',
    'Recreo',
    'Tecnología',
    'Software Matemático',
    'Matemáticas',
  ],
  miercoles: [
    'Física y Química',
    'Lengua',
    'Matemáticas',
    'Recreo',
    'Inglés',
    'Creación Digital',
    'Filosofía',
  ],
  jueves: [
    'Física y Química',
    'Religión',
    'Software Matemático',
    'Recreo',
    'Lengua',
    'Tecnología',
    'Inglés',
  ],
  viernes: [
    'Lengua',
    'Física y Química',
    'Filosofía',
    'Recreo',
    'Educación Física',
    'Tecnología',
    'Matemáticas',
  ],
};

export function buildDefaultSubjects(userId: string): Subject[] {
  return DEFAULT_SUBJECTS_SEED.map((s) => ({
    id: s.id,
    userId,
    name: s.name,
    shortName: s.shortName,
    color: s.color,
    teacher: '',
    room: '',
  }));
}

export function buildDefaultSchedule(userId: string, subjects: Subject[]): ScheduleSlot[] {
  const byName = new Map(subjects.map((s) => [s.name.toLowerCase(), s]));
  const slots: ScheduleSlot[] = [];

  for (const dayObj of WEEKDAYS) {
    const items = FIXED_WEEKLY_TIMETABLE[dayObj.key];
    items.forEach((label, index) => {
      const isBreak = label.toLowerCase() === 'recreo';
      const subject = isBreak ? undefined : byName.get(label.toLowerCase());
      slots.push({
        id: `slot-${dayObj.key}-${index + 1}`,
        userId,
        day: dayObj.key,
        slotOrder: index + 1,
        isBreak,
        subjectId: subject?.id ?? null,
        label,
        startTime: '',
        endTime: '',
      });
    });
  }

  return slots;
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function findSubjectByName(subjects: Subject[], queryName: string): Subject | undefined {
  const target = normalizeText(queryName);
  if (!target) return undefined;

  const exact = subjects.find((s) => normalizeText(s.name) === target);
  if (exact) return exact;

  const short = subjects.find((s) => normalizeText(s.shortName) === target);
  if (short) return short;

  // Common Spanish student aliases
  const aliases: Record<string, string> = {
    mates: 'matematicas',
    mate: 'matematicas',
    fyq: 'fisica y quimica',
    fisica: 'fisica y quimica',
    quimica: 'fisica y quimica',
    tecno: 'tecnologia',
    ef: 'educacion fisica',
    gimnasia: 'educacion fisica',
    filo: 'filosofia',
    reli: 'religion',
    lengua: 'lengua',
    castellano: 'lengua',
    digital: 'creacion digital',
    software: 'software matematico',
  };

  const aliasTarget = aliases[target];
  if (aliasTarget) {
    const aliased = subjects.find((s) => normalizeText(s.name) === aliasTarget);
    if (aliased) return aliased;
  }

  return subjects.find(
    (s) =>
      normalizeText(s.name).includes(target) ||
      target.includes(normalizeText(s.name))
  );
}

export function getGreetingByHour(hour: number): string {
  if (hour >= 6 && hour < 13) return '¡Buenos días!';
  if (hour >= 13 && hour < 20) return '¡Buenas tardes!';
  return '¡Buenas noches!';
}

export function getWeekdayFromDateStr(dateStr: string): WeekdayKey | null {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay();
  switch (day) {
    case 1:
      return 'lunes';
    case 2:
      return 'martes';
    case 3:
      return 'miercoles';
    case 4:
      return 'jueves';
    case 5:
      return 'viernes';
    default:
      return null;
  }
}

export function formatLocalDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatSpanishLongDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

export function formatSpanishShortDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
  }).format(dt);
}

export function daysUntilDate(targetDateStr: string, referenceDateStr: string): number {
  const [ty, tm, td] = targetDateStr.split('-').map(Number);
  const [ry, rm, rd] = referenceDateStr.split('-').map(Number);
  const t = Date.UTC(ty, tm - 1, td);
  const r = Date.UTC(ry, rm - 1, rd);
  return Math.round((t - r) / (1000 * 60 * 60 * 24));
}

export function resolveRelativeSpanishDate(
  phrase: string,
  referenceDate: Date = new Date()
): string | null {
  const norm = normalizeText(phrase);
  if (!norm) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(norm)) {
    return norm;
  }

  const base = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  if (norm === 'hoy') {
    return formatLocalDateISO(base);
  }
  if (norm === 'manana') {
    base.setDate(base.getDate() + 1);
    return formatLocalDateISO(base);
  }
  if (norm === 'pasado manana') {
    base.setDate(base.getDate() + 2);
    return formatLocalDateISO(base);
  }

  const dayMap: Record<string, number> = {
    domingo: 0,
    lunes: 1,
    martes: 2,
    miercoles: 3,
    jueves: 4,
    viernes: 5,
    sabado: 6,
  };

  for (const [name, targetDay] of Object.entries(dayMap)) {
    if (norm.includes(name)) {
      const currentDay = base.getDay();
      let diff = (targetDay - currentDay + 7) % 7;
      if (diff === 0 && !norm.includes('este')) {
        diff = 7;
      }
      base.setDate(base.getDate() + diff);
      return formatLocalDateISO(base);
    }
  }

  return null;
}

export function computeTaskProgress(tasks: TaskItem[]): {
  total: number;
  completed: number;
  pending: number;
  percentage: number;
} {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.completed).length;
  const pending = total - completed;
  const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);
  return { total, completed, pending, percentage };
}

export type WeightStatus = 'complete' | 'partial' | 'unweighted' | 'empty';

export interface SubjectTrimesterStats {
  subjectId: string;
  subjectName: string;
  trimester: Trimester;
  average: number | null;
  isProvisional: boolean;
  weightStatus: WeightStatus;
  knownWeightSum: number;
  scoredCount: number;
  missingScoreCount: number;
  missingWeightCount: number;
  entries: GradeEntry[];
}

export function calculateSubjectTrimesterStats(
  subject: Subject,
  trimester: Trimester,
  allGrades: GradeEntry[]
): SubjectTrimesterStats {
  const entries = allGrades.filter(
    (g) =>
      g.trimester === trimester &&
      (g.subjectId === subject.id ||
        normalizeText(g.subjectName) === normalizeText(subject.name))
  );

  if (trimester === 1) {
    const finalEntry = entries.find(
      (e) => e.category === 'final' && e.score !== null && e.score !== undefined
    );
    const scoredEntries = entries.filter(
      (e) => e.score !== null && e.score !== undefined
    );
    const score =
      finalEntry?.score ??
      (scoredEntries.length > 0
        ? round2(
            scoredEntries.reduce((acc, e) => acc + (e.score ?? 0), 0) /
              scoredEntries.length
          )
        : null);

    return {
      subjectId: subject.id,
      subjectName: subject.name,
      trimester,
      average: score !== null ? round2(score) : null,
      isProvisional: false,
      weightStatus: score !== null ? 'complete' : 'empty',
      knownWeightSum: score !== null ? 100 : 0,
      scoredCount: scoredEntries.length,
      missingScoreCount: entries.filter((e) => e.score === null).length,
      missingWeightCount: 0,
      entries,
    };
  }

  // Trimesters 2 & 3: exams, trabajos, prácticas, proyectos.
  // Never treat empty scores (null) as zero. Never invent weights.
  const scored = entries.filter(
    (e) => e.score !== null && e.score !== undefined && !Number.isNaN(e.score)
  );
  const missingScoreCount = entries.filter(
    (e) => e.score === null || e.score === undefined
  ).length;

  if (scored.length === 0) {
    return {
      subjectId: subject.id,
      subjectName: subject.name,
      trimester,
      average: null,
      isProvisional: false,
      weightStatus: 'empty',
      knownWeightSum: 0,
      scoredCount: 0,
      missingScoreCount,
      missingWeightCount: 0,
      entries,
    };
  }

  const withWeight = scored.filter(
    (e) => e.weight !== null && e.weight !== undefined && e.weight > 0
  );
  const missingWeightCount = scored.length - withWeight.length;
  const knownWeightSum = round2(
    withWeight.reduce((acc, e) => acc + (e.weight ?? 0), 0)
  );

  if (withWeight.length === 0) {
    // No weights known at all -> simple unweighted provisional mean
    const mean =
      scored.reduce((acc, e) => acc + (e.score ?? 0), 0) / scored.length;
    return {
      subjectId: subject.id,
      subjectName: subject.name,
      trimester,
      average: round2(mean),
      isProvisional: true,
      weightStatus: 'unweighted',
      knownWeightSum: 0,
      scoredCount: scored.length,
      missingScoreCount,
      missingWeightCount: scored.length,
      entries,
    };
  }

  if (
    missingWeightCount === 0 &&
    missingScoreCount === 0 &&
    Math.abs(knownWeightSum - 100) < 0.01
  ) {
    const weighted = withWeight.reduce(
      (acc, e) => acc + (e.score ?? 0) * ((e.weight ?? 0) / 100),
      0
    );
    return {
      subjectId: subject.id,
      subjectName: subject.name,
      trimester,
      average: round2(weighted),
      isProvisional: false,
      weightStatus: 'complete',
      knownWeightSum: 100,
      scoredCount: scored.length,
      missingScoreCount: 0,
      missingWeightCount: 0,
      entries,
    };
  }

  // Partial weights: compute weighted average over known weighted entries when all scored entries have weights,
  // or fallback to unweighted mean if some scored entries lack weights so no scored item is dropped silently.
  let average: number;
  if (missingWeightCount === 0 && knownWeightSum > 0) {
    average =
      withWeight.reduce((acc, e) => acc + (e.score ?? 0) * (e.weight ?? 0), 0) /
      knownWeightSum;
  } else {
    average = scored.reduce((acc, e) => acc + (e.score ?? 0), 0) / scored.length;
  }

  return {
    subjectId: subject.id,
    subjectName: subject.name,
    trimester,
    average: round2(average),
    isProvisional: true,
    weightStatus: 'partial',
    knownWeightSum,
    scoredCount: scored.length,
    missingScoreCount,
    missingWeightCount,
    entries,
  };
}

export interface TrimesterOverview {
  trimester: Trimester;
  average: number | null;
  isProvisional: boolean;
  subjectsWithGrades: number;
  totalSubjects: number;
  subjectStats: SubjectTrimesterStats[];
}

export interface GradeOverviewSummary {
  trimesters: Record<Trimester, TrimesterOverview>;
  globalAverage: number | null;
  subjectAverages: Array<{
    subject: Subject;
    t1: number | null;
    t2: number | null;
    t3: number | null;
    overall: number | null;
    isProvisional: boolean;
  }>;
  bestSubjects: Array<{ subjectName: string; average: number; color: string }>;
  worstSubjects: Array<{ subjectName: string; average: number; color: string }>;
  bestEntries: GradeEntry[];
  worstEntries: GradeEntry[];
}

export function calculateTrimesterOverview(
  subjects: Subject[],
  grades: GradeEntry[],
  trimester: Trimester
): TrimesterOverview {
  const subjectStats = subjects.map((s) =>
    calculateSubjectTrimesterStats(s, trimester, grades)
  );
  const graded = subjectStats.filter((st) => st.average !== null);
  const average =
    graded.length > 0
      ? round2(
          graded.reduce((acc, st) => acc + (st.average ?? 0), 0) / graded.length
        )
      : null;

  return {
    trimester,
    average,
    isProvisional: graded.some((st) => st.isProvisional),
    subjectsWithGrades: graded.length,
    totalSubjects: subjects.length,
    subjectStats,
  };
}

export function calculateGradeOverview(
  subjects: Subject[],
  grades: GradeEntry[]
): GradeOverviewSummary {
  const t1 = calculateTrimesterOverview(subjects, grades, 1);
  const t2 = calculateTrimesterOverview(subjects, grades, 2);
  const t3 = calculateTrimesterOverview(subjects, grades, 3);

  const subjectAverages = subjects.map((subject, idx) => {
    const s1 = t1.subjectStats[idx];
    const s2 = t2.subjectStats[idx];
    const s3 = t3.subjectStats[idx];
    const vals = [s1.average, s2.average, s3.average].filter(
      (v): v is number => v !== null
    );
    const overall =
      vals.length > 0
        ? round2(vals.reduce((a, b) => a + b, 0) / vals.length)
        : null;
    return {
      subject,
      t1: s1.average,
      t2: s2.average,
      t3: s3.average,
      overall,
      isProvisional: s1.isProvisional || s2.isProvisional || s3.isProvisional,
    };
  });

  const rankedSubjects = subjectAverages
    .filter((item): item is typeof item & { overall: number } => item.overall !== null)
    .map((item) => ({
      subjectName: item.subject.name,
      average: item.overall,
      color: item.subject.color,
    }))
    .sort((a, b) => b.average - a.average);

  const globalAverage =
    rankedSubjects.length > 0
      ? round2(
          rankedSubjects.reduce((acc, s) => acc + s.average, 0) /
            rankedSubjects.length
        )
      : null;

  const scoredEntries = grades
    .filter((g): g is GradeEntry & { score: number } => g.score !== null)
    .sort((a, b) => b.score - a.score);

  const bestCount =
    rankedSubjects.length <= 1
      ? rankedSubjects.length
      : Math.min(3, Math.ceil(rankedSubjects.length / 2));
  const bestSubjects = rankedSubjects.slice(0, bestCount);
  const bestNames = new Set(bestSubjects.map((s) => s.subjectName));
  const worstSubjects = [...rankedSubjects]
    .reverse()
    .filter((s) => !bestNames.has(s.subjectName))
    .slice(0, 3);

  return {
    trimesters: { 1: t1, 2: t2, 3: t3 },
    globalAverage,
    subjectAverages,
    bestSubjects,
    worstSubjects,
    bestEntries: scoredEntries.slice(0, 3),
    worstEntries: [...scoredEntries].reverse().slice(0, 3),
  };
}

export function getDayAgenda(
  dateStr: string,
  schedule: ScheduleSlot[],
  tasks: TaskItem[],
  exams: ExamItem[]
) {
  const weekday = getWeekdayFromDateStr(dateStr);
  const classes = weekday
    ? schedule
        .filter((s) => s.day === weekday)
        .sort((a, b) => a.slotOrder - b.slotOrder)
    : [];
  const dayTasks = tasks.filter((t) => t.dueDate === dateStr);
  const dayExams = exams.filter((e) => e.examDate === dateStr);

  return {
    dateStr,
    weekday,
    classes,
    tasks: dayTasks,
    exams: dayExams,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
