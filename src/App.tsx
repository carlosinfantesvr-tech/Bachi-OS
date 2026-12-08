import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  Award,
  Calendar,
  CalendarClock,
  CheckSquare,
  GraduationCap,
  Home,
  Menu,
  Settings,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import { AjustesView } from './components/AjustesView';
import { BachiAIView } from './components/BachiAIView';
import { CalendarioView } from './components/CalendarioView';
import { ExamenesView } from './components/ExamenesView';
import { HorarioView } from './components/HorarioView';
import { InicioView } from './components/InicioView';
import { NotasView } from './components/NotasView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TareasView } from './components/TareasView';
import { api } from './lib/api';
import type { AcademicState, NavSection } from './shared/types';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof Home }> = [
  { id: 'inicio', label: 'Inicio', icon: Home },
  { id: 'horario', label: 'Horario', icon: Table2 },
  { id: 'tareas', label: 'Tareas', icon: CheckSquare },
  { id: 'examenes', label: 'Exámenes', icon: CalendarClock },
  { id: 'notas', label: 'Notas', icon: Award },
  { id: 'calendario', label: 'Calendario', icon: Calendar },
  { id: 'ai', label: 'BACHI AI', icon: Sparkles },
  { id: 'ajustes', label: 'Ajustes', icon: Settings },
];

export default function App() {
  const [state, setState] = useState<AcademicState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeSection, setActiveSection] = useState<NavSection>('inicio');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [quickTaskOpen, setQuickTaskOpen] = useState(false);
  const [quickExamOpen, setQuickExamOpen] = useState(false);
  const [quickModalDate, setQuickModalDate] = useState<string | undefined>(undefined);

  const loadState = useCallback(async () => {
    try {
      const data = await api.getState();
      setState(data);
      setLoadError('');
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'No se pudo cargar BACHI OS.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const navigate = (section: NavSection) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
  };

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6">
        <div className="bachi-card rounded-2xl px-6 py-5 text-center space-y-2">
          <div className="w-10 h-10 rounded-xl bachi-brand-gradient mx-auto flex items-center justify-center">
            <GraduationCap className="w-5 h-5 text-white" />
          </div>
          <p className="text-sm font-medium text-slate-200">Cargando BACHI OS...</p>
        </div>
      </div>
    );
  }

  if (loadError || !state) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6">
        <div className="bachi-card rounded-2xl p-6 max-w-md text-center space-y-3">
          <h1 className="text-lg font-bold text-white">No se pudo iniciar BACHI OS</h1>
          <p className="text-sm text-rose-300">{loadError || 'Error inesperado'}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadState();
            }}
            className="rounded-xl bachi-active-nav px-4 py-2 text-sm font-semibold text-white cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  const pendingTaskCount = state.tasks.filter((t) => !t.completed).length;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh flex flex-col relative">
        {/* Subtle animated ambient glows */}
        <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
          <div
            className="bachi-ambient-orb-primary absolute -top-32 right-[12%] w-[420px] h-[420px] rounded-full blur-[110px]"
            style={{ background: 'radial-gradient(circle, rgba(124, 58, 237, 0.24) 0%, transparent 70%)' }}
          />
          <div
            className="bachi-ambient-orb-secondary absolute -bottom-28 -left-20 w-[380px] h-[380px] rounded-full blur-[110px]"
            style={{ background: 'radial-gradient(circle, rgba(45, 212, 191, 0.18) 0%, transparent 70%)' }}
          />
        </div>

        {/* Top Header */}
        <header className="sticky top-0 z-30 h-14 md:h-16 border-b border-white/[0.08] bg-[#090d1c]/85 backdrop-blur-md px-4 md:px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('inicio')}
            className="flex items-center gap-3 text-left shrink-0 cursor-pointer group"
          >
            <img
              src="/icon.svg"
              alt="Logo BACHI OS"
              className="w-9 h-9 rounded-xl shrink-0 transition-transform duration-200 group-hover:scale-105"
            />
            <div>
              <div className="text-base font-extrabold tracking-tight text-white leading-none">
                BACHI <span className="text-violet-400">OS</span>
              </div>
              <div className="hidden sm:block text-[11px] text-slate-400 mt-0.5">
                Tu gestor de Bachillerato
              </div>
            </div>
          </button>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline-flex items-center gap-2 text-xs text-slate-300">
              <GraduationCap className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <span>{state.settings.courseLabel}</span>
            </span>
            <PWAInstallButton variant="compact" />
          </div>
        </header>

        <div className="flex-1 flex max-w-[1440px] w-full mx-auto">
          {/* Desktop Sidebar */}
          <aside className="hidden md:flex w-60 shrink-0 flex-col justify-between p-4 border-r border-white/[0.06]">
            <nav aria-label="Navegación principal" className="space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`relative w-full flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'text-white'
                        : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="activeSidebarIndicator"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-xl bachi-active-nav -z-0"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'tareas' && pendingTaskCount > 0 && (
                      <span className="relative z-10 text-xs font-mono opacity-80 tabular-nums">
                        {pendingTaskCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="bachi-card rounded-2xl p-3.5 text-xs text-slate-300 space-y-1">
              <div className="font-semibold text-white truncate">
                {state.settings.courseLabel}
              </div>
              <div className="text-slate-400">
                {state.settings.activeTrimester}.º Trimestre activo
              </div>
            </div>
          </aside>

          {/* Main Viewport */}
          <main className="flex-1 min-w-0 p-4 sm:p-6 pb-24 md:pb-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSection}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              >
                {activeSection === 'inicio' && (
            <InicioView
              state={state}
              onNavigate={navigate}
              onQuickAddTask={() => {
                setQuickModalDate(undefined);
                setActiveSection('tareas');
                setQuickTaskOpen(true);
              }}
              onQuickAddExam={() => {
                setQuickModalDate(undefined);
                setActiveSection('examenes');
                setQuickExamOpen(true);
              }}
              onToggleTask={async (taskId, completed) => {
                const updated = await api.updateTask(taskId, { completed });
                setState((prev) =>
                  prev
                    ? {
                        ...prev,
                        tasks: prev.tasks.map((t) => (t.id === taskId ? updated : t)),
                      }
                    : prev
                );
              }}
            />
          )}

          {activeSection === 'horario' && (
            <HorarioView
              schedule={state.schedule}
              subjects={state.subjects}
              onUpdateSlot={async (slotId, patch) => {
                const updated = await api.updateScheduleSlot(slotId, patch);
                setState((prev) =>
                  prev
                    ? {
                        ...prev,
                        schedule: prev.schedule.map((s) => (s.id === slotId ? updated : s)),
                      }
                    : prev
                );
              }}
              onAddSlot={async (day, label, isBreak) => {
                const created = await api.addScheduleSlot(day, label, isBreak);
                setState((prev) =>
                  prev ? { ...prev, schedule: [...prev.schedule, created] } : prev
                );
              }}
              onResetSchedule={async () => {
                const fresh = await api.resetSchedule();
                setState((prev) => (prev ? { ...prev, schedule: fresh } : prev));
              }}
            />
          )}

          {activeSection === 'tareas' && (
            <TareasView
              tasks={state.tasks}
              subjects={state.subjects}
              externalModalOpen={quickTaskOpen}
              onCloseExternalModal={() => setQuickTaskOpen(false)}
              defaultDate={quickModalDate}
              onCreateTask={async (input) => {
                const created = await api.createTask(input);
                setState((prev) =>
                  prev ? { ...prev, tasks: [created, ...prev.tasks] } : prev
                );
              }}
              onUpdateTask={async (id, patch) => {
                const updated = await api.updateTask(id, patch);
                setState((prev) =>
                  prev
                    ? { ...prev, tasks: prev.tasks.map((t) => (t.id === id ? updated : t)) }
                    : prev
                );
              }}
              onDeleteTask={async (id) => {
                await api.deleteTask(id);
                setState((prev) =>
                  prev ? { ...prev, tasks: prev.tasks.filter((t) => t.id !== id) } : prev
                );
              }}
            />
          )}

          {activeSection === 'examenes' && (
            <ExamenesView
              exams={state.exams}
              subjects={state.subjects}
              externalModalOpen={quickExamOpen}
              onCloseExternalModal={() => setQuickExamOpen(false)}
              defaultDate={quickModalDate}
              onCreateExam={async (input) => {
                const created = await api.createExam(input);
                setState((prev) =>
                  prev
                    ? {
                        ...prev,
                        exams: [...prev.exams, created].sort((a, b) =>
                          a.examDate.localeCompare(b.examDate)
                        ),
                      }
                    : prev
                );
              }}
              onUpdateExam={async (id, patch) => {
                const updated = await api.updateExam(id, patch);
                setState((prev) =>
                  prev
                    ? {
                        ...prev,
                        exams: prev.exams
                          .map((e) => (e.id === id ? updated : e))
                          .sort((a, b) => a.examDate.localeCompare(b.examDate)),
                      }
                    : prev
                );
              }}
              onDeleteExam={async (id) => {
                await api.deleteExam(id);
                setState((prev) =>
                  prev ? { ...prev, exams: prev.exams.filter((e) => e.id !== id) } : prev
                );
              }}
            />
          )}

          {activeSection === 'notas' && (
            <NotasView
              subjects={state.subjects}
              grades={state.grades}
              activeTrimester={state.settings.activeTrimester}
              onSaveTrimester1Grade={async (subjectId, score) => {
                await api.upsertTrimester1Grade(subjectId, score);
                await loadState();
              }}
              onCreateGrade={async (input) => {
                const created = await api.createGrade(input);
                setState((prev) =>
                  prev ? { ...prev, grades: [...prev.grades, created] } : prev
                );
              }}
              onUpdateGrade={async (id, patch) => {
                const updated = await api.updateGrade(id, patch);
                setState((prev) =>
                  prev
                    ? { ...prev, grades: prev.grades.map((g) => (g.id === id ? updated : g)) }
                    : prev
                );
              }}
              onDeleteGrade={async (id) => {
                await api.deleteGrade(id);
                setState((prev) =>
                  prev ? { ...prev, grades: prev.grades.filter((g) => g.id !== id) } : prev
                );
              }}
            />
          )}

          {activeSection === 'calendario' && (
            <CalendarioView
              schedule={state.schedule}
              tasks={state.tasks}
              exams={state.exams}
              subjects={state.subjects}
              onAddTaskForDate={(dateStr) => {
                setQuickModalDate(dateStr);
                setActiveSection('tareas');
                setQuickTaskOpen(true);
              }}
              onAddExamForDate={(dateStr) => {
                setQuickModalDate(dateStr);
                setActiveSection('examenes');
                setQuickExamOpen(true);
              }}
            />
          )}

          {activeSection === 'ai' && (
            <BachiAIView
              conversations={state.conversations}
              messages={state.messages}
              subjects={state.subjects}
              onCreateConversation={async (subjectName) => {
                const conv = await api.createConversation(undefined, subjectName);
                setState((prev) =>
                  prev ? { ...prev, conversations: [conv, ...prev.conversations] } : prev
                );
                return conv;
              }}
              onUpdateConversation={async (id, patch) => {
                const updated = await api.updateConversation(id, patch);
                setState((prev) =>
                  prev
                    ? {
                        ...prev,
                        conversations: prev.conversations.map((c) =>
                          c.id === id ? updated : c
                        ),
                      }
                    : prev
                );
              }}
              onDeleteConversation={async (id) => {
                await api.deleteConversation(id);
                setState((prev) =>
                  prev
                    ? {
                        ...prev,
                        conversations: prev.conversations.filter((c) => c.id !== id),
                        messages: prev.messages.filter((m) => m.conversationId !== id),
                      }
                    : prev
                );
              }}
              onSendMessage={async (conversationId, message, image) => {
                const res = await api.sendAIMessage(conversationId, message, image);
                setState((prev) => {
                  if (!prev) return prev;
                  const existsConv = prev.conversations.some((c) => c.id === res.conversationId);
                  return {
                    ...prev,
                    conversations: existsConv
                      ? prev.conversations
                      : [
                          {
                            id: res.conversationId,
                            userId: prev.user.id,
                            title: (message || 'Foto académica').slice(0, 40),
                            createdAt: new Date().toISOString(),
                            updatedAt: new Date().toISOString(),
                          },
                          ...prev.conversations,
                        ],
                    messages: [...prev.messages, res.userMessage, res.assistantMessage],
                  };
                });
              }}
              onConfirmAction={async (messageId, decision) => {
                const res = await api.confirmAIAction(messageId, decision);
                if (res.state) {
                  setState(res.state);
                } else {
                  setState((prev) =>
                    prev
                      ? {
                          ...prev,
                          messages: [
                            ...prev.messages.map((m) =>
                              m.id === messageId ? res.updatedMessage : m
                            ),
                            res.followUpMessage,
                          ],
                        }
                      : prev
                  );
                }
              }}
            />
          )}

          {activeSection === 'ajustes' && (
            <AjustesView
              state={state}
              onUpdateSettings={async (patch) => {
                const updated = await api.updateSettings(patch);
                setState((prev) => (prev ? { ...prev, settings: updated } : prev));
              }}
              onCreateSubject={async (input) => {
                const created = await api.createSubject(input);
                setState((prev) =>
                  prev ? { ...prev, subjects: [...prev.subjects, created] } : prev
                );
              }}
              onDeleteSubject={async (id) => {
                await api.deleteSubject(id);
                setState((prev) =>
                  prev
                    ? { ...prev, subjects: prev.subjects.filter((s) => s.id !== id) }
                    : prev
                );
              }}
            />
          )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        {/* Mobile Bottom Tab Bar (height 64px; 56px + 64px = 120px < 15% on 844px) */}
        <nav
          aria-label="Navegación móvil"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-white/[0.08] bg-[#090d1c]/92 backdrop-blur-md grid grid-cols-5 items-center"
        >
          {(
            [
              { id: 'inicio', label: 'Inicio', icon: Home },
              { id: 'tareas', label: 'Tareas', icon: CheckSquare },
              { id: 'notas', label: 'Notas', icon: Award },
              { id: 'ai', label: 'BACHI AI', icon: Sparkles },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(tab.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  active ? 'text-violet-300' : 'text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-label="Abrir más secciones"
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
              ['horario', 'examenes', 'calendario', 'ajustes'].includes(activeSection)
                ? 'text-violet-300'
                : 'text-slate-400'
            }`}
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
            <span>Más</span>
          </button>
        </nav>

        {/* Mobile Drawer Sheet */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Más secciones"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end"
              onClick={() => setMobileMenuOpen(false)}
            >
              <motion.div
                initial={{ y: 48, opacity: 0.6 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 48, opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="w-full rounded-t-3xl bachi-card p-5 space-y-2 pb-8"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between pb-2">
                  <span className="text-sm font-bold text-white">Secciones</span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Cerrar menú"
                    className="rounded-lg p-1.5 text-slate-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {(
                  [
                    { id: 'horario', label: 'Horario semanal', icon: Table2 },
                    { id: 'examenes', label: 'Exámenes', icon: CalendarClock },
                    { id: 'calendario', label: 'Calendario', icon: Calendar },
                    { id: 'ajustes', label: 'Ajustes', icon: Settings },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      className={`w-full min-h-[44px] flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
                        activeSection === item.id
                          ? 'bachi-active-nav text-white'
                          : 'text-slate-200 hover:bg-white/[0.06]'
                      }`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <OfflineIndicator />
      </div>
    </MotionConfig>
  );
}
