import { ImageResponse } from 'next/og';

export const alt = 'Git for Prompts · Prompt version control and repeat evals';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          height: '100%',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#09090b',
          fontFamily: 'sans-serif',
          color: '#f4f4f5',
          padding: '64px 72px',
        }}
      >
        {/* Top Brand Row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '12px',
                backgroundColor: '#111113',
                border: '1px solid rgba(255,255,255,0.14)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg width="28" height="28" viewBox="0 0 32 32">
                <g
                  transform="translate(4, 4)"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="18" r="3" />
                  <circle cx="6" cy="6" r="3" />
                  <circle cx="18" cy="6" r="3" />
                  <path d="M18 9v2c0 1.7-1.3 3-3 3h-6c-1.7 0-3-1.3-3-3V9" />
                  <path d="M12 15V9" />
                </g>
              </svg>
            </div>
            <span style={{ fontSize: '28px', fontWeight: 700, color: '#f4f4f5' }}>
              Git for Prompts
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              backgroundColor: '#111113',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: '8px',
              padding: '8px 16px',
              fontSize: '20px',
              color: '#a1a1aa',
            }}
          >
            MIT Open Source
          </div>
        </div>

        {/* Center Headline & Semantic Chips */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <h1
            style={{
              fontSize: '64px',
              fontWeight: 700,
              letterSpacing: '-1.5px',
              margin: 0,
              color: '#f4f4f5',
              lineHeight: 1.08,
              maxWidth: '960px',
            }}
          >
            Prompt version control and repeat evals
          </h1>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <span
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                backgroundColor: 'rgba(40, 67, 112, 0.32)',
                border: '1px solid rgba(125, 162, 224, 0.35)',
                color: '#93c5fd',
                fontSize: '20px',
                fontWeight: 600,
              }}
            >
              Versioned Snapshots
            </span>
            <span
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                backgroundColor: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                color: '#6ee7b7',
                fontSize: '20px',
                fontWeight: 600,
              }}
            >
              Repeat-N Evals
            </span>
            <span
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                backgroundColor: 'rgba(249, 115, 22, 0.12)',
                border: '1px solid rgba(249, 115, 22, 0.3)',
                color: '#fdba74',
                fontSize: '20px',
                fontWeight: 600,
              }}
            >
              Judge Check
            </span>
            <span
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                backgroundColor: 'rgba(236, 72, 153, 0.12)',
                border: '1px solid rgba(236, 72, 153, 0.3)',
                color: '#f9a8d4',
                fontSize: '20px',
                fontWeight: 600,
              }}
            >
              Regression Bisect
            </span>
          </div>
        </div>

        {/* Bottom Command */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid rgba(255,255,255,0.1)',
            paddingTop: '24px',
          }}
        >
          <span
            style={{
              color: '#34d399',
              fontFamily: 'monospace',
              fontSize: '24px',
              fontWeight: 600,
            }}
          >
            $ npx gitforprompts init
          </span>
          <span style={{ color: '#fde047', fontSize: '20px', fontWeight: 500 }}>
            50/50 dev &amp; held-out split guard
          </span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
