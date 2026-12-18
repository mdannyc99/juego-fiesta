export const DEFAULT_CATEGORY_ID = 2;

export const FALLBACK_CATEGORIES = [
  { id: 1, name: 'Suave' },
  { id: 2, name: 'Picante' },
  { id: 3, name: 'Guarro' },
];

const CATEGORY_STYLES = {
  1: {
    badgeClass: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
    activeChipClass: 'bg-amber-500/20 text-amber-200 ring-amber-400/50',
    borderGlowClass: 'border-amber-500/25',
  },
  2: {
    badgeClass: 'bg-fuchsia-500/15 text-fuchsia-300 ring-fuchsia-500/30',
    activeChipClass: 'bg-fuchsia-500/20 text-fuchsia-200 ring-fuchsia-400/50',
    borderGlowClass: 'border-fuchsia-500/25',
  },
  3: {
    badgeClass: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
    activeChipClass: 'bg-rose-500/20 text-rose-200 ring-rose-400/50',
    borderGlowClass: 'border-rose-500/30',
  },
};

export function getCategoryStyle(id) {
  return CATEGORY_STYLES[id] || CATEGORY_STYLES[DEFAULT_CATEGORY_ID];
}

export function getCategoryById(categories, id) {
  const list =
    Array.isArray(categories) && categories.length > 0
      ? categories
      : FALLBACK_CATEGORIES;
  const resolvedId = id ?? DEFAULT_CATEGORY_ID;
  const found =
    list.find((c) => c.id === resolvedId) ||
    list.find((c) => c.id === DEFAULT_CATEGORY_ID) ||
    list[0];

  return {
    id: found.id,
    name: found.name,
    ...getCategoryStyle(found.id),
  };
}
