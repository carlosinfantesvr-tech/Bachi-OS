import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Coffee,
  ListTodo,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  calculateGradeOverview,
  computeTaskProgress,
  daysUntilDate,
  formatLocalDateISO,
  formatSpanishLongDate,
  formatSpanishShortDate,
  getDayAgenda,
  getGreetingByHour,
} from '../shared/academic';
import type { AcademicState, NavSection } from '../shared/types';

interface InicioViewProps {
  state: AcademicState;
  onNavigate: (section: NavSection) => void;
  onQuickAddTask: () => void;
  onQuickAddExam: () => void;
  onToggleTask: (taskId: string, completed: boolean) => Promise<void>;
}

export function InicioView({
  state,
  onNavigate,
  onQuickAddTask,
  onQuickAddExam,
  onToggleTask,
}: InicioViewProps) {
  const now = new Date();
  const todayISO = formatLocalDateISO(now);
  const greeting = getGreetingByHour(now.getHours());
  const longDate = formatSpanishLongDate(todayISO);

  const taskProgress = computeTaskProgress(state.tasks);
  const pendingTasks = state.tasks
    .filter((t) => !t.completed)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const upcomingExams = state.exams
    .filter((e) => e.examDate >= todayISO)
    .sort((a, b) => a.examDate.localeCompare(b.examDate));

  const gradeOverview = calculateGradeOverview(state.subjects, state.grades);
  const todayAgenda = getDayAgenda(todayISO, state.schedule, state.tasks, state.exams);

  const subjectColorMap = new Map(state.subjects.map((s) => [s.id, s.color]));
  const hasAnyCustomName =
    state.settings.studentName && state.settings.studentName !== 'Estudiante';

  return (
    <div className="space-y-6">
      {/* Hero Banner matching bachi-os.vercel.app */}
      <section className="bachi-hero-gradient rounded-2xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {hasAnyCustomName ? `${greeting.replace('!', '')}, ${state.settings.studentName}!` : greeting}
          </h1>
          <p className="mt-1 text-sm text-slate-300 capitalize">{longDate}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onQuickAddTask}
            className="inline-flex items-center gap-2 rounded-xl bachi-active-nav px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Añadir tarea
          </button>
          <button
            type="button"
            onClick={onQuickAddExam}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-100 hover:bg-white/10 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CalendarClock className="w-4 h-4 text-cyan-300" aria-hidden="true" />
            Nuevo examen
          </button>
        </div>
      </section>

      {/* 4 KPI Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            icon: <ListTodo className="w-4 h-4 text-violet-400" aria-hidden="true" />,
            value: taskProgress.pending,
            label: 'Tareas pendientes',
          },
          {
            icon: <CalendarClock className="w-4 h-4 text-cyan-400" aria-hidden="true" />,
            value: upcomingExams.length,
            label: 'Próximos exámenes',
          },
          {
            icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />,
            value: taskProgress.completed,
            label: 'Tareas completadas',
          },
          {
            icon: <Award className="w-4 h-4 text-amber-300" aria-hidden="true" />,
            value: gradeOverview.globalAverage !== null ? gradeOverview.globalAverage.toFixed(2) : '—',
            label: 'Media de notas',
          },
        ].map((kpi, idx) => (
          <motion.div
            key={kpi.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
            className="bachi-card rounded-2xl p-5"
          >
            {kpi.icon}
            <div className="mt-3 text-3xl font-bold text-white tabular-nums">{kpi.value}</div>
            <div className="mt-1 text-xs text-slate-400">{kpi.label}</div>
          </motion.div>
        ))}
      </section>

      {/* 4 Quick Actions */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.985 }}
          onClick={onQuickAddTask}
          className="bachi-card rounded-2xl p-4 text-left hover:border-violet-400/40 hover:bg-white/[0.04] transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4 text-violet-300" aria-hidden="true" />
          <div className="mt-2.5 text-sm font-semibold text-white">Añadir tarea</div>
          <div className="text-xs text-slate-400">Deberes y entregas</div>
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.985 }}
          onClick={onQuickAddExam}
          className="bachi-card rounded-2xl p-4 text-left hover:border-cyan-400/40 hover:bg-white/[0.04] transition-colors cursor-pointer"
        >
          <CalendarClock className="w-4 h-4 text-cyan-300" aria-hidden="true" />
          <div className="mt-2.5 text-sm font-semibold text-white">Nuevo examen</div>
          <div className="text-xs text-slate-400">Fechas importantes</div>
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.985 }}
          onClick={() => onNavigate('notas')}
          className="bachi-card rounded-2xl p-4 text-left hover:border-teal-400/40 hover:bg-white/[0.04] transition-colors cursor-pointer"
        >
          <BookOpen className="w-4 h-4 text-teal-300" aria-hidden="true" />
          <div className="mt-2.5 text-sm font-semibold text-white">Registrar nota</div>
          <div className="text-xs text-slate-400">Trimestres y medias</div>
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.985 }}
          onClick={() => onNavigate('ai')}
          className="bachi-card rounded-2xl p-4 text-left hover:border-indigo-400/40 hover:bg-white/[0.04] transition-colors cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-indigo-300" aria-hidden="true" />
          <div className="mt-2.5 text-sm font-semibold text-white">BACHI AI</div>
          <div className="text-xs text-slate-400">Organiza tu estudio</div>
        </motion.button>
      </section>

      {/* Main 3-Column Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* ¿Qué tengo hoy? */}
        <div className="bachi-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-white">¿Qué tengo hoy?</h2>
            <button
              type="button"
              onClick={() => onNavigate('horario')}
              className="text-xs font-medium text-slate-400 hover:text-white transition cursor-pointer"
            >
              Ver horario
            </button>
          </div>

          {todayAgenda.classes.length === 0 ? (
            <div className="mt-6 flex-1 flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm text-slate-300">Hoy no hay clases lectivas.</p>
              <p className="mt-1 text-xs text-slate-500">
                Buen momento para repasar o adelantar entregas.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-white/[0.06]">
              {todayAgenda.classes.map((slot) => {
                if (slot.isBreak) {
                  return (
                    <div
                      key={slot.id}
                      className="my-2 rounded-xl bg-violet-500/15 border border-violet-400/20 px-3 py-2 flex items-center justify-center gap-2 text-xs font-semibold tracking-wide text-violet-200"
                    >
                      <Coffee className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
                      <span>RECREO</span>
                    </div>
                  );
                }

                const classNumber =
                  todayAgenda.classes
                    .filter((c) => !c.isBreak && c.slotOrder <= slot.slotOrder)
                    .length;
                const color = (slot.subjectId && subjectColorMap.get(slot.subjectId)) || '#8b5cf6';

                return (
                  <div key={slot.id} className="py-2.5 flex items-center gap-3">
                    <span
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-semibold text-white shrink-0 tabular-nums"
                      style={{ backgroundColor: `${color}25`, border: `1px solid ${color}55` }}
                    >
                      {classNumber}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-white truncate">{slot.label}</div>
                      <div className="text-xs text-slate-400">
                        {slot.startTime && slot.endTime
                          ? `${slot.startTime} – ${slot.endTime}`
                          : `Clase ${classNumber}`}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Mis pendientes */}
        <div className="bachi-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-white">Mis pendientes</h2>
            <button
              type="button"
              onClick={() => onNavigate('tareas')}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              Ver todo
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>

          {pendingTasks.length === 0 ? (
            <div className="mt-6 flex-1 flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm text-slate-400">No hay tareas pendientes.</p>
              <button
                type="button"
                onClick={onQuickAddTask}
                className="mt-3 text-xs font-medium text-violet-300 hover:text-violet-200 cursor-pointer"
              >
                + Añadir primera tarea
              </button>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-white/[0.06]">
              {pendingTasks.slice(0, 6).map((task) => {
                const days = daysUntilDate(task.dueDate, todayISO);
                return (
                  <li key={task.id} className="py-3 flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={task.completed}
                      onChange={() => void onToggleTask(task.id, !task.completed)}
                      aria-label={`Marcar "${task.title}" como completada`}
                      className="mt-1 h-4 w-4 rounded border-slate-500 bg-slate-900 text-violet-500 focus:ring-violet-500 cursor-pointer"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-white truncate">{task.title}</div>
                      <div className="mt-0.5 text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
                        <span>{task.subjectName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatSpanishShortDate(task.dueDate)}</span>
                        {days <= 1 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={days < 0 ? 'text-rose-400' : 'text-amber-300'}>
                              {days < 0 ? 'Atrasada' : days === 0 ? 'Hoy' : 'Mañana'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Próximos exámenes */}
        <div className="bachi-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-white">Próximos exámenes</h2>
            <button
              type="button"
              onClick={() => onNavigate('examenes')}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              Ver todo
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>

          {upcomingExams.length === 0 ? (
            <div className="mt-6 flex-1 flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm text-slate-400">No hay exámenes próximos.</p>
              <button
                type="button"
                onClick={onQuickAddExam}
                className="mt-3 text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
              >
                + Registrar examen
              </button>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-white/[0.06]">
              {upcomingExams.slice(0, 6).map((exam) => {
                const days = daysUntilDate(exam.examDate, todayISO);
                return (
                  <li key={exam.id} className="py-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-white truncate">
                        {exam.title}
                      </span>
                      <span className="text-xs font-mono text-cyan-300 shrink-0 tabular-nums">
                        {days === 0 ? 'Hoy' : days === 1 ? 'Mañana' : `En ${days} días`}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
                      <span>{exam.subjectName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatSpanishShortDate(exam.examDate)}</span>
                      {exam.description && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{exam.description}</span>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Progreso de tareas */}
      <section className="bachi-card rounded-2xl p-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-bold text-white">Progreso de tareas</h2>
          <span className="text-sm font-mono font-semibold text-teal-300 tabular-nums">
            {taskProgress.percentage}%
          </span>
        </div>
        <div className="mt-3 h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
          <div
            className="h-full rounded-full bachi-brand-gradient transition-all duration-300"
            style={{ width: `${taskProgress.percentage}%` }}
          />
        </div>
        <p className="mt-2.5 text-xs text-slate-400">
          {taskProgress.total === 0
            ? 'Marca tus tareas cuando las termines y tendrás aquí tu progreso.'
            : `${taskProgress.completed} de ${taskProgress.total} tareas completadas.`}
        </p>
      </section>
    </div>
  );
}
