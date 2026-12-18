import { useCallback, useEffect, useState } from 'react';
import {
  Flame,
  ListPlus,
  AlertTriangle,
  LogOut,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import { FALLBACK_CATEGORIES } from './lib/categories';
import PlayView from './components/PlayView';
import ManageQuestionsView from './components/ManageQuestionsView';
import GroupGate, { normalizeGroupCode } from './components/GroupGate';

const SESSION_STORAGE_KEY = 'sinverguenza_group_session';

function getInitialSession() {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const code = normalizeGroupCode(parsed?.code || '');
    const pin = String(parsed?.pin || '').trim();
    if (code.length >= 2 && pin.length >= 4) {
      return { code, pin };
    }
  } catch {
    // Ignorar errores de localStorage / JSON
  }
  return null;
}

export default function App() {
  const [session, setSession] = useState(getInitialSession);
  const [activeView, setActiveView] = useState('play'); // 'play' | 'manage'
  const [categories, setCategories] = useState(FALLBACK_CATEGORIES);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(() => Boolean(getInitialSession()));
  const [error, setError] = useState('');

  const handleAuthenticated = ({ code, pin }) => {
    const nextSession = { code, pin };
    try {
      window.localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify(nextSession)
      );
    } catch {
      // Ignorar errores de storage
    }

    setSession(nextSession);
    setActiveView('play');
  };

  const handleLeaveGroup = useCallback(() => {
    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignorar errores de storage
    }

    setSession(null);
    setQuestions([]);
    setError('');
    setActiveView('play');
  }, []);

  const fetchCategories = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    const { data, error: catError } = await supabase.rpc('get_categories');
    if (!catError && Array.isArray(data) && data.length > 0) {
      setCategories(data);
    }
  }, []);

  const fetchQuestions = useCallback(async () => {
    if (!session) {
      setQuestions([]);
      setLoading(false);
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      setError(
        'Faltan las variables de entorno VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.'
      );
      return;
    }

    setLoading(true);
    setError('');

    fetchCategories();

    const { data, error: fetchError } = await supabase.rpc(
      'get_group_questions',
      {
        p_code: session.code,
        p_pin: session.pin,
      }
    );

    if (fetchError) {
      if (fetchError.message?.includes('INVALID_CREDENTIALS')) {
        handleLeaveGroup();
        return;
      }
      setError(
        `Error al conectar con Supabase: ${fetchError.message || 'Revisa tu conexión.'}`
      );
      setLoading(false);
      return;
    }

    setQuestions(data ?? []);
    setLoading(false);
  }, [session, handleLeaveGroup]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  const handleCreateQuestion = async (text, categoryId) => {
    if (!supabase || !session) {
      return { ok: false, error: 'Sesión de grupo no activa.' };
    }

    const { data, error: insertError } = await supabase.rpc(
      'add_group_question',
      {
        p_code: session.code,
        p_pin: session.pin,
        p_text: text,
        p_category_id: categoryId,
      }
    );

    if (insertError) {
      if (insertError.message?.includes('INVALID_CREDENTIALS')) {
        handleLeaveGroup();
        return { ok: false, error: 'Sesión caducada. Vuelve a entrar.' };
      }
      return { ok: false, error: 'No se pudo añadir la pregunta.' };
    }

    const created = Array.isArray(data) ? data[0] : data;
    if (created) {
      setQuestions((prev) => [created, ...prev]);
    }
    return { ok: true };
  };

  const handleUpdateQuestion = async (id, text, categoryId) => {
    if (!supabase || !session) {
      return { ok: false, error: 'Sesión de grupo no activa.' };
    }

    const { data, error: updateError } = await supabase.rpc(
      'update_group_question',
      {
        p_code: session.code,
        p_pin: session.pin,
        p_question_id: id,
        p_text: text,
        p_category_id: categoryId,
      }
    );

    if (updateError) {
      if (updateError.message?.includes('INVALID_CREDENTIALS')) {
        handleLeaveGroup();
        return { ok: false, error: 'Sesión caducada. Vuelve a entrar.' };
      }
      return { ok: false, error: 'No se pudo actualizar la pregunta.' };
    }

    const updated = Array.isArray(data) ? data[0] : data;
    if (updated) {
      setQuestions((prev) => prev.map((q) => (q.id === id ? updated : q)));
    }
    return { ok: true };
  };

  const handleDeleteQuestion = async (id) => {
    if (!supabase || !session) {
      return { ok: false, error: 'Sesión de grupo no activa.' };
    }

    const { error: deleteError } = await supabase.rpc('delete_group_question', {
      p_code: session.code,
      p_pin: session.pin,
      p_question_id: id,
    });

    if (deleteError) {
      if (deleteError.message?.includes('INVALID_CREDENTIALS')) {
        handleLeaveGroup();
        return { ok: false, error: 'Sesión caducada. Vuelve a entrar.' };
      }
      return { ok: false, error: 'No se pudo eliminar la pregunta.' };
    }

    setQuestions((prev) => prev.filter((q) => q.id !== id));
    return { ok: true };
  };

  const isPlayView = Boolean(session) && activeView === 'play';

  return (
    <div
      className={`overflow-x-hidden bg-zinc-950 text-zinc-50 ${
        session ? 'h-[100dvh] overflow-y-hidden' : 'min-h-[100dvh]'
      }`}
    >
      <div
        className={`mx-auto flex max-w-md flex-col px-4 ${
          session ? 'h-full' : 'min-h-[100dvh]'
        }`}
      >
        {/* Cabecera minimalista */}
        <header className="flex shrink-0 items-center justify-between gap-2 pt-4 pb-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-600 to-rose-600 shadow-md shadow-fuchsia-950/60">
              <Flame className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-white">
                Sinvergüenza
              </h1>
            </div>
          </div>

          {session && (
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-fuchsia-300 ring-1 ring-zinc-800">
                <span className="max-w-[110px] truncate">#{session.code}</span>
              </span>

              <button
                type="button"
                onClick={handleLeaveGroup}
                title="Salir del grupo"
                aria-label="Salir del grupo"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-zinc-900 text-zinc-400 ring-1 ring-zinc-800 transition hover:text-rose-400 active:scale-95"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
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
        <main
          className={`-mx-1 flex min-h-0 flex-1 flex-col px-1 ${
            !session
              ? ''
              : isPlayView
                ? 'overflow-hidden'
                : 'overflow-y-auto overscroll-y-contain'
          }`}
        >
          {!session ? (
            <GroupGate onAuthenticated={handleAuthenticated} />
          ) : activeView === 'play' ? (
            <PlayView
              key={session.code}
              categories={categories}
              questions={questions}
              loading={loading}
              error={error}
              onRefresh={fetchQuestions}
              onGoToManage={() => setActiveView('manage')}
            />
          ) : (
            <ManageQuestionsView
              categories={categories}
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
        {session && (
          <nav
            aria-label="Navegación principal"
            className="z-20 -mx-4 mt-2 shrink-0 border-t border-zinc-800/80 bg-zinc-950/95 px-4 pb-4 pt-2.5 backdrop-blur-md"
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
        )}
      </div>
    </div>
  );
}
