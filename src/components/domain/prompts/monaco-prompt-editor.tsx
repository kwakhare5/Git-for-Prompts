'use client';

import dynamic from 'next/dynamic';
import { GFP_THEME_NAME, registerGfpTheme, GFP_LINE_NUMBER_OPTIONS } from '@/lib/monaco-theme';

const DynamicMonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => (
    <div
      className="flex items-center justify-center rounded-xl bg-bg-panel type-small text-zinc-400 skeleton border border-white/10"
      style={{ minHeight: '200px' }}
    >
      Loading editor…
    </div>
  ),
});

interface MonacoPromptEditorProps {
  value: string;
  height?: string;
  readOnly?: boolean;
  onChange?: (value: string) => void;
}

export function MonacoPromptEditor({
  value,
  height = '500px',
  readOnly = false,
  onChange,
}: MonacoPromptEditorProps) {
  return (
    <DynamicMonacoEditor
      height={height}
      language="plaintext"
      theme={GFP_THEME_NAME}
      beforeMount={registerGfpTheme}
      value={value}
      onChange={readOnly ? undefined : (val) => onChange?.(val ?? '')}
      options={{
        readOnly,
        minimap: { enabled: false },
        ...GFP_LINE_NUMBER_OPTIONS,
        scrollBeyondLastLine: false,
        wordWrap: 'on',
        fontFamily: 'var(--font-jetbrains-mono), "JetBrains Mono", ui-monospace, monospace',
        fontSize: 13,
        lineHeight: 22,
        padding: { top: 12, bottom: 12 },
        renderLineHighlight: readOnly ? 'none' : 'line',
        scrollbar: { vertical: 'auto', horizontal: 'auto', alwaysConsumeMouseWheel: false },
        overviewRulerLanes: 0,
        hideCursorInOverviewRuler: readOnly,
        glyphMargin: false,
        folding: false,
        ...(readOnly ? {} : { cursorBlinking: 'smooth' as const }),
      }}
    />
  );
}
