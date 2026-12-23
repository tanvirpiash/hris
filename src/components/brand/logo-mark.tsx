import { cn } from '@/lib/utils';

/**
 * HRIS mark: two colleagues side by side (white and rose coral) with an apricot spark, on a plum
 * tile. Same geometry as the static icons (src/app/icon.svg, public/logo*.svg).
 */
export function LogoMark({ className }: { className?: string }) {
   return (
      <svg viewBox='0 0 32 32' aria-hidden className={cn('shrink-0', className)}>
         <rect width='32' height='32' rx='9' fill='#5B3FA8' />
         <circle cx='20.5' cy='11.5' r='3.6' fill='#F08FA1' />
         <path
            d='M14.2 24.2c.6-3.6 3.3-6 6.3-6s5.7 2.4 6.3 6'
            stroke='#F08FA1'
            strokeWidth='2.6'
            strokeLinecap='round'
            fill='none'
         />
         <circle cx='13.2' cy='13' r='4.2' fill='#FFFFFF' />
         <path
            d='M5.6 26.2c.7-4.2 3.9-7 7.6-7s6.9 2.8 7.6 7'
            stroke='#FFFFFF'
            strokeWidth='2.8'
            strokeLinecap='round'
            fill='none'
         />
         <circle cx='25.8' cy='6.6' r='1.9' fill='#F5B97A' />
      </svg>
   );
}
