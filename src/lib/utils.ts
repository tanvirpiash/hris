import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
   return twMerge(clsx(inputs));
}

/**
 * Base UI parts accept `className` as a string or a function of their state. The UI
 * wrappers in `@/components/ui` merge their own classes with `cn`, so they only accept
 * string class names.
 */
export type WithStringClassName<P> = Omit<P, 'className'> & { className?: string | undefined };
