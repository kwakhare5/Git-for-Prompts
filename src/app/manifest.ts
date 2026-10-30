import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Git for Prompts · Prompt Version Control & Honest Evals',
    short_name: 'Git for Prompts',
    description: 'Version AI prompts, run repeat evaluations, check AI judge agreement, and bisect regressions.',
    start_url: '/',
    display: 'standalone',
    background_color: '#09090b',
    theme_color: '#09090b',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  };
}
