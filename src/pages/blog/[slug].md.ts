import { getCollection } from 'astro:content';
import { generateCanonicalUrl } from '../../utils/og-generator';
import { renderPostMarkdown } from '../../utils/post-markdown';
import { toBlogPostSlug } from '../../utils/blog-recommendations';

export const prerender = true;

export async function getStaticPaths() {
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  return posts.map((post) => ({
    params: { slug: toBlogPostSlug(post.id) },
    props: { post },
  }));
}

export async function GET({
  params,
  props,
  site,
}: {
  params: { slug: string };
  props: { post: Awaited<ReturnType<typeof getCollection<'blog'>>>[number] };
  site?: URL;
}) {
  const { post } = props;
  const siteBase = site?.toString() || 'https://piyushmehta.com';
  const canonicalUrl = generateCanonicalUrl(`/blog/${params.slug}`, siteBase);

  const markdown = renderPostMarkdown({
    slug: params.slug,
    title: post.data.title,
    description: post.data.description,
    date: post.data.date,
    updatedDate: post.data.updatedDate,
    author: post.data.author,
    tags: post.data.tags,
    body: post.body ?? '',
    canonicalUrl,
  });

  return new Response(markdown, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
    },
  });
}
