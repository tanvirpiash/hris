import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn, type WithStringClassName } from '@/lib/utils';

const buttonVariants = cva(
   'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-[color,background-color,box-shadow,opacity] outline-none focus-visible:ring-3 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50 aria-[invalid=true]:ring-3 aria-[invalid=true]:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4',
   {
      variants: {
         variant: {
            default: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary/90',
            destructive:
               'bg-destructive text-white shadow-xs hover:bg-destructive/90 focus-visible:ring-destructive/30',
            outline: 'border border-input bg-card shadow-xs hover:bg-muted hover:text-foreground',
            secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
            ghost: 'hover:bg-muted hover:text-foreground',
            link: 'text-primary underline-offset-4 hover:underline',
         },
         size: {
            default: 'h-9 px-4 py-2 has-[>svg]:px-3',
            sm: 'h-8 gap-1.5 rounded-md px-3 text-xs has-[>svg]:px-2.5',
            lg: 'h-10 rounded-lg px-6 has-[>svg]:px-4',
            icon: 'size-9',
            'icon-sm': 'size-8 rounded-md',
         },
      },
      defaultVariants: {
         variant: 'default',
         size: 'default',
      },
   },
);

type ButtonProps = WithStringClassName<ButtonPrimitive.Props> & VariantProps<typeof buttonVariants>;

/**
 * Base UI `Button`. Renders a `<button type="button">` by default; pass `type="submit"`
 * for form submission. To render another element (e.g. a link) use
 * `render={<a href="..." />}` together with `nativeButton={false}`.
 */
function Button({ className, variant, size, ...props }: ButtonProps) {
   return (
      <ButtonPrimitive
         data-slot='button'
         className={cn(buttonVariants({ variant, size }), className)}
         {...props}
      />
   );
}

export { Button, buttonVariants, type ButtonProps };
