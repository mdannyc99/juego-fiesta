import { useCallback, useEffect, useState } from 'react';
import {
  Flame,
  ListPlus,
  AlertTriangle,
  Share2,
  Check,
  LogOut,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import PlayView from './components/PlayView';
import ManageQuestionsView from './components/ManageQuestionsView';
import GroupGate, { normalizeGroupCode } from './components/GroupGate';

const SESSION_STORAGE_KEY = 'sinverguenza_group_session';

function getUrlGroupCode() {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('grupo');
    if (fromUrl) {
      const normalized = normalizeGroupCode(fromUrl);
      if (normalized.length >= 2) return normalized;
    }
  } catch {
    // Ignorar errores de URL
  }
  return '';
}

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
  const [initialUrlCode] = useState(getUrlGroupCode);
  const [activeView, setActiveView] = useState('play'); // 'play' | 'manage'
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(() => Boolean(getInitialSession()));
  const [error, setError] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);

  const handleAuthenticated = ({ code, pin }) => {
    const nextSession = { code, pin };
    try {
      window.localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify(nextSession)
      );
      const url = new URL(window.location.href);
      url.searchParams.set('grupo', code);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignorar errores de storage/history
    }

    setSession(nextSession);
    setActiveView('play');
  };

  const handleLeaveGroup = useCallback(() => {
    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
      const url = new URL(window.location.href);
      url.searchParams.delete('grupo');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignorar errores de storage/history
    }

    setSession(null);
    setQuestions([]);
    setError('');
    setActiveView('play');
  }, []);

  const handleShareGroup = async () => {
    if (!session?.code) return;
    // El enlace solo comparte el código del grupo, nunca el PIN
    const shareUrl = `${window.location.origin}/?grupo=${encodeURIComponent(session.code)}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Sinvergüenza — Únete al grupo',
          text: `Únete a nuestro grupo #${session.code} en Sinvergüenza (pídeme el PIN).`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback a copiar
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // Fallback silencioso
    }
  };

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
    fetchQuestions();
  }, [fetchQuestions]);

  const handleCreateQuestion = async (text) => {
    if (!supabase || !session) {
      return { ok: false, error: 'Sesión de grupo no activa.' };
    }

    const { data, error: insertError } = await supabase.rpc(
      'add_group_question',
      {
        p_code: session.code,
        p_pin: session.pin,
        p_text: text,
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

  const handleUpdateQuestion = async (id, text) => {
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
        isPlayView ? 'h-[100dvh] overflow-y-hidden' : 'min-h-[100dvh]'
      }`}
    >
      <div
        className={`mx-auto flex max-w-md flex-col px-4 ${
          isPlayView ? 'h-full' : 'min-h-[100dvh]'
        }`}
      >
        {/* Cabecera minimalista */}
        <header className="flex items-center justify-between gap-2 pt-4 pb-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-600 to-rose-600 shadow-md shadow-fuchsia-950/60">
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

          {session && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleShareGroup}
                title="Compartir código del grupo"
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-fuchsia-300 ring-1 ring-zinc-800 transition hover:text-fuchsia-200 active:scale-95"
              >
                <span className="max-w-[96px] truncate">#{session.code}</span>
                {copiedShare ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Share2 className="h-3.5 w-3.5" />
                )}
              </button>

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
        <main className="flex flex-1 flex-col">
          {!session ? (
            <GroupGate
              initialCode={initialUrlCode}
              onAuthenticated={handleAuthenticated}
            />
          ) : activeView === 'play' ? (
            <PlayView
              key={session.code}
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
        {session && (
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
        )}
      </div>
    </div>
  );
}
