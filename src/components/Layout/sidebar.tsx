import { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, BookOpen, Plane, Building2, Package, 
  FileText, Users, PenTool, Image as ImageIcon, 
  BarChart3, Settings, LogOut, PanelLeftClose, 
  PanelLeftOpen, ChevronDown, ChevronRight
} from 'lucide-react';
import whiteLogo from '../../assets/aeropoint-express-logo-white.svg';
import whiteIcon from '../../assets/aeropoint-express-icon-square.png';

const navItems = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard },
  { 
    name: 'Bookings', 
    icon: BookOpen,
    subItems: [
      { name: 'All Bookings', path: '/bookings' },
      { name: 'Flights Bookings', path: '/bookings/type/flights' },
      { name: 'Deal Bookings', path: '/bookings/deals' },
      { name: 'Hotel Bookings', path: '/bookings/type/hotels' },
      { name: 'Tours Bookings', path: '/bookings/type/tours' },
      { name: 'Visa Bookings', path: '/bookings/type/visa' }
    ]
  },
  { 
    name: 'Users', 
    icon: Users,
    subItems: [
      { name: 'Customers', path: '/users' }
    ]
  },
  { 
    name: 'Flights', 
    icon: Plane,
    subItems: [
      { name: 'Airline Deals', path: '/flights/deals' },
      { name: 'Airlines', path: '/flights/airlines' },
      { name: 'Airports', path: '/flights/airports' }
    ]
  },
  { 
    name: 'Hotels',
    icon: Building2,
    subItems: [
      { name: 'Hotel Management', path: '/hotels' },
      { name: 'Hotel Deals', path: '/hotels/deals' },
      { name: 'Hotel Deal Bookings', path: '/hotels/deal-bookings' },
      { name: 'Hotel Settings', path: '/hotels/settings' },
      { name: 'Hotel Markup', path: '/hotels/markup' }
    ]
  },
  {
    name: 'Packages',
    icon: Package,
    subItems: [
      { name: 'Tour Management', path: '/packages' },
      { name: 'Package Deals', path: '/packages/deals' },
      { name: 'Tour Settings', path: '/packages/settings' },
    ],
  },
  {
    name: 'Umrah',
    icon: Package,
    subItems: [
      { name: 'Umrah Management', path: '/umrah' },
      { name: 'Umrah Settings', path: '/umrah/settings' },
    ],
  },
  { 
    name: 'Visa', 
    icon: FileText,
    subItems: [
      { name: 'All Visas', path: '/visa' },
      { name: 'Visa Settings', path: '/visa/settings' }
    ]
  },
  { 
    name: 'Blogs', 
    icon: PenTool,
    subItems: [
      { name: 'Blogs', path: '/blog' },
      { name: 'Blog Categories', path: '/blog/categories' }
    ]
  },
  { name: 'Media', path: '/media', icon: ImageIcon },
  { 
    name: 'Reports', 
    icon: BarChart3,
    subItems: [
      { name: 'Booking & Revenue', path: '/reports/bookings' }
    ]
  },
  { 
    name: 'Settings', 
    icon: Settings,
    subItems: [
      { name: 'General Settings', path: '/settings' },
      { name: 'Team & Roles', path: '/settings/team' },
      { name: 'Exchange Rates', path: '/settings/exchange-rates' },
      { name: 'Payment Gateways', path: '/payments' },
      { name: 'Modules', path: '/modules' }
    ]
  },
];

export default function Sidebar({ isExpanded, toggleSidebar }: { isExpanded: boolean, toggleSidebar: () => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  // Set initial active menu based on STRICT URL matching and enforce accordion behavior
  useEffect(() => {
    if (location.pathname === '/') {
      setOpenMenu(null);
      return;
    }

    const activeItem = navItems.find(item => 
      item.subItems && item.subItems.some(sub => {
        if (sub.path === '/') return location.pathname === '/';
        return location.pathname === sub.path || location.pathname.startsWith(`${sub.path}/`);
      })
    );
    if (activeItem) setOpenMenu(activeItem.name);
  }, [location.pathname]);

  const handleParentClick = (item: typeof navItems[0]) => {
    if (isExpanded) {
      if (openMenu === item.name) {
        setOpenMenu(null);
      } else {
        setOpenMenu(item.name);
        if (item.subItems && item.subItems.length > 0) {
          navigate(item.subItems[0].path);
        }
      }
    } else {
      if (item.subItems && item.subItems.length > 0) {
        navigate(item.subItems[0].path);
      }
    }
  };

  return (
    <aside className={`bg-sidebar text-white flex flex-col h-screen fixed left-0 top-0 overflow-y-visible transition-all duration-300 z-50 ${isExpanded ? 'w-64' : 'w-20'}`}>
      <div className={`flex items-center h-16 border-b border-white/15 ${isExpanded ? 'px-4 justify-between' : 'px-3 justify-between'}`}>
        <img
          src={isExpanded ? whiteLogo : whiteIcon}
          alt="Aeropoint Express Travel Ltd"
          className={isExpanded ? 'w-48 h-auto' : 'w-6 h-6 object-contain shrink-0'}
        />
        <button onClick={toggleSidebar} aria-label={isExpanded ? 'Collapse sidebar' : 'Expand sidebar'} className="w-8 h-8 flex items-center justify-center shrink-0 rounded-lg hover:bg-white/10 text-white/70 hover:text-white transition-colors">
          {isExpanded ? <PanelLeftClose size={20} /> : <PanelLeftOpen size={20} />}
        </button>
      </div>
      
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto overflow-x-visible hide-scrollbar">
        {navItems.map((item) => {
          // STRICT checking to prevent cross-contamination of active states
          const isActive = location.pathname === item.path || (item.subItems && item.subItems.some(sub => {
            if (sub.path === '/') return location.pathname === '/';
            return location.pathname === sub.path || location.pathname.startsWith(`${sub.path}/`);
          }));
          const isOpen = openMenu === item.name;

          return (
            <div key={item.name} className="relative group">
              {item.subItems ? (
                <button
                  onClick={() => handleParentClick(item)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg transition-colors ${
                    isActive ? 'bg-white/15 text-white' : 'hover:bg-white/10 hover:text-white'
                  } ${!isExpanded && 'justify-center'}`}
                >
                  <div className="flex items-center">
                    <item.icon size={20} className={`flex-shrink-0 ${isActive ? 'text-secondary-400' : ''}`} />
                    {isExpanded && <span className="ml-3 text-sm font-medium truncate">{item.name}</span>}
                  </div>
                  {isExpanded && (
                    isOpen ? <ChevronDown size={16} className="text-slate-500" /> : <ChevronRight size={16} className="text-slate-500" />
                  )}
                </button>
              ) : (
                <NavLink
                  to={item.path!}
                  end
                  className={({ isActive }) =>
                    `flex items-center px-3 py-2.5 rounded-lg transition-colors ${
                      isActive ? 'bg-secondary-500 text-white shadow-sm' : 'hover:bg-white/10 hover:text-white'
                    } ${!isExpanded && 'justify-center'}`
                  }
                >
                  <item.icon size={20} className="flex-shrink-0" />
                  {isExpanded && <span className="ml-3 text-sm font-medium truncate">{item.name}</span>}
                </NavLink>
              )}

              {isExpanded && item.subItems && isOpen && (
                <div className="mt-1 ml-4 pl-4 border-l border-slate-700 space-y-1 pb-2">
                  {item.subItems.map((sub) => (
                    <NavLink
                      key={sub.name}
                      to={sub.path}
                      end
                      className={({ isActive }) =>
                        `block px-3 py-2 text-sm rounded-lg transition-colors ${
                          isActive ? 'bg-secondary-500 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'
                        }`
                      }
                    >
                      {sub.name}
                    </NavLink>
                  ))}
                </div>
              )}

              {/* Tooltip/Flyout for collapsed sidebar */}
              {!isExpanded && (
                <div className="absolute left-14 top-0 hidden group-hover:block bg-slate-800 text-white rounded-lg shadow-xl py-2 min-w-[160px] z-50 border border-slate-700">
                  {item.subItems ? (
                    <>
                      <div className="px-4 py-1 text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">{item.name}</div>
                      {item.subItems.map((sub) => (
                        <NavLink key={sub.name} to={sub.path} end className={({ isActive }) => `block px-4 py-2 text-sm transition-colors ${isActive ? 'bg-[#0d6efd]' : 'hover:bg-slate-700'}`}>
                          {sub.name}
                        </NavLink>
                      ))}
                    </>
                  ) : (
                    <div className="px-4 py-2 text-sm">{item.name}</div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </nav>
      
      <div className="p-3 mt-auto border-t border-white/15">
        <button onClick={() => navigate('/login')} className={`flex items-center px-3 py-2.5 w-full rounded-lg hover:bg-white/10 transition-colors text-white/80 hover:text-white ${!isExpanded && 'justify-center'}`}>
          <LogOut size={20} className="flex-shrink-0" />
          {isExpanded && <span className="ml-3 text-sm font-medium truncate">Logout</span>}
        </button>
      </div>
    </aside>
  );
}