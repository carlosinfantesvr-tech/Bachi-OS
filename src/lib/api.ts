import type {
  AcademicState,
  ChatMessage,
  Conversation,
  ExamItem,
  GradeCategory,
  GradeEntry,
  ScheduleSlot,
  Subject,
  TaskItem,
  TaskPriority,
  TaskType,
  Trimester,
  UserSettings,
  WeekdayKey,
} from '../shared/types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Error ${res.status}`);
  }
  return data as T;
}

export const api = {
  getState: () => request<AcademicState>('/api/state'),

  updateSettings: (
    patch: Partial<Pick<UserSettings, 'studentName' | 'courseLabel' | 'activeTrimester'>>
  ) =>
    request<UserSettings>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  createSubject: (input: {
    name: string;
    shortName?: string;
    color?: string;
    teacher?: string;
    room?: string;
  }) =>
    request<Subject>('/api/subjects', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateSubject: (id: string, patch: Partial<Omit<Subject, 'id' | 'userId'>>) =>
    request<Subject>(`/api/subjects/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteSubject: (id: string) =>
    request<{ ok: boolean }>(`/api/subjects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  updateScheduleSlot: (
    id: string,
    patch: Partial<Pick<ScheduleSlot, 'label' | 'subjectId' | 'startTime' | 'endTime' | 'isBreak'>>
  ) =>
    request<ScheduleSlot>(`/api/schedule/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  addScheduleSlot: (day: WeekdayKey, label: string, isBreak = false) =>
    request<ScheduleSlot>('/api/schedule/slot', {
      method: 'POST',
      body: JSON.stringify({ day, label, isBreak }),
    }),

  resetSchedule: () =>
    request<ScheduleSlot[]>('/api/schedule/reset', {
      method: 'POST',
    }),

  createTask: (input: {
    subjectName: string;
    subjectId?: string | null;
    title: string;
    description?: string;
    taskType?: TaskType;
    dueDate: string;
    priority?: TaskPriority;
  }) =>
    request<TaskItem>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateTask: (
    id: string,
    patch: Partial<
      Pick<
        TaskItem,
        'title' | 'description' | 'taskType' | 'dueDate' | 'priority' | 'completed' | 'subjectName' | 'subjectId'
      >
    >
  ) =>
    request<TaskItem>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteTask: (id: string) =>
    request<{ ok: boolean }>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createExam: (input: {
    subjectName: string;
    subjectId?: string | null;
    title: string;
    description?: string;
    examDate: string;
    examTime?: string;
    room?: string;
  }) =>
    request<ExamItem>('/api/exams', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateExam: (id: string, patch: Partial<Omit<ExamItem, 'id' | 'userId' | 'createdAt'>>) =>
    request<ExamItem>(`/api/exams/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteExam: (id: string) =>
    request<{ ok: boolean }>(`/api/exams/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  upsertTrimester1Grade: (subjectId: string, score: number | null) =>
    request<{ entry: GradeEntry | null }>(
      `/api/grades/trimester1/${encodeURIComponent(subjectId)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ score }),
      }
    ),

  createGrade: (input: {
    subjectName: string;
    subjectId?: string | null;
    trimester: Trimester;
    category: GradeCategory;
    title: string;
    score: number | null;
    weight: number | null;
    date?: string;
    notes?: string;
  }) =>
    request<GradeEntry>('/api/grades', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateGrade: (id: string, patch: Partial<Omit<GradeEntry, 'id' | 'userId' | 'createdAt'>>) =>
    request<GradeEntry>(`/api/grades/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteGrade: (id: string) =>
    request<{ ok: boolean }>(`/api/grades/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createConversation: (title?: string, subjectName?: string | null) =>
    request<Conversation>('/api/ai/conversations', {
      method: 'POST',
      body: JSON.stringify({ title, subjectName }),
    }),

  updateConversation: (id: string, patch: { title?: string; subjectName?: string | null }) =>
    request<Conversation>(`/api/ai/conversations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteConversation: (id: string) =>
    request<{ ok: boolean }>(`/api/ai/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  sendAIMessage: (
    conversationId: string,
    message: string,
    image?: { base64: string; mimeType: string }
  ) =>
    request<{
      conversationId: string;
      userMessage: ChatMessage;
      assistantMessage: ChatMessage;
    }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({
        conversationId,
        message,
        ...(image ? { imageBase64: image.base64, imageMimeType: image.mimeType } : {}),
      }),
    }),

  transcribeAudio: (audioBase64: string, mimeType: string) =>
    request<{ text: string }>('/api/ai/transcribe', {
      method: 'POST',
      body: JSON.stringify({ audioBase64, mimeType }),
    }),

  synthesizeSpeech: async (text: string): Promise<ArrayBuffer> => {
    const res = await fetch('/api/ai/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data?.error || `Error ${res.status}`);
    }
    return res.arrayBuffer();
  },

  confirmAIAction: (messageId: string, decision: 'confirm' | 'cancel') =>
    request<{
      updatedMessage: ChatMessage;
      followUpMessage: ChatMessage;
      state?: AcademicState;
    }>('/api/ai/confirm', {
      method: 'POST',
      body: JSON.stringify({ messageId, decision }),
    }),
};
