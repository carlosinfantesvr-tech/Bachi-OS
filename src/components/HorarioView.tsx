import { useState } from 'react';
import { Coffee, Edit3, Plus, RotateCcw, Save, X } from 'lucide-react';
import { WEEKDAYS } from '../shared/academic';
import type { ScheduleSlot, Subject, WeekdayKey } from '../shared/types';

interface HorarioViewProps {
  schedule: ScheduleSlot[];
  subjects: Subject[];
  onUpdateSlot: (
    slotId: string,
    patch: Partial<Pick<ScheduleSlot, 'label' | 'subjectId' | 'startTime' | 'endTime' | 'isBreak'>>
  ) => Promise<void>;
  onAddSlot: (day: WeekdayKey, label: string, isBreak?: boolean) => Promise<void>;
  onResetSchedule: () => Promise<void>;
}

export function HorarioView({
  schedule,
  subjects,
  onUpdateSlot,
  onAddSlot,
  onResetSchedule,
}: HorarioViewProps) {
  const [editMode, setEditMode] = useState(false);
  const [editingSlot, setEditingSlot] = useState<ScheduleSlot | null>(null);
  const [slotLabel, setSlotLabel] = useState('');
  const [slotSubjectId, setSlotSubjectId] = useState<string>('');
  const [slotStart, setSlotStart] = useState('');
  const [slotEnd, setSlotEnd] = useState('');
  const [slotBreak, setSlotBreak] = useState(false);
  const [saving, setSaving] = useState(false);

  const [addingDay, setAddingDay] = useState<WeekdayKey | null>(null);
  const [newClassSubject, setNewClassSubject] = useState(subjects[0]?.name ?? 'Matemáticas');

  const subjectColorMap = new Map(subjects.map((s) => [s.id, s.color]));

  const openEditor = (slot: ScheduleSlot) => {
    setEditingSlot(slot);
    setSlotLabel(slot.label);
    setSlotSubjectId(slot.subjectId ?? '');
    setSlotStart(slot.startTime ?? '');
    setSlotEnd(slot.endTime ?? '');
    setSlotBreak(slot.isBreak);
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlot) return;
    setSaving(true);
    try {
      await onUpdateSlot(editingSlot.id, {
        isBreak: slotBreak,
        subjectId: slotBreak ? null : slotSubjectId || null,
        label: slotBreak ? 'Recreo' : slotLabel.trim() || 'Clase',
        startTime: slotStart.trim(),
        endTime: slotEnd.trim(),
      });
      setEditingSlot(null);
    } finally {
      setSaving(false);
    }
  };

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingDay || !newClassSubject.trim()) return;
    setSaving(true);
    try {
      await onAddSlot(addingDay, newClassSubject.trim(), false);
      setAddingDay(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Horario semanal</h1>
          <p className="mt-1 text-sm text-slate-400">
            Tu distribución de clases de lunes a viernes. Puedes editar asignaturas o añadir horas opcionales.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setEditMode((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition cursor-pointer ${
              editMode
                ? 'bachi-active-nav text-white'
                : 'border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Edit3 className="w-4 h-4" aria-hidden="true" />
            {editMode ? 'Terminar edición' : 'Editar horario'}
          </button>

          {editMode && (
            <button
              type="button"
              onClick={() => void onResetSchedule()}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-sm font-medium text-slate-300 hover:bg-white/10 transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Restablecer horario fijo
            </button>
          )}
        </div>
      </div>

      {/* 5-Day Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {WEEKDAYS.map((dayObj) => {
          const slots = schedule
            .filter((s) => s.day === dayObj.key)
            .sort((a, b) => a.slotOrder - b.slotOrder);

          let classCounter = 0;

          return (
            <section key={dayObj.key} className="bachi-card rounded-2xl p-4 flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
                <h2 className="text-base font-bold text-white">{dayObj.label}</h2>
                <span className="text-xs text-slate-400 tabular-nums">
                  {slots.filter((s) => !s.isBreak).length} clases
                </span>
              </div>

              <div className="mt-3 space-y-2 flex-1">
                {slots.map((slot) => {
                  if (slot.isBreak) {
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        disabled={!editMode}
                        onClick={() => editMode && openEditor(slot)}
                        className={`w-full rounded-xl bg-violet-500/15 border border-violet-400/20 px-3 py-2 flex items-center justify-center gap-2 text-xs font-semibold text-violet-200 ${
                          editMode ? 'hover:bg-violet-500/25 cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        <Coffee className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
                        <span>{slot.label.toUpperCase()}</span>
                      </button>
                    );
                  }

                  classCounter += 1;
                  const color =
                    (slot.subjectId && subjectColorMap.get(slot.subjectId)) || '#8b5cf6';

                  return (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={!editMode}
                      onClick={() => editMode && openEditor(slot)}
                      aria-label={
                        editMode
                          ? `Editar ${slot.label} del ${dayObj.label}`
                          : `${slot.label}, clase ${classCounter}`
                      }
                      className={`w-full text-left rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5 flex items-center gap-3 transition ${
                        editMode
                          ? 'hover:border-violet-400/50 hover:bg-white/[0.06] cursor-pointer'
                          : 'cursor-default'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-md flex items-center justify-center text-xs font-semibold text-white shrink-0 tabular-nums"
                        style={{ backgroundColor: `${color}28`, border: `1px solid ${color}60` }}
                      >
                        {classCounter}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-white truncate">
                          {slot.label}
                        </div>
                        <div className="text-xs text-slate-400 tabular-nums">
                          {slot.startTime && slot.endTime
                            ? `${slot.startTime} – ${slot.endTime}`
                            : `Clase ${classCounter}`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {editMode && (
                <button
                  type="button"
                  onClick={() => setAddingDay(dayObj.key)}
                  className="mt-3 w-full rounded-xl border border-dashed border-white/15 py-2 text-xs font-medium text-slate-300 hover:border-violet-400/50 hover:text-white transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Añadir clase
                </button>
              )}
            </section>
          );
        })}
      </div>

      {/* Edit Slot Modal */}
      {editingSlot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-slot-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSaveSlot}
            className="w-full max-w-md rounded-2xl bachi-card p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 id="edit-slot-title" className="text-lg font-bold text-white">
                Editar franja horaria
              </h3>
              <button
                type="button"
                onClick={() => setEditingSlot(null)}
                aria-label="Cerrar editor de franja"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={slotBreak}
                onChange={(e) => setSlotBreak(e.target.checked)}
                className="rounded border-slate-600 bg-slate-900 text-violet-500"
              />
              <span>Es recreo o descanso</span>
            </label>

            {!slotBreak && (
              <>
                <div>
                  <label htmlFor="slot-subject" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Asignatura
                  </label>
                  <select
                    id="slot-subject"
                    value={slotSubjectId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSlotSubjectId(id);
                      const found = subjects.find((s) => s.id === id);
                      if (found) setSlotLabel(found.name);
                    }}
                    className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
                  >
                    <option value="">Personalizada</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="slot-label" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Nombre mostrado
                  </label>
                  <input
                    id="slot-label"
                    type="text"
                    required
                    value={slotLabel}
                    onChange={(e) => setSlotLabel(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
                  />
                </div>
              </>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="slot-start" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Hora inicio (opcional)
                </label>
                <input
                  id="slot-start"
                  type="time"
                  value={slotStart}
                  onChange={(e) => setSlotStart(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label htmlFor="slot-end" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Hora fin (opcional)
                </label>
                <input
                  id="slot-end"
                  type="time"
                  value={slotEnd}
                  onChange={(e) => setSlotEnd(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-400"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditingSlot(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bachi-active-nav px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Slot Modal */}
      {addingDay && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-slot-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleAddClass}
            className="w-full max-w-sm rounded-2xl bachi-card p-6 space-y-4 shadow-2xl"
          >
            <h3 id="add-slot-title" className="text-lg font-bold text-white">
              Añadir clase al {WEEKDAYS.find((d) => d.key === addingDay)?.label}
            </h3>
            <div>
              <label htmlFor="new-slot-subj" className="block text-xs font-medium text-slate-300 mb-1.5">
                Asignatura
              </label>
              <select
                id="new-slot-subj"
                value={newClassSubject}
                onChange={(e) => setNewClassSubject(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setAddingDay(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-sm text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bachi-active-nav px-4 py-2 text-sm font-semibold text-white cursor-pointer"
              >
                Añadir
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
