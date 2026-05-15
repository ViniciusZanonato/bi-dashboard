'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Image from 'next/image';
import {
  LayoutDashboard, Phone, Zap, GraduationCap, BookOpen,
  Megaphone, FileText, Settings, TrendingUp, UserCircle,
  LogOut, Menu, X,
} from 'lucide-react';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { DataProvider, useData } from '@/contexts/DataContext';
import { DashboardFiltersProvider } from '@/contexts/DashboardFiltersContext';
import {
  DashboardKey,
  DASHBOARD_KEYS,
  hasAnyGoToDashboard,
  hasAnyTvConfigDashboard,
  normalizeDashboardKeys,
} from '@/lib/access-control';

const TOP_GROUP: DashboardKey[] = ['minhas-informacoes', 'comercial', 'consolidado', 'automacoes', 'goto'];
const MIDDLE_GROUP: DashboardKey[] = ['extensao', 'vestibular', 'marketing', 'contratos'];
const BOTTOM_GROUP: DashboardKey[] = ['config'];

const SIDEBAR_LABELS: Partial<Record<DashboardKey, string>> = {
  'minhas-informacoes': 'Minhas Informações',
  comercial: 'Diretoria Comercial',
  consolidado: 'Consolidado',
  automacoes: 'Automações',
  goto: 'GoTo · Telefonia',
  'goto-geral': 'GoTo · Geral',
  'goto-extensao': 'GoTo · Extensão',
  'goto-vestibular': 'GoTo · Vestibular',
  extensao: 'Extensão',
  vestibular: 'Vestibular',
  marketing: 'Marketing',
  contratos: 'Contratos',
  config: 'Configurações',
  'tv-marketing': 'TV · Marketing',
  'tv-vestibular': 'TV · Vestibular',
  'tv-extensao': 'TV · Extensão',
};

const NAV_ICONS: Partial<Record<DashboardKey, React.ReactNode>> = {
  'minhas-informacoes': <UserCircle size={16} />,
  comercial: <TrendingUp size={16} />,
  consolidado: <LayoutDashboard size={16} />,
  automacoes: <Zap size={16} />,
  goto: <Phone size={16} />,
  'goto-geral': <Phone size={16} />,
  'goto-extensao': <Phone size={16} />,
  'goto-vestibular': <Phone size={16} />,
  extensao: <GraduationCap size={16} />,
  vestibular: <BookOpen size={16} />,
  marketing: <Megaphone size={16} />,
  contratos: <FileText size={16} />,
  config: <Settings size={16} />,
  'tv-marketing': <Settings size={16} />,
  'tv-vestibular': <Settings size={16} />,
  'tv-extensao': <Settings size={16} />,
};

const SECTION_ROUTES: Partial<Record<DashboardKey, string>> = {
  'minhas-informacoes': '/dashboard/minhas-informacoes',
  comercial: '/dashboard/comercial',
  consolidado: '/dashboard/consolidado',
  automacoes: '/dashboard/automacoes',
  goto: '/dashboard/goto',
  'goto-geral': '/dashboard/goto',
  'goto-extensao': '/dashboard/goto/extensao',
  'goto-vestibular': '/dashboard/goto/vestibular',
  extensao: '/dashboard/extensao',
  vestibular: '/dashboard/vestibular',
  marketing: '/dashboard/marketing',
  contratos: '/dashboard/contratos',
  config: '/dashboard/config',
  'tv-marketing': '/dashboard/config',
  'tv-vestibular': '/dashboard/config',
  'tv-extensao': '/dashboard/config',
};

const GOTO_OPERATION_ITEMS = [
  { key: 'goto-geral' as const, label: 'GoTo · Geral', route: '/dashboard/goto', exact: true },
  { key: 'goto-extensao' as const, label: 'GoTo · Extensão', route: '/dashboard/goto/extensao' },
  { key: 'goto-vestibular' as const, label: 'GoTo · Vestibular', route: '/dashboard/goto/vestibular' },
];

function NavItem({
  label,
  icon,
  active,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button className={`nav-item${active ? ' active' : ''}`} onClick={onClick} aria-current={active ? 'page' : undefined}>
      <span className="nav-icon" aria-hidden="true">{icon}</span>
      <span style={{ flex: 1 }}>{label}</span>
    </button>
  );
}

function formatSyncLabel(lastUpdated: Date | null, isLoading: boolean, now: Date): string {
  if (!lastUpdated) return isLoading ? 'Sincronizando...' : 'Aguardando sync';
  const diffMs = Math.max(0, now.getTime() - lastUpdated.getTime());
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Sincronizado agora';
  if (minutes < 60) return `Sincronizado ha ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `Sincronizado ha ${hours}h`;
}

function SidebarFooter({ logout }: { logout: () => void }) {
  const { lastUpdated, isLoading } = useData();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="sidebar-footer">
      <div className="sidebar-sync" aria-live="polite">
        <span className="live-dot" />
        <span>{formatSyncLabel(lastUpdated, isLoading, now)}</span>
      </div>
      <button
        type="button"
        onClick={logout}
        className="sidebar-logout"
        aria-label="Sair do dashboard"
      >
        <LogOut size={14} aria-hidden="true" />
        Sair
      </button>
    </div>
  );
}

function DashboardAuthenticatedShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarColor, setAvatarColor] = useState('#6366f1');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Load avatar through the server API so browser RLS does not block custom dashboard sessions.
  useEffect(() => {
    if (!user?.id) return;
    const controller = new AbortController();

    const loadAvatar = async () => {
      try {
        const response = await fetch(`/api/profile/avatar?id=${encodeURIComponent(user.id)}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) return;
        const data = await response.json();
        setAvatarUrl(data.avatar_url || null);
        setAvatarColor(data.avatar_color || '#6366f1');
      } catch {}
    };

    void loadAvatar();
    return () => controller.abort();
  }, [user?.id]);

  useEffect(() => {
    setIsSidebarOpen(false);
  }, [pathname]);

  const sections = useMemo<DashboardKey[]>(() => {
    if (!user) return [];
    const base = user.canManageUsers ? DASHBOARD_KEYS : user.dashboards;
    const normalized = normalizeDashboardKeys(base);
    const allowedSet = new Set(normalized);
    return [...TOP_GROUP, ...MIDDLE_GROUP, ...BOTTOM_GROUP].filter((k) => allowedSet.has(k));
  }, [user]);

  if (!user) return null;

  const userInitials = user.name
    ? user.name.split(' ').slice(0, 2).map((n) => n[0].toUpperCase()).join('')
    : '?';

  const sectionSet = new Set(sections);
  const allowedDashboards = normalizeDashboardKeys(user.canManageUsers ? DASHBOARD_KEYS : user.dashboards);
  const canOpenGoTo = user.canManageUsers || hasAnyGoToDashboard(allowedDashboards);
  const canOpenConfig = user.canManageUsers || sectionSet.has('config') || hasAnyTvConfigDashboard(allowedDashboards);
  const topSections = TOP_GROUP.filter((s) => s === 'goto' ? canOpenGoTo : sectionSet.has(s));
  const middleSections = MIDDLE_GROUP.filter((s) => sectionSet.has(s));
  const bottomSections = BOTTOM_GROUP.filter((s) => s === 'config' ? canOpenConfig : sectionSet.has(s));
  const currentPathname = pathname ?? '';

  const navigate = (key: DashboardKey) => {
    const route = SECTION_ROUTES[key];
    if (route) router.push(route);
  };
  const navigateRoute = (route: string) => router.push(route);
  const isRouteActive = (route: string, exact = false) =>
    exact ? currentPathname === route : currentPathname === route || currentPathname.startsWith(`${route}/`);
  const activeKey = (Object.entries(SECTION_ROUTES) as [DashboardKey, string | undefined][]).find(
    ([, route]) => route && currentPathname.startsWith(route)
  )?.[0];

  return (
    <div className="amf-scope dashboard-shell">
      <a href="#dashboard-content" className="skip-link">Pular para conteúdo</a>
      <button
        type="button"
        className="dashboard-menu-button"
        onClick={() => setIsSidebarOpen(true)}
        aria-label="Abrir navegação"
        aria-controls="dashboard-sidebar"
        aria-expanded={isSidebarOpen}
      >
        <Menu size={18} aria-hidden="true" />
      </button>
      {isSidebarOpen && (
        <button
          type="button"
          className="dashboard-sidebar-overlay"
          onClick={() => setIsSidebarOpen(false)}
          aria-label="Fechar navegação"
        />
      )}
      {/* ── SIDEBAR ── */}
      <aside id="dashboard-sidebar" className={`app-sidebar${isSidebarOpen ? ' open' : ''}`} aria-label="Navegação do dashboard">
        <button
          type="button"
          className="sidebar-close"
          onClick={() => setIsSidebarOpen(false)}
          aria-label="Fechar navegação"
        >
          <X size={18} aria-hidden="true" />
        </button>
        <div className="sidebar-user">
          {avatarUrl ? (
            <Image src={avatarUrl} alt={userInitials} width={36} height={36} unoptimized className="sidebar-avatar" style={{ objectFit: 'cover', padding: 0 }} />
          ) : (
            <div className="sidebar-avatar" style={{ background: avatarColor }}>{userInitials}</div>
          )}
          <div className="sidebar-user-meta">
            <div className="name">{user.name}</div>
            <div className="role">{user.functionLabel}</div>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Seções do dashboard">
          {topSections.length > 0 && (
            <>
              <div className="nav-group-label">Operação</div>
              {topSections.map((key) => (
                key === 'goto' ? (
                  GOTO_OPERATION_ITEMS.filter((item) => user.canManageUsers || allowedDashboards.includes(item.key)).map((item) => (
                    <NavItem
                      key={item.key}
                      label={item.label}
                      icon={NAV_ICONS.goto}
                      active={isRouteActive(item.route, item.exact)}
                      onClick={() => navigateRoute(item.route)}
                    />
                  ))
                ) : (
                  <NavItem key={key} label={SIDEBAR_LABELS[key] || key} icon={NAV_ICONS[key]} active={activeKey === key} onClick={() => navigate(key)} />
                )
              ))}
            </>
          )}
          {middleSections.length > 0 && (
            <>
              <div className="nav-group-label" style={{ marginTop: 8 }}>Setores</div>
              {middleSections.map((key) => (
                <NavItem key={key} label={SIDEBAR_LABELS[key] || key} icon={NAV_ICONS[key]} active={activeKey === key} onClick={() => navigate(key)} />
              ))}
            </>
          )}
          {bottomSections.length > 0 && (
            <>
              <div className="nav-group-label" style={{ marginTop: 8 }}>Sistema</div>
              {bottomSections.map((key) => (
                <NavItem key={key} label={SIDEBAR_LABELS[key] || key} icon={NAV_ICONS[key]} active={activeKey === key} onClick={() => navigate(key)} />
              ))}
            </>
          )}
        </nav>

        <SidebarFooter logout={logout} />
      </aside>

      {/* ── MAIN CONTENT ── */}
      <main id="dashboard-content" className="dashboard-main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}

function DashboardShellInner({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!isLoading && !user && pathname !== '/dashboard/login') {
      router.replace('/dashboard/login');
    }
  }, [isLoading, user, pathname, router]);

  useEffect(() => {
    if (!isLoading && user && pathname === '/dashboard/login') {
      router.replace('/dashboard');
    }
  }, [isLoading, user, pathname, router]);

  // Show nothing while loading or on login page
  if (isLoading) {
    return (
      <div className="amf-scope" style={{ width: '100vw', minHeight: '100dvh', display: 'grid', placeItems: 'center', background: 'var(--bg-0)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          <div className="animate-spin" style={{ width: 24, height: 24, border: '2px solid var(--brand)', borderTopColor: 'transparent', borderRadius: '50%' }} />
          <span style={{ color: 'var(--ink-3)', fontSize: 12, fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.14em' }}>
            Carregando...
          </span>
        </div>
      </div>
    );
  }

  if (!user || pathname === '/dashboard/login') return <>{children}</>;

  return (
    <DataProvider>
      <DashboardAuthenticatedShell>{children}</DashboardAuthenticatedShell>
    </DataProvider>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <DashboardFiltersProvider>
        <DashboardShellInner>{children}</DashboardShellInner>
      </DashboardFiltersProvider>
    </AuthProvider>
  );
}
