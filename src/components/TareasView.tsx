import { useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { formatLocalDateISO, formatSpanishShortDate } from '../shared/academic';
import type { Subject, TaskItem, TaskPriority, TaskType } from '../shared/types';

interface TareasViewProps {
  tasks: TaskItem[];
  subjects: Subject[];
  onCreateTask: (input: {
    subjectName: string;
    subjectId?: string | null;
    title: string;
    description?: string;
    taskType?: TaskType;
    dueDate: string;
    priority?: TaskPriority;
  }) => Promise<void>;
  onUpdateTask: (
    id: string,
    patch: Partial<
      Pick<
        TaskItem,
        'title' | 'description' | 'taskType' | 'dueDate' | 'priority' | 'completed' | 'subjectName' | 'subjectId'
      >
    >
  ) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  externalModalOpen?: boolean;
  onCloseExternalModal?: () => void;
  defaultDate?: string;
}

const TYPE_LABELS: Record<TaskType, string> = {
  deberes: 'Deberes',
  trabajo: 'Trabajo',
  entrega: 'Entrega',
  estudio: 'Estudio',
};

const PRIO_LABELS: Record<TaskPriority, string> = {
  alta: 'Alta',
  media: 'Media',
  baja: 'Baja',
};

export function TareasView({
  tasks,
  subjects,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  externalModalOpen,
  onCloseExternalModal,
  defaultDate,
}: TareasViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [title, setTitle] = useState('');
  const [subjectName, setSubjectName] = useState(subjects[0]?.name ?? 'Matemáticas');
  const [taskType, setTaskType] = useState<TaskType>('deberes');
  const [priority, setPriority] = useState<TaskPriority>('media');
  const [dueDate, setDueDate] = useState(defaultDate || formatLocalDateISO(new Date()));
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isModalOpen = modalOpen || Boolean(externalModalOpen);

  const openCreateModal = () => {
    setEditingTask(null);
    setTitle('');
    setSubjectName(subjects[0]?.name ?? 'Matemáticas');
    setTaskType('deberes');
    setPriority('media');
    setDueDate(defaultDate || formatLocalDateISO(new Date()));
    setDescription('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (task: TaskItem) => {
    setEditingTask(task);
    setTitle(task.title);
    setSubjectName(task.subjectName);
    setTaskType(task.taskType);
    setPriority(task.priority);
    setDueDate(task.dueDate);
    setDescription(task.description);
    setFormError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingTask(null);
    setFormError('');
    onCloseExternalModal?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Escribe un título para la tarea.');
      return;
    }
    if (!dueDate) {
      setFormError('Selecciona una fecha límite.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const matchedSubject = subjects.find((s) => s.name === subjectName);
      if (editingTask) {
        await onUpdateTask(editingTask.id, {
          title: title.trim(),
          subjectName,
          subjectId: matchedSubject?.id ?? null,
          taskType,
          priority,
          dueDate,
          description: description.trim(),
        });
      } else {
        await onCreateTask({
          title: title.trim(),
          subjectName,
          subjectId: matchedSubject?.id ?? null,
          taskType,
          priority,
          dueDate,
          description: description.trim(),
        });
      }
      closeModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar la tarea.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredTasks = tasks
    .filter((t) => {
      if (statusFilter === 'pending' && t.completed) return false;
      if (statusFilter === 'completed' && !t.completed) return false;
      if (subjectFilter !== 'all' && t.subjectName !== subjectFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          t.subjectName.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      return a.dueDate.localeCompare(b.dueDate);
    });

  const subjectColorMap = new Map(subjects.map((s) => [s.name, s.color]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Tareas y entregas</h1>
          <p className="mt-1 text-sm text-slate-400">
            Organiza deberes, trabajos y fechas de entrega por asignatura.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bachi-active-nav px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110 transition whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Nueva tarea
        </button>
      </div>

      {/* Filters */}
      <div className="bachi-card rounded-2xl p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] shrink-0">
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'pending', label: 'Pendientes' },
              { id: 'completed', label: 'Completadas' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Filtrar por asignatura"
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="rounded-xl border border-white/10 bg-[#0b1024] px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-violet-400"
        >
          <option value="all">Todas las asignaturas</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>

        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar tarea o entrega..."
            aria-label="Buscar tareas"
            className="w-full rounded-xl border border-white/10 bg-[#0b1024] pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
          />
        </div>
      </div>

      {/* List */}
      <div className="bachi-card rounded-2xl divide-y divide-white/[0.06]">
        {filteredTasks.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-300">No hay tareas que coincidan con tu filtro.</p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300 hover:text-violet-200 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Añadir tarea ahora
            </button>
          </div>
        ) : (
          filteredTasks.map((task) => {
            const color = subjectColorMap.get(task.subjectName) ?? '#8b5cf6';
            return (
              <div
                key={task.id}
                className="p-4 flex items-start sm:items-center justify-between gap-4 hover:bg-white/[0.02] transition"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={task.completed}
                    onChange={() => void onUpdateTask(task.id, { completed: !task.completed })}
                    aria-label={`Marcar "${task.title}" como ${task.completed ? 'pendiente' : 'completada'}`}
                    className="mt-1 sm:mt-0 h-5 w-5 rounded border-slate-600 bg-slate-950 text-violet-500 focus:ring-violet-500 cursor-pointer shrink-0"
                  />

                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm font-semibold ${
                        task.completed ? 'line-through text-slate-500' : 'text-white'
                      }`}
                    >
                      {task.title}
                    </div>
                    {task.description && (
                      <p className="mt-0.5 text-xs text-slate-400 truncate">{task.description}</p>
                    )}
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-400 flex-wrap">
                      <span className="font-medium" style={{ color }}>
                        {task.subjectName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{TYPE_LABELS[task.taskType]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatSpanishShortDate(task.dueDate)}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          task.priority === 'alta'
                            ? 'text-rose-300'
                            : task.priority === 'media'
                              ? 'text-amber-300'
                              : 'text-slate-400'
                        }
                      >
                        Prioridad {PRIO_LABELS[task.priority].toLowerCase()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditModal(task)}
                    aria-label={`Editar tarea "${task.title}"`}
                    className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteTask(task.id)}
                    aria-label={`Eliminar tarea "${task.title}"`}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 transition cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create / Edit Task Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="task-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md rounded-2xl bachi-card p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 id="task-modal-title" className="text-lg font-bold text-white">
                {editingTask ? 'Editar tarea' : 'Añadir tarea'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Cerrar formulario de tarea"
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
              <label htmlFor="task-title" className="block text-xs font-medium text-slate-300 mb-1.5">
                Título
              </label>
              <input
                id="task-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Ejercicios tema 4, entrega memoria..."
                className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="task-subject" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Asignatura
                </label>
                <select
                  id="task-subject"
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
                <label htmlFor="task-due" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Fecha límite
                </label>
                <input
                  id="task-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="task-type" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Tipo
                </label>
                <select
                  id="task-type"
                  value={taskType}
                  onChange={(e) => setTaskType(e.target.value as TaskType)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
                >
                  <option value="deberes">Deberes</option>
                  <option value="entrega">Entrega</option>
                  <option value="trabajo">Trabajo</option>
                  <option value="estudio">Estudio</option>
                </select>
              </div>

              <div>
                <label htmlFor="task-prio" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Prioridad
                </label>
                <select
                  id="task-prio"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
                >
                  <option value="alta">Alta</option>
                  <option value="media">Media</option>
                  <option value="baja">Baja</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="task-desc" className="block text-xs font-medium text-slate-300 mb-1.5">
                Notas o descripción (opcional)
              </label>
              <textarea
                id="task-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Páginas, formato de entrega o detalles..."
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
                {submitting ? 'Guardando...' : editingTask ? 'Guardar cambios' : 'Guardar tarea'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
