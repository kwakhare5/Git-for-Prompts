import type { MetadataRoute } from 'next';
import { PROJECT_URL } from '@/lib/project-info';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/sign-in',
          '/sign-up',
        ],
        disallow: ['/dashboard'],
      },
    ],
    sitemap: `${PROJECT_URL}/sitemap.xml`,
  };
}
