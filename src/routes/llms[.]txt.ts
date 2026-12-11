import { createFileRoute } from '@tanstack/react-router';

import { envConfigs } from '@/config';
import { llmsPosts, llmsSiteLines } from '@/lib/llms';

export const Route = createFileRoute('/llms.txt')({
  server: {
    handlers: {
      GET: async () => {
        const { app_url, app_name } = envConfigs;
        const posts = await llmsPosts();

        const lines = llmsSiteLines(app_url, app_name);
        if (posts.length > 0) {
          lines.push(
            '## Blog Posts',
            '',
            ...posts.map(
              (post) =>
                `- [${post.title}](${app_url}/blog/${post.slug}): ${post.description}`
            ),
            ''
          );
        }

        return new Response(lines.join('\n'), {
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      },
    },
  },
});
