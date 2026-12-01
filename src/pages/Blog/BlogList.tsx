import { useState } from 'react';
import { Link } from 'react-router-dom';
import PaginationControls from '../../components/Shared/PaginationControls';
import { deleteBlogPost, duplicateBlogPost, loadBlogPosts, saveBlogPost } from '../../services/blogStore';
import type { BlogPost, BlogStatus } from '../../types/blog';
import { paginate } from '../../utils/pagination';
import { safeBlogImageUrl } from '../../utils/sanitizeBlog';

const errorMessage = (error: unknown) => error instanceof DOMException && error.name === 'QuotaExceededError'
  ? 'Browser storage is full. Free space and try again.'
  : error instanceof Error ? error.message : 'Unable to update blog posts.';

export default function BlogList() {
  const [data, setData] = useState<{ posts: BlogPost[]; error: string }>(() => {
    try { return { posts: loadBlogPosts(localStorage), error: '' }; }
    catch (error) { return { posts: [], error: errorMessage(error) }; }
  });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<BlogStatus | ''>('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const filtered = data.posts.filter(post => (!status || post.status === status) && `${post.title} ${post.slug} ${post.category} ${post.author}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => b.publishDate.localeCompare(a.publishDate) || a.title.localeCompare(b.title));
  const result = paginate(filtered, page, size);
  const action = (run: () => void) => {
    try { run(); setData({ posts: loadBlogPosts(localStorage), error: '' }); }
    catch (error) { setData(current => ({ ...current, error: errorMessage(error) })); }
  };
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-6">
      <div><h1 className="text-2xl font-bold">Blog posts</h1><p className="text-sm text-gray-500">Saved in this browser only; not shared with the customer site.</p></div>
      <Link to="/blog/edit/new" className="rounded-lg bg-primary-600 px-4 py-2 font-semibold text-white">Create post</Link>
    </header>
    {data.error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{data.error}</p>}
    <div className="flex flex-wrap gap-3 rounded-xl border bg-white p-4">
      <label className="text-sm">Search<input className="ml-2 rounded border p-2" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></label>
      <label className="text-sm">Status<select className="ml-2 rounded border p-2" value={status} onChange={event => { setStatus(event.target.value as BlogStatus | ''); setPage(1); }}><option value="">All statuses</option><option>Draft</option><option>Published</option><option>Archived</option></select></label>
      <Link to="/blog/categories" className="self-center text-sm text-primary-700 underline">Manage categories</Link>
    </div>
    <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm">
      <thead className="bg-gray-50"><tr>{['Cover', 'Title', 'Category', 'Publish date', 'Status', 'Actions'].map(label => <th className="p-3" key={label}>{label}</th>)}</tr></thead>
      <tbody>{result.items.map(post => <tr key={post.id} className="border-t">
        <td className="p-3">{safeBlogImageUrl(post.coverImage) && <img className="h-12 w-16 rounded object-cover" src={safeBlogImageUrl(post.coverImage)} alt={post.coverAlt} />}</td>
        <td className="p-3"><Link className="font-semibold text-primary-700 underline" to={`/blog/edit/${encodeURIComponent(post.id)}`}>{post.title || 'Untitled'}</Link><p className="text-xs text-gray-500">{post.slug}</p></td>
        <td className="p-3">{post.category}</td><td className="p-3">{post.publishDate}</td><td className="p-3">{post.status}</td>
        <td className="space-x-3 p-3">
          <button type="button" className="underline" onClick={() => action(() => duplicateBlogPost(localStorage, post.id, crypto.randomUUID()))}>Duplicate</button>
          {post.status !== 'Archived' && <button type="button" className="underline" onClick={() => action(() => saveBlogPost(localStorage, { ...post, status: 'Archived' }))}>Archive</button>}
          <button type="button" className="text-red-700 underline" onClick={() => { if (window.confirm(`Delete "${post.title}"?`)) action(() => deleteBlogPost(localStorage, post.id)); }}>Delete</button>
        </td>
      </tr>)}</tbody>
    </table>{!result.totalCount && <p className="p-4" role="status">No posts match these filters.</p>}</div>
    {result.totalCount > 0 && <PaginationControls currentPage={result.currentPage} pageCount={result.pageCount} totalCount={result.totalCount} pageSize={size} onPageChange={setPage} onPageSizeChange={value => { setSize(value); setPage(1); }} />}
  </div>;
}
