import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, Edit2, Trash2, Pause, Play, AlertTriangle, Copy } from 'lucide-react';
import { paginate } from '../../utils/pagination';
import PaginationControls from '../../components/Shared/PaginationControls';
import { getHotelDeals, getMissingHotelDealDetails, deleteHotelDeal, duplicateHotelDeal, updateHotelDeal, type HotelDeal, type HotelDealStatus } from '../../services/hotelDealsService';

const statuses: HotelDealStatus[] = ['Draft', 'Active', 'Paused', 'Expired'];

export default function HotelDealsList() {
  const navigate = useNavigate();
  const [initial] = useState(() => {
    try { return { deals: getHotelDeals(), error: '' }; }
    catch (error) { return { deals: [], error: error instanceof Error ? error.message : 'Unable to load hotel deals.' }; }
  });
  const [deals, setDeals] = useState(initial.deals);
  const [error, setError] = useState(initial.error);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<HotelDealStatus | 'all'>('all');
  const [rowsPerPage, setRowsPerPage] = useState(() => {
    const stored = Number(localStorage.getItem('aeropoint-hotel-deals-page-size'));
    return [10, 25, 50, 100].includes(stored) ? stored : 10;
  });
  const [currentPage, setCurrentPage] = useState(1);

  const filtered = useMemo(() => {
    return deals.filter(deal => {
      const matchesSearch = deal.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                           deal.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
                           deal.hotel.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = statusFilter === 'all' || deal.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [deals, searchQuery, statusFilter]);

  const paginationResult = paginate(filtered, currentPage, rowsPerPage);

  const handleDelete = (id: string) => {
    if (!confirm('Delete this hotel deal? This cannot be undone.')) return;
    try { deleteHotelDeal(id); setDeals(getHotelDeals()); setError(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not delete the deal.'); }
  };

  const handleDuplicate = (id: string) => {
    try { duplicateHotelDeal(id); setDeals(getHotelDeals()); setError(''); }
    catch (cause) { setError(cause instanceof DOMException && cause.name === 'QuotaExceededError' ? 'Browser storage is full. The deal was not duplicated.' : cause instanceof Error ? cause.message : 'Could not duplicate the deal.'); }
  };

  const handleTogglePause = (deal: HotelDeal) => {
    const newStatus = deal.status === 'Paused' ? 'Active' : 'Paused';
    if (deal.status === 'Draft' || deal.status === 'Expired') {
      alert(`Cannot change status from ${deal.status}`);
      return;
    }
    try { updateHotelDeal(deal.id, { status: newStatus }); setDeals(getHotelDeals()); setError(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not change the deal status.'); }
  };

  const getStatusBadge = (status: HotelDealStatus) => {
    const styles: Record<HotelDealStatus, string> = {
      Draft: 'bg-slate-100 text-slate-700',
      Active: 'bg-emerald-100 text-emerald-700',
      Paused: 'bg-amber-100 text-amber-700',
      Expired: 'bg-red-100 text-red-700',
    };
    return styles[status];
  };

  const getMissingWarning = (deal: HotelDeal): string | null => {
    if (deal.status !== 'Draft') return null;
    return getMissingHotelDealDetails(deal)[0] ?? null;
  };

  return (
    <div className="space-y-6">
      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Hotel Deals</h1>
          <p className="text-sm text-gray-600 mt-1">Create and manage special hotel offers</p>
        </div>
        <button
          onClick={() => navigate('/hotels/deals/new')}
          className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg font-medium transition-colors"
        >
          <Plus size={20} /> New Deal
        </button>
      </div>

      {/* Search and Filter */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1 relative">
          <Search size={20} className="absolute left-3 top-3 text-gray-400" />
          <input
            type="text"
            placeholder="Search by title or description..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-gray-200 bg-white text-sm text-gray-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as HotelDealStatus | 'all');
            setCurrentPage(1);
          }}
          className="px-4 py-2 rounded-lg border border-gray-200 bg-white text-sm text-gray-800 outline-none focus:border-primary-500"
        >
          <option value="all">All Status</option>
          {statuses.map(status => (
            <option key={status} value={status}>{status}</option>
          ))}
        </select>
      </div>

      {/* Deals Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Title</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Hotel</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Type</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Status</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Dates</th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {paginationResult.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-gray-500">
                    No hotel deals found
                  </td>
                </tr>
              ) : (
                paginationResult.items.map(deal => {
                  const warning = getMissingWarning(deal);
                  return (
                    <tr key={deal.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-start gap-3">
                          {deal.hotel.photos.find(photo => photo.id === deal.hotel.coverPhotoId) ? (
                            <img src={deal.hotel.photos.find(photo => photo.id === deal.hotel.coverPhotoId)?.src} alt={deal.hotel.name} className="w-10 h-10 rounded object-cover shrink-0" />
                          ) : (
                            <div className="w-10 h-10 rounded bg-gray-200 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-gray-900 truncate">{deal.title}</p>
                            <p className="text-xs text-gray-500 truncate">{deal.description}</p>
                            {warning && (
                              <div className="flex items-center gap-1 mt-1 text-xs text-amber-600">
                                <AlertTriangle size={14} /> {warning}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-700">{deal.hotel.name || '—'}</td>
                      <td className="px-6 py-4 text-sm text-gray-700 capitalize">{deal.dealType.replace('-', ' ')}</td>
                      <td className="px-6 py-4">
                        <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${getStatusBadge(deal.status)}`}>
                          {deal.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-700">
                        <div>{deal.schedule.dateRangeStart}</div>
                        <div className="text-xs text-gray-500">to {deal.schedule.dateRangeEnd}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => navigate(`/hotels/deals/${deal.id}/edit`)}
                            title="Edit deal"
                            className="inline-flex items-center justify-center w-8 h-8 rounded hover:bg-gray-100 text-gray-600 hover:text-gray-900 transition-colors"
                          >
                            <Edit2 size={16} />
                          </button>
                          {deal.status !== 'Draft' && deal.status !== 'Expired' && (
                            <button
                              onClick={() => handleTogglePause(deal)}
                              title={deal.status === 'Paused' ? 'Resume' : 'Pause'}
                              className="inline-flex items-center justify-center w-8 h-8 rounded hover:bg-gray-100 text-gray-600 hover:text-gray-900 transition-colors"
                            >
                              {deal.status === 'Paused' ? <Play size={16} /> : <Pause size={16} />}
                            </button>
                          )}
                          <button
                            onClick={() => handleDuplicate(deal.id)}
                            title="Duplicate deal"
                            className="inline-flex items-center justify-center w-8 h-8 rounded hover:bg-gray-100 text-gray-600 hover:text-gray-900 transition-colors"
                          >
                            <Copy size={16} />
                          </button>
                          <button
                            onClick={() => handleDelete(deal.id)}
                            title="Delete deal"
                            className="inline-flex items-center justify-center w-8 h-8 rounded hover:bg-red-50 text-gray-600 hover:text-red-600 transition-colors"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      <PaginationControls
        currentPage={paginationResult.currentPage}
        pageCount={paginationResult.pageCount}
        totalCount={filtered.length}
        pageSize={rowsPerPage}
        onPageChange={setCurrentPage}
        onPageSizeChange={(size) => {
          setRowsPerPage(size);
          setCurrentPage(1);
          try { localStorage.setItem('aeropoint-hotel-deals-page-size', String(size)); }
          catch { setError('Could not save your rows-per-page preference in browser storage.'); }
        }}
      />
    </div>
  );
}
