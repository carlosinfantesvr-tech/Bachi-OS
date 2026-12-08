import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildDefaultSchedule,
  buildDefaultSubjects,
  findSubjectByName,
} from '../src/shared/academic.ts';
import type {
  AcademicState,
  ChatMessage,
  Conversation,
  ExamItem,
  GradeCategory,
  GradeEntry,
  PendingAIAction,
  ScheduleSlot,
  Subject,
  TaskItem,
  TaskPriority,
  TaskType,
  Trimester,
  UserProfile,
  UserSettings,
  WeekdayKey,
} from '../src/shared/types.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'bachi-os-store.json');

interface PersistedDatabase {
  users: Record<string, UserProfile>;
  settings: Record<string, UserSettings>;
  subjects: Record<string, Subject[]>;
  schedule: Record<string, ScheduleSlot[]>;
  tasks: Record<string, TaskItem[]>;
  exams: Record<string, ExamItem[]>;
  grades: Record<string, GradeEntry[]>;
  conversations: Record<string, Conversation[]>;
  messages: Record<string, ChatMessage[]>;
}

export const DEFAULT_USER_ID = 'student-bachi-1';

export function isSupabaseConfigured(): boolean {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(
    url &&
      key &&
      url.startsWith('https://') &&
      !url.includes('YOUR_') &&
      !key.includes('YOUR_')
  );
}

function createInitialDb(): PersistedDatabase {
  const now = new Date().toISOString();
  const subjects = buildDefaultSubjects(DEFAULT_USER_ID);
  const schedule = buildDefaultSchedule(DEFAULT_USER_ID, subjects);
  const welcomeConvId = 'conv-welcome';

  return {
    users: {
      [DEFAULT_USER_ID]: {
        id: DEFAULT_USER_ID,
        email: '',
        displayName: 'Estudiante',
        courseLabel: '1.º Bachillerato · Tecnológico',
        createdAt: now,
      },
    },
    settings: {
      [DEFAULT_USER_ID]: {
        userId: DEFAULT_USER_ID,
        studentName: 'Estudiante',
        courseLabel: '1.º Bachillerato · Tecnológico',
        activeTrimester: 2,
        updatedAt: now,
      },
    },
    subjects: {
      [DEFAULT_USER_ID]: subjects,
    },
    schedule: {
      [DEFAULT_USER_ID]: schedule,
    },
    tasks: {
      [DEFAULT_USER_ID]: [],
    },
    exams: {
      [DEFAULT_USER_ID]: [],
    },
    grades: {
      [DEFAULT_USER_ID]: [],
    },
    conversations: {
      [DEFAULT_USER_ID]: [
        {
          id: welcomeConvId,
          userId: DEFAULT_USER_ID,
          title: 'Asistente académico',
          createdAt: now,
          updatedAt: now,
        },
      ],
    },
    messages: {
      [DEFAULT_USER_ID]: [
        {
          id: 'msg-welcome',
          conversationId: welcomeConvId,
          userId: DEFAULT_USER_ID,
          role: 'assistant',
          content:
            'Hola, soy BACHI AI. Puedo consultar tu horario, calcular tus medias, organizar tu tarde o ayudarte a apuntar exámenes, tareas y notas (siempre pidiéndote confirmación antes de guardar nada). ¿En qué te ayudo hoy?',
          pendingAction: null,
          createdAt: now,
        },
      ],
    },
  };
}

function ensureUserPartition(db: PersistedDatabase, userId: string): void {
  if (!db.users[userId]) {
    const now = new Date().toISOString();
    const subjects = buildDefaultSubjects(userId);
    const schedule = buildDefaultSchedule(userId, subjects);
    db.users[userId] = {
      id: userId,
      email: '',
      displayName: 'Estudiante',
      courseLabel: '1.º Bachillerato · Tecnológico',
      createdAt: now,
    };
    db.settings[userId] = {
      userId,
      studentName: 'Estudiante',
      courseLabel: '1.º Bachillerato · Tecnológico',
      activeTrimester: 2,
      updatedAt: now,
    };
    db.subjects[userId] = subjects;
    db.schedule[userId] = schedule;
    db.tasks[userId] = [];
    db.exams[userId] = [];
    db.grades[userId] = [];
    db.conversations[userId] = [];
    db.messages[userId] = [];
  }
}

function readDb(): PersistedDatabase {
  try {
    if (!fs.existsSync(STORE_FILE)) {
      const initial = createInitialDb();
      writeDb(initial);
      return initial;
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as PersistedDatabase;
    ensureUserPartition(parsed, DEFAULT_USER_ID);
    return parsed;
  } catch (err) {
    console.error('Error reading store file, initializing fresh store:', err);
    const initial = createInitialDb();
    writeDb(initial);
    return initial;
  }
}

function writeDb(db: PersistedDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, STORE_FILE);
}

async function syncSupabaseTable(
  table: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  payload?: unknown,
  matchParams?: string
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const baseUrl = process.env.SUPABASE_URL!.replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const query = matchParams ? `?${matchParams}` : '';
  try {
    const res = await fetch(`${baseUrl}/rest/v1/${table}${query}`, {
      method,
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: payload !== undefined ? JSON.stringify(payload) : undefined,
    });
    if (!res.ok) {
      console.warn(`Supabase sync warning (${table} ${method}): ${res.status}`);
    }
  } catch (err) {
    console.warn(`Supabase sync error (${table}):`, err);
  }
}

export function getAcademicState(userId: string = DEFAULT_USER_ID): AcademicState {
  const db = readDb();
  ensureUserPartition(db, userId);

  return {
    user: db.users[userId],
    settings: db.settings[userId],
    subjects: db.subjects[userId] ?? [],
    schedule: db.schedule[userId] ?? [],
    tasks: db.tasks[userId] ?? [],
    exams: db.exams[userId] ?? [],
    grades: db.grades[userId] ?? [],
    conversations: db.conversations[userId] ?? [],
    messages: db.messages[userId] ?? [],
    storageBackend: isSupabaseConfigured() ? 'supabase-postgres' : 'server-file',
  };
}

export function updateUserSettings(
  userId: string,
  patch: Partial<Pick<UserSettings, 'studentName' | 'courseLabel' | 'activeTrimester'>>
): UserSettings {
  const db = readDb();
  ensureUserPartition(db, userId);
  const current = db.settings[userId];
  const next: UserSettings = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  db.settings[userId] = next;
  db.users[userId] = {
    ...db.users[userId],
    displayName: next.studentName,
    courseLabel: next.courseLabel,
  };
  writeDb(db);
  void syncSupabaseTable('settings', 'POST', {
    user_id: userId,
    student_name: next.studentName,
    course_label: next.courseLabel,
    active_trimester: next.activeTrimester,
    updated_at: next.updatedAt,
  });
  return next;
}

export function createSubject(
  userId: string,
  input: { name: string; shortName?: string; color?: string; teacher?: string; room?: string }
): Subject {
  const db = readDb();
  ensureUserPartition(db, userId);
  const name = input.name.trim();
  const shortName =
    input.shortName?.trim() ||
    name
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 4);
  const subj: Subject = {
    id: `subj-${crypto.randomUUID().slice(0, 8)}`,
    userId,
    name,
    shortName,
    color: input.color || '#8b5cf6',
    teacher: input.teacher?.trim() || '',
    room: input.room?.trim() || '',
  };
  db.subjects[userId].push(subj);
  writeDb(db);
  void syncSupabaseTable('subjects', 'POST', {
    id: subj.id,
    user_id: userId,
    name: subj.name,
    short_name: subj.shortName,
    color: subj.color,
    teacher: subj.teacher,
    room: subj.room,
  });
  return subj;
}

export function updateSubject(
  userId: string,
  subjectId: string,
  patch: Partial<Omit<Subject, 'id' | 'userId'>>
): Subject | null {
  const db = readDb();
  ensureUserPartition(db, userId);
  const idx = db.subjects[userId].findIndex((s) => s.id === subjectId);
  if (idx === -1) return null;
  const updated: Subject = { ...db.subjects[userId][idx], ...patch };
  db.subjects[userId][idx] = updated;
  writeDb(db);
  return updated;
}

export function deleteSubject(userId: string, subjectId: string): boolean {
  const db = readDb();
  ensureUserPartition(db, userId);
  const before = db.subjects[userId].length;
  db.subjects[userId] = db.subjects[userId].filter((s) => s.id !== subjectId);
  if (db.subjects[userId].length === before) return false;
  writeDb(db);
  return true;
}

export function updateScheduleSlot(
  userId: string,
  slotId: string,
  patch: Partial<Pick<ScheduleSlot, 'label' | 'subjectId' | 'startTime' | 'endTime' | 'isBreak'>>
): ScheduleSlot | null {
  const db = readDb();
  ensureUserPartition(db, userId);
  const idx = db.schedule[userId].findIndex((s) => s.id === slotId);
  if (idx === -1) return null;

  const existing = db.schedule[userId][idx];
  let resolvedSubjectId = patch.subjectId !== undefined ? patch.subjectId : existing.subjectId;
  let resolvedLabel = patch.label !== undefined ? patch.label.trim() : existing.label;

  if (patch.subjectId) {
    const subj = db.subjects[userId].find((s) => s.id === patch.subjectId);
    if (subj && patch.label === undefined) {
      resolvedLabel = subj.name;
    }
  } else if (patch.label && !patch.isBreak) {
    const subj = findSubjectByName(db.subjects[userId], patch.label);
    resolvedSubjectId = subj?.id ?? null;
    if (subj) resolvedLabel = subj.name;
  }

  const updated: ScheduleSlot = {
    ...existing,
    ...patch,
    label: resolvedLabel,
    subjectId: patch.isBreak ? null : resolvedSubjectId,
  };
  db.schedule[userId][idx] = updated;
  writeDb(db);
  return updated;
}

export function addScheduleSlot(
  userId: string,
  day: WeekdayKey,
  label: string,
  isBreak: boolean = false
): ScheduleSlot {
  const db = readDb();
  ensureUserPartition(db, userId);
  const daySlots = db.schedule[userId].filter((s) => s.day === day);
  const maxOrder = daySlots.reduce((m, s) => Math.max(m, s.slotOrder), 0);
  const subj = isBreak ? undefined : findSubjectByName(db.subjects[userId], label);
  const slot: ScheduleSlot = {
    id: `slot-${day}-${crypto.randomUUID().slice(0, 6)}`,
    userId,
    day,
    slotOrder: maxOrder + 1,
    isBreak,
    subjectId: subj?.id ?? null,
    label: subj?.name ?? label.trim(),
    startTime: '',
    endTime: '',
  };
  db.schedule[userId].push(slot);
  writeDb(db);
  return slot;
}

export function resetScheduleToDefault(userId: string): ScheduleSlot[] {
  const db = readDb();
  ensureUserPartition(db, userId);
  const fresh = buildDefaultSchedule(userId, db.subjects[userId]);
  db.schedule[userId] = fresh;
  writeDb(db);
  return fresh;
}

export function createTask(
  userId: string,
  input: {
    subjectName: string;
    subjectId?: string | null;
    title: string;
    description?: string;
    taskType?: TaskType;
    dueDate: string;
    priority?: TaskPriority;
  }
): TaskItem {
  const db = readDb();
  ensureUserPartition(db, userId);
  const subj = input.subjectId
    ? db.subjects[userId].find((s) => s.id === input.subjectId)
    : findSubjectByName(db.subjects[userId], input.subjectName);

  const now = new Date().toISOString();
  const task: TaskItem = {
    id: `task-${crypto.randomUUID().slice(0, 8)}`,
    userId,
    subjectId: subj?.id ?? null,
    subjectName: subj?.name ?? input.subjectName.trim(),
    title: input.title.trim(),
    description: input.description?.trim() ?? '',
    taskType: input.taskType ?? 'deberes',
    dueDate: input.dueDate,
    priority: input.priority ?? 'media',
    completed: false,
    createdAt: now,
    updatedAt: now,
  };
  db.tasks[userId].unshift(task);
  writeDb(db);
  void syncSupabaseTable('tasks', 'POST', {
    id: task.id,
    user_id: userId,
    subject_id: task.subjectId,
    subject_name: task.subjectName,
    title: task.title,
    description: task.description,
    task_type: task.taskType,
    due_date: task.dueDate,
    priority: task.priority,
    completed: task.completed,
    created_at: task.createdAt,
    updated_at: task.updatedAt,
  });
  return task;
}

export function getTaskById(userId: string, taskId: string): TaskItem | null {
  const db = readDb();
  return (db.tasks[userId] ?? []).find((t) => t.id === taskId) ?? null;
}

export function updateTask(
  userId: string,
  taskId: string,
  patch: Partial<
    Pick<
      TaskItem,
      'title' | 'description' | 'taskType' | 'dueDate' | 'priority' | 'completed' | 'subjectName' | 'subjectId'
    >
  >
): TaskItem | null {
  const db = readDb();
  ensureUserPartition(db, userId);
  const idx = db.tasks[userId].findIndex((t) => t.id === taskId);
  if (idx === -1) return null;
  const current = db.tasks[userId][idx];
  let subjectId = patch.subjectId !== undefined ? patch.subjectId : current.subjectId;
  let subjectName = patch.subjectName !== undefined ? patch.subjectName : current.subjectName;
  if (patch.subjectName && patch.subjectId === undefined) {
    const subj = findSubjectByName(db.subjects[userId], patch.subjectName);
    subjectId = subj?.id ?? null;
    subjectName = subj?.name ?? patch.subjectName;
  }
  const updated: TaskItem = {
    ...current,
    ...patch,
    subjectId,
    subjectName,
    updatedAt: new Date().toISOString(),
  };
  db.tasks[userId][idx] = updated;
  writeDb(db);
  void syncSupabaseTable(
    'tasks',
    'PATCH',
    {
      title: updated.title,
      description: updated.description,
      task_type: updated.taskType,
      due_date: updated.dueDate,
      priority: updated.priority,
      completed: updated.completed,
      subject_id: updated.subjectId,
      subject_name: updated.subjectName,
      updated_at: updated.updatedAt,
    },
    `id=eq.${encodeURIComponent(taskId)}`
  );
  return updated;
}

export function deleteTask(userId: string, taskId: string): boolean {
  const db = readDb();
  ensureUserPartition(db, userId);
  const before = db.tasks[userId].length;
  db.tasks[userId] = db.tasks[userId].filter((t) => t.id !== taskId);
  if (db.tasks[userId].length === before) return false;
  writeDb(db);
  void syncSupabaseTable('tasks', 'DELETE', undefined, `id=eq.${encodeURIComponent(taskId)}`);
  return true;
}

export function createExam(
  userId: string,
  input: {
    subjectName: string;
    subjectId?: string | null;
    title: string;
    description?: string;
    examDate: string;
    examTime?: string;
    room?: string;
  }
): ExamItem {
  const db = readDb();
  ensureUserPartition(db, userId);
  const subj = input.subjectId
    ? db.subjects[userId].find((s) => s.id === input.subjectId)
    : findSubjectByName(db.subjects[userId], input.subjectName);

  const exam: ExamItem = {
    id: `exam-${crypto.randomUUID().slice(0, 8)}`,
    userId,
    subjectId: subj?.id ?? null,
    subjectName: subj?.name ?? input.subjectName.trim(),
    title: input.title.trim(),
    description: input.description?.trim() ?? '',
    examDate: input.examDate,
    examTime: input.examTime?.trim() ?? '',
    room: input.room?.trim() ?? '',
    createdAt: new Date().toISOString(),
  };
  db.exams[userId].push(exam);
  db.exams[userId].sort((a, b) => a.examDate.localeCompare(b.examDate));
  writeDb(db);
  void syncSupabaseTable('exams', 'POST', {
    id: exam.id,
    user_id: userId,
    subject_id: exam.subjectId,
    subject_name: exam.subjectName,
    title: exam.title,
    description: exam.description,
    exam_date: exam.examDate,
    exam_time: exam.examTime,
    room: exam.room,
    created_at: exam.createdAt,
  });
  return exam;
}

export function getExamById(userId: string, examId: string): ExamItem | null {
  const db = readDb();
  return (db.exams[userId] ?? []).find((e) => e.id === examId) ?? null;
}

export function updateExam(
  userId: string,
  examId: string,
  patch: Partial<Omit<ExamItem, 'id' | 'userId' | 'createdAt'>>
): ExamItem | null {
  const db = readDb();
  ensureUserPartition(db, userId);
  const idx = db.exams[userId].findIndex((e) => e.id === examId);
  if (idx === -1) return null;
  const updated: ExamItem = { ...db.exams[userId][idx], ...patch };
  db.exams[userId][idx] = updated;
  db.exams[userId].sort((a, b) => a.examDate.localeCompare(b.examDate));
  writeDb(db);
  return updated;
}

export function deleteExam(userId: string, examId: string): boolean {
  const db = readDb();
  ensureUserPartition(db, userId);
  const before = db.exams[userId].length;
  db.exams[userId] = db.exams[userId].filter((e) => e.id !== examId);
  if (db.exams[userId].length === before) return false;
  writeDb(db);
  void syncSupabaseTable('exams', 'DELETE', undefined, `id=eq.${encodeURIComponent(examId)}`);
  return true;
}

export function upsertTrimester1Grade(
  userId: string,
  subjectId: string,
  score: number | null
): GradeEntry | null {
  const db = readDb();
  ensureUserPartition(db, userId);
  const subj = db.subjects[userId].find((s) => s.id === subjectId);
  if (!subj) return null;

  const existingIdx = db.grades[userId].findIndex(
    (g) => g.trimester === 1 && g.category === 'final' && g.subjectId === subjectId
  );

  if (score === null) {
    if (existingIdx !== -1) {
      db.grades[userId].splice(existingIdx, 1);
      writeDb(db);
    }
    return null;
  }

  if (existingIdx !== -1) {
    db.grades[userId][existingIdx] = {
      ...db.grades[userId][existingIdx],
      score,
    };
    writeDb(db);
    return db.grades[userId][existingIdx];
  }

  const entry: GradeEntry = {
    id: `grade-${crypto.randomUUID().slice(0, 8)}`,
    userId,
    subjectId: subj.id,
    subjectName: subj.name,
    trimester: 1,
    category: 'final',
    title: 'Nota final 1.º Trimestre',
    score,
    weight: 100,
    date: new Date().toISOString().slice(0, 10),
    notes: '',
    createdAt: new Date().toISOString(),
  };
  db.grades[userId].push(entry);
  writeDb(db);
  return entry;
}

export function createGrade(
  userId: string,
  input: {
    subjectName: string;
    subjectId?: string | null;
    trimester: Trimester;
    category: GradeCategory;
    title: string;
    score: number | null;
    weight: number | null;
    date?: string;
    notes?: string;
  }
): GradeEntry {
  const db = readDb();
  ensureUserPartition(db, userId);
  const subj = input.subjectId
    ? db.subjects[userId].find((s) => s.id === input.subjectId)
    : findSubjectByName(db.subjects[userId], input.subjectName);

  const entry: GradeEntry = {
    id: `grade-${crypto.randomUUID().slice(0, 8)}`,
    userId,
    subjectId: subj?.id ?? null,
    subjectName: subj?.name ?? input.subjectName.trim(),
    trimester: input.trimester,
    category: input.category,
    title: input.title.trim(),
    score: input.score,
    weight: input.weight,
    date: input.date || new Date().toISOString().slice(0, 10),
    notes: input.notes?.trim() ?? '',
    createdAt: new Date().toISOString(),
  };
  db.grades[userId].push(entry);
  writeDb(db);
  void syncSupabaseTable('grades', 'POST', {
    id: entry.id,
    user_id: userId,
    subject_id: entry.subjectId,
    subject_name: entry.subjectName,
    trimester: entry.trimester,
    category: entry.category,
    title: entry.title,
    score: entry.score,
    weight: entry.weight,
    date: entry.date,
    notes: entry.notes,
    created_at: entry.createdAt,
  });
  return entry;
}

export function getGradeById(userId: string, gradeId: string): GradeEntry | null {
  const db = readDb();
  return (db.grades[userId] ?? []).find((g) => g.id === gradeId) ?? null;
}

export function updateGrade(
  userId: string,
  gradeId: string,
  patch: Partial<Omit<GradeEntry, 'id' | 'userId' | 'createdAt'>>
): GradeEntry | null {
  const db = readDb();
  ensureUserPartition(db, userId);
  const idx = db.grades[userId].findIndex((g) => g.id === gradeId);
  if (idx === -1) return null;
  const updated: GradeEntry = { ...db.grades[userId][idx], ...patch };
  db.grades[userId][idx] = updated;
  writeDb(db);
  return updated;
}

export function deleteGrade(userId: string, gradeId: string): boolean {
  const db = readDb();
  ensureUserPartition(db, userId);
  const before = db.grades[userId].length;
  db.grades[userId] = db.grades[userId].filter((g) => g.id !== gradeId);
  if (db.grades[userId].length === before) return false;
  writeDb(db);
  return true;
}

export function createConversation(
  userId: string,
  title: string = 'Nueva conversación',
  subjectName: string | null = null
): Conversation {
  const db = readDb();
  ensureUserPartition(db, userId);
  const now = new Date().toISOString();
  const conv: Conversation = {
    id: `conv-${crypto.randomUUID().slice(0, 8)}`,
    userId,
    title: title.trim() || 'Nueva conversación',
    subjectName: subjectName?.trim() || null,
    createdAt: now,
    updatedAt: now,
  };
  db.conversations[userId].unshift(conv);
  writeDb(db);
  return conv;
}

export function updateConversation(
  userId: string,
  conversationId: string,
  patch: { title?: string; subjectName?: string | null }
): Conversation | null {
  const db = readDb();
  ensureUserPartition(db, userId);
  const idx = db.conversations[userId].findIndex((c) => c.id === conversationId);
  if (idx === -1) return null;
  const current = db.conversations[userId][idx];
  const updated: Conversation = {
    ...current,
    ...(typeof patch.title === 'string' && patch.title.trim()
      ? { title: patch.title.trim().slice(0, 60) }
      : {}),
    ...(patch.subjectName !== undefined
      ? {
          subjectName:
            typeof patch.subjectName === 'string' && patch.subjectName.trim()
              ? patch.subjectName.trim().slice(0, 48)
              : null,
        }
      : {}),
    updatedAt: new Date().toISOString(),
  };
  db.conversations[userId][idx] = updated;
  writeDb(db);
  return updated;
}

export function deleteConversation(userId: string, conversationId: string): boolean {
  const db = readDb();
  ensureUserPartition(db, userId);
  const before = db.conversations[userId].length;
  db.conversations[userId] = db.conversations[userId].filter((c) => c.id !== conversationId);
  db.messages[userId] = db.messages[userId].filter((m) => m.conversationId !== conversationId);
  if (db.conversations[userId].length === before) return false;
  writeDb(db);
  return true;
}

export function addChatMessage(
  userId: string,
  conversationId: string,
  role: 'user' | 'assistant',
  content: string,
  pendingAction: PendingAIAction | null = null,
  imageDataUrl?: string
): ChatMessage {
  const db = readDb();
  ensureUserPartition(db, userId);
  const now = new Date().toISOString();

  let conv = db.conversations[userId].find((c) => c.id === conversationId);
  if (!conv) {
    conv = {
      id: conversationId,
      userId,
      title: role === 'user' ? (content || 'Foto en BACHI AI').slice(0, 42) : 'Nueva conversación',
      createdAt: now,
      updatedAt: now,
    };
    db.conversations[userId].unshift(conv);
  } else {
    conv.updatedAt = now;
    if (conv.title === 'Nueva conversación' && role === 'user' && (content.trim() || imageDataUrl)) {
      const label = content.trim() || 'Foto académica';
      conv.title = label.slice(0, 42) + (label.length > 42 ? '…' : '');
    }
  }

  const msg: ChatMessage = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    conversationId,
    userId,
    role,
    content,
    ...(imageDataUrl ? { imageDataUrl } : {}),
    pendingAction,
    createdAt: now,
  };
  db.messages[userId].push(msg);
  writeDb(db);
  return msg;
}

export function getChatMessageById(userId: string, messageId: string): ChatMessage | null {
  const db = readDb();
  return (db.messages[userId] ?? []).find((m) => m.id === messageId) ?? null;
}

export function updateMessagePendingAction(
  userId: string,
  messageId: string,
  status: 'confirmed' | 'cancelled',
  resultMessage?: string
): ChatMessage | null {
  const db = readDb();
  ensureUserPartition(db, userId);
  const idx = db.messages[userId].findIndex((m) => m.id === messageId);
  if (idx === -1) return null;
  const msg = db.messages[userId][idx];
  if (!msg.pendingAction) return null;
  msg.pendingAction = {
    ...msg.pendingAction,
    status,
    resultMessage,
  };
  writeDb(db);
  return msg;
}
