export type PackageBookingStatus = 'Pending confirmation' | 'Confirmed' | 'Balance due' | 'Completed' | 'Cancelled';
export type PackageDealBooking = {
  id: string; dealId: string; dealType: 'package'; dealTitle: string;
  customerName: string; email: string; phone: string; travellers: string[];
  departure: string; allocation: string; currency: 'NGN'; total: number;
  deposit: number; balanceDueDate: string; paymentStatus: 'Pending' | 'Part paid' | 'Paid';
  status: PackageBookingStatus; createdAt: string;
};

const bookings: PackageDealBooking[] = [
  { id: 'PDB-001', dealId: 'package-zanzibar', dealType: 'package', dealTitle: 'Zanzibar Island Discovery', customerName: 'Kemi Okoro', email: 'kemi.okoro@example.com', phone: 'Not provided', travellers: ['Kemi Okoro', 'Tunde Okoro'], departure: '2027-04-03', allocation: '2 adults in a twin room', currency: 'NGN', total: 1800000, deposit: 360000, balanceDueDate: '2027-02-17', paymentStatus: 'Pending', status: 'Pending confirmation', createdAt: '2026-11-20T10:00:00Z' },
  { id: 'PDB-002', dealId: 'seed-package-dubai', dealType: 'package', dealTitle: 'Dubai City Discovery', customerName: 'Bisi Lawal', email: 'bisi.lawal@example.com', phone: 'Not provided', travellers: ['Bisi Lawal'], departure: '2027-04-10', allocation: '1 adult in a single room', currency: 'NGN', total: 1365000, deposit: 273000, balanceDueDate: '2027-02-24', paymentStatus: 'Part paid', status: 'Confirmed', createdAt: '2026-11-19T10:00:00Z' },
  { id: 'PDB-003', dealId: 'seed-package-paris', dealType: 'package', dealTitle: 'Paris Neighbourhoods', customerName: 'Sola Bello', email: 'sola.bello@example.com', phone: 'Not provided', travellers: ['Sola Bello', 'Lara Bello'], departure: '2027-04-17', allocation: '2 adults in a twin room', currency: 'NGN', total: 2800000, deposit: 560000, balanceDueDate: '2027-03-03', paymentStatus: 'Part paid', status: 'Balance due', createdAt: '2026-11-18T10:00:00Z' },
  { id: 'PDB-004', dealId: 'seed-package-bali', dealType: 'package', dealTitle: 'Bali Coast and Culture', customerName: 'Nneka Obi', email: 'nneka.obi@example.com', phone: 'Not provided', travellers: ['Nneka Obi'], departure: '2026-10-10', allocation: '1 adult in a single room', currency: 'NGN', total: 1885000, deposit: 377000, balanceDueDate: '2026-08-26', paymentStatus: 'Paid', status: 'Completed', createdAt: '2026-07-01T10:00:00Z' },
  { id: 'PDB-005', dealId: 'seed-package-maldives', dealType: 'package', dealTitle: 'Atoll Island Break', customerName: 'Femi Akin', email: 'femi.akin@example.com', phone: 'Not provided', travellers: ['Femi Akin'], departure: '2027-05-01', allocation: '1 adult in a single room', currency: 'NGN', total: 3120000, deposit: 624000, balanceDueDate: '2027-03-17', paymentStatus: 'Pending', status: 'Cancelled', createdAt: '2026-11-17T10:00:00Z' },
];

export function getPackageDealBookings(): readonly PackageDealBooking[] {
  return bookings;
}
