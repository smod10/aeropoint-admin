import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PaginationControls from '../../components/Shared/PaginationControls';
import { paginate } from '../../utils/pagination';
import { deletePackageDeal, duplicatePackageDeal, getPackageDeals, packageDealIssues, updatePackageDeal } from '../../services/packageDealsService';
import type { PackageDeal, PackageDealStatus } from '../../types/packageDeal';

const statuses: PackageDealStatus[] = ['Draft', 'Active', 'Paused', 'Expired'];
const errorText = (error: unknown) => error instanceof DOMException && error.name === 'QuotaExceededError'
  ? 'Browser storage is full. No changes were saved.' : error instanceof Error ? error.message : 'Unable to update package deals.';

export default function PackageDealsList() {
  const navigate = useNavigate();
  const [initial] = useState(() => {
    try { return { deals: getPackageDeals(), error: '' }; }
    catch (error) { return { deals: [], error: errorText(error) }; }
  });
  const [deals, setDeals] = useState(initial.deals);
  const [error, setError] = useState(initial.error);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<PackageDealStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const filtered = useMemo(() => deals.filter(deal =>
    (status === 'all' || deal.status === status) &&
    `${deal.title} ${deal.description} ${deal.destination}`.toLowerCase().includes(query.toLowerCase())), [deals, query, status]);
  const result = paginate(filtered, page, pageSize);
  const perform = (action: () => void) => {
    try { action(); setDeals(getPackageDeals()); setError(''); }
    catch (cause) { setError(errorText(cause)); }
  };
  const toggle = (deal: PackageDeal) => perform(() => { updatePackageDeal(deal.id, { status: deal.status === 'Paused' ? 'Active' : 'Paused' }); });

  return <div className="space-y-6">
    <div role="alert">{error && <p className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}</div>
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div><h1 className="text-2xl font-bold">Package Deals</h1><p className="text-sm text-gray-600">Create and manage special tour offers</p></div><button className="rounded-lg bg-primary-600 px-4 py-2 text-white" onClick={() => navigate('/packages/deals/new')}>New Deal</button></div>
    <div className="flex flex-col gap-4 sm:flex-row"><label className="flex-1 text-sm">Search<input className="mt-1 w-full rounded-lg border p-2" value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} placeholder="Search title, description or destination" /></label><label className="text-sm">Status<select className="mt-1 block w-full rounded-lg border p-2" value={status} onChange={event => { setStatus(event.target.value as PackageDealStatus | 'all'); setPage(1); }}><option value="all">All statuses</option>{statuses.map(item => <option key={item}>{item}</option>)}</select></label></div>
    <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm"><thead className="bg-gray-50"><tr>{['Title', 'Destination', 'Status', 'Departures', 'Actions'].map(item => <th className="p-4" key={item}>{item}</th>)}</tr></thead><tbody>{result.items.length === 0 ? <tr><td className="p-6 text-center text-gray-500" colSpan={5}>No package deals found</td></tr> : result.items.map(deal => <tr key={deal.id} className="border-t"><td className="p-4"><span className="font-semibold">{deal.title || 'Untitled deal'}</span>{packageDealIssues(deal).missing.length > 0 && <p className="text-amber-700">Missing details: {packageDealIssues(deal).missing.join(', ')}</p>}</td><td className="p-4">{deal.destination || '—'}</td><td className="p-4">{deal.status}</td><td className="p-4">{deal.schedule.dateRangeStart || '—'} to {deal.schedule.dateRangeEnd || '—'}</td><td className="p-4"><div className="flex flex-wrap gap-3"><button className="text-primary-700" onClick={() => navigate(`/packages/deals/${deal.id}/edit`)}>Edit</button>{(deal.status === 'Active' || deal.status === 'Paused') && <button className="text-primary-700" onClick={() => toggle(deal)}>{deal.status === 'Active' ? 'Pause' : 'Resume'}</button>}<button className="text-primary-700" onClick={() => perform(() => { duplicatePackageDeal(deal.id); })}>Duplicate</button><button className="text-red-700" onClick={() => { if (window.confirm('Delete this package deal? This cannot be undone.')) perform(() => deletePackageDeal(deal.id)); }}>Delete</button></div></td></tr>)}</tbody></table></div>
    <PaginationControls currentPage={result.currentPage} pageCount={result.pageCount} totalCount={filtered.length} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={size => { setPageSize(size); setPage(1); }} />
  </div>;
}
