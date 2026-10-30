import type { Monaco } from '@monaco-editor/react';

export const GFP_THEME_NAME = 'gfp-dark';

const GFP_THEME_DEFINITION = {
  base: 'vs-dark' as const,
  inherit: true,
  rules: [],
  colors: {
    'editor.background': '#09090b',
    'editorGutter.background': '#09090b',
    'editorLineNumber.foreground': '#3f3f46',
    'editorLineNumber.activeForeground': '#71717a',
    'editor.lineHighlightBackground': '#18181b40',
    'editorIndentGuide.background1': '#27272a',
    'editorRuler.foreground': '#27272a',
    'diffEditor.insertedTextBackground': '#10b98130',
    'diffEditor.removedTextBackground': '#ef444430',
    'diffEditor.insertedLineBackground': '#10b98115',
    'diffEditor.removedLineBackground': '#ef444415',
    'diffEditor.diagonalFill': '#111113',
    'editorOverviewRuler.border': '#00000000',
    'scrollbarSlider.background': '#ffffff10',
    'scrollbarSlider.hoverBackground': '#ffffff20',
  },
};

export const GFP_LINE_NUMBER_OPTIONS = {
  lineNumbers: 'on' as const,
  lineNumbersMinChars: 3,
  lineDecorationsWidth: 16,
};

export function registerGfpTheme(monaco: Monaco): void {
  monaco.editor.defineTheme(GFP_THEME_NAME, GFP_THEME_DEFINITION);
}
