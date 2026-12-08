export type NavSection =
  | 'inicio'
  | 'horario'
  | 'tareas'
  | 'examenes'
  | 'notas'
  | 'calendario'
  | 'ai'
  | 'ajustes';

export type WeekdayKey = 'lunes' | 'martes' | 'miercoles' | 'jueves' | 'viernes';

export type TaskType = 'deberes' | 'trabajo' | 'entrega' | 'estudio';
export type TaskPriority = 'alta' | 'media' | 'baja';

export type GradeCategory = 'final' | 'examen' | 'trabajo' | 'practica' | 'proyecto';
export type Trimester = 1 | 2 | 3;

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  courseLabel: string;
  createdAt: string;
}

export interface Subject {
  id: string;
  userId: string;
  name: string;
  shortName: string;
  color: string;
  teacher: string;
  room: string;
}

export interface ScheduleSlot {
  id: string;
  userId: string;
  day: WeekdayKey;
  slotOrder: number;
  isBreak: boolean;
  subjectId: string | null;
  label: string;
  startTime: string;
  endTime: string;
}

export interface TaskItem {
  id: string;
  userId: string;
  subjectId: string | null;
  subjectName: string;
  title: string;
  description: string;
  taskType: TaskType;
  dueDate: string; // YYYY-MM-DD
  priority: TaskPriority;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExamItem {
  id: string;
  userId: string;
  subjectId: string | null;
  subjectName: string;
  title: string;
  description: string;
  examDate: string; // YYYY-MM-DD
  examTime: string;
  room: string;
  createdAt: string;
}

export interface GradeEntry {
  id: string;
  userId: string;
  subjectId: string | null;
  subjectName: string;
  trimester: Trimester;
  category: GradeCategory;
  title: string;
  score: number | null;
  weight: number | null; // 0..100 or null when unknown
  date: string;
  notes: string;
  createdAt: string;
}

export type PendingAIActionType =
  | 'create_task'
  | 'update_task'
  | 'delete_task'
  | 'create_exam'
  | 'delete_exam'
  | 'add_grade';

export interface PendingAIAction {
  id: string;
  actionType: PendingAIActionType;
  summary: string;
  details: Array<{ label: string; value: string }>;
  payload: Record<string, unknown>;
  status: 'pending' | 'confirmed' | 'cancelled';
  resultMessage?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  imageDataUrl?: string;
  pendingAction: PendingAIAction | null;
  createdAt: string;
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  subjectName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserSettings {
  userId: string;
  studentName: string;
  courseLabel: string;
  activeTrimester: Trimester;
  updatedAt: string;
}

export interface AcademicState {
  user: UserProfile;
  settings: UserSettings;
  subjects: Subject[];
  schedule: ScheduleSlot[];
  tasks: TaskItem[];
  exams: ExamItem[];
  grades: GradeEntry[];
  conversations: Conversation[];
  messages: ChatMessage[];
  storageBackend: 'server-file' | 'supabase-postgres';
}
