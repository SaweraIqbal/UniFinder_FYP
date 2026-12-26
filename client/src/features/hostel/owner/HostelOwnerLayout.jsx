import {
  Building2,
  Eye,
  LayoutGrid,
  ListChecks,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useState } from 'react';
import Logo from '../../../assets/Logo.png';

export const NAV_ITEMS = [
  { id: 'overview',  label: 'Overview',            icon: LayoutGrid },
  { id: 'profile',   label: 'Hostel Profile',       icon: Building2 },
  { id: 'listing',   label: 'Listing Management',   icon: ListChecks },
  { id: 'preview',   label: 'Listing Preview',       icon: Eye },
];

const APPROVAL_BADGES = {
  approved:      { label: 'Approved',         cls: 'bg-emerald-100 text-emerald-700' },
  pending_admin: { label: 'Approval pending', cls: 'bg-amber-100 text-amber-800' },
  pending_campus:{ label: 'Approval pending', cls: 'bg-amber-100 text-amber-800' },
  rejected:      { label: 'Rejected',          cls: 'bg-red-100 text-red-700' },
};

const LIVE_BADGES = {
  live:            { label: 'Live',            cls: 'bg-emerald-600 text-white' },
  pending_details: { label: 'Listing pending', cls: 'bg-orange-100 text-orange-700' },
  pending_approval:{ label: 'Not live',        cls: 'bg-slate-100 text-slate-600' },
  rejected:        { label: 'Not live',        cls: 'bg-slate-100 text-slate-600' },
};

const initials = (name = '') =>
  name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

function SidebarContent({ active, onNavigate, onSignOut, owner, onClose }) {
  return (
    <div className="flex flex-col h-full overflow-hidden">

      {/* Logo row */}
      <div className="px-6 pt-4 pb-3 border-b border-slate-700 flex items-center justify-between shrink-0 bg-white">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 overflow-hidden bg-white">
            <img src={Logo} alt="UniFinder logo" className="w-full h-full object-contain" />
          </div>
          <span className="text-slate-800 font-bold text-xl leading-none">
            Uni<span className="text-orange-500">Finder</span>
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            className="lg:hidden text-slate-400 hover:text-white transition-colors"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Nav items */}
      <nav className="flex-1 px-3 py-4 overflow-y-auto space-y-0.5" aria-label="Hostel owner">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = active === id;
          return (
            <button
              type="button"
              key={id}
              onClick={() => onNavigate(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left focus:outline-none focus:ring-2 focus:ring-orange-400/50 ${
                isActive
                  ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/20'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
              <span className="flex-1 truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* User + Logout */}
      <div className="px-4 pb-5 pt-3 border-t border-white/10 shrink-0">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-full bg-orange-500 flex items-center justify-center text-white text-xs font-bold shrink-0">
            {initials(owner.name)}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-white text-sm font-medium truncate">{owner.name}</p>
            <p className="text-slate-400 text-xs truncate">Hostel Owner</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white font-semibold text-sm px-4 py-2.5 rounded-xl transition-colors focus:outline-none focus:ring-2 focus:ring-orange-400 focus:ring-offset-2 focus:ring-offset-slate-900"
        >
          <LogOut className="w-4 h-4" />
          Logout
        </button>
      </div>
    </div>
  );
}

export default function HostelOwnerLayout({
  active,
  onNavigate,
  onSignOut,
  owner,
  title,
  status,
  approvalStatus,
  children,
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const liveBadge     = LIVE_BADGES[status]      || LIVE_BADGES.pending_approval;
  const approvalBadge = APPROVAL_BADGES[approvalStatus || 'pending_admin'] || APPROVAL_BADGES.pending_admin;

  return (
    <div className="relative flex h-screen overflow-hidden bg-slate-50 font-sans text-slate-900">

      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-slate-900 flex-col h-full overflow-hidden">
        <SidebarContent
          active={active}
          onNavigate={onNavigate}
          onSignOut={onSignOut}
          owner={owner}
        />
      </aside>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          onClick={() => setSidebarOpen(false)}
        >
          <div
            className="w-64 bg-slate-900 h-full shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <SidebarContent
              active={active}
              onNavigate={(id) => { onNavigate(id); setSidebarOpen(false); }}
              onSignOut={onSignOut}
              owner={owner}
              onClose={() => setSidebarOpen(false)}
            />
          </div>
          <div className="flex-1 bg-black/50" />
        </div>
      )}

      {/* Main area */}
      <div className="flex h-full min-w-0 flex-1 flex-col">

        {/* Header */}
        <header className="bg-white border-b border-gray-200 h-16 shrink-0 flex items-center px-4 sm:px-6 gap-3 z-10">

          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden p-2 rounded-lg text-slate-500 hover:bg-gray-100 transition-colors"
            aria-label="Open navigation"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Title block */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-semibold text-slate-800 leading-tight truncate">
                {title}
              </h1>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${approvalBadge.cls}`}>
                {approvalBadge.label}
              </span>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${liveBadge.cls}`}>
                {liveBadge.label}
              </span>
            </div>
            <p className="text-sm text-slate-400 truncate">{owner.hostelName}</p>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-4 sm:py-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
