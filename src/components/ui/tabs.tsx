'use client';

/*
 * Tabs built on Base UI Tabs. Same shape as Radix/shadcn:
 *   <Tabs defaultValue='a'>
 *      <TabsList><TabsTrigger value='a'>A</TabsTrigger></TabsList>
 *      <TabsContent value='a'>...</TabsContent>
 *   </Tabs>
 * `onValueChange(value, eventDetails)`; the active trigger gets `data-active`.
 */

import { Tabs as TabsPrimitive } from '@base-ui/react/tabs';

import { cn, type WithStringClassName } from '@/lib/utils';

function Tabs({ className, ...props }: WithStringClassName<TabsPrimitive.Root.Props>) {
   return <TabsPrimitive.Root data-slot='tabs' className={cn('min-w-0 max-w-full', className)} {...props} />;
}

function TabsList({ className, ...props }: WithStringClassName<TabsPrimitive.List.Props>) {
   return (
      <TabsPrimitive.List
         data-slot='tabs-list'
         className={cn(
            'no-scrollbar inline-flex h-9 max-w-full items-center justify-start gap-1 overflow-x-auto rounded-lg bg-muted p-1 text-muted-foreground',
            className,
         )}
         {...props}
      />
   );
}

function TabsTrigger({ className, ...props }: WithStringClassName<TabsPrimitive.Tab.Props>) {
   return (
      <TabsPrimitive.Tab
         data-slot='tabs-trigger'
         className={cn(
            'inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-all outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50 data-active:bg-card data-active:text-foreground data-active:shadow-sm',
            className,
         )}
         {...props}
      />
   );
}

function TabsContent({ className, ...props }: WithStringClassName<TabsPrimitive.Panel.Props>) {
   return (
      <TabsPrimitive.Panel
         data-slot='tabs-content'
         className={cn(
            'mt-2 ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            className,
         )}
         {...props}
      />
   );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
