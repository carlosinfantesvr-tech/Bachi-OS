import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  runBachiAIChat,
  executeConfirmedAction,
  GeminiConfigError,
  normalizeImageMimeType,
  synthesizeBachiSpeech,
  transcribeBachiAudio,
} from './server/ai.ts';
import * as store from './server/store.ts';
import type { GradeCategory, TaskPriority, TaskType, Trimester, WeekdayKey } from './src/shared/types.ts';

const PORT = Number(process.env.PORT || 3000);

function getUserId(req: express.Request): string {
  const headerId = req.header('x-bachi-user')?.trim();
  if (headerId && /^[a-zA-Z0-9_-]{3,64}$/.test(headerId)) {
    return headerId;
  }
  return store.DEFAULT_USER_ID;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      storageBackend: store.isSupabaseConfigured() ? 'supabase-postgres' : 'server-file',
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  // Full academic state
  app.get('/api/state', (req, res) => {
    try {
      const state = store.getAcademicState(getUserId(req));
      res.json(state);
    } catch (err) {
      console.error('GET /api/state failed:', err);
      res.status(500).json({ error: 'No se pudo cargar el estado académico.' });
    }
  });

  // Settings
  app.patch('/api/settings', (req, res) => {
    try {
      const { studentName, courseLabel, activeTrimester } = req.body ?? {};
      const patch: {
        studentName?: string;
        courseLabel?: string;
        activeTrimester?: Trimester;
      } = {};
      if (typeof studentName === 'string' && studentName.trim()) {
        patch.studentName = studentName.trim().slice(0, 80);
      }
      if (typeof courseLabel === 'string' && courseLabel.trim()) {
        patch.courseLabel = courseLabel.trim().slice(0, 80);
      }
      if ([1, 2, 3].includes(Number(activeTrimester))) {
        patch.activeTrimester = Number(activeTrimester) as Trimester;
      }
      const updated = store.updateUserSettings(getUserId(req), patch);
      res.json(updated);
    } catch (err) {
      console.error('PATCH /api/settings failed:', err);
      res.status(500).json({ error: 'No se pudieron guardar los ajustes.' });
    }
  });

  // Subjects
  app.post('/api/subjects', (req, res) => {
    try {
      const { name, shortName, color, teacher, room } = req.body ?? {};
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'El nombre de la asignatura es obligatorio.' });
      }
      const created = store.createSubject(getUserId(req), {
        name,
        shortName,
        color,
        teacher,
        room,
      });
      res.status(201).json(created);
    } catch (err) {
      console.error('POST /api/subjects failed:', err);
      res.status(500).json({ error: 'No se pudo crear la asignatura.' });
    }
  });

  app.patch('/api/subjects/:id', (req, res) => {
    try {
      const updated = store.updateSubject(getUserId(req), req.params.id, req.body ?? {});
      if (!updated) return res.status(404).json({ error: 'Asignatura no encontrada.' });
      res.json(updated);
    } catch (err) {
      console.error('PATCH /api/subjects/:id failed:', err);
      res.status(500).json({ error: 'No se pudo actualizar la asignatura.' });
    }
  });

  app.delete('/api/subjects/:id', (req, res) => {
    try {
      const ok = store.deleteSubject(getUserId(req), req.params.id);
      if (!ok) return res.status(404).json({ error: 'Asignatura no encontrada.' });
      res.json({ ok: true });
    } catch (err) {
      console.error('DELETE /api/subjects/:id failed:', err);
      res.status(500).json({ error: 'No se pudo eliminar la asignatura.' });
    }
  });

  // Schedule
  app.patch('/api/schedule/:id', (req, res) => {
    try {
      const updated = store.updateScheduleSlot(getUserId(req), req.params.id, req.body ?? {});
      if (!updated) return res.status(404).json({ error: 'Franja horaria no encontrada.' });
      res.json(updated);
    } catch (err) {
      console.error('PATCH /api/schedule/:id failed:', err);
      res.status(500).json({ error: 'No se pudo actualizar el horario.' });
    }
  });

  app.post('/api/schedule/slot', (req, res) => {
    try {
      const { day, label, isBreak } = req.body ?? {};
      const validDays: WeekdayKey[] = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'];
      if (!validDays.includes(day) || typeof label !== 'string' || !label.trim()) {
        return res.status(400).json({ error: 'Día y asignatura son obligatorios.' });
      }
      const created = store.addScheduleSlot(getUserId(req), day, label, Boolean(isBreak));
      res.status(201).json(created);
    } catch (err) {
      console.error('POST /api/schedule/slot failed:', err);
      res.status(500).json({ error: 'No se pudo añadir la clase.' });
    }
  });

  app.post('/api/schedule/reset', (req, res) => {
    try {
      const slots = store.resetScheduleToDefault(getUserId(req));
      res.json(slots);
    } catch (err) {
      console.error('POST /api/schedule/reset failed:', err);
      res.status(500).json({ error: 'No se pudo restablecer el horario.' });
    }
  });

  // Tasks
  app.post('/api/tasks', (req, res) => {
    try {
      const { subjectName, subjectId, title, description, taskType, dueDate, priority } =
        req.body ?? {};
      if (typeof title !== 'string' || !title.trim()) {
        return res.status(400).json({ error: 'El título de la tarea es obligatorio.' });
      }
      if (typeof dueDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
        return res.status(400).json({ error: 'La fecha límite debe tener formato YYYY-MM-DD.' });
      }
      if (typeof subjectName !== 'string' || !subjectName.trim()) {
        return res.status(400).json({ error: 'La asignatura es obligatoria.' });
      }
      const task = store.createTask(getUserId(req), {
        subjectName,
        subjectId,
        title,
        description,
        taskType: taskType as TaskType,
        dueDate,
        priority: priority as TaskPriority,
      });
      res.status(201).json(task);
    } catch (err) {
      console.error('POST /api/tasks failed:', err);
      res.status(500).json({ error: 'No se pudo guardar la tarea.' });
    }
  });

  app.patch('/api/tasks/:id', (req, res) => {
    try {
      const updated = store.updateTask(getUserId(req), req.params.id, req.body ?? {});
      if (!updated) return res.status(404).json({ error: 'Tarea no encontrada.' });
      res.json(updated);
    } catch (err) {
      console.error('PATCH /api/tasks/:id failed:', err);
      res.status(500).json({ error: 'No se pudo actualizar la tarea.' });
    }
  });

  app.delete('/api/tasks/:id', (req, res) => {
    try {
      const ok = store.deleteTask(getUserId(req), req.params.id);
      if (!ok) return res.status(404).json({ error: 'Tarea no encontrada.' });
      res.json({ ok: true });
    } catch (err) {
      console.error('DELETE /api/tasks/:id failed:', err);
      res.status(500).json({ error: 'No se pudo eliminar la tarea.' });
    }
  });

  // Exams
  app.post('/api/exams', (req, res) => {
    try {
      const { subjectName, subjectId, title, description, examDate, examTime, room } =
        req.body ?? {};
      if (typeof title !== 'string' || !title.trim()) {
        return res.status(400).json({ error: 'El título del examen es obligatorio.' });
      }
      if (typeof examDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) {
        return res.status(400).json({ error: 'La fecha del examen debe tener formato YYYY-MM-DD.' });
      }
      if (typeof subjectName !== 'string' || !subjectName.trim()) {
        return res.status(400).json({ error: 'La asignatura es obligatoria.' });
      }
      const exam = store.createExam(getUserId(req), {
        subjectName,
        subjectId,
        title,
        description,
        examDate,
        examTime,
        room,
      });
      res.status(201).json(exam);
    } catch (err) {
      console.error('POST /api/exams failed:', err);
      res.status(500).json({ error: 'No se pudo guardar el examen.' });
    }
  });

  app.patch('/api/exams/:id', (req, res) => {
    try {
      const updated = store.updateExam(getUserId(req), req.params.id, req.body ?? {});
      if (!updated) return res.status(404).json({ error: 'Examen no encontrado.' });
      res.json(updated);
    } catch (err) {
      console.error('PATCH /api/exams/:id failed:', err);
      res.status(500).json({ error: 'No se pudo actualizar el examen.' });
    }
  });

  app.delete('/api/exams/:id', (req, res) => {
    try {
      const ok = store.deleteExam(getUserId(req), req.params.id);
      if (!ok) return res.status(404).json({ error: 'Examen no encontrado.' });
      res.json({ ok: true });
    } catch (err) {
      console.error('DELETE /api/exams/:id failed:', err);
      res.status(500).json({ error: 'No se pudo eliminar el examen.' });
    }
  });

  // Grades
  app.put('/api/grades/trimester1/:subjectId', (req, res) => {
    try {
      const rawScore = req.body?.score;
      const score =
        rawScore === null || rawScore === '' || rawScore === undefined ? null : Number(rawScore);
      if (score !== null && (Number.isNaN(score) || score < 0 || score > 10)) {
        return res.status(400).json({ error: 'La nota debe estar entre 0 y 10.' });
      }
      const entry = store.upsertTrimester1Grade(getUserId(req), req.params.subjectId, score);
      res.json({ entry });
    } catch (err) {
      console.error('PUT /api/grades/trimester1/:subjectId failed:', err);
      res.status(500).json({ error: 'No se pudo guardar la nota.' });
    }
  });

  app.post('/api/grades', (req, res) => {
    try {
      const { subjectName, subjectId, trimester, category, title, score, weight, date, notes } =
        req.body ?? {};
      const tri = Number(trimester) as Trimester;
      if (![1, 2, 3].includes(tri)) {
        return res.status(400).json({ error: 'Trimestre inválido (1, 2 o 3).' });
      }
      if (typeof subjectName !== 'string' || !subjectName.trim()) {
        return res.status(400).json({ error: 'La asignatura es obligatoria.' });
      }
      if (typeof title !== 'string' || !title.trim()) {
        return res.status(400).json({ error: 'El nombre de la evaluación es obligatorio.' });
      }
      const parsedScore =
        score === null || score === '' || score === undefined ? null : Number(score);
      if (parsedScore !== null && (Number.isNaN(parsedScore) || parsedScore < 0 || parsedScore > 10)) {
        return res.status(400).json({ error: 'La nota debe estar entre 0 y 10.' });
      }
      const parsedWeight =
        weight === null || weight === '' || weight === undefined ? null : Number(weight);
      if (
        parsedWeight !== null &&
        (Number.isNaN(parsedWeight) || parsedWeight <= 0 || parsedWeight > 100)
      ) {
        return res.status(400).json({ error: 'El peso debe estar entre 1 y 100.' });
      }

      const grade = store.createGrade(getUserId(req), {
        subjectName,
        subjectId,
        trimester: tri,
        category: (category as GradeCategory) ?? 'examen',
        title,
        score: parsedScore,
        weight: parsedWeight,
        date,
        notes,
      });
      res.status(201).json(grade);
    } catch (err) {
      console.error('POST /api/grades failed:', err);
      res.status(500).json({ error: 'No se pudo guardar la calificación.' });
    }
  });

  app.patch('/api/grades/:id', (req, res) => {
    try {
      const body = req.body ?? {};
      if (body.score !== undefined && body.score !== null) {
        const s = Number(body.score);
        if (Number.isNaN(s) || s < 0 || s > 10) {
          return res.status(400).json({ error: 'La nota debe estar entre 0 y 10.' });
        }
        body.score = s;
      }
      if (body.weight !== undefined && body.weight !== null) {
        const w = Number(body.weight);
        if (Number.isNaN(w) || w <= 0 || w > 100) {
          return res.status(400).json({ error: 'El peso debe estar entre 1 y 100.' });
        }
        body.weight = w;
      }
      const updated = store.updateGrade(getUserId(req), req.params.id, body);
      if (!updated) return res.status(404).json({ error: 'Nota no encontrada.' });
      res.json(updated);
    } catch (err) {
      console.error('PATCH /api/grades/:id failed:', err);
      res.status(500).json({ error: 'No se pudo actualizar la nota.' });
    }
  });

  app.delete('/api/grades/:id', (req, res) => {
    try {
      const ok = store.deleteGrade(getUserId(req), req.params.id);
      if (!ok) return res.status(404).json({ error: 'Nota no encontrada.' });
      res.json({ ok: true });
    } catch (err) {
      console.error('DELETE /api/grades/:id failed:', err);
      res.status(500).json({ error: 'No se pudo eliminar la nota.' });
    }
  });

  // BACHI AI Conversations & Chat
  app.post('/api/ai/conversations', (req, res) => {
    try {
      const conv = store.createConversation(
        getUserId(req),
        req.body?.title,
        typeof req.body?.subjectName === 'string' ? req.body.subjectName : null
      );
      res.status(201).json(conv);
    } catch (err) {
      console.error('POST /api/ai/conversations failed:', err);
      res.status(500).json({ error: 'No se pudo crear la conversación.' });
    }
  });

  app.patch('/api/ai/conversations/:id', (req, res) => {
    try {
      const { title, subjectName } = req.body ?? {};
      const updated = store.updateConversation(getUserId(req), req.params.id, {
        ...(typeof title === 'string' ? { title } : {}),
        ...(subjectName !== undefined ? { subjectName } : {}),
      });
      if (!updated) return res.status(404).json({ error: 'Conversación no encontrada.' });
      res.json(updated);
    } catch (err) {
      console.error('PATCH /api/ai/conversations/:id failed:', err);
      res.status(500).json({ error: 'No se pudo organizar la conversación.' });
    }
  });

  app.delete('/api/ai/conversations/:id', (req, res) => {
    try {
      const ok = store.deleteConversation(getUserId(req), req.params.id);
      if (!ok) return res.status(404).json({ error: 'Conversación no encontrada.' });
      res.json({ ok: true });
    } catch (err) {
      console.error('DELETE /api/ai/conversations/:id failed:', err);
      res.status(500).json({ error: 'No se pudo eliminar la conversación.' });
    }
  });

  app.post('/api/ai/chat', async (req, res) => {
    try {
      const userId = getUserId(req);
      const { conversationId, message, imageBase64, imageMimeType } = req.body ?? {};
      const cleanMessage = typeof message === 'string' ? message.trim() : '';
      const rawImage = typeof imageBase64 === 'string' ? imageBase64.trim() : '';

      if (!cleanMessage && !rawImage) {
        return res.status(400).json({ error: 'Escribe un mensaje o adjunta una foto para BACHI AI.' });
      }
      if (rawImage.length > 8_000_000) {
        return res.status(413).json({ error: 'La imagen es demasiado pesada. Prueba con una foto más ligera.' });
      }

      const cleanBase64 = rawImage
        ? rawImage.includes(',')
          ? rawImage.split(',').pop()!.trim()
          : rawImage
        : '';
      const cleanMime = cleanBase64
        ? normalizeImageMimeType(typeof imageMimeType === 'string' ? imageMimeType : 'image/jpeg')
        : '';
      const imageDataUrl = cleanBase64 ? `data:${cleanMime};base64,${cleanBase64}` : undefined;
      const displayedMessage = cleanMessage || 'Analiza esta foto';

      const convId =
        typeof conversationId === 'string' && conversationId.trim()
          ? conversationId.trim()
          : store.createConversation(userId, displayedMessage.slice(0, 40)).id;

      const userMsg = store.addChatMessage(
        userId,
        convId,
        'user',
        displayedMessage,
        null,
        imageDataUrl
      );
      const aiResult = await runBachiAIChat(
        userId,
        convId,
        displayedMessage,
        cleanBase64 ? { base64: cleanBase64, mimeType: cleanMime } : undefined
      );
      const assistantMsg = store.addChatMessage(
        userId,
        convId,
        'assistant',
        aiResult.assistantText,
        aiResult.pendingAction
      );

      res.json({
        conversationId: convId,
        userMessage: userMsg,
        assistantMessage: assistantMsg,
      });
    } catch (err: unknown) {
      console.error('POST /api/ai/chat failed:', err);
      if (err instanceof GeminiConfigError) {
        return res.status(503).json({ error: err.message });
      }
      const msg = err instanceof Error ? err.message : 'Error al consultar BACHI AI.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai/transcribe', async (req, res) => {
    try {
      const userId = getUserId(req);
      const { audioBase64, mimeType } = req.body ?? {};
      if (typeof audioBase64 !== 'string' || !audioBase64.trim()) {
        return res.status(400).json({ error: 'No se recibió audio para transcribir.' });
      }
      if (audioBase64.length > 14_000_000) {
        return res.status(413).json({ error: 'El audio es demasiado largo. Intenta un mensaje más corto.' });
      }
      const cleanBase64 = audioBase64.includes(',')
        ? audioBase64.split(',').pop()!.trim()
        : audioBase64.trim();

      const result = await transcribeBachiAudio(
        userId,
        cleanBase64,
        typeof mimeType === 'string' ? mimeType : 'audio/webm'
      );
      res.json(result);
    } catch (err: unknown) {
      console.error('POST /api/ai/transcribe failed:', err);
      if (err instanceof GeminiConfigError) {
        return res.status(503).json({ error: err.message });
      }
      const msg = err instanceof Error ? err.message : 'No se pudo transcribir el audio.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai/tts', async (req, res) => {
    try {
      const { text } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'No hay texto para leer en voz alta.' });
      }
      const result = await synthesizeBachiSpeech(text);
      const wavBuffer = Buffer.from(result.audioBase64, 'base64');
      res.setHeader('Content-Type', result.mimeType || 'audio/wav');
      res.setHeader('Content-Length', String(wavBuffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.send(wavBuffer);
    } catch (err: unknown) {
      console.error('POST /api/ai/tts failed:', err);
      if (err instanceof GeminiConfigError) {
        return res.status(503).json({ error: err.message });
      }
      const msg = err instanceof Error ? err.message : 'No se pudo generar el audio.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai/confirm', (req, res) => {
    try {
      const userId = getUserId(req);
      const { messageId, decision } = req.body ?? {};
      if (typeof messageId !== 'string' || !['confirm', 'cancel'].includes(decision)) {
        return res.status(400).json({ error: 'Solicitud de confirmación inválida.' });
      }
      const msg = store.getChatMessageById(userId, messageId);
      if (!msg || !msg.pendingAction) {
        return res.status(404).json({ error: 'No hay acción pendiente asociada a este mensaje.' });
      }
      if (msg.pendingAction.status !== 'pending') {
        return res.status(409).json({ error: 'Esta acción ya fue procesada.' });
      }

      if (decision === 'cancel') {
        const updatedMsg = store.updateMessagePendingAction(
          userId,
          messageId,
          'cancelled',
          'Acción cancelada por el estudiante.'
        );
        const followUp = store.addChatMessage(
          userId,
          msg.conversationId,
          'assistant',
          'De acuerdo, no he guardado ningún cambio. Si quieres ajustar algún dato, dímelo.'
        );
        return res.json({ updatedMessage: updatedMsg, followUpMessage: followUp });
      }

      const execResult = executeConfirmedAction(userId, msg.pendingAction);
      if (!execResult.ok) {
        return res.status(500).json({ error: execResult.verificationText });
      }
      const updatedMsg = store.updateMessagePendingAction(
        userId,
        messageId,
        'confirmed',
        execResult.verificationText
      );
      const followUp = store.addChatMessage(
        userId,
        msg.conversationId,
        'assistant',
        execResult.verificationText
      );

      res.json({
        updatedMessage: updatedMsg,
        followUpMessage: followUp,
        state: store.getAcademicState(userId),
      });
    } catch (err) {
      console.error('POST /api/ai/confirm failed:', err);
      res.status(500).json({ error: 'No se pudo ejecutar la acción confirmada.' });
    }
  });

  // Vite dev middleware or static dist serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Ensure .data directory exists cleanly
  const dataDir = path.resolve(process.cwd(), '.data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BACHI OS server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
