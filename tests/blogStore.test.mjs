import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { blogSeeds } from '../src/seeds/blogSeeds.ts';
import { blogPublishIssues, deleteBlogPost, duplicateBlogPost, loadBlogCategories, loadBlogPosts, publishedBlogPosts, resolveBlogPost, saveBlogCategories, saveBlogPost, uniqueBlogSlug } from '../src/services/blogStore.ts';

function storage() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
}

test('canonical blog model, seed data, store and sanitiser match in both apps', async () => {
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const sibling = path.join(path.dirname(root), path.basename(root) === 'aeropoint-admin' ? 'aeropoint-express' : 'aeropoint-admin');
  for (const parts of [['src', 'types', 'blog.ts'], ['src', 'seeds', 'blogSeeds.ts'], ['src', 'services', 'blogStore.ts'], ['src', 'utils', 'sanitizeBlog.ts'], ['tests', 'blogStore.test.mjs']]) {
    assert.deepEqual(await readFile(path.join(root, ...parts)), await readFile(path.join(sibling, ...parts)));
  }
});

test('only published posts are shown newest first; published slug changes redirect', () => {
  const s = storage();
  const original = loadBlogPosts(s)[0];
  saveBlogPost(s, { ...original, slug: 'new-slug' });
  let posts = loadBlogPosts(s);
  assert.equal(resolveBlogPost(posts, original.slug).post.slug, 'new-slug');
  assert.equal(resolveBlogPost(posts, original.slug).redirect, true);
  saveBlogPost(s, { ...posts[0], status: 'Archived' });
  posts = loadBlogPosts(s);
  assert.equal(resolveBlogPost(posts, original.slug), undefined);
  assert.ok(publishedBlogPosts(posts).every(post => post.status === 'Published'));
  assert.deepEqual(publishedBlogPosts(posts).map(post => post.publishDate), [...publishedBlogPosts(posts).map(post => post.publishDate)].sort().reverse());
  assert.throws(() => saveBlogPost(s, { ...blogSeeds[1], slug: original.slug }), /reserved/);
  saveBlogPost(s, { ...posts.find(post => post.id === original.id), status: 'Published' });
  assert.equal(resolveBlogPost(loadBlogPosts(s), original.slug).post.slug, 'new-slug');
});

test('publish validation, duplicates, categories and seed edits survive reload or deletion', () => {
  const s = storage();
  const original = blogSeeds[0];
  const incomplete = { ...original, id: 'new', slug: 'new', isSeed: false, title: '', excerpt: '', body: '', coverImage: '', coverAlt: '' };
  assert.deepEqual(blogPublishIssues(incomplete), ['Title', 'Excerpt', 'Body', 'Cover image', 'Cover image alt text']);
  assert.throws(() => saveBlogPost(s, incomplete), /To publish/);
  assert.throws(() => saveBlogPost(s, { ...original, publishDate: '2026-02-30' }), /publish date/);
  saveBlogPost(s, { ...incomplete, status: 'Draft' });
  duplicateBlogPost(s, original.id, 'copy');
  assert.throws(() => duplicateBlogPost(s, original.id, 'copy'), /ID already exists/);
  assert.equal(loadBlogPosts(s).find(post => post.id === 'copy').status, 'Draft');
  assert.notEqual(loadBlogPosts(s).find(post => post.id === 'copy').slug, original.slug);
  saveBlogPost(s, { ...original, title: 'Edited title' });
  assert.equal(loadBlogPosts(s).find(post => post.id === original.id).title, 'Edited title');
  deleteBlogPost(s, original.id);
  assert.equal(loadBlogPosts(s).some(post => post.id === original.id), false);
  assert.notEqual(uniqueBlogSlug(blogSeeds[1].title, loadBlogPosts(s)), blogSeeds[1].slug);
  const categories = loadBlogCategories(s);
  assert.throws(() => saveBlogCategories(s, categories.filter(category => category !== blogSeeds[1].category)), /in use/);
  saveBlogCategories(s, [...categories, 'New category']);
  assert.ok(loadBlogCategories(s).includes('New category'));
});

test('storage quota failures preserve existing posts', () => {
  const s = storage();
  const before = loadBlogPosts(s);
  s.setItem = () => { throw new DOMException('Storage full', 'QuotaExceededError'); };
  assert.throws(() => saveBlogPost(s, { ...before[0], title: 'Changed' }), /Storage full/);
  assert.deepEqual(loadBlogPosts(s), before);
});
