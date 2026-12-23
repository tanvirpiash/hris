import {
   BarChart3,
   CalendarCheck,
   CalendarDays,
   Home,
   type LucideIcon,
   Network,
   UserRound,
   Users,
   Wallet,
} from 'lucide-react';

export type NavItem = {
   href: string;
   label: string;
   icon: LucideIcon;
   /** Path prefix used to decide if the item is active (defaults to `href`). */
   match?: string;
   /** Only HR admins see it. */
   hrOnly?: boolean;
};

export const NAV_ITEMS: readonly NavItem[] = [
   { href: '/', label: 'Overview', icon: Home },
   { href: '/profile', label: 'My profile', icon: UserRound },
   { href: '/attendance', label: 'Attendance', icon: CalendarCheck },
   { href: '/leave', label: 'Leave', icon: CalendarDays },
   { href: '/payroll', label: 'Payroll', icon: Wallet },
   { href: '/org-chart', label: 'Org chart', icon: Network },
   { href: '/employees', label: 'Directory', icon: Users, hrOnly: true },
   { href: '/reports', label: 'Reports', icon: BarChart3, hrOnly: true },
];

export function isNavItemActive(item: NavItem, pathname: string) {
   const base = item.match ?? item.href;
   if (base === '/') return pathname === '/';
   return pathname === base || pathname.startsWith(`${base}/`);
}
