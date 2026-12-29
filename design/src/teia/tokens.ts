import source from 'teia-ui?raw';
import { sheetsOf, themesOf, type Tokens } from './stylesheet';
import type { Theme } from './theme';

export { source };
export const sheets = sheetsOf(source);
export const themes = themesOf(source);

/** The page tokens of a theme, as teia-ui.js has them now. */
export const themeTokens = (theme: Theme): Tokens => themes[theme];

/** The surface a Grafana panel sits on; it is the panel's own `--bg`. */
export const grafanaTokens = (theme: Theme): Tokens => ({ ...themes[theme], ...(theme === 'dark' ? themes.panelDark : themes.panelLight) });
