import { useState } from 'react';
import { CalendarClock, Pencil, Plus, Trash2, X } from 'lucide-react';
import { daysUntilDate, formatLocalDateISO, formatSpanishLongDate } from '../shared/academic';
import type { ExamItem, Subject } from '../shared/types';

interface ExamenesViewProps {
  exams: ExamItem[];
  subjects: Subject[];
  onCreateExam: (input: {
    subjectName: string;
    subjectId?: string | null;
    title: string;
    description?: string;
    examDate: string;
    examTime?: string;
    room?: string;
  }) => Promise<void>;
  onUpdateExam: (id: string, patch: Partial<Omit<ExamItem, 'id' | 'userId' | 'createdAt'>>) => Promise<void>;
  onDeleteExam: (id: string) => Promise<void>;
  externalModalOpen?: boolean;
  onCloseExternalModal?: () => void;
  defaultDate?: string;
}

export function ExamenesView({
  exams,
  subjects,
  onCreateExam,
  onUpdateExam,
  onDeleteExam,
  externalModalOpen,
  onCloseExternalModal,
  defaultDate,
}: ExamenesViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<ExamItem | null>(null);
  const [subjectName, setSubjectName] = useState(subjects[0]?.name ?? 'Matemáticas');
  const [title, setTitle] = useState('');
  const [examDate, setExamDate] = useState(defaultDate || formatLocalDateISO(new Date()));
  const [examTime, setExamTime] = useState('');
  const [room, setRoom] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const todayISO = formatLocalDateISO(new Date());
  const isModalOpen = modalOpen || Boolean(externalModalOpen);

  const openCreateModal = () => {
    setEditingExam(null);
    setSubjectName(subjects[0]?.name ?? 'Matemáticas');
    setTitle('');
    setExamDate(defaultDate || todayISO);
    setExamTime('');
    setRoom('');
    setDescription('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (exam: ExamItem) => {
    setEditingExam(exam);
    setSubjectName(exam.subjectName);
    setTitle(exam.title);
    setExamDate(exam.examDate);
    setExamTime(exam.examTime);
    setRoom(exam.room);
    setDescription(exam.description);
    setFormError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingExam(null);
    setFormError('');
    onCloseExternalModal?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Indica el título o tema del examen.');
      return;
    }
    if (!examDate) {
      setFormError('Selecciona la fecha del examen.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const matched = subjects.find((s) => s.name === subjectName);
      if (editingExam) {
        await onUpdateExam(editingExam.id, {
          subjectName,
          subjectId: matched?.id ?? null,
          title: title.trim(),
          examDate,
          examTime: examTime.trim(),
          room: room.trim(),
          description: description.trim(),
        });
      } else {
        await onCreateExam({
          subjectName,
          subjectId: matched?.id ?? null,
          title: title.trim(),
          examDate,
          examTime: examTime.trim(),
          room: room.trim(),
          description: description.trim(),
        });
      }
      closeModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el examen.');
    } finally {
      setSubmitting(false);
    }
  };

  const upcoming = exams
    .filter((e) => e.examDate >= todayISO)
    .sort((a, b) => a.examDate.localeCompare(b.examDate));
  const past = exams
    .filter((e) => e.examDate < todayISO)
    .sort((a, b) => b.examDate.localeCompare(a.examDate));

  const subjectColorMap = new Map(subjects.map((s) => [s.name, s.color]));

  const renderExamCard = (exam: ExamItem, isPast: boolean) => {
    const days = daysUntilDate(exam.examDate, todayISO);
    const color = subjectColorMap.get(exam.subjectName) ?? '#38bdf8';

    return (
      <div
        key={exam.id}
        className="bachi-card rounded-2xl p-4 flex items-start justify-between gap-4"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-slate-400 flex-wrap">
            <span className="font-semibold" style={{ color }}>
              {exam.subjectName}
            </span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{formatSpanishLongDate(exam.examDate)}</span>
            {exam.examTime && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{exam.examTime}</span>
              </>
            )}
            {exam.room && (
              <>
                <span aria-hidden="true">·</span>
                <span>{exam.room}</span>
              </>
            )}
          </div>

          <h3 className="mt-1.5 text-base font-bold text-white">{exam.title}</h3>
          {exam.description && (
            <p className="mt-1 text-sm text-slate-300">{exam.description}</p>
          )}
        </div>

        <div className="flex flex-col items-end gap-2 shrink-0">
          <span
            className={`text-xs font-mono font-semibold tabular-nums ${
              isPast
                ? 'text-slate-500'
                : days <= 2
                  ? 'text-amber-300'
                  : 'text-cyan-300'
            }`}
          >
            {isPast
              ? `Hace ${Math.abs(days)} d`
              : days === 0
                ? 'Hoy'
                : days === 1
                  ? 'Mañana'
                  : `En ${days} días`}
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => openEditModal(exam)}
              aria-label={`Editar examen "${exam.title}"`}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <Pencil className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void onDeleteExam(exam.id)}
              aria-label={`Eliminar examen "${exam.title}"`}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Exámenes</h1>
          <p className="mt-1 text-sm text-slate-400">
            Controla las fechas clave, temarios y cuenta atrás de tus pruebas.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bachi-active-nav px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110 transition whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Nuevo examen
        </button>
      </div>

      {/* Upcoming */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-300">
          Próximos exámenes ({upcoming.length})
        </h2>
        {upcoming.length === 0 ? (
          <div className="bachi-card rounded-2xl p-10 text-center">
            <CalendarClock className="w-8 h-8 text-cyan-400/70 mx-auto" aria-hidden="true" />
            <p className="mt-3 text-sm text-slate-300">No tienes exámenes próximos programados.</p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-3 text-xs font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer"
            >
              + Añadir próximo examen
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {upcoming.map((e) => renderExamCard(e, false))}
          </div>
        )}
      </section>

      {past.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-400">
            Exámenes anteriores ({past.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 opacity-75">
            {past.map((e) => renderExamCard(e, true))}
          </div>
        </section>
      )}

      {/* Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exam-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md rounded-2xl bachi-card p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 id="exam-modal-title" className="text-lg font-bold text-white">
                {editingExam ? 'Editar examen' : 'Registrar examen'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Cerrar formulario de examen"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl border border-rose-400/30 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
                {formError}
              </div>
            )}

            <div>
              <label htmlFor="exam-subject" className="block text-xs font-medium text-slate-300 mb-1.5">
                Asignatura
              </label>
              <select
                id="exam-subject"
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exam-title" className="block text-xs font-medium text-slate-300 mb-1.5">
                Título del examen
              </label>
              <input
                id="exam-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Examen Tema 4 - Derivadas"
                className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="exam-date" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Fecha
                </label>
                <input
                  id="exam-date"
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
                />
              </div>

              <div>
                <label htmlFor="exam-time" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Hora (opcional)
                </label>
                <input
                  id="exam-time"
                  type="time"
                  value={examTime}
                  onChange={(e) => setExamTime(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
                />
              </div>
            </div>

            <div>
              <label htmlFor="exam-desc" className="block text-xs font-medium text-slate-300 mb-1.5">
                Temario / descripción (opcional)
              </label>
              <textarea
                id="exam-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Contenidos que entran en el examen..."
                className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={closeModal}
                className="rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bachi-active-nav px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Guardando...' : editingExam ? 'Guardar cambios' : 'Guardar examen'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
