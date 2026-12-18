import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Flame,
  RefreshCw,
  RotateCcw,
  Sparkles,
  PlusCircle,
  AlertCircle,
  ArrowRight,
  PartyPopper,
} from 'lucide-react';

function pickRandomItem(items) {
  if (!items.length) return null;
  const randomIndex = Math.floor(Math.random() * items.length);
  return items[randomIndex];
}

export default function PlayView({
  questions,
  loading,
  error,
  onRefresh,
  onGoToManage,
}) {
  const [seenIds, setSeenIds] = useState(() => new Set());
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [isCompleted, setIsCompleted] = useState(false);
  const [cardAnimKey, setCardAnimKey] = useState(0);
  const [isExiting, setIsExiting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const exitTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  // Sincronizar estado local si cambian las preguntas (ej. borrado o recarga)
  useEffect(() => {
    if (loading) return;

    if (questions.length === 0) {
      setCurrentQuestion(null);
      setSeenIds(new Set());
      setIsCompleted(false);
      return;
    }

    const validIds = new Set(questions.map((q) => q.id));

    setSeenIds((prev) => {
      const filtered = new Set([...prev].filter((id) => validIds.has(id)));
      return filtered.size === prev.size ? prev : filtered;
    });

    // Si la pregunta actual sigue existiendo, actualizamos su texto por si fue editada
    if (currentQuestion) {
      const updatedCurrent = questions.find((q) => q.id === currentQuestion.id);
      if (updatedCurrent) {
        if (updatedCurrent.text !== currentQuestion.text) {
          setCurrentQuestion(updatedCurrent);
        }
        return;
      }
    }

    // Si no hay pregunta actual (inicio de sesión o la actual fue eliminada)
    if (!isCompleted) {
      const unseen = questions.filter((q) => !seenIds.has(q.id));
      if (unseen.length > 0) {
        const next = pickRandomItem(unseen);
        setCurrentQuestion(next);
        setSeenIds((prev) => {
          const nextSet = new Set([...prev].filter((id) => validIds.has(id)));
          nextSet.add(next.id);
          return nextSet;
        });
        setCardAnimKey((k) => k + 1);
      } else {
        setIsCompleted(true);
        setCurrentQuestion(null);
      }
    }
  }, [questions, loading, currentQuestion, isCompleted, seenIds]);

  const seenCount = useMemo(() => {
    const validIds = new Set(questions.map((q) => q.id));
    let count = 0;
    for (const id of seenIds) {
      if (validIds.has(id)) count += 1;
    }
    return count;
  }, [questions, seenIds]);

  const remainingQuestions = useMemo(
    () => questions.filter((q) => !seenIds.has(q.id)),
    [questions, seenIds]
  );

  const handleNextQuestion = () => {
    if (isExiting) return;

    setIsExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      if (remainingQuestions.length === 0) {
        setIsCompleted(true);
        setCurrentQuestion(null);
      } else {
        const next = pickRandomItem(remainingQuestions);
        setCurrentQuestion(next);
        setSeenIds((prev) => {
          const nextSet = new Set(prev);
          nextSet.add(next.id);
          return nextSet;
        });
      }
      setIsExiting(false);
      setCardAnimKey((k) => k + 1);
    }, 190);
  };

  const handleRestart = () => {
    if (questions.length === 0) return;
    const first = pickRandomItem(questions);
    setSeenIds(new Set([first.id]));
    setCurrentQuestion(first);
    setIsCompleted(false);
    setCardAnimKey((k) => k + 1);
  };

  const handleRefreshDeck = async () => {
    setRefreshing(true);
    await onRefresh();
    setRefreshing(false);
  };

  // Estado de carga inicial
  if (loading && questions.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-12">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-zinc-800 border-t-fuchsia-500" />
        <p className="text-sm font-medium text-zinc-400">
          Barajando las preguntas...
        </p>
      </div>
    );
  }

  // Estado de error de red
  if (error && questions.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-2 py-8 text-center">
        <div className="w-full rounded-3xl border border-rose-500/20 bg-rose-950/20 p-6">
          <AlertCircle className="mx-auto mb-3 h-10 w-10 text-rose-400" />
          <h2 className="text-lg font-semibold text-zinc-100">
            No pudimos cargar el mazo
          </h2>
          <p className="mt-2 text-sm text-zinc-400">{error}</p>
          <button
            type="button"
            onClick={handleRefreshDeck}
            disabled={refreshing}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-100 px-5 py-3.5 text-sm font-semibold text-zinc-950 transition active:scale-[0.98] disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  // Estado vacío (0 preguntas en la BD)
  if (questions.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-2 py-8 text-center">
        <div className="w-full rounded-3xl border border-zinc-800 bg-zinc-900/70 p-7 shadow-2xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-fuchsia-500/15 text-fuchsia-400">
            <Sparkles className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-bold text-zinc-50">
            El mazo está vacío
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            Aún no hay preguntas guardadas. Añade la primera pregunta picante
            para empezar la ronda con tus amigos.
          </p>
          <button
            type="button"
            onClick={onGoToManage}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-rose-600 px-5 py-4 text-base font-semibold text-white shadow-lg shadow-fuchsia-950/50 transition active:scale-[0.98]"
          >
            <PlusCircle className="h-5 w-5" />
            Añadir primera pregunta
          </button>
        </div>
      </div>
    );
  }

  const progressPercent = Math.min(
    100,
    Math.round((seenCount / questions.length) * 100)
  );

  return (
    <div className="flex flex-1 flex-col justify-between gap-5 py-2">
      {/* Barra superior discreta: contador + botón de recarga */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3 py-1 ring-1 ring-zinc-800">
            <Flame className="h-3.5 w-3.5 text-fuchsia-400" />
            <span>
              {seenCount} / {questions.length}{' '}
              {questions.length === 1 ? 'pregunta vista' : 'preguntas vistas'}
            </span>
          </span>

          <button
            type="button"
            onClick={handleRefreshDeck}
            disabled={refreshing}
            title="Actualizar mazo desde Supabase"
            aria-label="Actualizar mazo desde Supabase"
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3 py-1 text-zinc-400 ring-1 ring-zinc-800 transition hover:text-zinc-200 active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>

        {/* Barra de progreso sutil */}
        <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-900">
          <div
            className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 to-rose-500 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Tarjeta central */}
      <div className="flex flex-1 items-center justify-center py-2">
        {isCompleted ? (
          <div
            key={`done-${cardAnimKey}`}
            className="animate-card-enter w-full rounded-3xl border border-fuchsia-500/30 bg-gradient-to-b from-zinc-900 via-zinc-900 to-fuchsia-950/30 p-7 text-center shadow-2xl shadow-fuchsia-950/20"
          >
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-fuchsia-500/20 text-fuchsia-300">
              <PartyPopper className="h-8 w-8" />
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-white">
              ¡Mazo completado!
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">
              Habéis sobrevivido a las {questions.length} preguntas de esta ronda. Qué guarros jeje.
              ¿Otra vuelta o añadís más leña al fuego?
            </p>
            <button
              type="button"
              onClick={onGoToManage}
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-fuchsia-400 underline-offset-4 hover:underline"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Añadir más preguntas
            </button>
          </div>
        ) : (
          <div className="relative w-full">
            {/* Cartas apiladas debajo del mazo */}
            {remainingQuestions.length >= 2 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 -bottom-3 top-3 rounded-3xl border border-zinc-800/60 bg-zinc-900/50 transition-transform duration-300"
              />
            )}
            {remainingQuestions.length >= 1 && (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-2 -bottom-1.5 top-1.5 rounded-3xl border border-zinc-800/80 bg-zinc-900/80 transition-transform duration-300 ${
                  isExiting ? '-translate-y-1.5 scale-[1.01]' : ''
                }`}
              />
            )}

            <div
              key={cardAnimKey}
              className={`${
                isExiting ? 'animate-card-exit' : 'animate-card-enter'
              } relative flex min-h-[280px] w-full flex-col justify-between overflow-hidden rounded-3xl border border-fuchsia-500/20 bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-950 p-7 shadow-2xl`}
            >
              {/* Brillo decorativo */}
              <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-fuchsia-600/15 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-12 -left-12 h-36 w-36 rounded-full bg-rose-600/10 blur-3xl" />

              <div className="relative flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-fuchsia-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-fuchsia-300 ring-1 ring-fuchsia-500/20">
                  <Flame className="h-3 w-3" />
                  Turno picante
                </span>
              </div>

              <p className="animate-text-reveal relative my-8 text-center text-2xl font-bold leading-snug tracking-tight text-zinc-50 sm:text-[26px]">
                {currentQuestion?.text}
              </p>

              <div className="relative flex items-center justify-center">
                <span className="h-1 w-12 rounded-full bg-zinc-800" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Botón principal de acción para el pulgar */}
      <div className="pt-1">
        {isCompleted ? (
          <button
            type="button"
            onClick={handleRestart}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-rose-600 px-6 py-4 text-lg font-bold text-white shadow-lg shadow-fuchsia-950/60 transition hover:brightness-110 active:scale-[0.98]"
          >
            <RotateCcw className="h-5 w-5" />
            Volver a empezar
          </button>
        ) : (
          <button
            type="button"
            onClick={handleNextQuestion}
            disabled={isExiting}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-rose-600 px-6 py-4 text-lg font-bold text-white shadow-lg shadow-fuchsia-950/60 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-80"
          >
            <span>
              {remainingQuestions.length === 0
                ? 'Finalizar mazo'
                : 'Siguiente pregunta'}
            </span>
            <ArrowRight className="h-5 w-5" />
          </button>
        )}
      </div>
    </div>
  );
}
