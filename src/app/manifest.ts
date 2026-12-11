import type { MetadataRoute } from 'next';
import { PROJECT_DESCRIPTION, PROJECT_TITLE } from '@/lib/project-info';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: PROJECT_TITLE,
    short_name: 'Git for Prompts',
    description: PROJECT_DESCRIPTION,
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
