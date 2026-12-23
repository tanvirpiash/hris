'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, Search } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PersonAvatar } from '@/components/people/person-avatar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { DEPARTMENTS, label } from '@/lib/options';
import { cn } from '@/lib/utils';
import type { RouterOutputs } from '@/server/api/root';
import { useTRPC } from '@/trpc/react';

type Person = RouterOutputs['employee']['orgChart'][number];
type Node = Person & { reports: Node[]; size: number };

/**
 * Builds the reporting tree. People whose manager is missing (resigned, or no manager) become
 * roots; a reporting loop can't hang the page because each person is placed only once.
 */
function buildTree(people: Person[]) {
   const byId = new Map(people.map((p) => [p.id, p]));
   const childrenOf = new Map<number | null, Person[]>();
   for (const p of people) {
      const parent = p.managerId !== null && byId.has(p.managerId) ? p.managerId : null;
      childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), p]);
   }
   const placed = new Set<number>();
   const grow = (p: Person): Node => {
      placed.add(p.id);
      const reports = (childrenOf.get(p.id) ?? []).filter((c) => !placed.has(c.id)).map(grow);
      // Managers of teams first, then by name (the query already sorts by name).
      reports.sort((a, b) => Number(b.reports.length > 0) - Number(a.reports.length > 0));
      return { ...p, reports, size: reports.reduce((n, r) => n + 1 + r.size, 0) };
   };
   const roots = (childrenOf.get(null) ?? []).map(grow);
   // Anyone left belongs to a loop (A manages B manages A): show them as roots too.
   for (const p of people) if (!placed.has(p.id)) roots.push(grow(p));
   roots.sort((a, b) => b.size - a.size);
   return roots;
}

function matches(p: Person, q: string) {
   return [p.name, p.designation, label(DEPARTMENTS, p.department)].some((s) => s?.toLowerCase().includes(q));
}

type Ctx = {
   isHr: boolean;
   ownId: number | null;
   /** Someone to point out, from `?focus=<id>` (e.g. "See in org chart" on a person card). */
   focusId: number | null;
   query: string;
   collapsed: Set<number>;
   toggle: (id: number) => void;
};

function PersonCard({ node, ctx }: { node: Node; ctx: Ctx }) {
   const hit = ctx.query !== '' && matches(node, ctx.query);
   const open = !ctx.collapsed.has(node.id);
   const body = (
      <>
         <PersonAvatar name={node.name} photoUrl={node.photoUrl} className='size-10' />
         <span className='min-w-0 text-left'>
            <span className='block truncate text-sm font-semibold'>
               {node.name}
               {node.id === ctx.ownId && (
                  <span className='ml-1.5 rounded-full bg-primary/12 px-1.5 text-[10px] font-bold text-primary'>
                     You
                  </span>
               )}
            </span>
            <span className='block truncate text-xs text-muted-foreground'>{node.designation ?? '—'}</span>
            <span className='block truncate text-[11px] text-muted-foreground/80'>
               {label(DEPARTMENTS, node.department)}
            </span>
         </span>
      </>
   );
   return (
      <div
         data-org-id={node.id}
         data-hit={hit || undefined}
         data-focus={node.id === ctx.focusId || undefined}
         className={cn(
            'relative z-10 flex w-60 flex-col rounded-2xl bg-card shadow-soft ring-1 ring-border transition-shadow',
            hit && 'ring-2 ring-primary',
            node.id === ctx.focusId && !ctx.query && 'ring-3 ring-brand-accent shadow-lg',
            node.id === ctx.ownId && !hit && 'ring-primary/40',
            ctx.query !== '' && !hit && 'opacity-60',
         )}
      >
         {ctx.isHr ? (
            <Link
               href={`/employees/${node.id}`}
               className='flex items-center gap-3 rounded-2xl p-3 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/30'
            >
               {body}
            </Link>
         ) : (
            <div className='flex items-center gap-3 p-3'>{body}</div>
         )}
         {node.reports.length > 0 && (
            <button
               type='button'
               onClick={() => ctx.toggle(node.id)}
               aria-expanded={open}
               className='flex items-center justify-center gap-1 border-t py-1 text-xs font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground'
            >
               {node.reports.length} direct report{node.reports.length === 1 ? '' : 's'}
               {node.size > node.reports.length && ` · ${node.size} total`}
               {open ? <ChevronUp className='size-3.5' /> : <ChevronDown className='size-3.5' />}
            </button>
         )}
      </div>
   );
}

/** A team whose members manage nobody: a compact vertical list under the manager. */
function LeafStack({ nodes, ctx }: { nodes: Node[]; ctx: Ctx }) {
   return (
      <ul className='ml-6 flex flex-col gap-2 border-l border-border pt-2 pl-5'>
         {nodes.map((n) => (
            <li
               key={n.id}
               className='relative before:absolute before:top-1/2 before:-left-5 before:h-px before:w-5 before:bg-border'
            >
               <PersonCard node={n} ctx={ctx} />
            </li>
         ))}
      </ul>
   );
}

function Branch({ node, ctx }: { node: Node; ctx: Ctx }) {
   const open = !ctx.collapsed.has(node.id) && node.reports.length > 0;
   const leafTeam = node.reports.every((r) => r.reports.length === 0);
   return (
      <div className='flex flex-col items-center'>
         {open && leafTeam ? (
            <div className='flex flex-col items-start'>
               <PersonCard node={node} ctx={ctx} />
               <LeafStack nodes={node.reports} ctx={ctx} />
            </div>
         ) : (
            <PersonCard node={node} ctx={ctx} />
         )}
         {open && !leafTeam && (
            <>
               <div className='h-6 w-px bg-border' />
               <ul className='flex'>
                  {node.reports.map((r) => (
                     <li
                        key={r.id}
                        className={cn(
                           'relative px-3 pt-6',
                           // Horizontal rail across siblings, trimmed at the outer ends.
                           'before:absolute before:top-0 before:right-0 before:left-0 before:h-px before:bg-border',
                           'first:before:left-1/2 last:before:right-1/2 only:before:hidden',
                           // Drop from the rail to the card.
                           'after:absolute after:top-0 after:left-1/2 after:h-6 after:w-px after:bg-border',
                        )}
                     >
                        <Branch node={r} ctx={ctx} />
                     </li>
                  ))}
               </ul>
            </>
         )}
      </div>
   );
}

export function OrgChart({ isHr, ownId }: { isHr: boolean; ownId: number | null }) {
   const trpc = useTRPC();
   const { data, error } = useQuery(trpc.employee.orgChart.queryOptions());
   const { roots, loose } = useMemo(() => {
      const all = data ? buildTree(data) : [];
      // Someone with no manager and no team isn't part of the tree yet: list them separately.
      return { roots: all.filter((r) => r.reports.length > 0), loose: all.filter((r) => !r.reports.length) };
   }, [data]);
   const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
   const [search, setSearch] = useState('');
   const query = search.trim().toLowerCase();
   const scroller = useRef<HTMLDivElement>(null);
   const focusId = Number(useSearchParams().get('focus')) || null;

   const hits = useMemo(() => (query && data ? data.filter((p) => matches(p, query)) : []), [data, query]);
   const managers = useMemo(
      () => (data ?? []).filter((p) => data?.some((c) => c.managerId === p.id)),
      [data],
   );

   // The tree is usually wider than the screen: start centred on the top of the chart.
   // With `?focus=<id>`, bring that person into view instead.
   const loaded = !!data;
   useEffect(() => {
      const el = scroller.current;
      if (!loaded || !el) return;
      const target = focusId ? el.querySelector('[data-focus]') : null;
      if (target) target.scrollIntoView({ block: 'center', inline: 'center' });
      else el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
   }, [loaded, focusId]);

   // While searching, open every branch so matches are visible, and bring the first one into view.
   const effectiveCollapsed = query ? new Set<number>() : collapsed;
   useEffect(() => {
      if (!query) return;
      scroller.current
         ?.querySelector('[data-hit]')
         ?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
   }, [query]);

   const ctx: Ctx = {
      isHr,
      ownId,
      focusId,
      query,
      collapsed: effectiveCollapsed,
      toggle: (id) =>
         setCollapsed((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
         }),
   };

   return (
      <div className='flex flex-col gap-6'>
         <div className='flex flex-wrap items-end justify-between gap-4'>
            <div>
               <p className='eyebrow text-primary'>People</p>
               <h1 className='text-3xl font-extrabold'>Org chart</h1>
               <p className='text-muted-foreground'>
                  Who reports to whom{data ? ` · ${data.length} people` : ''}.
               </p>
            </div>
            <div className='flex flex-wrap items-center gap-2'>
               <div className='relative'>
                  <Search className='pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground' />
                  <Input
                     value={search}
                     onChange={(e) => setSearch(e.target.value)}
                     placeholder='Find a person, title or team'
                     aria-label='Search the org chart'
                     className='h-10 w-72 rounded-full bg-card pl-10'
                  />
               </div>
               <Button
                  variant='outline'
                  className='rounded-full'
                  disabled={!!query}
                  onClick={() => setCollapsed(new Set())}
               >
                  Expand all
               </Button>
               <Button
                  variant='outline'
                  className='rounded-full'
                  disabled={!!query}
                  onClick={() => setCollapsed(new Set(managers.map((m) => m.id)))}
               >
                  Collapse all
               </Button>
            </div>
         </div>

         {query && (
            <p className='-mt-3 text-sm text-muted-foreground' aria-live='polite'>
               {hits.length === 0
                  ? 'No one matches that search.'
                  : `${hits.length} match${hits.length === 1 ? '' : 'es'} highlighted.`}
            </p>
         )}

         {error ? (
            <Empty className='rounded-2xl bg-card py-12 shadow-soft'>
               <EmptyHeader>
                  <EmptyTitle>Couldn’t load the org chart</EmptyTitle>
                  <EmptyDescription>{error.message}</EmptyDescription>
               </EmptyHeader>
            </Empty>
         ) : !data ? (
            <div className='flex flex-col items-center gap-6 py-6'>
               <Skeleton className='h-20 w-60 rounded-2xl' />
               <div className='flex gap-6'>
                  {Array.from({ length: 4 }, (_, i) => (
                     <Skeleton key={i} className='h-20 w-60 rounded-2xl' />
                  ))}
               </div>
            </div>
         ) : roots.length + loose.length === 0 ? (
            <Empty className='rounded-2xl bg-card py-12 shadow-soft'>
               <EmptyHeader>
                  <EmptyTitle>No one here yet</EmptyTitle>
                  <EmptyDescription>Employees and their managers will appear here.</EmptyDescription>
               </EmptyHeader>
            </Empty>
         ) : (
            <div
               ref={scroller}
               className='overflow-auto rounded-2xl bg-muted/30 p-6 ring-1 ring-border'
               style={{ maxHeight: 'calc(100dvh - 14rem)' }}
            >
               <div className='mx-auto flex w-max flex-col items-center gap-10'>
                  {roots.map((r) => (
                     <Branch key={r.id} node={r} ctx={ctx} />
                  ))}
               </div>
               {loose.length > 0 && (
                  <section className='mt-10 border-t pt-6'>
                     <h2 className='mb-1 text-sm font-semibold'>No manager set</h2>
                     <p className='mb-4 text-xs text-muted-foreground'>
                        {isHr
                           ? 'Open a profile and choose who they report to, and they’ll join the chart.'
                           : 'These people haven’t been placed in the chart yet.'}
                     </p>
                     <div className='flex flex-wrap gap-3'>
                        {loose.map((n) => (
                           <PersonCard key={n.id} node={n} ctx={ctx} />
                        ))}
                     </div>
                  </section>
               )}
            </div>
         )}
      </div>
   );
}
