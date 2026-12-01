import { blogSeeds, blogSeedCategories } from '../seeds/blogSeeds';
import { readSeededDeals, writeSeededDeals } from '../seeds/seedStorage';
import type { BlogPost } from '../types/blog';

export const blogStorageKey = 'aeropoint-blog-posts';
export const blogCategoriesKey = 'aeropoint-blog-categories';
export const slugifyBlog = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const validSlug = (slug: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
const validDate = (date: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
};
export const loadBlogPosts = (storage: Storage): BlogPost[] => readSeededDeals(storage, blogStorageKey, blogSeeds);
export const publishedBlogPosts = (posts: readonly BlogPost[]) => posts.filter(post => post.status === 'Published').sort((a, b) => b.publishDate.localeCompare(a.publishDate) || a.title.localeCompare(b.title));
export function resolveBlogPost(posts: readonly BlogPost[], slug: string) {
  const post = posts.find(item => item.status === 'Published' && (item.slug === slug || item.publishedSlugs.includes(slug)));
  return post ? { post, redirect: post.slug !== slug } : undefined;
}
export function uniqueBlogSlug(title: string, posts: readonly BlogPost[], exceptId = ''): string {
  const base = slugifyBlog(title) || 'post';
  const used = new Set(posts.filter(post => post.id !== exceptId).flatMap(post => [post.slug, ...post.publishedSlugs]));
  let slug = base;
  for (let suffix = 2; used.has(slug); suffix++) slug = `${base}-${suffix}`;
  return slug;
}
export function blogPublishIssues(post: BlogPost): string[] {
  return [
    !post.title.trim() && 'Title', !validSlug(post.slug) && 'Valid slug', !post.excerpt.trim() && 'Excerpt',
    !post.body.trim() && 'Body', !post.coverImage.trim() && 'Cover image', !post.coverAlt.trim() && 'Cover image alt text',
    !validDate(post.publishDate) && 'Valid publish date',
  ].filter((value): value is string => Boolean(value));
}
export function saveBlogPost(storage: Storage, post: BlogPost): void {
  const posts = loadBlogPosts(storage);
  const previous = posts.find(item => item.id === post.id);
  if (!validSlug(post.slug)) throw new Error('Enter a valid slug using lowercase letters, numbers and hyphens.');
  if (posts.some(item => item.id !== post.id && (item.slug === post.slug || item.publishedSlugs.includes(post.slug)))) throw new Error('This slug is already in use or reserved by a published post.');
  if (post.status === 'Published') {
    const issues = blogPublishIssues(post);
    if (issues.length) throw new Error(`To publish, complete: ${issues.join(', ')}.`);
  }
  const publishedSlugs = [...new Set([...(previous?.publishedSlugs ?? []), ...(post.status === 'Published' ? [post.slug] : [])])];
  const saved = { ...post, publishedSlugs };
  writeSeededDeals(storage, blogStorageKey, blogSeeds, previous ? posts.map(item => item.id === post.id ? saved : item) : [saved, ...posts]);
}
export function deleteBlogPost(storage: Storage, id: string): void {
  const posts = loadBlogPosts(storage);
  if (!posts.some(post => post.id === id)) throw new Error('Post not found.');
  writeSeededDeals(storage, blogStorageKey, blogSeeds, posts.filter(post => post.id !== id));
}
export function duplicateBlogPost(storage: Storage, id: string, newId: string): void {
  const posts = loadBlogPosts(storage);
  const post = posts.find(item => item.id === id);
  if (!post) throw new Error('Post not found.');
  if (posts.some(item => item.id === newId)) throw new Error('Post ID already exists.');
  const title = `${post.title} copy`;
  saveBlogPost(storage, { ...post, id: newId, title, slug: uniqueBlogSlug(title, posts), status: 'Draft', publishedSlugs: [], isSeed: false });
}
export function loadBlogCategories(storage: Storage): string[] {
  const raw = storage.getItem(blogCategoriesKey);
  if (!raw) return [...new Set(blogSeedCategories)];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value) || !value.every(item => typeof item === 'string')) throw new Error('Blog categories storage is invalid.');
  return value;
}
export function saveBlogCategories(storage: Storage, categories: string[]): void {
  const cleaned = categories.map(item => item.trim());
  if (cleaned.some(item => !item) || new Set(cleaned.map(item => item.toLowerCase())).size !== cleaned.length) throw new Error('Category names must be non-empty and unique.');
  const used = new Set(loadBlogPosts(storage).map(post => post.category).filter(Boolean));
  if ([...used].some(category => !cleaned.includes(category))) throw new Error('A category in use by a post cannot be removed or renamed.');
  storage.setItem(blogCategoriesKey, JSON.stringify(cleaned));
}
