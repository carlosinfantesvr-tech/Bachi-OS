import crypto from 'node:crypto';
import { FunctionDeclaration, GoogleGenAI, Type } from '@google/genai';
import {
  calculateSubjectTrimesterStats,
  findSubjectByName,
  formatLocalDateISO,
  formatSpanishLongDate,
  getDayAgenda,
  resolveRelativeSpanishDate,
} from '../src/shared/academic.ts';
import type {
  AcademicState,
  GradeCategory,
  PendingAIAction,
  TaskPriority,
  TaskType,
  Trimester,
} from '../src/shared/types.ts';
import * as store from './store.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiConfigError(
      'Falta configurar GEMINI_API_KEY en el panel Settings > Secrets para usar BACHI AI.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let cachedTtsAi: GoogleGenAI | null = null;
function getTtsGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiConfigError(
      'Falta configurar GEMINI_API_KEY en el panel Settings > Secrets para usar BACHI AI.'
    );
  }
  if (!cachedTtsAi) {
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsAi;
}

export class GeminiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeminiConfigError';
  }
}

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/ogg',
  'audio/aac',
  'audio/x-m4a',
  'audio/flac',
]);

export function normalizeAudioMimeType(rawMime: string): string {
  const base = rawMime.split(';')[0]?.trim().toLowerCase() ?? '';
  if (ALLOWED_AUDIO_MIMES.has(base)) {
    return base;
  }
  if (base.startsWith('video/webm')) return 'audio/webm';
  if (base.startsWith('video/mp4')) return 'audio/mp4';
  return 'audio/webm';
}

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

export function normalizeImageMimeType(rawMime: string): string {
  const base = rawMime.split(';')[0]?.trim().toLowerCase() ?? '';
  if (base === 'image/jpg') return 'image/jpeg';
  if (ALLOWED_IMAGE_MIMES.has(base)) {
    return base;
  }
  return 'image/jpeg';
}

export async function transcribeBachiAudio(
  userId: string,
  audioBase64: string,
  mimeType: string
): Promise<{ text: string }> {
  const ai = getGeminiClient();
  const state = store.getAcademicState(userId);
  const subjectNames = state.subjects.map((s) => s.name).join(', ');
  const cleanMime = normalizeAudioMimeType(mimeType);

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: cleanMime,
            data: audioBase64,
          },
        },
        {
          text: `Transcribe exactamente en español natural y bien puntuado lo que dice el estudiante en este audio. Contexto de asignaturas de Bachillerato: ${subjectNames}. Devuelve únicamente el texto transcrito, sin comillas ni explicaciones. Si no se escucha voz clara o es solo silencio/ruido, responde exactamente con una cadena vacía.`,
        },
      ],
    },
  });

  const rawText = (response.text ?? '').trim();
  const cleaned = rawText
    .replace(/^["'«]+|["'»]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return { text: cleaned };
}

export function stripMarkdownForSpeech(raw: string): string {
  const cleaned = raw
    .replace(/\r\n/g, '\n')
    .replace(/\$\\rightarrow\$/g, ', pasa a ')
    .replace(/→/g, ', pasa a ')
    .replace(/↔/g, ' y ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[-_*]{3,}$/gm, '')
    .replace(/^\s*[*-]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\$([^$\n]{1,60})\$/g, '$1')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, '. ')
    .replace(/\.\s*\./g, '.')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned.slice(0, 2600);
}

export async function synthesizeBachiSpeech(
  rawText: string
): Promise<{ audioBase64: string; mimeType: string }> {
  const speechText = stripMarkdownForSpeech(rawText);
  if (!speechText) {
    throw new Error('No hay texto para leer en voz alta.');
  }

  const ttsAi = getTtsGeminiClient();
  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: speechText,
            speechMetadata: {
              style:
                'Soft, calm, warm, gentle female voice speaking Spanish from Spain clearly, smoothly and reassuringly',
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Zephyr' },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('No se pudo generar el audio de la respuesta.');
  }

  return {
    audioBase64: base64Audio,
    mimeType: 'audio/wav',
  };
}

const AI_TOOLS: FunctionDeclaration[] = [
  {
    name: 'get_day_overview',
    description:
      'Consulta las clases del horario, exámenes, tareas y entregas de una fecha concreta (hoy, mañana, un día de la semana o YYYY-MM-DD).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        dateQuery: {
          type: Type.STRING,
          description: 'Fecha en formato YYYY-MM-DD o expresión en español como "hoy", "mañana", "viernes".',
        },
      },
      required: ['dateQuery'],
    },
  },
  {
    name: 'get_subject_grade_summary',
    description:
      'Calcula y devuelve las notas registradas y la media real (o provisional si faltan pesos) de una asignatura.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        subjectName: {
          type: Type.STRING,
          description: 'Nombre de la asignatura (ej. Matemáticas, Lengua, Física y Química).',
        },
        trimester: {
          type: Type.INTEGER,
          description: 'Trimestre opcional: 1, 2 o 3. Si no se especifica, devuelve todos los trimestres.',
        },
      },
      required: ['subjectName'],
    },
  },
  {
    name: 'get_study_plan_context',
    description:
      'Obtiene todas las tareas pendientes, los próximos exámenes y el horario de hoy y mañana para organizar un plan de estudio realista.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        scope: {
          type: Type.STRING,
          description: 'Alcance del plan, por ejemplo "tarde", "hoy" o "semana".',
        },
      },
    },
  },
  {
    name: 'propose_create_exam',
    description:
      'Propone crear un nuevo examen (requiere confirmación del usuario antes de guardarse). Solo llamar si se conocen asignatura y fecha.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        subjectName: { type: Type.STRING, description: 'Nombre exacto de la asignatura.' },
        title: { type: Type.STRING, description: 'Título breve del examen, por ejemplo "Examen Tema 4".' },
        examDate: { type: Type.STRING, description: 'Fecha del examen en formato YYYY-MM-DD.' },
        examTime: { type: Type.STRING, description: 'Hora opcional si el alumno la indicó (ej. "09:30").' },
        description: { type: Type.STRING, description: 'Temario o descripción del examen.' },
      },
      required: ['subjectName', 'title', 'examDate'],
    },
  },
  {
    name: 'propose_create_task',
    description:
      'Propone crear una nueva tarea, deberes o entrega (requiere confirmación del usuario antes de guardarse). Solo llamar si se conocen asignatura y fecha.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        subjectName: { type: Type.STRING, description: 'Nombre exacto de la asignatura.' },
        title: { type: Type.STRING, description: 'Título claro de la tarea o entrega.' },
        dueDate: { type: Type.STRING, description: 'Fecha límite en formato YYYY-MM-DD.' },
        taskType: {
          type: Type.STRING,
          description: 'Tipo: deberes, trabajo, entrega o estudio.',
        },
        priority: {
          type: Type.STRING,
          description: 'Prioridad: alta, media o baja.',
        },
        description: { type: Type.STRING, description: 'Detalles adicionales.' },
      },
      required: ['subjectName', 'title', 'dueDate'],
    },
  },
  {
    name: 'propose_update_task',
    description:
      'Propone marcar una tarea como completada o pendiente, o modificar su fecha/título (requiere confirmación).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING, description: 'ID real de la tarea existente.' },
        completed: { type: Type.BOOLEAN, description: 'Nuevo estado completado.' },
        title: { type: Type.STRING, description: 'Nuevo título opcional.' },
        dueDate: { type: Type.STRING, description: 'Nueva fecha YYYY-MM-DD opcional.' },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'propose_delete_task',
    description: 'Propone eliminar una tarea existente (requiere confirmación).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING, description: 'ID real de la tarea a eliminar.' },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'propose_delete_exam',
    description: 'Propone eliminar un examen existente (requiere confirmación).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        examId: { type: Type.STRING, description: 'ID real del examen a eliminar.' },
      },
      required: ['examId'],
    },
  },
  {
    name: 'propose_add_grade',
    description:
      'Propone registrar una nota académica (requiere confirmación del usuario). Nunca inventes la nota ni el peso.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        subjectName: { type: Type.STRING, description: 'Nombre exacto de la asignatura.' },
        trimester: { type: Type.INTEGER, description: 'Trimestre: 1, 2 o 3.' },
        category: {
          type: Type.STRING,
          description: 'Categoría: final (solo T1), examen, trabajo, practica o proyecto.',
        },
        title: { type: Type.STRING, description: 'Descripción de la evaluación.' },
        score: { type: Type.NUMBER, description: 'Nota numérica de 0 a 10.' },
        weight: { type: Type.NUMBER, description: 'Porcentaje de ponderación (0 a 100) si el usuario lo indicó.' },
      },
      required: ['subjectName', 'trimester', 'category', 'title', 'score'],
    },
  },
];

function executeReadTool(
  name: string,
  args: Record<string, unknown>,
  state: AcademicState,
  now: Date
): Record<string, unknown> {
  if (name === 'get_day_overview') {
    const raw = String(args.dateQuery ?? 'hoy');
    const resolved = resolveRelativeSpanishDate(raw, now) ?? formatLocalDateISO(now);
    const agenda = getDayAgenda(resolved, state.schedule, state.tasks, state.exams);
    return {
      date: agenda.dateStr,
      formattedDate: formatSpanishLongDate(agenda.dateStr),
      weekday: agenda.weekday ?? 'fin de semana',
      classes: agenda.classes.map((c) => ({
        order: c.slotOrder,
        name: c.label,
        isBreak: c.isBreak,
      })),
      exams: agenda.exams.map((e) => ({
        id: e.id,
        subject: e.subjectName,
        title: e.title,
        description: e.description,
        time: e.examTime,
      })),
      tasks: agenda.tasks.map((t) => ({
        id: t.id,
        subject: t.subjectName,
        title: t.title,
        type: t.taskType,
        completed: t.completed,
        priority: t.priority,
      })),
    };
  }

  if (name === 'get_subject_grade_summary') {
    const subjectName = String(args.subjectName ?? '');
    const subj = findSubjectByName(state.subjects, subjectName);
    if (!subj) {
      return {
        found: false,
        message: `No encontré la asignatura "${subjectName}". Asignaturas disponibles: ${state.subjects.map((s) => s.name).join(', ')}.`,
      };
    }

    const reqTrimester =
      typeof args.trimester === 'number' && [1, 2, 3].includes(args.trimester)
        ? (args.trimester as Trimester)
        : null;
    const trimesters: Trimester[] = reqTrimester ? [reqTrimester] : [1, 2, 3];
    const details = trimesters.map((t) => {
      const stats = calculateSubjectTrimesterStats(subj, t, state.grades);
      return {
        trimester: t,
        average: stats.average,
        isProvisional: stats.isProvisional,
        weightStatus: stats.weightStatus,
        knownWeightSum: stats.knownWeightSum,
        missingScoreCount: stats.missingScoreCount,
        missingWeightCount: stats.missingWeightCount,
        entries: stats.entries.map((e) => ({
          title: e.title,
          category: e.category,
          score: e.score,
          weight: e.weight,
        })),
      };
    });

    return {
      found: true,
      subject: subj.name,
      trimesters: details,
    };
  }

  if (name === 'get_study_plan_context') {
    const todayStr = formatLocalDateISO(now);
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = formatLocalDateISO(tomorrow);

    const todayAgenda = getDayAgenda(todayStr, state.schedule, state.tasks, state.exams);
    const tomorrowAgenda = getDayAgenda(tomorrowStr, state.schedule, state.tasks, state.exams);
    const pendingTasks = state.tasks
      .filter((t) => !t.completed)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const upcomingExams = state.exams
      .filter((e) => e.examDate >= todayStr)
      .sort((a, b) => a.examDate.localeCompare(b.examDate));

    return {
      today: todayStr,
      tomorrow: tomorrowStr,
      todayClasses: todayAgenda.classes.filter((c) => !c.isBreak).map((c) => c.label),
      tomorrowClasses: tomorrowAgenda.classes.filter((c) => !c.isBreak).map((c) => c.label),
      pendingTasks: pendingTasks.map((t) => ({
        id: t.id,
        subject: t.subjectName,
        title: t.title,
        dueDate: t.dueDate,
        priority: t.priority,
        type: t.taskType,
      })),
      upcomingExams: upcomingExams.map((e) => ({
        id: e.id,
        subject: e.subjectName,
        title: e.title,
        examDate: e.examDate,
        description: e.description,
      })),
    };
  }

  return { error: `Herramienta desconocida: ${name}` };
}

export function buildPendingActionFromToolCall(
  toolName: string,
  args: Record<string, unknown>,
  state: AcademicState,
  now: Date = new Date()
): { pendingAction: PendingAIAction | null; errorText?: string } {
  const resolveDate = (raw: unknown): string | null => {
    const str = String(raw ?? '').trim();
    if (!str) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    return resolveRelativeSpanishDate(str, now);
  };

  if (toolName === 'propose_create_exam') {
    const subj = findSubjectByName(state.subjects, String(args.subjectName ?? ''));
    const examDate = resolveDate(args.examDate);
    if (!subj) {
      return {
        pendingAction: null,
        errorText: `No reconozco la asignatura "${String(args.subjectName ?? '')}". ¿Podrías confirmarme de cuál de tus asignaturas es el examen?`,
      };
    }
    if (!examDate) {
      return {
        pendingAction: null,
        errorText: `¿Qué fecha exacta tiene el examen de ${subj.name}?`,
      };
    }
    const title = String(args.title ?? `Examen de ${subj.name}`).trim();
    const description = String(args.description ?? '').trim();
    const examTime = String(args.examTime ?? '').trim();

    return {
      pendingAction: {
        id: `act-${crypto.randomUUID().slice(0, 8)}`,
        actionType: 'create_exam',
        summary: `Añadir examen de ${subj.name}`,
        details: [
          { label: 'Tipo', value: 'Examen' },
          { label: 'Asignatura', value: subj.name },
          { label: 'Título', value: title },
          { label: 'Fecha', value: formatSpanishLongDate(examDate) },
          ...(examTime ? [{ label: 'Hora', value: examTime }] : []),
          ...(description ? [{ label: 'Temario', value: description }] : []),
        ],
        payload: {
          subjectId: subj.id,
          subjectName: subj.name,
          title,
          examDate,
          examTime,
          description,
        },
        status: 'pending',
      },
    };
  }

  if (toolName === 'propose_create_task') {
    const subj = findSubjectByName(state.subjects, String(args.subjectName ?? ''));
    const dueDate = resolveDate(args.dueDate);
    if (!subj) {
      return {
        pendingAction: null,
        errorText: `No reconozco la asignatura "${String(args.subjectName ?? '')}". ¿De qué asignatura es la tarea?`,
      };
    }
    if (!dueDate) {
      return {
        pendingAction: null,
        errorText: `¿Para qué fecha hay que entregar la tarea de ${subj.name}?`,
      };
    }
    const title = String(args.title ?? `Entrega de ${subj.name}`).trim();
    const description = String(args.description ?? '').trim();
    const rawType = String(args.taskType ?? 'entrega').toLowerCase();
    const taskType: TaskType = (
      ['deberes', 'trabajo', 'entrega', 'estudio'].includes(rawType) ? rawType : 'entrega'
    ) as TaskType;
    const rawPrio = String(args.priority ?? 'media').toLowerCase();
    const priority: TaskPriority = (
      ['alta', 'media', 'baja'].includes(rawPrio) ? rawPrio : 'media'
    ) as TaskPriority;

    return {
      pendingAction: {
        id: `act-${crypto.randomUUID().slice(0, 8)}`,
        actionType: 'create_task',
        summary: `Crear ${taskType} de ${subj.name}`,
        details: [
          { label: 'Tipo', value: taskType.charAt(0).toUpperCase() + taskType.slice(1) },
          { label: 'Asignatura', value: subj.name },
          { label: 'Título', value: title },
          { label: 'Fecha límite', value: formatSpanishLongDate(dueDate) },
          { label: 'Prioridad', value: priority },
          ...(description ? [{ label: 'Descripción', value: description }] : []),
        ],
        payload: {
          subjectId: subj.id,
          subjectName: subj.name,
          title,
          dueDate,
          taskType,
          priority,
          description,
        },
        status: 'pending',
      },
    };
  }

  if (toolName === 'propose_update_task') {
    const task = state.tasks.find((t) => t.id === String(args.taskId ?? ''));
    if (!task) {
      return {
        pendingAction: null,
        errorText: 'No he encontrado esa tarea en tu lista. ¿Podrías indicarme el título exacto?',
      };
    }
    const completed = typeof args.completed === 'boolean' ? args.completed : task.completed;
    const title = args.title ? String(args.title).trim() : task.title;
    const dueDate = args.dueDate ? resolveDate(args.dueDate) ?? task.dueDate : task.dueDate;

    return {
      pendingAction: {
        id: `act-${crypto.randomUUID().slice(0, 8)}`,
        actionType: 'update_task',
        summary: `Actualizar tarea: ${task.title}`,
        details: [
          { label: 'Asignatura', value: task.subjectName },
          { label: 'Título', value: title },
          { label: 'Estado', value: completed ? 'Completada' : 'Pendiente' },
          { label: 'Fecha', value: formatSpanishLongDate(dueDate) },
        ],
        payload: { taskId: task.id, completed, title, dueDate },
        status: 'pending',
      },
    };
  }

  if (toolName === 'propose_delete_task') {
    const task = state.tasks.find((t) => t.id === String(args.taskId ?? ''));
    if (!task) {
      return {
        pendingAction: null,
        errorText: 'No encontré esa tarea para eliminarla.',
      };
    }
    return {
      pendingAction: {
        id: `act-${crypto.randomUUID().slice(0, 8)}`,
        actionType: 'delete_task',
        summary: `Eliminar tarea: ${task.title}`,
        details: [
          { label: 'Asignatura', value: task.subjectName },
          { label: 'Título', value: task.title },
          { label: 'Fecha límite', value: formatSpanishLongDate(task.dueDate) },
        ],
        payload: { taskId: task.id },
        status: 'pending',
      },
    };
  }

  if (toolName === 'propose_delete_exam') {
    const exam = state.exams.find((e) => e.id === String(args.examId ?? ''));
    if (!exam) {
      return {
        pendingAction: null,
        errorText: 'No encontré ese examen para eliminarlo.',
      };
    }
    return {
      pendingAction: {
        id: `act-${crypto.randomUUID().slice(0, 8)}`,
        actionType: 'delete_exam',
        summary: `Eliminar examen: ${exam.title}`,
        details: [
          { label: 'Asignatura', value: exam.subjectName },
          { label: 'Título', value: exam.title },
          { label: 'Fecha', value: formatSpanishLongDate(exam.examDate) },
        ],
        payload: { examId: exam.id },
        status: 'pending',
      },
    };
  }

  if (toolName === 'propose_add_grade') {
    const subj = findSubjectByName(state.subjects, String(args.subjectName ?? ''));
    const trimesterNum = Number(args.trimester);
    const score = Number(args.score);
    if (!subj) {
      return {
        pendingAction: null,
        errorText: '¿A qué asignatura pertenece esa nota?',
      };
    }
    if (![1, 2, 3].includes(trimesterNum)) {
      return {
        pendingAction: null,
        errorText: 'Indícame a qué trimestre (1.º, 2.º o 3.º) pertenece la nota.',
      };
    }
    if (Number.isNaN(score) || score < 0 || score > 10) {
      return {
        pendingAction: null,
        errorText: 'La nota debe estar entre 0 y 10.',
      };
    }
    const rawCat = String(args.category ?? (trimesterNum === 1 ? 'final' : 'examen')).toLowerCase();
    const category: GradeCategory = (
      ['final', 'examen', 'trabajo', 'practica', 'proyecto'].includes(rawCat)
        ? rawCat
        : 'examen'
    ) as GradeCategory;
    const weight =
      args.weight !== undefined && args.weight !== null && !Number.isNaN(Number(args.weight))
        ? Number(args.weight)
        : null;
    const title = String(args.title ?? `${category} de ${subj.name}`).trim();

    return {
      pendingAction: {
        id: `act-${crypto.randomUUID().slice(0, 8)}`,
        actionType: 'add_grade',
        summary: `Registrar nota en ${subj.name}`,
        details: [
          { label: 'Asignatura', value: subj.name },
          { label: 'Trimestre', value: `${trimesterNum}.º Trimestre` },
          { label: 'Evaluación', value: title },
          { label: 'Nota', value: `${score} / 10` },
          { label: 'Peso', value: weight !== null ? `${weight}%` : 'Sin especificar (provisional)' },
        ],
        payload: {
          subjectId: subj.id,
          subjectName: subj.name,
          trimester: trimesterNum as Trimester,
          category,
          title,
          score,
          weight,
        },
        status: 'pending',
      },
    };
  }

  return { pendingAction: null };
}

export function executeConfirmedAction(
  userId: string,
  action: PendingAIAction
): { ok: boolean; verificationText: string } {
  const p = action.payload;

  switch (action.actionType) {
    case 'create_exam': {
      const created = store.createExam(userId, {
        subjectId: (p.subjectId as string) ?? null,
        subjectName: String(p.subjectName),
        title: String(p.title),
        examDate: String(p.examDate),
        examTime: String(p.examTime ?? ''),
        description: String(p.description ?? ''),
      });
      const verified = store.getExamById(userId, created.id);
      if (!verified) {
        return { ok: false, verificationText: 'No se pudo verificar el guardado del examen.' };
      }
      return {
        ok: true,
        verificationText: `Examen guardado y verificado en la base de datos: ${verified.title} (${verified.subjectName}) para el ${formatSpanishLongDate(verified.examDate)}.`,
      };
    }

    case 'create_task': {
      const created = store.createTask(userId, {
        subjectId: (p.subjectId as string) ?? null,
        subjectName: String(p.subjectName),
        title: String(p.title),
        dueDate: String(p.dueDate),
        taskType: (p.taskType as TaskType) ?? 'entrega',
        priority: (p.priority as TaskPriority) ?? 'media',
        description: String(p.description ?? ''),
      });
      const verified = store.getTaskById(userId, created.id);
      if (!verified) {
        return { ok: false, verificationText: 'No se pudo verificar el guardado de la tarea.' };
      }
      return {
        ok: true,
        verificationText: `Tarea guardada y verificada: "${verified.title}" (${verified.subjectName}) con fecha ${formatSpanishLongDate(verified.dueDate)}.`,
      };
    }

    case 'update_task': {
      const updated = store.updateTask(userId, String(p.taskId), {
        completed: Boolean(p.completed),
        title: String(p.title),
        dueDate: String(p.dueDate),
      });
      if (!updated) {
        return { ok: false, verificationText: 'No se encontró la tarea para actualizar.' };
      }
      return {
        ok: true,
        verificationText: `Tarea actualizada y verificada: "${updated.title}" marcada como ${updated.completed ? 'completada' : 'pendiente'}.`,
      };
    }

    case 'delete_task': {
      const removed = store.deleteTask(userId, String(p.taskId));
      const stillThere = store.getTaskById(userId, String(p.taskId));
      if (!removed || stillThere) {
        return { ok: false, verificationText: 'No se pudo confirmar la eliminación de la tarea.' };
      }
      return {
        ok: true,
        verificationText: 'Tarea eliminada correctamente de tu agenda.',
      };
    }

    case 'delete_exam': {
      const removed = store.deleteExam(userId, String(p.examId));
      const stillThere = store.getExamById(userId, String(p.examId));
      if (!removed || stillThere) {
        return { ok: false, verificationText: 'No se pudo confirmar la eliminación del examen.' };
      }
      return {
        ok: true,
        verificationText: 'Examen eliminado correctamente del calendario.',
      };
    }

    case 'add_grade': {
      const trimester = Number(p.trimester) as Trimester;
      const score = Number(p.score);
      if (trimester === 1 && p.category === 'final') {
        const saved = store.upsertTrimester1Grade(userId, String(p.subjectId), score);
        if (!saved) {
          return { ok: false, verificationText: 'No se pudo guardar la nota del 1.º trimestre.' };
        }
        return {
          ok: true,
          verificationText: `Nota final del 1.º trimestre guardada y verificada: ${saved.score}/10 en ${saved.subjectName}.`,
        };
      }
      const created = store.createGrade(userId, {
        subjectId: (p.subjectId as string) ?? null,
        subjectName: String(p.subjectName),
        trimester,
        category: (p.category as GradeCategory) ?? 'examen',
        title: String(p.title),
        score,
        weight: p.weight !== null && p.weight !== undefined ? Number(p.weight) : null,
      });
      const verified = store.getGradeById(userId, created.id);
      if (!verified) {
        return { ok: false, verificationText: 'No se pudo verificar el guardado de la nota.' };
      }
      return {
        ok: true,
        verificationText: `Nota guardada y verificada: ${verified.score}/10 en ${verified.subjectName} (${verified.title}, ${verified.trimester}.º trimestre).`,
      };
    }
  }
}

export async function runBachiAIChat(
  userId: string,
  conversationId: string,
  userMessageText: string,
  imageAttachment?: { base64: string; mimeType: string }
): Promise<{
  assistantText: string;
  pendingAction: PendingAIAction | null;
}> {
  const ai = getGeminiClient();
  const state = store.getAcademicState(userId);
  const now = new Date();
  const todayISO = formatLocalDateISO(now);
  const todayLong = formatSpanishLongDate(todayISO);

  const historyMessages = state.messages
    .filter((m) => m.conversationId === conversationId)
    .slice(-14);

  const systemInstruction = `Eres BACHI AI, el asistente académico integrado en BACHI OS para un estudiante de ${state.settings.courseLabel}.
Nombre del estudiante: ${state.settings.studentName}.
Fecha y hora actual: ${todayLong} (${todayISO}), ${now.toTimeString().slice(0, 5)}.
Trimestre activo: ${state.settings.activeTrimester}.º trimestre.

Asignaturas del estudiante:
${state.subjects.map((s) => `- ${s.name} (id: ${s.id})`).join('\n')}

Tareas existentes (resumen con IDs):
${
  state.tasks.length === 0
    ? '(No hay tareas registradas)'
    : state.tasks
        .slice(0, 20)
        .map(
          (t) =>
            `- [${t.id}] ${t.title} | ${t.subjectName} | ${t.taskType} | límite: ${t.dueDate} | ${t.completed ? 'COMPLETADA' : 'PENDIENTE'}`
        )
        .join('\n')
}

Exámenes existentes (resumen con IDs):
${
  state.exams.length === 0
    ? '(No hay exámenes registrados)'
    : state.exams
        .slice(0, 20)
        .map(
          (e) =>
            `- [${e.id}] ${e.title} | ${e.subjectName} | fecha: ${e.examDate}${e.description ? ` | ${e.description}` : ''}`
        )
        .join('\n')
}

REGLAS ESTRICTAS DE ESTILO, FORMATO Y PRECISIÓN:
1. Responde siempre en español natural, cercano, directo al grano y CONCISO. Evita parrafadas largas o explicar obviedades como si fuera un libro de texto.
2. Estructura corta y clara: si explicas un tema o unos apuntes, resume primero de qué trata en 1 frase y da las ideas clave en puntos cortos y fáciles de memorizar (con 1 ejemplo breve si ayuda). Al final, pregunta brevemente si quiere ampliar algún punto, ver más ejemplos o hacer preguntas de repaso.
3. Formato limpio: usa **negrita** solo para conceptos clave y listas cortas. NO uses separadores "---", ni demasiados subniveles, y NUNCA uses sintaxis LaTeX ($...$, \\rightarrow, \\frac, etc.): escribe siempre símbolos directos como →, ×, ÷, ², /.
4. NUNCA inventes fechas, asignaturas ni notas. Si falta un dato imprescindible (por ejemplo, el alumno dice "tengo un examen de mates" sin decir qué día), PREGUNTA antes de proponer ninguna acción.
5. Si el usuario pregunta por su horario, qué tiene mañana, sus notas o pide que le organices la tarde, usa las herramientas de lectura (get_day_overview, get_subject_grade_summary, get_study_plan_context) para dar respuestas basadas 100% en sus datos reales.
6. Si el estudiante envía una foto o imagen (apuntes, pizarra, ejercicio, examen, hoja de entregas u horario), identifica qué es en 1 frase y ve directo a lo útil: resume las ideas clave o resuelve la duda de forma clara y concisa. Si ves fechas claras de exámenes o tareas que quiera apuntar, propón la acción con propose_* para que confirme.
7. Cuando el usuario pida crear, modificar o eliminar un examen, tarea, entrega o nota, llama a la herramienta propose_* correspondiente con la fecha resuelta en formato YYYY-MM-DD (basándote en que hoy es ${todayISO}).
8. NUNCA digas que ya has guardado o creado algo en la base de datos cuando llames a propose_*. Explica brevemente lo que vas a guardar e indica al alumno que pulse el botón de confirmación que aparece debajo.`;

  const effectivePrompt =
    userMessageText.trim() ||
    'Resume de forma clara y concisa lo que aparece en esta imagen y dime cómo puedes ayudarme con ello.';

  const currentParts: Array<Record<string, unknown>> = [];
  if (imageAttachment?.base64) {
    currentParts.push({
      inlineData: {
        mimeType: normalizeImageMimeType(imageAttachment.mimeType),
        data: imageAttachment.base64,
      },
    });
  }
  currentParts.push({ text: effectivePrompt });

  const contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> =
    historyMessages.slice(0, -1).map((m) => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.content || (m.imageDataUrl ? '[Imagen adjunta]' : '') }],
    }));

  // Always attach the latest user turn (including inlineData image if present)
  const last = historyMessages[historyMessages.length - 1];
  if (last && last.role === 'user' && last.content === userMessageText) {
    contents.push({ role: 'user', parts: currentParts });
  } else {
    if (last) {
      contents.push({
        role: last.role === 'user' ? 'user' : 'model',
        parts: [{ text: last.content }],
      });
    }
    contents.push({ role: 'user', parts: currentParts });
  }

  let pendingAction: PendingAIAction | null = null;
  let assistantText = '';

  // Allow up to 3 tool-call round trips (read tools execute immediately; propose_* stops and awaits confirmation)
  for (let step = 0; step < 3; step++) {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: contents as never,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: AI_TOOLS }],
      },
    });

    const candidateContent = response.candidates?.[0]?.content;
    const functionCalls = response.functionCalls ?? [];

    if (functionCalls.length === 0) {
      assistantText =
        response.text?.trim() ||
        'No pude generar una respuesta en este momento. ¿Puedes intentarlo de nuevo?';
      break;
    }

    const proposeCall = functionCalls.find((fc) => fc.name?.startsWith('propose_'));
    if (proposeCall && proposeCall.name) {
      const built = buildPendingActionFromToolCall(
        proposeCall.name,
        (proposeCall.args as Record<string, unknown>) ?? {},
        state,
        now
      );
      if (built.errorText) {
        assistantText = built.errorText;
        break;
      }
      pendingAction = built.pendingAction;
      if (pendingAction) {
        const detailLines = pendingAction.details
          .map((d) => `• ${d.label}: ${d.value}`)
          .join('\n');
        assistantText =
          response.text?.trim() ||
          `He preparado esta acción para tu agenda:\n\n${detailLines}\n\n¿Confirmas que lo guarde?`;
      }
      break;
    }

    // Otherwise execute read tools and feed back to Gemini
    if (candidateContent) {
      contents.push(candidateContent as never);
    }

    const responseParts = functionCalls.map((fc) => {
      const result = executeReadTool(
        fc.name ?? '',
        (fc.args as Record<string, unknown>) ?? {},
        state,
        now
      );
      return {
        functionResponse: {
          id: fc.id,
          name: fc.name,
          response: result,
        },
      };
    });

    contents.push({
      role: 'user',
      parts: responseParts,
    });
  }

  if (!assistantText) {
    assistantText = '¿Podrías darme un poco más de detalle para ayudarte?';
  }

  return { assistantText, pendingAction };
}
