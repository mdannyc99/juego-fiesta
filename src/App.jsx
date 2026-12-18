import { useCallback, useEffect, useState } from 'react';
import { Flame, ListPlus, AlertTriangle } from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import PlayView from './components/PlayView';
import ManageQuestionsView from './components/ManageQuestionsView';

export default function App() {
  const [activeView, setActiveView] = useState('play'); // 'play' | 'manage'
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchQuestions = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      setError(
        'Faltan las variables de entorno VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.'
      );
      return;
    }

    setLoading(true);
    setError('');

    const { data, error: fetchError } = await supabase
      .from('questions')
      .select('id, text, created_at')
      .order('created_at', { ascending: false });

    if (fetchError) {
      setError(
        `Error al conectar con Supabase: ${fetchError.message || 'Revisa tu conexión o las políticas RLS.'}`
      );
      setLoading(false);
      return;
    }

    setQuestions(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  const handleCreateQuestion = async (text) => {
    if (!supabase) return { ok: false, error: 'Cliente Supabase no configurado.' };

    const { data, error: insertError } = await supabase
      .from('questions')
      .insert([{ text }])
      .select('id, text, created_at')
      .single();

    if (insertError) {
      return { ok: false, error: 'No se pudo añadir la pregunta.' };
    }

    setQuestions((prev) => [data, ...prev]);
    return { ok: true };
  };

  const handleUpdateQuestion = async (id, text) => {
    if (!supabase) return { ok: false, error: 'Cliente Supabase no configurado.' };

    const { data, error: updateError } = await supabase
      .from('questions')
      .update({ text })
      .eq('id', id)
      .select('id, text, created_at')
      .single();

    if (updateError) {
      return { ok: false, error: 'No se pudo actualizar la pregunta.' };
    }

    setQuestions((prev) => prev.map((q) => (q.id === id ? data : q)));
    return { ok: true };
  };

  const handleDeleteQuestion = async (id) => {
    if (!supabase) return { ok: false, error: 'Cliente Supabase no configurado.' };

    const { error: deleteError } = await supabase
      .from('questions')
      .delete()
      .eq('id', id);

    if (deleteError) {
      return { ok: false, error: 'No se pudo eliminar la pregunta.' };
    }

    setQuestions((prev) => prev.filter((q) => q.id !== id));
    return { ok: true };
  };

  const isPlayView = activeView === 'play';

  return (
    <div
      className={`overflow-x-hidden bg-zinc-950 text-zinc-50 ${
        isPlayView ? 'h-[100dvh] overflow-y-hidden' : 'min-h-[100dvh]'
      }`}
    >
      <div
        className={`mx-auto flex max-w-md flex-col px-4 ${
          isPlayView ? 'h-full' : 'min-h-[100dvh]'
        }`}
      >
        {/* Cabecera minimalista */}
        <header className="flex items-center justify-between pt-4 pb-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-600 to-rose-600 shadow-md shadow-fuchsia-950/60">
              <Flame className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-white">
                Sinvergüenza
              </h1>
              <p className="text-[11px] font-medium text-zinc-500">
                Pasa el móvil · Sin filtros
              </p>
            </div>
          </div>
        </header>

        {/* Aviso si faltan variables de entorno */}
        {!isSupabaseConfigured && (
          <div className="my-2 flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-950/30 p-3.5 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-semibold">Configuración pendiente</p>
              <p className="mt-0.5 text-amber-200/80">
                Crea un archivo <code>.env</code> con{' '}
                <code>VITE_SUPABASE_URL</code> y{' '}
                <code>VITE_SUPABASE_ANON_KEY</code>.
              </p>
            </div>
          </div>
        )}

        {/* Contenido principal */}
        <main className="flex flex-1 flex-col">
          {activeView === 'play' ? (
            <PlayView
              questions={questions}
              loading={loading}
              error={error}
              onRefresh={fetchQuestions}
              onGoToManage={() => setActiveView('manage')}
            />
          ) : (
            <ManageQuestionsView
              questions={questions}
              loading={loading}
              error={error}
              onCreate={handleCreateQuestion}
              onUpdate={handleUpdateQuestion}
              onDelete={handleDeleteQuestion}
              onRefresh={fetchQuestions}
            />
          )}
        </main>

        {/* Navegación inferior minimalista para pulgar */}
        <nav
          aria-label="Navegación principal"
          className="sticky bottom-0 z-20 -mx-4 mt-2 border-t border-zinc-800/80 bg-zinc-950/90 px-4 pb-4 pt-2.5 backdrop-blur-md"
        >
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-zinc-900 p-1.5 ring-1 ring-zinc-800">
            <button
              type="button"
              onClick={() => setActiveView('play')}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition active:scale-[0.98] ${
                activeView === 'play'
                  ? 'bg-gradient-to-r from-fuchsia-600 to-rose-600 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Flame className="h-4 w-4" />
              Jugar
            </button>

            <button
              type="button"
              onClick={() => setActiveView('manage')}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition active:scale-[0.98] ${
                activeView === 'manage'
                  ? 'bg-gradient-to-r from-fuchsia-600 to-rose-600 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <ListPlus className="h-4 w-4" />
              Preguntas
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
