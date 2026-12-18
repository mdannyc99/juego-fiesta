import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  DEFAULT_CATEGORY_ID,
  getCategoryById,
  getCategoryStyle,
} from '../lib/categories';

function normalizeSearchText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export default function ManageQuestionsView({
  categories,
  questions,
  loading,
  error,
  onCreate,
  onUpdate,
  onDelete,
  onRefresh,
}) {
  const [newText, setNewText] = useState('');
  const [newCategoryId, setNewCategoryId] = useState(DEFAULT_CATEGORY_ID);
  const [formError, setFormError] = useState('');
  const [creating, setCreating] = useState(false);

  const [filterCategoryId, setFilterCategoryId] = useState('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef(null);

  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [editingCategoryId, setEditingCategoryId] =
    useState(DEFAULT_CATEGORY_ID);
  const [savingId, setSavingId] = useState(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', text: string }

  const showFeedback = (type, text) => {
    setFeedback({ type, text });
    window.clearTimeout(showFeedback._timer);
    showFeedback._timer = window.setTimeout(() => {
      setFeedback(null);
    }, 3200);
  };

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  const normalizedQuery = useMemo(
    () => normalizeSearchText(searchQuery),
    [searchQuery]
  );

  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      const matchesCategory =
        filterCategoryId === 'all' ||
        (q.category_id ?? DEFAULT_CATEGORY_ID) === filterCategoryId;
      if (!matchesCategory) return false;
      if (!normalizedQuery) return true;
      return normalizeSearchText(q.text).includes(normalizedQuery);
    });
  }, [questions, filterCategoryId, normalizedQuery]);

  const handleToggleSearch = () => {
    if (searchOpen) {
      setSearchOpen(false);
      setSearchQuery('');
    } else {
      setSearchOpen(true);
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    searchInputRef.current?.focus();
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    const trimmed = newText.trim();
    if (!trimmed) {
      setFormError('Escribe una pregunta antes de añadirla.');
      return;
    }

    setFormError('');
    setCreating(true);
    const result = await onCreate(trimmed, newCategoryId);
    setCreating(false);

    if (result.ok) {
      setNewText('');
      showFeedback('success', 'Pregunta añadida');
    } else {
      showFeedback('error', result.error || 'No se pudo guardar la pregunta.');
    }
  };

  const startEditing = (question) => {
    setConfirmDeleteId(null);
    setEditingId(question.id);
    setEditingText(question.text);
    setEditingCategoryId(question.category_id ?? DEFAULT_CATEGORY_ID);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditingText('');
    setEditingCategoryId(DEFAULT_CATEGORY_ID);
  };

  const handleSaveEdit = async (id) => {
    const trimmed = editingText.trim();
    if (!trimmed) {
      showFeedback('error', 'La pregunta no puede quedar vacía.');
      return;
    }

    setSavingId(id);
    const result = await onUpdate(id, trimmed, editingCategoryId);
    setSavingId(null);

    if (result.ok) {
      setEditingId(null);
      setEditingText('');
      showFeedback('success', 'Pregunta actualizada.');
    } else {
      showFeedback('error', result.error || 'No se pudo actualizar la pregunta.');
    }
  };

  const handleConfirmDelete = async (id) => {
    setDeletingId(id);
    const result = await onDelete(id);
    setDeletingId(null);

    if (result.ok) {
      setConfirmDeleteId(null);
      showFeedback('success', 'Pregunta eliminada.');
    } else {
      showFeedback('error', result.error || 'No se pudo eliminar la pregunta.');
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-5 py-2">
      {/* Formulario de creación */}
      <form
        onSubmit={handleCreateSubmit}
        className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-4 shadow-lg"
      >
        <label
          htmlFor="new-question"
          className="mb-2 block text-xs font-semibold uppercase tracking-wider text-zinc-400"
        >
          Nueva pregunta
        </label>
        <textarea
          id="new-question"
          rows={3}
          value={newText}
          onChange={(e) => {
            setNewText(e.target.value);
            if (formError) setFormError('');
          }}
          disabled={creating}
          className="w-full resize-none rounded-2xl border border-zinc-800 bg-zinc-950/90 px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-fuchsia-500 focus:outline-none focus:ring-2 focus:ring-fuchsia-500/20 disabled:opacity-60"
        />

        {/* Selector de categoría al crear */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          {categories.map((cat) => {
            const isSelected = newCategoryId === cat.id;
            const style = getCategoryStyle(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setNewCategoryId(cat.id)}
                disabled={creating}
                className={`rounded-xl py-2.5 text-xs font-semibold ring-1 transition active:scale-[0.98] ${
                  isSelected
                    ? style.activeChipClass
                    : 'bg-zinc-950/70 text-zinc-400 ring-zinc-800 hover:text-zinc-200'
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>

        {formError && (
          <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-rose-400">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={creating}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-rose-600 px-4 py-3.5 text-sm font-bold text-white shadow-md shadow-fuchsia-950/40 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
        >
          {creating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Guardando...
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" />
              Añadir
            </>
          )}
        </button>
      </form>

      {/* Mensaje breve de feedback */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-950/40 text-emerald-300'
              : 'border-rose-500/30 bg-rose-950/40 text-rose-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Cabecera de la lista + filtro por categoría */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold text-zinc-200">
            Preguntas {' '}
            <span className="ml-1 rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs font-bold text-fuchsia-300">
              {filteredQuestions.length}
            </span>
          </h2>

          <div className="flex items-center gap-2">
            {questions.length > 0 && (
              <button
                type="button"
                onClick={handleToggleSearch}
                aria-label={
                  searchOpen ? 'Cerrar buscador' : 'Buscar preguntas'
                }
                aria-expanded={searchOpen}
                title={searchOpen ? 'Cerrar buscador' : 'Buscar preguntas'}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-full ring-1 transition active:scale-95 ${
                  searchOpen || normalizedQuery
                    ? 'bg-fuchsia-500/20 text-fuchsia-300 ring-fuchsia-500/40'
                    : 'bg-zinc-900 text-zinc-400 ring-zinc-800 hover:text-zinc-200'
                }`}
              >
                <Search className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition hover:text-zinc-200 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>
        </div>

        {searchOpen && questions.length > 0 && (
          <div className="relative px-0.5">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
            />
            <input
              ref={searchInputRef}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  if (searchQuery) {
                    setSearchQuery('');
                  } else {
                    setSearchOpen(false);
                  }
                }
              }}
              placeholder="Buscar pregunta..."
              aria-label="Buscar pregunta"
              className="w-full rounded-2xl border border-zinc-800 bg-zinc-950/90 py-2.5 pl-10 pr-10 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-fuchsia-500 focus:outline-none focus:ring-2 focus:ring-fuchsia-500/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200 active:scale-95"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {questions.length > 0 && (
          <div className="grid grid-cols-4 gap-1.5 px-0.5">
            <button
              type="button"
              onClick={() => setFilterCategoryId('all')}
              className={`rounded-xl py-2.5 text-xs font-semibold ring-1 ring-inset transition active:scale-95 ${
                filterCategoryId === 'all'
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
                  onClick={() => setFilterCategoryId(cat.id)}
                  className={`rounded-xl py-2.5 text-xs font-semibold ring-1 ring-inset transition active:scale-95 ${
                    filterCategoryId === cat.id
                      ? style.activeChipClass
                      : 'bg-zinc-900/60 text-zinc-400 ring-zinc-800 hover:text-zinc-200'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Error de carga global */}
      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-950/30 p-4 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Lista de preguntas */}
      {loading && questions.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-10 text-zinc-400">
          <Loader2 className="h-6 w-6 animate-spin text-fuchsia-400" />
          <p className="text-xs">Cargando...</p>
        </div>
      ) : questions.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 text-center">
          <p className="text-sm font-medium text-zinc-300">
            Sin preguntas
          </p>
        </div>
      ) : filteredQuestions.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 text-center">
          {normalizedQuery ? (
            <div className="space-y-3">
              <p className="text-sm font-medium text-zinc-300">
                No se encontraron preguntas para «{searchQuery.trim()}».
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {filterCategoryId !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setFilterCategoryId('all')}
                    className="rounded-xl bg-fuchsia-600/20 px-3.5 py-2 text-xs font-semibold text-fuchsia-300 ring-1 ring-fuchsia-500/30 transition hover:bg-fuchsia-600/30 active:scale-95"
                  >
                    Buscar en Todas
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-700 active:scale-95"
                >
                  Limpiar búsqueda
                </button>
              </div>
            </div>
          ) : (
            <p className="text-sm font-medium text-zinc-300">
              No hay preguntas en esta categoría todavía.
            </p>
          )}
        </div>
      ) : (
        <ul className="space-y-3 pb-4">
          {filteredQuestions.map((question) => {
            const isEditing = editingId === question.id;
            const isSaving = savingId === question.id;
            const isConfirmingDelete = confirmDeleteId === question.id;
            const isDeleting = deletingId === question.id;
            const catMeta = getCategoryById(categories, question.category_id);

            return (
              <li
                key={question.id}
                className="rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-4 transition"
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <textarea
                      rows={3}
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      disabled={isSaving}
                      autoFocus
                      className="w-full resize-none rounded-xl border border-fuchsia-500/50 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-fuchsia-500/20 disabled:opacity-60"
                    />

                    <div className="grid grid-cols-3 gap-2">
                      {categories.map((cat) => {
                        const isSelected = editingCategoryId === cat.id;
                        const style = getCategoryStyle(cat.id);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setEditingCategoryId(cat.id)}
                            disabled={isSaving}
                            className={`rounded-xl py-2.5 text-xs font-semibold ring-1 transition ${
                              isSelected
                                ? style.activeChipClass
                                : 'bg-zinc-950/70 text-zinc-400 ring-zinc-800 hover:text-zinc-200'
                            }`}
                          >
                            {cat.name}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={cancelEditing}
                        disabled={isSaving}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-zinc-300 transition active:scale-95 disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(question.id)}
                        disabled={isSaving}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-fuchsia-600 px-3.5 py-2 text-xs font-semibold text-white transition active:scale-95 disabled:opacity-50"
                      >
                        {isSaving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        Guardar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 space-y-1.5">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ring-1 ${catMeta.badgeClass}`}
                      >
                        {catMeta.name}
                      </span>
                      <p className="text-sm leading-relaxed text-zinc-100">
                        {question.text}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {isConfirmingDelete ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleConfirmDelete(question.id)}
                            disabled={isDeleting}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white transition active:scale-95 disabled:opacity-50"
                          >
                            {isDeleting ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              'Borrar'
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={isDeleting}
                            aria-label="Cancelar borrado"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-800 text-zinc-300 transition active:scale-95"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditing(question)}
                            aria-label="Editar pregunta"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-800/80 text-zinc-300 transition hover:bg-zinc-800 hover:text-white active:scale-95"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setConfirmDeleteId(question.id);
                            }}
                            aria-label="Eliminar pregunta"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-800/80 text-rose-400 transition hover:bg-rose-950/60 hover:text-rose-300 active:scale-95"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
