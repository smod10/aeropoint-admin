import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { blogPublishIssues, loadBlogCategories, loadBlogPosts, saveBlogPost, uniqueBlogSlug } from '../../services/blogStore';
import { lagosToday } from '../../seeds/dealSeeds';
import type { BlogPost, BlogStatus } from '../../types/blog';
import { processImageFiles } from '../../utils/imageUpload';
import { safeBlogImageUrl, sanitizeBlogBody } from '../../utils/sanitizeBlog';

const input = 'mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm';
const blankPost = (): BlogPost => ({
  id: crypto.randomUUID(), title: '', slug: '', excerpt: '', body: '', coverImage: '', coverAlt: '',
  category: '', tags: [], author: '', publishDate: lagosToday(), status: 'Draft', seoTitle: '', seoDescription: '', publishedSlugs: [],
});

export default function BlogEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [initial] = useState(() => {
    try {
      const posts = loadBlogPosts(localStorage);
      const post = id === 'new' ? blankPost() : posts.find(item => item.id === id);
      return { posts, post, categories: loadBlogCategories(localStorage), error: post ? '' : 'Post not found.' };
    } catch (error) {
      return { posts: [], post: undefined, categories: [], error: error instanceof Error ? error.message : 'Unable to load post.' };
    }
  });
  const [post, setPost] = useState(initial.post);
  const [tags, setTags] = useState(initial.post?.tags.join(', ') ?? '');
  const [slugEdited, setSlugEdited] = useState(id !== 'new');
  const [error, setError] = useState(initial.error);
  const [uploading, setUploading] = useState(false);
  if (!post) return <div><p role="alert">{error}</p><Link className="underline" to="/blog">Back to blog posts</Link></div>;
  const current = post;
  const issues = blogPublishIssues(current);
  const sanitizedBody = sanitizeBlogBody(current.body);
  const cover = safeBlogImageUrl(current.coverImage);
  const update = (patch: Partial<BlogPost>) => setPost(previous => previous ? { ...previous, ...patch } : previous);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    try {
      if (current.status === 'Published' && (!sanitizedBody.replace(/<[^>]*>/g, '').trim() && !sanitizedBody.includes('<img '))) throw new Error('To publish, add visible body content.');
      if (current.status === 'Published' && !cover) throw new Error('To publish, choose a valid cover image.');
      saveBlogPost(localStorage, { ...current, tags: tags.split(',').map(tag => tag.trim()).filter(Boolean) });
      navigate('/blog');
    } catch (reason) {
      setError(reason instanceof DOMException && reason.name === 'QuotaExceededError' ? 'Browser storage is full. Your edits are still open; free space and try again.' : reason instanceof Error ? reason.message : 'Unable to save post.');
    }
  };
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const result = await processImageFiles([file]);
      if (result.errors.length) setError(result.errors.join(' '));
      else if (result.images[0]) { update({ coverImage: result.images[0].src }); setError(''); }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to process the image.');
    } finally { setUploading(false); }
  };
  return <form className="mx-auto max-w-6xl space-y-5 pb-10" onSubmit={submit}>
    <header><Link className="text-sm text-primary-700 underline" to="/blog">Back to blog posts</Link><h1 className="mt-2 text-2xl font-bold">{id === 'new' ? 'Create blog post' : 'Edit blog post'}</h1><p className="text-sm text-gray-600">Stored in this browser only; not shared with the customer site.</p></header>
    {error && <p role="alert" className="rounded bg-red-50 p-4 text-red-800">{error}</p>}
    {current.status === 'Published' && issues.length > 0 && <p role="status" className="rounded bg-amber-50 p-4">To publish, complete: {issues.join(', ')}.</p>}
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="space-y-4 rounded-xl border bg-white p-5">
        <label className="block text-sm font-medium">Title<input className={input} value={current.title} onChange={event => {
          const title = event.target.value;
          update({ title, ...(!slugEdited ? { slug: uniqueBlogSlug(title, initial.posts, current.id) } : {}) });
        }} /></label>
        <label className="block text-sm font-medium">Slug<input className={input} value={current.slug} onChange={event => { setSlugEdited(true); update({ slug: event.target.value }); }} /></label>
        <label className="block text-sm font-medium">Excerpt<textarea className={input} rows={3} value={current.excerpt} onChange={event => update({ excerpt: event.target.value })} /></label>
        <label className="block text-sm font-medium">Body (HTML)<textarea className={input} rows={14} value={current.body} onChange={event => update({ body: event.target.value })} /></label>
        <p className="text-xs text-gray-500">Headings, paragraphs, lists, links, bold, italic, images and quotes are supported. Other markup is removed from the preview and customer display.</p>
        <label className="block text-sm font-medium">Cover image (JPG, PNG or WebP, max 5 MB)<input type="file" accept="image/jpeg,image/png,image/webp" className={input} onChange={event => { void upload(event.target.files?.[0]); event.target.value = ''; }} /></label>
        <label className="block text-sm font-medium">Cover image alt text<input className={input} value={current.coverAlt} onChange={event => update({ coverAlt: event.target.value })} /></label>
        {cover && <button type="button" className="text-sm text-red-700 underline" onClick={() => update({ coverImage: '' })}>Remove cover image</button>}
        <label className="block text-sm font-medium">Category<select className={input} value={current.category} onChange={event => update({ category: event.target.value })}><option value="">Choose category</option>{initial.categories.map(category => <option key={category}>{category}</option>)}</select></label>
        <label className="block text-sm font-medium">Tags (comma-separated)<input className={input} value={tags} onChange={event => setTags(event.target.value)} /></label>
        <label className="block text-sm font-medium">Author name<input className={input} value={current.author} onChange={event => update({ author: event.target.value })} /></label>
        <label className="block text-sm font-medium">Publish date<input type="date" className={input} value={current.publishDate} onChange={event => update({ publishDate: event.target.value })} /></label>
        <label className="block text-sm font-medium">Status<select className={input} value={current.status} onChange={event => update({ status: event.target.value as BlogStatus })}><option>Draft</option><option>Published</option><option>Archived</option></select></label>
        <label className="block text-sm font-medium">SEO title<input className={input} value={current.seoTitle} onChange={event => update({ seoTitle: event.target.value })} /></label>
        <label className="block text-sm font-medium">SEO description<textarea className={input} rows={3} value={current.seoDescription} onChange={event => update({ seoDescription: event.target.value })} /></label>
        <button disabled={uploading} className="rounded-lg bg-primary-600 px-5 py-3 font-semibold text-white disabled:opacity-50">Save post</button>
      </section>
      <section className="rounded-xl border bg-white p-5">
        <h2 className="mb-4 text-lg font-bold">Customer preview</h2>
        <article className="space-y-4"><header className="rounded bg-blue-950 p-5 text-white"><p className="text-sm">{current.category}</p><h3 className="text-2xl font-bold">{current.title || 'Post title'}</h3><p>{current.excerpt}</p><p className="mt-2 text-sm">{current.author} · {current.publishDate}</p></header>
          {cover && <img src={cover} alt={current.coverAlt} className="aspect-video w-full rounded object-cover" />}
          <div className="space-y-4 text-gray-700" dangerouslySetInnerHTML={{ __html: sanitizedBody }} />
        </article>
      </section>
    </div>
  </form>;
}
