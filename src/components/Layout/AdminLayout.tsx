import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './sidebar';
import Header from './header';

export default function AdminLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [packageMobileMenuOpen, setPackageMobileMenuOpen] = useState(false);
  const isPackageDeals = useLocation().pathname.startsWith('/packages/deals');

  if (isPackageDeals) return (
    <div className="min-h-screen bg-[#f8fafc] font-sans flex">
      <div className="hidden sm:block"><Sidebar isExpanded={isSidebarOpen} toggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} /></div>
      {packageMobileMenuOpen && <div className="sm:hidden" onClick={event => { if ((event.target as HTMLElement).closest('a')) setPackageMobileMenuOpen(false); }}><Sidebar isExpanded toggleSidebar={() => setPackageMobileMenuOpen(false)} /><button className="fixed inset-y-0 left-64 right-0 z-40 bg-black/30" aria-label="Close navigation" onClick={() => setPackageMobileMenuOpen(false)} /></div>}
      <div className={`flex min-h-screen min-w-0 flex-1 flex-col ${isSidebarOpen ? 'sm:ml-64' : 'sm:ml-20'}`}>
        <div className="sm:hidden border-b bg-white p-3"><button className="rounded border px-3 py-2 text-sm" onClick={() => setPackageMobileMenuOpen(true)}>Open navigation</button></div>
        <div className="hidden sm:block"><Header /></div>
        <main className="min-w-0 flex-1 overflow-x-clip p-4 sm:p-8"><Outlet /></main>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f8fafc] font-sans flex">
      <Sidebar 
        isExpanded={isSidebarOpen} 
        toggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} 
      />
      <div className={`flex-1 flex flex-col min-h-screen min-w-0 transition-all duration-300 ${isSidebarOpen ? 'ml-64' : 'ml-20'}`}>
        <Header />
        <main className={`flex-1 p-8 min-w-0 overflow-x-clip ${isSidebarOpen ? '[--admin-sidebar-offset:16rem]' : '[--admin-sidebar-offset:5rem]'}`}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}