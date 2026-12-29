import { createContext, use } from 'react';

export type Theme = 'dark' | 'light';
export const ThemeContext = createContext<Theme>('light');
export const useTheme = () => use(ThemeContext);
