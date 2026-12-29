import './src/system/page.css';
import type { CanvasProps } from '@protohq/cli';
import { useLayoutEffect } from 'react';
import { ThemeContext } from './src/teia/theme';
import { themeTokens } from './src/teia/tokens';

/** Paints the component's own tokens on the page, so every page here uses the values the map uses. */
export function Canvas({ children, theme }: CanvasProps) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    for (const [name, value] of Object.entries(themeTokens(theme))) root.style.setProperty(name, value);
    root.style.colorScheme = theme;
  }, [theme]);
  return <ThemeContext value={theme}>{children}</ThemeContext>;
}
