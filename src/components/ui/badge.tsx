import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const badgeVariants = cva(
   'inline-flex w-fit shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors [&>svg]:size-3',
   {
      variants: {
         variant: {
            default: 'border-transparent bg-primary text-primary-foreground',
            secondary: 'border-transparent bg-secondary text-secondary-foreground',
            destructive: 'border-transparent bg-destructive/10 text-destructive',
            outline: 'text-foreground',
         },
      },
      defaultVariants: {
         variant: 'default',
      },
   },
);

type BadgeProps = useRender.ComponentProps<'span'> & VariantProps<typeof badgeVariants>;

/** Renders an inline `<span>` (safe inside <p>); use `render={<a />}` to change the element. */
function Badge({ className, variant, render, ...props }: BadgeProps) {
   return useRender({
      defaultTagName: 'span',
      render,
      props: mergeProps<'span'>({ className: cn(badgeVariants({ variant }), className) }, props),
   });
}

export { Badge, badgeVariants, type BadgeProps };
