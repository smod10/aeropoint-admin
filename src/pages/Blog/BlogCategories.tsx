import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { loadBlogCategories, saveBlogCategories } from '../../services/blogStore';

export default function BlogCategories() {
  const [state, setState] = useState<{ categories: string[]; error: string }>(() => {
    try { return { categories: loadBlogCategories(localStorage), error: '' }; }
    catch (error) { return { categories: [], error: error instanceof Error ? error.message : 'Unable to load categories.' }; }
  });
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string>();
  const update = (categories: string[]) => {
    try { saveBlogCategories(localStorage, categories); setState({ categories: loadBlogCategories(localStorage), error: '' }); setName(''); setEditing(undefined); }
    catch (error) { setState(current => ({ ...current, error: error instanceof DOMException && error.name === 'QuotaExceededError' ? 'Browser storage is full. Your edits are still open.' : error instanceof Error ? error.message : 'Unable to save categories.' })); }
  };
  const submit = (event: FormEvent) => { event.preventDefault(); update(editing ? state.categories.map(item => item === editing ? name : item) : [...state.categories, name]); };
  return <div className="mx-auto max-w-3xl space-y-5">
    <Link to="/blog" className="text-primary-700 underline">Back to blog posts</Link>
    <h1 className="text-2xl font-bold">Blog categories</h1>
    <p className="text-sm text-gray-600">Categories in use cannot be renamed or deleted. Changes are stored in this browser only.</p>
    {state.error && <p role="alert" className="rounded bg-red-50 p-3 text-red-800">{state.error}</p>}
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4">
      <label className="text-sm">Category name<input required value={name} onChange={event => setName(event.target.value)} className="ml-2 rounded border p-2" /></label>
      <button className="rounded bg-primary-600 px-4 py-2 text-white">{editing ? 'Save category' : 'Add category'}</button>
      {editing && <button type="button" onClick={() => { setEditing(undefined); setName(''); }}>Cancel</button>}
    </form>
    <ul className="divide-y rounded-xl border bg-white">{state.categories.map(category => <li key={category} className="flex items-center justify-between gap-3 p-4">
      <span>{category}</span><span className="space-x-3"><button className="underline" onClick={() => { setEditing(category); setName(category); }}>Edit</button><button className="text-red-700 underline" onClick={() => update(state.categories.filter(item => item !== category))}>Delete</button></span>
    </li>)}</ul>
  </div>;
}
