import type { NewsCategory } from '../types/news';

export const CATEGORY_COLORS: Record<NewsCategory, string> = {
  geopolitics: '#60a5fa',
  economy: '#fbbf24',
  commodities: '#fb923c',
  conflict: '#f87171',
  climate: '#34d399',
  technology: '#a78bfa',
  society: '#e5e7eb',
  health: '#2dd4bf',
};

export const CATEGORY_LABELS: Record<NewsCategory, string> = {
  geopolitics: 'Geopolitics',
  economy: 'Economy',
  commodities: 'Commodities',
  conflict: 'Conflict',
  climate: 'Climate',
  technology: 'Tech',
  society: 'Society',
  health: 'Health',
};
