import { useState } from 'react';
import { Database, Download, Plus, Save, Trash2 } from 'lucide-react';
import type { AcademicState, Trimester, UserSettings } from '../shared/types';
import { PWAInstallButton } from './PWAInstallButton';

interface AjustesViewProps {
  state: AcademicState;
  onUpdateSettings: (
    patch: Partial<Pick<UserSettings, 'studentName' | 'courseLabel' | 'activeTrimester'>>
  ) => Promise<void>;
  onCreateSubject: (input: { name: string; color: string }) => Promise<void>;
  onDeleteSubject: (id: string) => Promise<void>;
}

const COLOR_SWATCHES = [
  '#a855f7',
  '#38bdf8',
  '#2dd4bf',
  '#818cf8',
  '#f472b6',
  '#34d399',
  '#fbbf24',
  '#fb7185',
];

export function AjustesView({
  state,
  onUpdateSettings,
  onCreateSubject,
  onDeleteSubject,
}: AjustesViewProps) {
  const [studentName, setStudentName] = useState(state.settings.studentName);
  const [courseLabel, setCourseLabel] = useState(state.settings.courseLabel);
  const [activeTrimester, setActiveTrimester] = useState<Trimester>(
    state.settings.activeTrimester
  );
  const [savedNotice, setSavedNotice] = useState(false);
  const [saving, setSaving] = useState(false);

  const [newSubjName, setNewSubjName] = useState('');
  const [newSubjColor, setNewSubjColor] = useState(COLOR_SWATCHES[0]);
  const [subjError, setSubjError] = useState('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onUpdateSettings({
        studentName: studentName.trim() || 'Estudiante',
        courseLabel: courseLabel.trim() || '1.º Bachillerato · Tecnológico',
        activeTrimester,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjName.trim()) {
      setSubjError('Escribe el nombre de la asignatura.');
      return;
    }
    setSubjError('');
    await onCreateSubject({ name: newSubjName.trim(), color: newSubjColor });
    setNewSubjName('');
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bachi-os-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-white">Ajustes</h1>
        <p className="mt-1 text-sm text-slate-400">
          Personaliza tu perfil académico, asignaturas, copia de seguridad e instalación PWA.
        </p>
      </div>

      {/* Profile Settings */}
      <form onSubmit={handleSaveProfile} className="bachi-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white">Perfil académico</h2>
          {savedNotice && <span className="text-xs font-medium text-teal-300">Cambios guardados</span>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="settings-name" className="block text-xs font-medium text-slate-300 mb-1.5">
              Nombre
            </label>
            <input
              id="settings-name"
              type="text"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white"
            />
          </div>

          <div>
            <label htmlFor="settings-course" className="block text-xs font-medium text-slate-300 mb-1.5">
              Curso y modalidad
            </label>
            <input
              id="settings-course"
              type="text"
              value={courseLabel}
              onChange={(e) => setCourseLabel(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white"
            />
          </div>

          <div>
            <label htmlFor="settings-trimester" className="block text-xs font-medium text-slate-300 mb-1.5">
              Trimestre actual
            </label>
            <select
              id="settings-trimester"
              value={activeTrimester}
              onChange={(e) => setActiveTrimester(Number(e.target.value) as Trimester)}
              className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2.5 text-sm text-white"
            >
              <option value={1}>1.º Trimestre</option>
              <option value={2}>2.º Trimestre</option>
              <option value={3}>3.º Trimestre</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bachi-active-nav px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            {saving ? 'Guardando...' : 'Guardar perfil'}
          </button>
        </div>
      </form>

      {/* Subjects Management */}
      <section className="bachi-card rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-white">Asignaturas ({state.subjects.length})</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {state.subjects.map((subj) => (
            <div
              key={subj.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: subj.color }}
                />
                <span className="text-sm font-medium text-white truncate">{subj.name}</span>
              </div>
              <button
                type="button"
                onClick={() => void onDeleteSubject(subj.id)}
                aria-label={`Eliminar asignatura ${subj.name}`}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddSubject} className="pt-2 flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={newSubjName}
            onChange={(e) => setNewSubjName(e.target.value)}
            placeholder="Añadir nueva asignatura..."
            aria-label="Nombre de nueva asignatura"
            className="flex-1 rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2 text-sm text-white placeholder:text-slate-500"
          />
          <div className="flex items-center gap-1.5">
            {COLOR_SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNewSubjColor(c)}
                aria-label={`Color ${c}`}
                className={`w-6 h-6 rounded-full cursor-pointer transition ${
                  newSubjColor === c ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium text-white hover:bg-white/15 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Añadir
          </button>
        </form>
        {subjError && <p className="text-xs text-rose-300">{subjError}</p>}
      </section>

      {/* PWA & Backup & Persistence Info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bachi-card rounded-2xl p-6 space-y-3">
          <h2 className="text-base font-bold text-white">Aplicación instalable (PWA)</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Instala BACHI OS en tu iPhone, iPad o ordenador para abrirlo a pantalla completa como una app nativa.
          </p>
          <div className="pt-1">
            <PWAInstallButton variant="full" />
          </div>
        </section>

        <section className="bachi-card rounded-2xl p-6 space-y-3">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-cyan-300" aria-hidden="true" />
            Persistencia y copia de seguridad
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Modo activo:{' '}
            <strong className="text-slate-200">
              {state.storageBackend === 'supabase-postgres'
                ? 'Supabase PostgreSQL conectado'
                : 'Almacenamiento persistente en servidor'}
            </strong>
            . Para conectar Supabase PostgreSQL externo, configura{' '}
            <code className="font-mono text-teal-300">SUPABASE_URL</code> y{' '}
            <code className="font-mono text-teal-300">SUPABASE_SERVICE_ROLE_KEY</code> en tus secretos del servidor.
          </p>
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Exportar copia JSON
          </button>
        </section>
      </div>
    </div>
  );
}
