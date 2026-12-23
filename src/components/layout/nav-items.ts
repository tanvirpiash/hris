import { Home, type LucideIcon, UserRound, Users } from 'lucide-react';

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
   { href: '/employees', label: 'Directory', icon: Users, hrOnly: true },
];

export function isNavItemActive(item: NavItem, pathname: string) {
   const base = item.match ?? item.href;
   if (base === '/') return pathname === '/';
   return pathname === base || pathname.startsWith(`${base}/`);
}
