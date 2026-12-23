import { ChevronLeftIcon, ChevronRightIcon, MoreHorizontalIcon } from 'lucide-react';
import type * as React from 'react';

import { type Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

function Pagination({ className, ...props }: React.ComponentProps<'nav'>) {
   return (
      <nav
         aria-label='pagination'
         data-slot='pagination'
         className={cn('mx-auto flex w-full justify-center', className)}
         {...props}
      />
   );
}

function PaginationContent({ className, ...props }: React.ComponentProps<'ul'>) {
   return (
      <ul
         data-slot='pagination-content'
         className={cn('flex flex-row items-center gap-1', className)}
         {...props}
      />
   );
}

function PaginationItem({ ...props }: React.ComponentProps<'li'>) {
   return <li data-slot='pagination-item' {...props} />;
}

type PaginationLinkProps = {
   isActive?: boolean | undefined;
   /** Renders a disabled `<button>` look (`aria-disabled`, no pointer events). */
   disabled?: boolean | undefined;
} & Pick<React.ComponentProps<typeof Button>, 'size'> &
   React.ComponentProps<'a'>;

/**
 * Renders an `<a>`. Without `href` it acts as a button (role="button", keyboard
 * activation via Enter/Space).
 */
function PaginationLink({
   className,
   isActive,
   disabled,
   size = 'icon',
   href,
   onClick,
   onKeyDown,
   ...props
}: PaginationLinkProps) {
   const isButton = href === undefined;
   return (
      <a
         aria-current={isActive ? 'page' : undefined}
         aria-disabled={disabled || undefined}
         data-slot='pagination-link'
         data-active={isActive || undefined}
         href={disabled ? undefined : href}
         role={isButton ? 'button' : undefined}
         tabIndex={disabled ? -1 : isButton ? 0 : undefined}
         onClick={disabled ? undefined : onClick}
         onKeyDown={(event) => {
            onKeyDown?.(event);
            if (!disabled && isButton && (event.key === 'Enter' || event.key === ' ')) {
               event.preventDefault();
               event.currentTarget.click();
            }
         }}
         className={cn(
            buttonVariants({ variant: isActive ? 'outline' : 'ghost', size }),
            'cursor-pointer aria-disabled:pointer-events-none aria-disabled:opacity-50',
            className,
         )}
         {...props}
      />
   );
}

function PaginationPrevious({ className, ...props }: React.ComponentProps<typeof PaginationLink>) {
   return (
      <PaginationLink
         aria-label='Go to previous page'
         size='default'
         className={cn('gap-1 pl-2.5', className)}
         {...props}
      >
         <ChevronLeftIcon className='h-4 w-4' />
         <span>Previous</span>
      </PaginationLink>
   );
}

function PaginationNext({ className, ...props }: React.ComponentProps<typeof PaginationLink>) {
   return (
      <PaginationLink
         aria-label='Go to next page'
         size='default'
         className={cn('gap-1 pr-2.5', className)}
         {...props}
      >
         <span>Next</span>
         <ChevronRightIcon className='h-4 w-4' />
      </PaginationLink>
   );
}

function PaginationEllipsis({ className, ...props }: React.ComponentProps<'span'>) {
   return (
      <span
         aria-hidden
         data-slot='pagination-ellipsis'
         className={cn('flex h-9 w-9 items-center justify-center', className)}
         {...props}
      >
         <MoreHorizontalIcon className='h-4 w-4' />
         <span className='sr-only'>More pages</span>
      </span>
   );
}

export {
   Pagination,
   PaginationContent,
   PaginationEllipsis,
   PaginationItem,
   PaginationLink,
   PaginationNext,
   PaginationPrevious,
};
