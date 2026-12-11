import { createFileRoute } from '@tanstack/react-router';

import { envConfigs } from '@/config';
import { llmsCurveLines, llmsPosts, llmsSiteLines } from '@/lib/llms';

/** llms.txt plus every curve and the text of database posts. */
export const Route = createFileRoute('/llms-full.txt')({
  server: {
    handlers: {
      GET: async () => {
        const { app_url, app_name } = envConfigs;
        const posts = await llmsPosts();

        const lines = [
          ...llmsSiteLines(app_url, app_name),
          ...llmsCurveLines(app_url),
        ];

        if (posts.length > 0) {
          lines.push('## Blog Posts', '');
          const { findPublishedBySlug } =
            await import('@/modules/posts/service').catch(() => ({
              findPublishedBySlug: null,
            }));
          for (const post of posts) {
            lines.push(`### ${post.title}`, '');
            lines.push(`URL: ${app_url}/blog/${post.slug}`);
            if (post.description)
              lines.push(`Description: ${post.description}`);
            lines.push('');
            if (post.source === 'db' && findPublishedBySlug) {
              const detail = await findPublishedBySlug(post.slug).catch(
                () => null
              );
              if (detail?.content) lines.push(detail.content, '');
            }
            lines.push('---', '');
          }
        }

        return new Response(lines.join('\n'), {
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      },
    },
  },
});
