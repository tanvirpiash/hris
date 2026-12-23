import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { initials } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Soft, friendly backgrounds for initials; picked from the name so a person keeps their colour. */
const TINTS = [
   'bg-[#efe8fb] text-[#4b2f95]',
   'bg-[#fde6ea] text-[#a3304a]',
   'bg-[#fdeedd] text-[#9a5410]',
   'bg-[#dff3f0] text-[#1d6b62]',
   'bg-[#e3ecfc] text-[#2a55ad]',
   'bg-[#f4e6f6] text-[#83307f]',
] as const;

function tintFor(name: string) {
   let h = 0;
   for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
   return TINTS[h % TINTS.length]!;
}

/** shadcn Avatar with the person's photo, or coloured initials. */
export function PersonAvatar({
   name,
   photoUrl,
   className,
}: {
   name: string;
   photoUrl?: string | null;
   className?: string;
}) {
   return (
      <Avatar className={cn('size-10', className)}>
         {photoUrl && <AvatarImage src={photoUrl} alt={name} className='object-cover' />}
         <AvatarFallback className={cn('font-semibold', tintFor(name))}>{initials(name)}</AvatarFallback>
      </Avatar>
   );
}
