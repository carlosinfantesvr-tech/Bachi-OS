import { useState } from 'react';
import { AlertCircle, Award, ChevronDown, ChevronUp, Plus, Trash2, TrendingUp, X } from 'lucide-react';
import {
  calculateGradeOverview,
  calculateSubjectTrimesterStats,
  formatLocalDateISO,
} from '../shared/academic';
import type { GradeCategory, GradeEntry, Subject, Trimester } from '../shared/types';

interface NotasViewProps {
  subjects: Subject[];
  grades: GradeEntry[];
  activeTrimester: Trimester;
  onSaveTrimester1Grade: (subjectId: string, score: number | null) => Promise<void>;
  onCreateGrade: (input: {
    subjectName: string;
    subjectId?: string | null;
    trimester: Trimester;
    category: GradeCategory;
    title: string;
    score: number | null;
    weight: number | null;
    date?: string;
    notes?: string;
  }) => Promise<void>;
  onUpdateGrade: (
    id: string,
    patch: Partial<Omit<GradeEntry, 'id' | 'userId' | 'createdAt'>>
  ) => Promise<void>;
  onDeleteGrade: (id: string) => Promise<void>;
}

const CATEGORY_LABELS: Record<GradeCategory, string> = {
  final: 'Nota final',
  examen: 'Examen',
  trabajo: 'Trabajo',
  practica: 'Práctica',
  proyecto: 'Proyecto',
};

export function NotasView({
  subjects,
  grades,
  activeTrimester,
  onSaveTrimester1Grade,
  onCreateGrade,
  onUpdateGrade,
  onDeleteGrade,
}: NotasViewProps) {
  const [tab, setTab] = useState<'overview' | Trimester>(activeTrimester);
  const [expandedSubject, setExpandedSubject] = useState<string | null>(subjects[0]?.id ?? null);
  const [t1Drafts, setT1Drafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Modal for adding/editing itemized grades in T2/T3
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<GradeEntry | null>(null);
  const [modalSubjectId, setModalSubjectId] = useState(subjects[0]?.id ?? '');
  const [modalCategory, setModalCategory] = useState<GradeCategory>('examen');
  const [modalTitle, setModalTitle] = useState('');
  const [modalScore, setModalScore] = useState('');
  const [modalWeight, setModalWeight] = useState('');
  const [modalDate, setModalDate] = useState(formatLocalDateISO(new Date()));
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const overview = calculateGradeOverview(subjects, grades);

  const handleT1Blur = async (subject: Subject, existingScore: number | null) => {
    const raw = t1Drafts[subject.id];
    if (raw === undefined) return;
    const trimmed = raw.trim().replace(',', '.');
    if (trimmed === '') {
      if (existingScore !== null) {
        setSavingId(subject.id);
        await onSaveTrimester1Grade(subject.id, null);
        setSavingId(null);
      }
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > 10) {
      setErrorMsg(`La nota de ${subject.name} debe estar entre 0 y 10.`);
      return;
    }
    setErrorMsg('');
    setSavingId(subject.id);
    try {
      await onSaveTrimester1Grade(subject.id, Math.round(parsed * 100) / 100);
    } finally {
      setSavingId(null);
    }
  };

  const openAddGradeModal = (subjectId: string) => {
    setEditingEntry(null);
    setModalSubjectId(subjectId);
    setModalCategory('examen');
    setModalTitle('');
    setModalScore('');
    setModalWeight('');
    setModalDate(formatLocalDateISO(new Date()));
    setModalError('');
    setModalOpen(true);
  };

  const openEditGradeModal = (entry: GradeEntry) => {
    setEditingEntry(entry);
    setModalSubjectId(entry.subjectId ?? subjects[0]?.id ?? '');
    setModalCategory(entry.category);
    setModalTitle(entry.title);
    setModalScore(entry.score !== null ? String(entry.score) : '');
    setModalWeight(entry.weight !== null ? String(entry.weight) : '');
    setModalDate(entry.date || formatLocalDateISO(new Date()));
    setModalError('');
    setModalOpen(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetTrimester: Trimester = tab === 'overview' || tab === 1 ? 2 : tab;
    const subj = subjects.find((s) => s.id === modalSubjectId);
    if (!subj) {
      setModalError('Selecciona una asignatura.');
      return;
    }
    if (!modalTitle.trim()) {
      setModalError('Escribe el nombre de la evaluación.');
      return;
    }

    let parsedScore: number | null = null;
    if (modalScore.trim() !== '') {
      const s = Number(modalScore.trim().replace(',', '.'));
      if (Number.isNaN(s) || s < 0 || s > 10) {
        setModalError('La nota debe estar entre 0 y 10 (o dejarse vacía si aún no se conoce).');
        return;
      }
      parsedScore = Math.round(s * 100) / 100;
    }

    let parsedWeight: number | null = null;
    if (modalWeight.trim() !== '') {
      const w = Number(modalWeight.trim().replace(',', '.'));
      if (Number.isNaN(w) || w <= 0 || w > 100) {
        setModalError('La ponderación debe estar entre 1% y 100% (o vacía si no se conoce).');
        return;
      }
      parsedWeight = Math.round(w * 100) / 100;
    }

    setSubmitting(true);
    setModalError('');
    try {
      if (editingEntry) {
        await onUpdateGrade(editingEntry.id, {
          subjectId: subj.id,
          subjectName: subj.name,
          category: modalCategory,
          title: modalTitle.trim(),
          score: parsedScore,
          weight: parsedWeight,
          date: modalDate,
        });
      } else {
        await onCreateGrade({
          subjectId: subj.id,
          subjectName: subj.name,
          trimester: targetTrimester,
          category: modalCategory,
          title: modalTitle.trim(),
          score: parsedScore,
          weight: parsedWeight,
          date: modalDate,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'No se pudo guardar la nota.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Notas y medias</h1>
          <p className="mt-1 text-sm text-slate-400">
            1.º trimestre con nota final y 2.º/3.º trimestre por evaluaciones con ponderación opcional.
          </p>
        </div>

        {/* Segmented Tabs */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bachi-card self-start sm:self-auto flex-wrap">
          {(
            [
              { id: 1, label: '1.º Trimestre' },
              { id: 2, label: '2.º Trimestre' },
              { id: 3, label: '3.º Trimestre' },
              { id: 'overview', label: 'Vista general' },
            ] as const
          ).map((item) => (
            <button
              key={String(item.id)}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'bachi-active-nav text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-400/30 bg-rose-950/60 px-4 py-2.5 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* TRIMESTER 1 */}
      {tab === 1 && (
        <div className="space-y-4">
          <div className="bachi-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-white">1.º Trimestre · Nota final</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Introduce la nota final de cada asignatura (0 a 10). Los campos vacíos no cuentan como cero.
              </p>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-400">Media del trimestre</div>
              <div className="text-2xl font-bold text-teal-300 tabular-nums">
                {overview.trimesters[1].average !== null
                  ? overview.trimesters[1].average.toFixed(2)
                  : '—'}
              </div>
            </div>
          </div>

          <div className="bachi-card rounded-2xl divide-y divide-white/[0.06]">
            {subjects.map((subject) => {
              const stats = calculateSubjectTrimesterStats(subject, 1, grades);
              const existingScore = stats.average;
              const draftVal =
                t1Drafts[subject.id] !== undefined
                  ? t1Drafts[subject.id]
                  : existingScore !== null
                    ? String(existingScore)
                    : '';

              return (
                <div
                  key={subject.id}
                  className="p-4 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: subject.color }}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {subject.name}
                      </div>
                      <div className="text-xs text-slate-400">
                        {existingScore !== null ? 'Calificación guardada' : 'Sin nota todavía'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <label htmlFor={`t1-grade-${subject.id}`} className="sr-only">
                      Nota 1.º trimestre {subject.name}
                    </label>
                    <input
                      id={`t1-grade-${subject.id}`}
                      type="number"
                      step="0.01"
                      min="0"
                      max="10"
                      placeholder="—"
                      value={draftVal}
                      onChange={(e) =>
                        setT1Drafts((prev) => ({ ...prev, [subject.id]: e.target.value }))
                      }
                      onBlur={() => void handleT1Blur(subject, existingScore)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          (e.target as HTMLInputElement).blur();
                        }
                      }}
                      className="w-24 rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2 text-right text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-violet-400 tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={savingId === subject.id}
                      onClick={() => void handleT1Blur(subject, existingScore)}
                      className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-50 cursor-pointer"
                    >
                      {savingId === subject.id ? '...' : 'Guardar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TRIMESTER 2 or 3 */}
      {(tab === 2 || tab === 3) && (
        <div className="space-y-4">
          <div className="bachi-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-white">
                {tab}.º Trimestre · Evaluaciones y ponderación
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Registra exámenes, trabajos, prácticas y proyectos. Si aún no conoces los porcentajes, calculamos una media provisional sin inventar pesos.
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-xs text-slate-400">
                  Media {overview.trimesters[tab].isProvisional ? 'provisional' : 'del trimestre'}
                </div>
                <div className="text-2xl font-bold text-cyan-300 tabular-nums">
                  {overview.trimesters[tab].average !== null
                    ? overview.trimesters[tab].average!.toFixed(2)
                    : '—'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => openAddGradeModal(subjects[0]?.id ?? '')}
                className="inline-flex items-center gap-1.5 rounded-xl bachi-active-nav px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Añadir nota
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {subjects.map((subject) => {
              const stats = calculateSubjectTrimesterStats(subject, tab, grades);
              const isExpanded = expandedSubject === subject.id;

              return (
                <div key={subject.id} className="bachi-card rounded-2xl overflow-hidden">
                  <div className="p-4 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setExpandedSubject(isExpanded ? null : subject.id)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: subject.color }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-white truncate">{subject.name}</div>
                        <div className="text-xs text-slate-400 flex items-center gap-2 flex-wrap">
                          <span>
                            {stats.entries.length === 0
                              ? 'Sin evaluaciones'
                              : `${stats.scoredCount} calificadas`}
                          </span>
                          {stats.missingScoreCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-300">
                                {stats.missingScoreCount} sin nota
                              </span>
                            </>
                          )}
                          {stats.weightStatus === 'unweighted' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-violet-300">
                                Media provisional (sin ponderar)
                              </span>
                            </>
                          )}
                          {stats.weightStatus === 'partial' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-300">
                                Provisional ({stats.knownWeightSum}% ponderado)
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-lg font-bold font-mono text-white tabular-nums">
                        {stats.average !== null ? stats.average.toFixed(2) : '—'}
                      </span>
                      <button
                        type="button"
                        onClick={() => openAddGradeModal(subject.id)}
                        aria-label={`Añadir evaluación en ${subject.name}`}
                        className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-200 hover:bg-white/15 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedSubject(isExpanded ? null : subject.id)}
                        aria-label={`${isExpanded ? 'Ocultar' : 'Mostrar'} evaluaciones de ${subject.name}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:text-white cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-white/[0.06] bg-black/20 p-4 space-y-2.5">
                      {stats.entries.length === 0 ? (
                        <div className="text-xs text-slate-400 flex items-center justify-between">
                          <span>Todavía no hay exámenes, trabajos ni prácticas en esta asignatura.</span>
                          <button
                            type="button"
                            onClick={() => openAddGradeModal(subject.id)}
                            className="text-violet-300 font-medium hover:text-violet-200 cursor-pointer"
                          >
                            + Registrar evaluación
                          </button>
                        </div>
                      ) : (
                        <>
                          {stats.isProvisional && (
                            <div className="flex items-center gap-2 text-xs text-amber-200/90 pb-1">
                              <AlertCircle className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                              <span>
                                {stats.weightStatus === 'unweighted'
                                  ? 'Faltan por configurar los porcentajes de peso; la media actual es una media simple provisional.'
                                  : `Los pesos configurados suman ${stats.knownWeightSum}% (faltan notas o pesos hasta llegar al 100%).`}
                              </span>
                            </div>
                          )}
                          <div className="divide-y divide-white/[0.05]">
                            {stats.entries.map((entry) => (
                              <div
                                key={entry.id}
                                className="py-2.5 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="text-sm font-medium text-white truncate">
                                    {entry.title}
                                  </div>
                                  <div className="text-xs text-slate-400 flex items-center gap-2">
                                    <span>{CATEGORY_LABELS[entry.category]}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {entry.weight !== null
                                        ? `Peso ${entry.weight}%`
                                        : 'Peso sin definir'}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="font-mono text-sm font-semibold text-white tabular-nums">
                                    {entry.score !== null ? entry.score.toFixed(2) : 'Pendiente'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => openEditGradeModal(entry)}
                                    className="rounded-lg px-2 py-1 text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
                                  >
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void onDeleteGrade(entry.id)}
                                    aria-label={`Eliminar nota "${entry.title}"`}
                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VISTA GENERAL */}
      {tab === 'overview' && (
        <div className="space-y-6">
          {/* KPI strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bachi-card rounded-2xl p-5">
              <div className="text-xs text-slate-400">Media global</div>
              <div className="mt-2 text-3xl font-bold text-white tabular-nums">
                {overview.globalAverage !== null ? overview.globalAverage.toFixed(2) : '—'}
              </div>
            </div>
            {([1, 2, 3] as Trimester[]).map((t) => (
              <div key={t} className="bachi-card rounded-2xl p-5">
                <div className="text-xs text-slate-400">
                  {t}.º Trimestre {overview.trimesters[t].isProvisional ? '(provisional)' : ''}
                </div>
                <div className="mt-2 text-3xl font-bold text-cyan-300 tabular-nums">
                  {overview.trimesters[t].average !== null
                    ? overview.trimesters[t].average!.toFixed(2)
                    : '—'}
                </div>
              </div>
            ))}
          </div>

          {/* Evolution + Best/Worst */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bachi-card rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-teal-300" aria-hidden="true" />
                  Evolución por trimestres
                </h2>
                <span className="text-xs text-slate-400">Escala 0 – 10</span>
              </div>

              <div className="mt-4">
                {(() => {
                  const pts = ([1, 2, 3] as Trimester[]).map((t, idx) => ({
                    label: `${t}.º Trimestre`,
                    val: overview.trimesters[t].average,
                    x: 135 + idx * 215,
                  }));
                  const validPts = pts.filter(
                    (p): p is { label: string; val: number; x: number } => p.val !== null
                  );

                  if (validPts.length === 0) {
                    return (
                      <div className="py-12 text-center text-sm text-slate-400">
                        Registra notas en al menos un trimestre para ver tu curva de evolución.
                      </div>
                    );
                  }

                  const yFor = (v: number) => 165 - (v / 10) * 135;
                  const polyline = validPts.map((p) => `${p.x},${yFor(p.val)}`).join(' ');

                  return (
                    <svg
                      viewBox="0 0 680 200"
                      className="w-full h-48"
                      role="img"
                      aria-label="Evolución de medias por trimestre"
                    >
                      <defs>
                        <linearGradient id="bachiLine" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#a855f7" />
                          <stop offset="100%" stopColor="#2dd4bf" />
                        </linearGradient>
                      </defs>
                      {[0, 2.5, 5, 7.5, 10].map((tick) => {
                        const y = yFor(tick);
                        return (
                          <g key={tick}>
                            <line
                              x1="44"
                              y1={y}
                              x2="656"
                              y2={y}
                              stroke="rgba(255,255,255,0.07)"
                              strokeDasharray="3 3"
                            />
                            <text
                              x="34"
                              y={y + 4}
                              textAnchor="end"
                              fill="#94a3b8"
                              fontSize="11"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {tick}
                            </text>
                          </g>
                        );
                      })}
                      {validPts.length >= 2 && (
                        <polyline
                          fill="none"
                          stroke="url(#bachiLine)"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={polyline}
                        />
                      )}
                      {pts.map((p) => (
                        <g key={p.label}>
                          <text
                            x={p.x}
                            y="190"
                            textAnchor="middle"
                            fill="#cbd5e1"
                            fontSize="12"
                          >
                            {p.label}
                          </text>
                          {p.val !== null && (
                            <>
                              <circle
                                cx={p.x}
                                cy={yFor(p.val)}
                                r="6"
                                fill="#090d1c"
                                stroke="#2dd4bf"
                                strokeWidth="3"
                              />
                              <text
                                x={p.x}
                                y={yFor(p.val) - 12}
                                textAnchor="middle"
                                fill="#ffffff"
                                fontSize="12"
                                fontWeight="600"
                                fontFamily="JetBrains Mono, monospace"
                              >
                                {p.val.toFixed(2)}
                              </text>
                            </>
                          )}
                        </g>
                      ))}
                    </svg>
                  );
                })()}
              </div>
            </div>

            <div className="bachi-card rounded-2xl p-5 space-y-5">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-teal-300" aria-hidden="true" />
                  Mejores resultados
                </h3>
                {overview.bestSubjects.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">Sin datos todavía.</p>
                ) : (
                  <ul className="mt-2.5 space-y-2">
                    {overview.bestSubjects.map((item) => (
                      <li
                        key={item.subjectName}
                        className="flex items-center justify-between text-sm"
                      >
                        <span className="text-slate-200 truncate">{item.subjectName}</span>
                        <span className="font-mono font-semibold text-teal-300 tabular-nums">
                          {item.average.toFixed(2)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pt-4 border-t border-white/[0.08]">
                <h3 className="text-sm font-bold text-white">A reforzar</h3>
                {overview.worstSubjects.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">Todo en buena línea por ahora.</p>
                ) : (
                  <ul className="mt-2.5 space-y-2">
                    {overview.worstSubjects.map((item) => (
                      <li
                        key={item.subjectName}
                        className="flex items-center justify-between text-sm"
                      >
                        <span className="text-slate-200 truncate">{item.subjectName}</span>
                        <span className="font-mono font-semibold text-amber-300 tabular-nums">
                          {item.average.toFixed(2)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>

          {/* Table of all subjects */}
          <div className="bachi-card rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs text-slate-400">
                  <th className="py-3.5 px-4 font-medium">Asignatura</th>
                  <th className="py-3.5 px-4 font-medium text-right">1.º Trim.</th>
                  <th className="py-3.5 px-4 font-medium text-right">2.º Trim.</th>
                  <th className="py-3.5 px-4 font-medium text-right">3.º Trim.</th>
                  <th className="py-3.5 px-4 font-medium text-right">Media</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {overview.subjectAverages.map((row) => (
                  <tr key={row.subject.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-4 font-medium text-white">
                      <span className="inline-flex items-center gap-2.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: row.subject.color }}
                        />
                        {row.subject.name}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-300 tabular-nums">
                      {row.t1 !== null ? row.t1.toFixed(2) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-300 tabular-nums">
                      {row.t2 !== null ? row.t2.toFixed(2) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-300 tabular-nums">
                      {row.t3 !== null ? row.t3.toFixed(2) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-white tabular-nums">
                      {row.overall !== null ? row.overall.toFixed(2) : '—'}
                      {row.isProvisional && row.overall !== null ? '*' : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add/Edit Evaluation Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="grade-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSaveModal}
            className="w-full max-w-md rounded-2xl bachi-card p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 id="grade-modal-title" className="text-lg font-bold text-white">
                {editingEntry ? 'Editar evaluación' : 'Nueva evaluación'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar formulario de nota"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="rounded-xl border border-rose-400/30 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
                {modalError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="grade-subject" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Asignatura
                </label>
                <select
                  id="grade-subject"
                  value={modalSubjectId}
                  onChange={(e) => setModalSubjectId(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="grade-category" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Tipo
                </label>
                <select
                  id="grade-category"
                  value={modalCategory}
                  onChange={(e) => setModalCategory(e.target.value as GradeCategory)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white"
                >
                  <option value="examen">Examen</option>
                  <option value="trabajo">Trabajo</option>
                  <option value="practica">Práctica</option>
                  <option value="proyecto">Proyecto</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="grade-title" className="block text-xs font-medium text-slate-300 mb-1.5">
                Nombre de la prueba o entrega
              </label>
              <input
                id="grade-title"
                type="text"
                value={modalTitle}
                onChange={(e) => setModalTitle(e.target.value)}
                placeholder="Ej. Examen Tema 4, Práctica de laboratorio..."
                className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="grade-score" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Nota (0–10, opcional)
                </label>
                <input
                  id="grade-score"
                  type="number"
                  step="0.01"
                  min="0"
                  max="10"
                  value={modalScore}
                  onChange={(e) => setModalScore(e.target.value)}
                  placeholder="Vacío si falta"
                  className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm font-mono text-white placeholder:text-slate-500"
                />
              </div>

              <div>
                <label htmlFor="grade-weight" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Ponderación % (opcional)
                </label>
                <input
                  id="grade-weight"
                  type="number"
                  step="1"
                  min="1"
                  max="100"
                  value={modalWeight}
                  onChange={(e) => setModalWeight(e.target.value)}
                  placeholder="Si se conoce"
                  className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm font-mono text-white placeholder:text-slate-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="grade-date" className="block text-xs font-medium text-slate-300 mb-1.5">
                Fecha
              </label>
              <input
                id="grade-date"
                type="date"
                value={modalDate}
                onChange={(e) => setModalDate(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-sm text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bachi-active-nav px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Guardando...' : 'Guardar nota'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
