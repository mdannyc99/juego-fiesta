import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudDownload,
  RefreshCw,
  RotateCcw,
  Sparkles,
  PlusCircle,
  AlertCircle,
  ArrowRight,
  PartyPopper,
} from 'lucide-react';
import {
  DEFAULT_CATEGORY_ID,
  getCategoryById,
  getCategoryStyle,
} from '../lib/categories';

function pickRandomItem(items) {
  if (!items.length) return null;
  const randomIndex = Math.floor(Math.random() * items.length);
  return items[randomIndex];
}

export default function PlayView({
  categories,
  questions,
  loading,
  error,
  onRefresh,
  onGoToManage,
}) {
  const [selectedCategoryId, setSelectedCategoryId] = useState('all'); // 'all' | number
  const [decksByCategory, setDecksByCategory] = useState({});
  const [cardAnimKey, setCardAnimKey] = useState(0);
  const [isExiting, setIsExiting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const exitTimerRef = useRef(null);
  const confirmTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) {
        window.clearTimeout(exitTimerRef.current);
      }
      if (confirmTimerRef.current) {
        window.clearTimeout(confirmTimerRef.current);
      }
    };
  }, []);

  const categoryKey = String(selectedCategoryId);

  const filteredQuestions = useMemo(() => {
    if (selectedCategoryId === 'all') return questions;
    return questions.filter(
      (q) => (q.category_id ?? DEFAULT_CATEGORY_ID) === selectedCategoryId
    );
  }, [questions, selectedCategoryId]);

  const activeDeck = decksByCategory[categoryKey] ?? {
    currentQuestionId: null,
    seenIds: [],
    isCompleted: false,
  };

  const seenIdSet = useMemo(
    () => new Set(activeDeck.seenIds),
    [activeDeck.seenIds]
  );

  const currentQuestion = useMemo(
    () =>
      filteredQuestions.find((q) => q.id === activeDeck.currentQuestionId) ??
      null,
    [filteredQuestions, activeDeck.currentQuestionId]
  );

  const isCompleted = activeDeck.isCompleted;

  // Sincronizar el mazo de la categoría activa si cambian las preguntas o la categoría
  useEffect(() => {
    if (loading) return;

    const validFilteredIds = new Set(filteredQuestions.map((q) => q.id));

    setDecksByCategory((prev) => {
      const deck = prev[categoryKey] ?? {
        currentQuestionId: null,
        seenIds: [],
        isCompleted: false,
      };

      const validSeenIds = deck.seenIds.filter((id) =>
        validFilteredIds.has(id)
      );
      const seenChanged = validSeenIds.length !== deck.seenIds.length;

      if (filteredQuestions.length === 0) {
        if (
          deck.currentQuestionId === null &&
          !deck.isCompleted &&
          !seenChanged
        ) {
          return prev;
        }
        return {
          ...prev,
          [categoryKey]: {
            currentQuestionId: null,
            seenIds: [],
            isCompleted: false,
          },
        };
      }

      // Si la pregunta actual sigue siendo válida para este filtro, la mantenemos
      if (
        deck.currentQuestionId !== null &&
        validFilteredIds.has(deck.currentQuestionId)
      ) {
        if (!seenChanged && !deck.isCompleted) return prev;
        return {
          ...prev,
          [categoryKey]: {
            ...deck,
            seenIds: validSeenIds,
            isCompleted: false,
          },
        };
      }

      // Si no hay pregunta actual válida, sacamos una no vista en esta categoría
      const seenSet = new Set(validSeenIds);
      const unseen = filteredQuestions.filter((q) => !seenSet.has(q.id));

      if (unseen.length > 0) {
        const next = pickRandomItem(unseen);
        return {
          ...prev,
          [categoryKey]: {
            currentQuestionId: next.id,
            seenIds: [...validSeenIds, next.id],
            isCompleted: false,
          },
        };
      }

      // Todas las preguntas de esta categoría ya fueron vistas y no hay tarjeta activa
      if (deck.isCompleted && deck.currentQuestionId === null && !seenChanged) {
        return prev;
      }
      return {
        ...prev,
        [categoryKey]: {
          currentQuestionId: null,
          seenIds: validSeenIds,
          isCompleted: true,
        },
      };
    });
  }, [categoryKey, filteredQuestions, loading]);

  const seenCount = useMemo(() => {
    const activeIds = new Set(filteredQuestions.map((q) => q.id));
    let count = 0;
    for (const id of seenIdSet) {
      if (activeIds.has(id)) count += 1;
    }
    return count;
  }, [filteredQuestions, seenIdSet]);

  const remainingQuestions = useMemo(
    () => filteredQuestions.filter((q) => !seenIdSet.has(q.id)),
    [filteredQuestions, seenIdSet]
  );

  const clearConfirmRestart = () => {
    setConfirmRestart(false);
    if (confirmTimerRef.current) {
      window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
  };

  const handleSelectCategory = (categoryId) => {
    if (categoryId === selectedCategoryId || isExiting) return;
    clearConfirmRestart();
    setSelectedCategoryId(categoryId);
    setCardAnimKey((k) => k + 1);
  };

  const handleNextQuestion = () => {
    if (isExiting) return;
    clearConfirmRestart();

    setIsExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      setDecksByCategory((prev) => {
        const deck = prev[categoryKey] ?? {
          currentQuestionId: null,
          seenIds: [],
          isCompleted: false,
        };
        const seenSet = new Set(deck.seenIds);
        const remaining = filteredQuestions.filter((q) => !seenSet.has(q.id));

        if (remaining.length === 0) {
          return {
            ...prev,
            [categoryKey]: {
              ...deck,
              currentQuestionId: null,
              isCompleted: true,
            },
          };
        }

        const next = pickRandomItem(remaining);
        return {
          ...prev,
          [categoryKey]: {
            currentQuestionId: next.id,
            seenIds: [...deck.seenIds, next.id],
            isCompleted: false,
          },
        };
      });
      setIsExiting(false);
      setCardAnimKey((k) => k + 1);
    }, 190);
  };

  const handleRestart = () => {
    if (filteredQuestions.length === 0) return;
    clearConfirmRestart();
    const first = pickRandomItem(filteredQuestions);

    setDecksByCategory((prev) => ({
      ...prev,
      [categoryKey]: {
        currentQuestionId: first.id,
        seenIds: [first.id],
        isCompleted: false,
      },
    }));
    setCardAnimKey((k) => k + 1);
  };

  const handleRequestRestart = () => {
    if (isExiting || filteredQuestions.length === 0) return;
    if (!confirmRestart) {
      setConfirmRestart(true);
      if (confirmTimerRef.current) {
        window.clearTimeout(confirmTimerRef.current);
      }
      confirmTimerRef.current = window.setTimeout(() => {
        setConfirmRestart(false);
        confirmTimerRef.current = null;
      }, 3500);
      return;
    }
    handleRestart();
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
            No hay preguntas
          </h2>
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

  const totalInFilter = filteredQuestions.length;
  const progressPercent =
    totalInFilter > 0
      ? Math.min(100, Math.round((seenCount / totalInFilter) * 100))
      : 0;
  const activeCardCategory = getCategoryById(
    categories,
    currentQuestion?.category_id
  );
  const selectedCategoryName =
    selectedCategoryId === 'all'
      ? 'Todas'
      : getCategoryById(categories, selectedCategoryId).name;

  return (
    <div className="flex flex-1 flex-col justify-between gap-4 py-2">
      {/* Barra superior discreta: contador + reiniciar partida + actualizar desde Supabase */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-zinc-400">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3 py-1 ring-1 ring-zinc-800">
            <span>
              {seenCount} / {totalInFilter}{' '}
            </span>
          </span>

          <div className="flex items-center gap-1.5">
            {totalInFilter > 0 && !isCompleted && seenCount > 1 && (
              <button
                type="button"
                onClick={handleRequestRestart}
                disabled={isExiting}
                title="Reiniciar el progreso de esta categoría"
                aria-label={
                  confirmRestart
                    ? 'Confirmar reinicio de la categoría actual'
                    : 'Reiniciar el progreso de esta categoría'
                }
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ring-1 transition active:scale-95 disabled:opacity-50 ${
                  confirmRestart
                    ? 'bg-rose-600 font-semibold text-white ring-rose-400/80 shadow-sm shadow-rose-950/60'
                    : 'bg-rose-950/40 text-rose-300 ring-rose-500/30 hover:bg-rose-950/70 hover:text-rose-200'
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{confirmRestart ? '¿Confirmar?' : 'Reiniciar'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRefreshDeck}
              disabled={refreshing}
              title="Descargar preguntas nuevas desde Supabase"
              aria-label="Descargar preguntas nuevas desde Supabase"
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3 py-1 text-zinc-300 ring-1 ring-zinc-800 transition hover:text-white active:scale-95 disabled:opacity-50"
            >
              {refreshing ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-fuchsia-400" />
              ) : (
                <CloudDownload className="h-3.5 w-3.5 text-zinc-400" />
              )}
              <span>Actualizar</span>
            </button>
          </div>
        </div>

        {/* Barra de progreso sutil */}
        <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-900">
          <div
            className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 to-rose-500 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Chips de filtro de categoría */}
        <div className="grid grid-cols-4 gap-1.5 px-0.5 pt-0.5">
          <button
            type="button"
            onClick={() => handleSelectCategory('all')}
            className={`rounded-xl py-2.5 text-xs font-semibold ring-1 ring-inset transition active:scale-95 ${
              selectedCategoryId === 'all'
                ? 'bg-zinc-800 text-white ring-zinc-600'
                : 'bg-zinc-900/60 text-zinc-400 ring-zinc-800 hover:text-zinc-200'
            }`}
          >
            Todas
          </button>
          {categories.map((cat) => {
            const style = getCategoryStyle(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelectCategory(cat.id)}
                className={`rounded-xl py-2.5 text-xs font-semibold ring-1 ring-inset transition active:scale-95 ${
                  selectedCategoryId === cat.id
                    ? style.activeChipClass
                    : 'bg-zinc-900/60 text-zinc-400 ring-zinc-800 hover:text-zinc-200'
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tarjeta central */}
      <div className="flex flex-1 items-center justify-center py-1">
        {totalInFilter === 0 ? (
          <div className="w-full rounded-3xl border border-zinc-800 bg-zinc-900/70 p-7 text-center shadow-2xl">
            <p className="text-base font-bold text-zinc-100">
              Sin preguntas en {selectedCategoryName}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={onGoToManage}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-rose-600 px-4 py-3 text-sm font-semibold text-white transition active:scale-[0.98]"
              >
                <PlusCircle className="h-4 w-4" />
                Añadir una pregunta
              </button>
            </div>
          </div>
        ) : isCompleted ? (
          <div
            key={`done-${cardAnimKey}`}
            className="animate-card-enter w-full rounded-3xl border border-fuchsia-500/30 bg-gradient-to-b from-zinc-900 via-zinc-900 to-fuchsia-950/30 p-7 text-center shadow-2xl shadow-fuchsia-950/20"
          >
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-fuchsia-500/20 text-fuchsia-300">
              <PartyPopper className="h-8 w-8" />
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-white">
              ¡Partida completada!
            </h2>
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
              } relative flex min-h-[240px] w-full flex-col justify-between overflow-hidden rounded-3xl border ${activeCardCategory.borderGlowClass} bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-950 p-7 shadow-2xl`}
            >
              {/* Brillo decorativo */}
              <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-fuchsia-600/15 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-12 -left-12 h-36 w-36 rounded-full bg-rose-600/10 blur-3xl" />

              <div className="relative flex items-center justify-between">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wider ring-1 ${activeCardCategory.badgeClass}`}
                >
                  {activeCardCategory.name.toLowerCase()}
                </span>
              </div>

              <p className="animate-text-reveal relative my-6 text-center text-2xl font-bold leading-snug tracking-tight text-zinc-50 sm:text-[26px]">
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
      {totalInFilter > 0 && (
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
                  ? 'Finalizar'
                  : 'Siguiente'}
              </span>
              <ArrowRight className="h-5 w-5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
