import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save, AlertTriangle, ChevronRight } from 'lucide-react';
import { getHotelDeals, saveHotelDeal, updateHotelDeal, blankDraft, getMissingHotelDealDetails, type HotelDealDraft, type HotelDealStatus } from '../../services/hotelDealsService';

const statuses: HotelDealStatus[] = ['Draft', 'Active', 'Paused', 'Expired'];
const mealPlans = ['room-only', 'breakfast', 'half-board', 'full-board'];
const occupancies = ['single', 'double', 'extra-adult', 'child'];
const currencies = ['NGN', 'USD', 'GBP', 'EUR'];

const inputClass = 'mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100';
const labelClass = 'block text-xs font-medium text-gray-600';

export default function HotelDealEdit() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isNew = id === 'new';

  const [step, setStep] = useState(1);
  const [deal, setDeal] = useState<HotelDealDraft>(() => {
    if (isNew) return blankDraft();
    const deals = getHotelDeals();
    const existing = deals.find(d => d.id === id);
    if (!existing) return blankDraft();
    const { id: _, createdAt: __, updatedAt: ___, ...draft } = existing;
    return draft;
  });

  const handleSave = async () => {
    const missing = getMissingHotelDealDetails(deal);
    if (deal.status === 'Active' && missing.length > 0) {
      alert(`Cannot set status to Active. Missing: ${missing.join(', ')}`);
      return;
    }

    if (isNew) {
      const saved = saveHotelDeal(deal);
      navigate(`/hotels/deals/${saved.id}/edit`, { replace: true });
    } else {
      updateHotelDeal(id!, deal);
      alert('Hotel deal saved successfully');
    }
  };

  const handleImageUpload = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      alert('Image must be under 2 MB');
      return;
    }

    const image = await createImageBitmap(file);
    try {
      let scale = Math.min(1, 1600 / Math.max(image.width, image.height));
      let quality = 0.82;
      let blob: Blob | null = null;

      for (let attempt = 0; attempt < 5; attempt += 1) {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (!blob) throw new Error('Unable to process image');
        if (blob.size <= 1024 * 1024) break;
        scale *= 0.8;
        quality = Math.max(0.5, quality - 0.08);
      }

      if (!blob || blob.size > 1024 * 1024) throw new Error('Unable to compress below 1 MB');

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Read failed'));
        reader.onerror = () => reject(new Error('Read failed'));
        reader.readAsDataURL(blob);
      });

      setDeal(d => ({ ...d, image: dataUrl }));
    } finally {
      image.close();
    }
  };

  const missing = deal.status === 'Active' ? getMissingHotelDealDetails(deal) : [];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate('/hotels/deals')}
          className="inline-flex items-center justify-center w-10 h-10 rounded-lg hover:bg-gray-100 text-gray-600"
        >
          <ArrowLeft size={20} />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{isNew ? 'New Hotel Deal' : 'Edit Hotel Deal'}</h1>
          <p className="text-sm text-gray-600 mt-1">Step {step} of 7</p>
        </div>
      </div>

      {/* Activation Warning */}
      {deal.status === 'Active' && missing.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex gap-3">
          <AlertTriangle size={20} className="text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-red-900">Cannot activate deal</p>
            <p className="text-sm text-red-800 mt-1">Complete these required fields: {missing.join(', ')}</p>
          </div>
        </div>
      )}

      {/* Form */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6 space-y-6">
        {/* Step 1: Basic Info */}
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">Basic Information</h2>

            <div>
              <label className={labelClass}>Hotel *</label>
              <input
                type="text"
                placeholder="Enter or select hotel ID"
                value={deal.hotelId}
                onChange={(e) => setDeal(d => ({ ...d, hotelId: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Room Types *</label>
              <input
                type="text"
                placeholder="Comma-separated room type IDs"
                value={deal.roomTypeIds.join(', ')}
                onChange={(e) => setDeal(d => ({ ...d, roomTypeIds: e.target.value.split(',').map(s => s.trim()).filter(Boolean) }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Deal Title *</label>
              <input
                type="text"
                placeholder="e.g. 50% off stays in June"
                value={deal.title}
                onChange={(e) => setDeal(d => ({ ...d, title: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Description</label>
              <textarea
                placeholder="Short marketing description"
                value={deal.description}
                onChange={(e) => setDeal(d => ({ ...d, description: e.target.value }))}
                rows={3}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Deal Image * (max 2 MB)</label>
              {deal.image && (
                <div className="mb-2">
                  <img src={deal.image} alt="Deal preview" className="h-32 object-cover rounded-lg" />
                  <button
                    type="button"
                    onClick={() => setDeal(d => ({ ...d, image: '' }))}
                    className="mt-2 text-sm text-red-600 hover:text-red-700"
                  >
                    Remove image
                  </button>
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => e.target.files?.[0] && handleImageUpload(e.target.files[0])}
                className="block w-full text-sm text-gray-500 file:mr-4 file:px-4 file:py-2 file:rounded-lg file:border-0 file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100"
              />
            </div>

            <div>
              <label className={labelClass}>Image Alt Text *</label>
              <input
                type="text"
                placeholder="Descriptive text for accessibility"
                value={deal.imageAlt || ''}
                onChange={(e) => setDeal(d => ({ ...d, imageAlt: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>
        )}

        {/* Step 2: Deal Type */}
        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">Deal Type</h2>

            <div>
              <label className={labelClass}>Offer Type *</label>
              <select
                value={deal.dealType}
                onChange={(e) => setDeal(d => ({ ...d, dealType: e.target.value as any }))}
                className={inputClass}
              >
                <option value="percentage-off">Percentage Off</option>
                <option value="fixed-nightly-rate">Fixed Nightly Rate</option>
                <option value="free-nights">Free Nights (stay X, pay Y)</option>
                <option value="bundle">Bundle Offer</option>
              </select>
            </div>

            {deal.dealType === 'percentage-off' && (
              <div>
                <label className={labelClass}>Discount %</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={deal.discount || 0}
                  onChange={(e) => setDeal(d => ({ ...d, discount: Number(e.target.value) }))}
                  className={inputClass}
                />
              </div>
            )}

            {deal.dealType === 'free-nights' && (
              <p className="text-sm text-gray-600 bg-blue-50 border border-blue-200 rounded-lg p-3">
                Enter normal per-night rates in Step 3. The offer is "stay X nights, pay Y nights". System calculates total; free nights are the cheapest.
              </p>
            )}

            <p className="text-sm text-gray-600 mt-4">
              Detailed rate configuration will be set in Step 3.
            </p>
          </div>
        )}

        {/* Step 3: Rates */}
        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">Room Rates</h2>
            <p className="text-sm text-gray-600">Set nightly rates for each occupancy and meal plan combination. Blank = occupancy not offered.</p>

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="border border-gray-200 px-3 py-2 text-left font-medium text-gray-700">Occupancy</th>
                    {mealPlans.map(plan => (
                      <th key={plan} className="border border-gray-200 px-3 py-2 text-left font-medium text-gray-700 capitalize">
                        {plan.replace('-', ' ')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {occupancies.map(occ => (
                    <tr key={occ}>
                      <td className="border border-gray-200 px-3 py-2 font-medium text-gray-700 capitalize">{occ}</td>
                      {mealPlans.map(plan => {
                        const rate = deal.schedule.defaultRates.find(r => r.occupancy === occ && r.mealPlan === plan);
                        return (
                          <td key={`${occ}-${plan}`} className="border border-gray-200 px-3 py-2">
                            <input
                              type="number"
                              placeholder="—"
                              min="0"
                              value={rate?.pricePerNightNGN ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDeal(d => ({
                                  ...d,
                                  schedule: {
                                    ...d.schedule,
                                    defaultRates: d.schedule.defaultRates.map(r =>
                                      r.occupancy === occ && r.mealPlan === plan
                                        ? { ...r, pricePerNightNGN: val ? Number(val) : undefined }
                                        : r
                                    )
                                  }
                                }));
                              }}
                              className="w-full px-2 py-1 border border-gray-200 rounded text-sm focus:border-primary-500 outline-none"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Step 4: Stay Rules */}
        {step === 4 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">Stay Rules</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Valid Check-in Start *</label>
                <input
                  type="date"
                  value={deal.stayRules.validCheckInStartDate}
                  onChange={(e) => setDeal(d => ({ ...d, stayRules: { ...d.stayRules, validCheckInStartDate: e.target.value } }))}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Valid Check-in End *</label>
                <input
                  type="date"
                  value={deal.stayRules.validCheckInEndDate}
                  onChange={(e) => setDeal(d => ({ ...d, stayRules: { ...d.stayRules, validCheckInEndDate: e.target.value } }))}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Minimum Nights *</label>
                <input
                  type="number"
                  min="1"
                  value={deal.stayRules.minimumNights}
                  onChange={(e) => setDeal(d => ({ ...d, stayRules: { ...d.stayRules, minimumNights: Number(e.target.value) } }))}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Maximum Nights (optional)</label>
                <input
                  type="number"
                  min="1"
                  value={deal.stayRules.maximumNights ?? ''}
                  onChange={(e) => setDeal(d => ({ ...d, stayRules: { ...d.stayRules, maximumNights: e.target.value ? Number(e.target.value) : undefined } }))}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Book at Least (days in advance)</label>
                <input
                  type="number"
                  min="0"
                  value={deal.stayRules.bookAtLeastDaysInAdvance}
                  onChange={(e) => setDeal(d => ({ ...d, stayRules: { ...d.stayRules, bookAtLeastDaysInAdvance: Number(e.target.value) } }))}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Allowed Check-in Weekdays (optional)</label>
              <div className="flex gap-2 mt-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, i) => (
                  <label key={i} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deal.stayRules.allowedCheckInWeekdays?.includes(i) ?? true}
                      onChange={(e) => {
                        const current = deal.stayRules.allowedCheckInWeekdays || [0, 1, 2, 3, 4, 5, 6];
                        const updated = e.target.checked
                          ? [...new Set([...current, i])].sort()
                          : current.filter(d => d !== i);
                        setDeal(d => ({
                          ...d,
                          stayRules: { ...d.stayRules, allowedCheckInWeekdays: updated.length === 7 ? undefined : updated }
                        }));
                      }}
                      className="rounded border-gray-300"
                    />
                    <span className="text-sm text-gray-700">{day}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Step 5: Inclusions & Cancellation */}
        {step === 5 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">Inclusions & Cancellation</h2>

            <div>
              <label className={labelClass}>Inclusions (comma-separated)</label>
              <textarea
                placeholder="e.g. Breakfast, Airport transfer, Late checkout"
                value={deal.inclusions.map(i => i.name).join(', ')}
                onChange={(e) => {
                  const names = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
                  setDeal(d => ({
                    ...d,
                    inclusions: names.map(name => ({ name, included: true }))
                  }));
                }}
                rows={3}
                className={inputClass}
              />
            </div>

            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={deal.taxesAndFeesIncluded}
                onChange={(e) => setDeal(d => ({ ...d, taxesAndFeesIncluded: e.target.checked }))}
                id="taxes-included"
                className="rounded border-gray-300"
              />
              <label htmlFor="taxes-included" className="text-sm text-gray-700">Taxes & fees included in rates</label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Free Cancellation Until (days before arrival)</label>
                <input
                  type="number"
                  min="0"
                  value={deal.cancellationPolicy.freeUntilDaysBeforeArrival}
                  onChange={(e) => setDeal(d => ({
                    ...d,
                    cancellationPolicy: { ...d.cancellationPolicy, freeUntilDaysBeforeArrival: Number(e.target.value) }
                  }))}
                  className={inputClass}
                />
              </div>

              <div className="flex items-end gap-3">
                <div className="flex-1">
                  <input
                    type="checkbox"
                    checked={deal.cancellationPolicy.nonRefundableAfter}
                    onChange={(e) => setDeal(d => ({
                      ...d,
                      cancellationPolicy: { ...d.cancellationPolicy, nonRefundableAfter: e.target.checked }
                    }))}
                    id="non-refundable"
                    className="rounded border-gray-300"
                  />
                  <label htmlFor="non-refundable" className="text-sm text-gray-700 ml-2">Non-refundable after window</label>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 6: Schedule & Availability */}
        {step === 6 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">Schedule & Availability</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Availability Start *</label>
                <input
                  type="date"
                  value={deal.schedule.dateRangeStart}
                  onChange={(e) => setDeal(d => ({ ...d, schedule: { ...d.schedule, dateRangeStart: e.target.value } }))}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Availability End *</label>
                <input
                  type="date"
                  value={deal.schedule.dateRangeEnd}
                  onChange={(e) => setDeal(d => ({ ...d, schedule: { ...d.schedule, dateRangeEnd: e.target.value } }))}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Default Rooms Available Per Night</label>
                <input
                  type="number"
                  min="1"
                  value={deal.schedule.defaultRoomsAvailablePerNight}
                  onChange={(e) => setDeal(d => ({ ...d, schedule: { ...d.schedule, defaultRoomsAvailablePerNight: Number(e.target.value) } }))}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Sales Window Start *</label>
              <input
                type="date"
                value={deal.salesStartDate}
                onChange={(e) => setDeal(d => ({ ...d, salesStartDate: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Sales Window End *</label>
              <input
                type="date"
                value={deal.salesEndDate}
                onChange={(e) => setDeal(d => ({ ...d, salesEndDate: e.target.value }))}
                className={inputClass}
              />
            </div>

            <p className="text-sm text-gray-600 bg-blue-50 border border-blue-200 rounded-lg p-3">
              Exceptions (blackout dates, rate overrides) will be added in the next step.
            </p>
          </div>
        )}

        {/* Step 7: Sales & Display */}
        {step === 7 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">Sales & Display</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Currency</label>
                <select
                  value={deal.currency}
                  onChange={(e) => setDeal(d => ({ ...d, currency: e.target.value }))}
                  className={inputClass}
                >
                  {currencies.map(curr => (
                    <option key={curr} value={curr}>{curr}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass}>Display Order</label>
                <input
                  type="number"
                  value={deal.displayOrder}
                  onChange={(e) => setDeal(d => ({ ...d, displayOrder: Number(e.target.value) }))}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={deal.featured}
                onChange={(e) => setDeal(d => ({ ...d, featured: e.target.checked }))}
                id="featured"
                className="rounded border-gray-300"
              />
              <label htmlFor="featured" className="text-sm text-gray-700">Featured on homepage offers slider</label>
            </div>

            <div>
              <label className={labelClass}>Status *</label>
              <select
                value={deal.status}
                onChange={(e) => setDeal(d => ({ ...d, status: e.target.value as HotelDealStatus }))}
                className={inputClass}
              >
                {statuses.map(status => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
              {deal.status === 'Active' && missing.length > 0 && (
                <p className="text-xs text-red-600 mt-2">Cannot activate: {missing.join(', ')}</p>
              )}
            </div>

            <div>
              <label className={labelClass}>Internal Notes</label>
              <textarea
                placeholder="Admin-only notes (not shown to customers)"
                value={deal.internalNotes}
                onChange={(e) => setDeal(d => ({ ...d, internalNotes: e.target.value }))}
                rows={3}
                className={inputClass}
              />
            </div>
          </div>
        )}
      </div>

      {/* Navigation & Save */}
      <div className="flex gap-3 justify-between">
        <button
          onClick={() => navigate('/hotels/deals')}
          className="px-4 py-2 rounded-lg border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 transition-colors"
        >
          Cancel
        </button>

        <div className="flex gap-3">
          <button
            onClick={() => setStep(Math.max(1, step - 1))}
            disabled={step === 1}
            className="px-4 py-2 rounded-lg border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Previous
          </button>

          {step < 7 ? (
            <button
              onClick={() => setStep(step + 1)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-600 text-white font-medium hover:bg-primary-700 transition-colors"
            >
              Next <ChevronRight size={18} />
            </button>
          ) : (
            <button
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700 transition-colors"
            >
              <Save size={18} /> Save Deal
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
