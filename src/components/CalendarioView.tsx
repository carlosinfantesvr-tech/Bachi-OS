import { useState } from 'react';
import { CalendarClock, ChevronLeft, ChevronRight, Coffee, Plus } from 'lucide-react';
import {
  formatLocalDateISO,
  formatSpanishLongDate,
  getDayAgenda,
} from '../shared/academic';
import type { ExamItem, ScheduleSlot, Subject, TaskItem } from '../shared/types';

interface CalendarioViewProps {
  schedule: ScheduleSlot[];
  tasks: TaskItem[];
  exams: ExamItem[];
  subjects: Subject[];
  onAddTaskForDate: (dateStr: string) => void;
  onAddExamForDate: (dateStr: string) => void;
}

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const WEEK_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function CalendarioView({
  schedule,
  tasks,
  exams,
  onAddTaskForDate,
  onAddExamForDate,
}: CalendarioViewProps) {
  const now = new Date();
  const todayISO = formatLocalDateISO(now);
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayISO);

  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  // Monday=0 .. Sunday=6
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells: Array<{ dateStr: string; dayNum: number } | null> = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(viewYear, viewMonth, d);
    cells.push({ dateStr: formatLocalDateISO(dt), dayNum: d });
  }

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectedAgenda = getDayAgenda(selectedDate, schedule, tasks, exams);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Calendario</h1>
          <p className="mt-1 text-sm text-slate-400">
            Visualiza tus exámenes, entregas y clases del día seleccionado.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setViewYear(now.getFullYear());
            setViewMonth(now.getMonth());
            setSelectedDate(todayISO);
          }}
          className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 self-start sm:self-auto cursor-pointer"
        >
          Ir a hoy
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Monthly Grid */}
        <section className="lg:col-span-2 bachi-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-white">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={prevMonth}
                aria-label="Mes anterior"
                className="rounded-xl border border-white/10 p-2 text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={nextMonth}
                aria-label="Mes siguiente"
                className="rounded-xl border border-white/10 p-2 text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-slate-400 pb-2">
            {WEEK_HEADERS.map((h) => (
              <div key={h}>{h}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {cells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-14 sm:h-16" />;
              }

              const dayExams = exams.filter((e) => e.examDate === cell.dateStr);
              const dayTasks = tasks.filter((t) => t.dueDate === cell.dateStr && !t.completed);
              const isSelected = selectedDate === cell.dateStr;
              const isToday = todayISO === cell.dateStr;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  aria-label={`${cell.dayNum} de ${MONTH_NAMES[viewMonth]}: ${dayExams.length} exámenes, ${dayTasks.length} tareas`}
                  className={`h-14 sm:h-16 rounded-xl p-1.5 flex flex-col items-center justify-between border transition cursor-pointer ${
                    isSelected
                      ? 'bachi-active-nav border-violet-300/40 text-white'
                      : isToday
                        ? 'border-cyan-400/50 bg-cyan-500/10 text-white'
                        : 'border-white/[0.05] bg-white/[0.02] text-slate-200 hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="text-xs font-mono font-semibold tabular-nums">
                    {cell.dayNum}
                  </span>
                  <div className="flex items-center gap-1">
                    {dayExams.length > 0 && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-cyan-300"
                        title={`${dayExams.length} examen(es)`}
                      />
                    )}
                    {dayTasks.length > 0 && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-violet-300"
                        title={`${dayTasks.length} tarea(s)`}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex items-center gap-5 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-cyan-300" />
              Exámenes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-violet-300" />
              Tareas / entregas pendientes
            </span>
          </div>
        </section>

        {/* Selected Day Details */}
        <section className="bachi-card rounded-2xl p-5 flex flex-col gap-4">
          <div>
            <h2 className="text-base font-bold text-white capitalize">
              {formatSpanishLongDate(selectedDate)}
            </h2>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => onAddTaskForDate(selectedDate)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-violet-300" aria-hidden="true" />
                Añadir tarea
              </button>
              <button
                type="button"
                onClick={() => onAddExamForDate(selectedDate)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                <CalendarClock className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                Añadir examen
              </button>
            </div>
          </div>

          {/* Exams */}
          <div className="pt-3 border-t border-white/[0.08]">
            <h3 className="text-xs font-semibold text-cyan-300">Exámenes</h3>
            {selectedAgenda.exams.length === 0 ? (
              <p className="mt-1.5 text-xs text-slate-400">Sin exámenes este día.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {selectedAgenda.exams.map((ex) => (
                  <li key={ex.id} className="rounded-xl bg-cyan-500/10 border border-cyan-400/20 p-2.5">
                    <div className="text-xs font-semibold text-white">{ex.title}</div>
                    <div className="text-[11px] text-cyan-200">{ex.subjectName}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Tasks */}
          <div className="pt-3 border-t border-white/[0.08]">
            <h3 className="text-xs font-semibold text-violet-300">Tareas y entregas</h3>
            {selectedAgenda.tasks.length === 0 ? (
              <p className="mt-1.5 text-xs text-slate-400">Sin tareas para este día.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {selectedAgenda.tasks.map((t) => (
                  <li
                    key={t.id}
                    className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-2.5"
                  >
                    <div className={`text-xs font-semibold ${t.completed ? 'line-through text-slate-500' : 'text-white'}`}>
                      {t.title}
                    </div>
                    <div className="text-[11px] text-slate-400">{t.subjectName}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Classes */}
          <div className="pt-3 border-t border-white/[0.08]">
            <h3 className="text-xs font-semibold text-slate-300">Clases del horario</h3>
            {selectedAgenda.classes.length === 0 ? (
              <p className="mt-1.5 text-xs text-slate-400">Fin de semana sin clases.</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {selectedAgenda.classes.map((c) =>
                  c.isBreak ? (
                    <li
                      key={c.id}
                      className="text-xs text-violet-300 flex items-center gap-1.5 py-0.5"
                    >
                      <Coffee className="w-3 h-3" aria-hidden="true" /> Recreo
                    </li>
                  ) : (
                    <li key={c.id} className="text-xs text-slate-200">
                      {c.label}
                    </li>
                  )
                )}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
