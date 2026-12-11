import type { MetadataRoute } from 'next';
import { PROJECT_URL } from '@/lib/project-info';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: PROJECT_URL }];
}
