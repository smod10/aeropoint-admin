import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, Edit2, Trash2, Pause, Play, AlertTriangle, Copy } from 'lucide-react';
import { paginate } from '../../utils/pagination';
import PaginationControls from '../../components/Shared/PaginationControls';
import { getHotelDeals, deleteHotelDeal, duplicateHotelDeal, updateHotelDeal, type HotelDeal, type HotelDealStatus } from '../../services/hotelDealsService';

const statuses: HotelDealStatus[] = ['Draft', 'Active', 'Paused', 'Expired'];

export default function HotelDealsList() {
  const navigate = useNavigate();
  const [deals, setDeals] = useState(() => getHotelDeals());
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<HotelDealStatus | 'all'>('all');
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const filtered = useMemo(() => {
    return deals.filter(deal => {
      const matchesSearch = deal.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                           deal.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = statusFilter === 'all' || deal.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [deals, searchQuery, statusFilter]);

  const paginationResult = paginate(filtered, currentPage, rowsPerPage);

  const handleDelete = (id: string) => {
    if (!confirm('Delete this hotel deal? This cannot be undone.')) return;
    deleteHotelDeal(id);
    setDeals(getHotelDeals());
  };

  const handleDuplicate = (id: string) => {
    duplicateHotelDeal(id);
    setDeals(getHotelDeals());
  };

  const handleTogglePause = (deal: HotelDeal) => {
    const newStatus = deal.status === 'Paused' ? 'Active' : 'Paused';
    if (deal.status === 'Draft' || deal.status === 'Expired') {
      alert(`Cannot change status from ${deal.status}`);
      return;
    }
    updateHotelDeal(deal.id, { status: newStatus });
    setDeals(getHotelDeals());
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
    if (!deal.image) return 'No image';
    if (!deal.hotelId) return 'No hotel';
    if (!deal.roomTypeIds.length) return 'No rooms';
    return null;
  };

  return (
    <div className="space-y-6">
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
                          {deal.image ? (
                            <img src={deal.image} alt={deal.title} className="w-10 h-10 rounded object-cover shrink-0" />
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
                      <td className="px-6 py-4 text-sm text-gray-700">{deal.hotelId || '—'}</td>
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
        currentPage={currentPage}
        pageCount={paginationResult.pageCount}
        totalCount={filtered.length}
        pageSize={rowsPerPage}
        onPageChange={setCurrentPage}
        onPageSizeChange={(size) => {
          setRowsPerPage(size);
          setCurrentPage(1);
        }}
      />
    </div>
  );
}
