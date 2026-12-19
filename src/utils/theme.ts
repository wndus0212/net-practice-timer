import type { FullTheme } from '../types';

export const FULL_THEMES: FullTheme[] = [
  {
    id: 'slate-sage',
    name: 'Slate Sage',
    description: 'Soft Dark Slate & Calm Sage Green',
    bgMain: '#14191f',
    bgPanel: '#1b2129',
    bgCard: '#232b35',
    border: '#2f3946',
    textPrimary: '#e8edf2',
    textSecondary: '#8694a6',
    accent: '#52b788',
    accentGlow: 'rgba(82, 183, 136, 0.32)',
  },
  {
    id: 'obsidian-amber',
    name: 'Obsidian Amber',
    description: 'Matte Black & Amber',
    bgMain: '#0e0f12',
    bgPanel: '#15161b',
    bgCard: '#1c1e24',
    border: '#282b34',
    textPrimary: '#f3f4f6',
    textSecondary: '#6b7280',
    accent: '#f59e0b',
    accentGlow: 'rgba(245, 158, 11, 0.35)',
  },
  {
    id: 'graphite-gold',
    name: 'Graphite Gold',
    description: 'Dark Gray & Warm Gold',
    bgMain: '#18191c',
    bgPanel: '#212227',
    bgCard: '#2a2b32',
    border: '#383a44',
    textPrimary: '#f9fafb',
    textSecondary: '#9ca3af',
    accent: '#fbbf24',
    accentGlow: 'rgba(251, 191, 36, 0.35)',
  },
  {
    id: 'burgundy-rose',
    name: 'Burgundy Rose',
    description: 'Deep Burgundy & Rose',
    bgMain: '#100c0e',
    bgPanel: '#1a1316',
    bgCard: '#261b20',
    border: '#3c2931',
    textPrimary: '#fef2f2',
    textSecondary: '#9f7b87',
    accent: '#f43f5e',
    accentGlow: 'rgba(244, 63, 94, 0.35)',
  },
  {
    id: 'slate-teal',
    name: 'Slate Teal',
    description: 'Deep Slate & Teal',
    bgMain: '#0b1114',
    bgPanel: '#111b20',
    bgCard: '#18272e',
    border: '#233943',
    textPrimary: '#f0fdfa',
    textSecondary: '#5e8594',
    accent: '#14b8a6',
    accentGlow: 'rgba(20, 184, 166, 0.35)',
  },
  {
    id: 'silver-orange',
    name: 'Silver Orange',
    description: 'Light Silver & Orange',
    bgMain: '#eef1f5',
    bgPanel: '#ffffff',
    bgCard: '#e6eaf0',
    border: '#cfd6e0',
    textPrimary: '#181c22',
    textSecondary: '#647082',
    accent: '#ea580c',
    accentGlow: 'rgba(234, 88, 12, 0.25)',
  },
  {
    id: 'monochrome',
    name: 'Monochrome',
    description: 'Black & White',
    bgMain: '#111111',
    bgPanel: '#191919',
    bgCard: '#222222',
    border: '#2f2f2f',
    textPrimary: '#ffffff',
    textSecondary: '#777777',
    accent: '#e5e5e5',
    accentGlow: 'rgba(255, 255, 255, 0.25)',
  },
];

const STORAGE_KEY_THEME_ID = 'practice_app_theme_id';
const STORAGE_KEY_CUSTOM_ACCENT = 'practice_app_theme_custom_accent';

export const ThemeManager = {
  getCurrentTheme(): FullTheme {
    const savedId = localStorage.getItem(STORAGE_KEY_THEME_ID);
    const found = FULL_THEMES.find(t => t.id === savedId);
    let theme = found || FULL_THEMES[0];

    const customAccent = localStorage.getItem(STORAGE_KEY_CUSTOM_ACCENT);
    if (customAccent) {
      theme = {
        ...theme,
        accent: customAccent,
        accentGlow: `${customAccent}55`,
      };
    }
    return theme;
  },

  setTheme(themeId: string) {
    localStorage.setItem(STORAGE_KEY_THEME_ID, themeId);
    localStorage.removeItem(STORAGE_KEY_CUSTOM_ACCENT);
    const theme = FULL_THEMES.find(t => t.id === themeId) || FULL_THEMES[0];
    this.applyCssVariables(theme);
    return theme;
  },

  setCustomAccent(color: string) {
    localStorage.setItem(STORAGE_KEY_CUSTOM_ACCENT, color);
    const current = this.getCurrentTheme();
    const updated = {
      ...current,
      accent: color,
      accentGlow: `${color}55`,
    };
    this.applyCssVariables(updated);
    return updated;
  },

  applyCssVariables(theme: FullTheme) {
    const root = document.documentElement;
    root.style.setProperty('--bg-main', theme.bgMain);
    root.style.setProperty('--bg-panel', theme.bgPanel);
    root.style.setProperty('--bg-card', theme.bgCard);
    root.style.setProperty('--border-color', theme.border);
    root.style.setProperty('--text-primary', theme.textPrimary);
    root.style.setProperty('--text-secondary', theme.textSecondary);
    root.style.setProperty('--accent-color', theme.accent);
    root.style.setProperty('--accent-glow', theme.accentGlow);
  },
};
