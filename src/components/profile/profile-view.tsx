'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
   Briefcase,
   Building2,
   Camera,
   Check,
   Copy,
   FileText,
   GraduationCap,
   Globe,
   HeartHandshake,
   History,
   IdCard,
   Loader2,
   Mail,
   MapPin,
   Pencil,
   Phone,
   Sparkles,
   Trophy,
   UserRound,
   UsersRound,
} from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { PersonAvatar } from '@/components/people/person-avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { DEPARTMENTS, EMPLOYEE_STATUSES, label, WORK_LOCATIONS } from '@/lib/options';
import {
   ADDRESS_FIELDS,
   BIOGRAPHICAL_FIELDS,
   FAMILY_FIELDS,
   JOB_FIELDS,
   type ListSectionId,
   PERSONAL_FIELDS,
   REACH_FIELDS,
   type UploadedFile,
} from '@/lib/sections';
import { cn } from '@/lib/utils';
import type { RouterOutputs } from '@/server/api/root';
import { useTRPC } from '@/trpc/react';
import { toFormValues } from './field-form';
import { InfoCard, Panel } from './info-card';
import { RecordSection } from './record-section';
import { SheetForm } from './sheet-form';

type Profile = RouterOutputs['employee']['profile'];

/** Profile sections: the URL segment after the profile's base path. */
export const SECTIONS = [
   { path: '', label: 'Basic info', icon: UserRound },
   { path: 'job', label: 'Job details', icon: Briefcase },
   { path: 'academic', label: 'Academic', icon: GraduationCap },
   { path: 'employment', label: 'Employment history', icon: History },
   { path: 'training', label: 'Training', icon: Trophy },
   { path: 'activities', label: 'Activities', icon: Sparkles },
   { path: 'family', label: 'Dependents & nominees', icon: HeartHandshake },
   { path: 'documents', label: 'Documents', icon: FileText },
] as const;

const BASIC_TABS = [
   { path: '', label: 'General' },
   { path: 'address', label: 'Address' },
   { path: 'contact', label: 'Contact' },
   { path: 'emergency', label: 'Emergency contact' },
   { path: 'references', label: 'References' },
] as const;

const STATUS_TONE: Record<string, string> = {
   active: 'bg-success/12 text-success border-success/25',
   on_leave: 'bg-highlight/15 text-warning border-highlight/30',
   resigned: 'bg-muted text-muted-foreground',
};

function useProfileMutations(employeeId: number) {
   const trpc = useTRPC();
   const queryClient = useQueryClient();
   const refresh = () => queryClient.invalidateQueries({ queryKey: trpc.employee.pathKey() });
   return {
      group: useMutation(trpc.employee.updateGroup.mutationOptions({ onSuccess: refresh })),
      address: useMutation(trpc.employee.setAddress.mutationOptions({ onSuccess: refresh })),
      photo: useMutation(trpc.employee.setPhoto.mutationOptions({ onSuccess: refresh })),
      manager: useMutation(trpc.employee.setManager.mutationOptions({ onSuccess: refresh })),
      employeeId,
   };
}

function PhotoButton({ profile }: { profile: Profile }) {
   const input = useRef<HTMLInputElement>(null);
   const [busy, setBusy] = useState(false);
   const { photo } = useProfileMutations(profile.id);

   async function upload(file: File) {
      setBusy(true);
      try {
         const body = new FormData();
         body.set('file', file);
         body.set('employeeId', String(profile.id));
         body.set('kind', 'photo');
         const res = await fetch('/api/uploads', { method: 'POST', body });
         const json = (await res.json()) as UploadedFile & { message?: string };
         if (!res.ok) throw new Error(json.message ?? 'Upload failed');
         await photo.mutateAsync({ id: profile.id, file: json });
         toast.success('Photo updated');
      } catch (err) {
         toast.error(err instanceof Error ? err.message : 'Upload failed');
      } finally {
         setBusy(false);
      }
   }

   return (
      <div className='relative'>
         <PersonAvatar
            name={`${profile.firstName} ${profile.lastName}`}
            photoUrl={profile.photoUrl}
            className='size-24 text-2xl ring-4 ring-card md:size-28'
         />
         <button
            type='button'
            onClick={() => input.current?.click()}
            disabled={busy}
            className='absolute right-0 bottom-0 flex size-9 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-soft transition-transform hover:scale-105'
            aria-label='Change photo'
         >
            {busy ? <Loader2 className='size-4 animate-spin' /> : <Camera className='size-4' />}
         </button>
         <input
            ref={input}
            type='file'
            accept='image/png,image/jpeg,image/webp'
            className='hidden'
            onChange={(e) => {
               const file = e.target.files?.[0];
               if (file) void upload(file);
               e.target.value = '';
            }}
         />
      </div>
   );
}

function CopyCode({ code }: { code: string }) {
   const [copied, setCopied] = useState(false);
   return (
      <button
         type='button'
         onClick={() => {
            void navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
         }}
         className='inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground hover:bg-accent/70'
         aria-label={`Copy employee ID ${code}`}
      >
         <IdCard className='size-3.5' />
         {code}
         {copied ? <Check className='size-3.5' /> : <Copy className='size-3.5 opacity-60' />}
      </button>
   );
}

function ProfileHeader({ profile, basePath }: { profile: Profile; basePath: string }) {
   const [editReach, setEditReach] = useState(false);
   const m = useProfileMutations(profile.id);
   const facts = [
      { icon: Briefcase, text: profile.designation },
      {
         icon: Building2,
         text: label(DEPARTMENTS, profile.department) + (profile.section ? ` · ${profile.section}` : ''),
      },
      { icon: MapPin, text: label(WORK_LOCATIONS, profile.workLocation) },
   ];
   const links = [
      profile.linkedinUrl && { href: profile.linkedinUrl, label: 'LinkedIn' },
      profile.facebookUrl && { href: profile.facebookUrl, label: 'Facebook' },
      profile.websiteUrl && { href: profile.websiteUrl, label: 'Website' },
   ].filter(Boolean) as { href: string; label: string }[];

   return (
      <Card className='gap-0 overflow-hidden rounded-2xl py-0 shadow-soft ring-border'>
         <div className='h-24 bg-[linear-gradient(120deg,var(--primary),color-mix(in_oklch,var(--brand-accent)_75%,var(--primary))_60%,var(--highlight))] opacity-90 md:h-28' />
         <div className='flex flex-col gap-5 px-5 pb-6 md:flex-row md:items-end md:px-8'>
            <div className='-mt-12 md:-mt-14'>
               <PhotoButton profile={profile} />
            </div>
            <div className='flex min-w-0 flex-1 flex-col gap-2'>
               <div className='flex flex-wrap items-center gap-2.5'>
                  <h1 className='text-2xl font-extrabold md:text-3xl'>
                     {profile.firstName} {profile.lastName}
                  </h1>
                  <CopyCode code={profile.employeeCode} />
                  <Badge variant='outline' className={cn('rounded-full', STATUS_TONE[profile.status])}>
                     {label(EMPLOYEE_STATUSES, profile.status)}
                  </Badge>
               </div>
               <div className='flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted-foreground'>
                  {facts.map((f) => (
                     <span key={f.text} className='inline-flex items-center gap-1.5'>
                        <f.icon className='size-4 text-primary' />
                        {f.text}
                     </span>
                  ))}
                  {profile.manager && (
                     <span className='inline-flex items-center gap-1.5'>
                        <UsersRound className='size-4 text-primary' />
                        Reports to{' '}
                        <Link
                           href={profile.canEditJob ? `/employees/${profile.manager.id}` : '#'}
                           className='font-semibold text-foreground hover:underline'
                        >
                           {profile.manager.name}
                        </Link>
                     </span>
                  )}
               </div>
               <div className='flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm'>
                  <a
                     href={`mailto:${profile.officialEmail}`}
                     className='inline-flex items-center gap-1.5 hover:text-primary'
                  >
                     <Mail className='size-4 text-muted-foreground' />
                     {profile.officialEmail}
                  </a>
                  {profile.phone && (
                     <a
                        href={`tel:${profile.phone.replace(/\s/g, '')}`}
                        className='inline-flex items-center gap-1.5 hover:text-primary'
                     >
                        <Phone className='size-4 text-muted-foreground' />
                        {profile.phone}
                     </a>
                  )}
                  {links.map((l) => (
                     <a
                        key={l.href}
                        href={l.href}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='inline-flex items-center gap-1.5 hover:text-primary'
                     >
                        <Globe className='size-4 text-muted-foreground' />
                        {l.label}
                     </a>
                  ))}
               </div>
            </div>
            <div className='flex gap-2'>
               <Button variant='outline' className='rounded-full' onClick={() => setEditReach(true)}>
                  <Pencil />
                  Contact & links
               </Button>
               {profile.canEditJob && (
                  <Button
                     className='rounded-full'
                     render={<Link href={`${basePath}/job`} />}
                     nativeButton={false}
                  >
                     <Briefcase />
                     Job details
                  </Button>
               )}
            </div>
         </div>
         <SheetForm
            open={editReach}
            onOpenChange={setEditReach}
            title='Contact & links'
            description='How colleagues can reach you.'
            fields={REACH_FIELDS}
            defaults={toFormValues(REACH_FIELDS, profile)}
            employeeId={profile.id}
            onSave={(data) => m.group.mutateAsync({ id: profile.id, group: 'reach', data })}
         />
      </Card>
   );
}

function SectionNav({ basePath, active }: { basePath: string; active: string }) {
   return (
      <nav
         className='no-scrollbar flex gap-1.5 overflow-x-auto pb-1 lg:sticky lg:top-0 lg:flex-col lg:overflow-visible'
         aria-label='Profile sections'
      >
         {SECTIONS.map((s) => {
            const on = s.path === active;
            return (
               <Link
                  key={s.path}
                  href={s.path ? `${basePath}/${s.path}` : basePath}
                  aria-current={on ? 'page' : undefined}
                  className={cn(
                     'flex shrink-0 items-center gap-2.5 rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors lg:rounded-xl',
                     on
                        ? 'bg-card text-primary shadow-soft ring-1 ring-border'
                        : 'text-muted-foreground hover:bg-card/70 hover:text-foreground',
                  )}
               >
                  <s.icon className='size-4' />
                  {s.label}
               </Link>
            );
         })}
      </nav>
   );
}

function BasicInfo({ profile, basePath, tab }: { profile: Profile; basePath: string; tab: string }) {
   const m = useProfileMutations(profile.id);
   const save = (group: 'personal' | 'biographical' | 'family') => (data: Record<string, unknown>) =>
      m.group.mutateAsync({ id: profile.id, group, data });
   return (
      <div className='flex flex-col gap-5'>
         <div className='no-scrollbar flex gap-1 overflow-x-auto rounded-full bg-muted p-1'>
            {BASIC_TABS.map((t) => (
               <Link
                  key={t.path}
                  href={t.path ? `${basePath}/basic/${t.path}` : basePath}
                  className={cn(
                     'shrink-0 rounded-full px-4 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
                     t.path === tab
                        ? 'bg-card text-foreground shadow-soft'
                        : 'text-muted-foreground hover:text-foreground',
                  )}
               >
                  {t.label}
               </Link>
            ))}
         </div>
         {tab === '' && (
            <div className='grid gap-5 xl:grid-cols-2'>
               <InfoCard
                  title='Personal information'
                  fields={PERSONAL_FIELDS}
                  record={profile}
                  employeeId={profile.id}
                  onSave={save('personal')}
               />
               <InfoCard
                  title='Family'
                  fields={FAMILY_FIELDS}
                  record={profile}
                  employeeId={profile.id}
                  onSave={save('family')}
               />
               <InfoCard
                  title='Biographical information'
                  fields={BIOGRAPHICAL_FIELDS}
                  record={profile}
                  employeeId={profile.id}
                  onSave={save('biographical')}
                  className='xl:col-span-2'
               />
            </div>
         )}
         {tab === 'address' && (
            <div className='grid gap-5 xl:grid-cols-2'>
               {(['present', 'permanent'] as const).map((kind) => (
                  <InfoCard
                     key={kind}
                     title={kind === 'present' ? 'Present address' : 'Permanent address'}
                     fields={ADDRESS_FIELDS}
                     record={profile[kind]}
                     employeeId={profile.id}
                     onSave={(data) => m.address.mutateAsync({ id: profile.id, kind, data })}
                  />
               ))}
            </div>
         )}
         {tab === 'contact' && <RecordSection section='contacts' employeeId={profile.id} />}
         {tab === 'emergency' && <RecordSection section='emergencyContacts' employeeId={profile.id} />}
         {tab === 'references' && <RecordSection section='references' employeeId={profile.id} />}
      </div>
   );
}

function JobDetails({ profile }: { profile: Profile }) {
   const trpc = useTRPC();
   const m = useProfileMutations(profile.id);
   const people = useQuery({ ...trpc.employee.people.queryOptions(), enabled: profile.canEditJob });
   const choices = (people.data ?? []).filter((p) => p.id !== profile.id);
   return (
      <div className='grid gap-5 xl:grid-cols-[1.6fr_1fr]'>
         <InfoCard
            title='Job details'
            description={
               profile.canEditJob ? 'Managed by HR.' : 'Managed by HR. Ask HR if something here is wrong.'
            }
            fields={JOB_FIELDS}
            record={profile}
            employeeId={profile.id}
            editable={profile.canEditJob}
            onSave={(data) => m.group.mutateAsync({ id: profile.id, group: 'job', data })}
         />
         <Panel title='Reports to' description='Who this person’s manager is.'>
            {profile.canEditJob ? (
               <Select
                  value={profile.manager ? String(profile.manager.id) : 'none'}
                  items={[
                     { value: 'none', label: 'No manager' },
                     ...choices.map((p) => ({ value: String(p.id), label: p.name })),
                  ]}
                  onValueChange={(v) =>
                     void m.manager
                        .mutateAsync({ id: profile.id, managerId: v === 'none' || !v ? null : Number(v) })
                        .then(() => toast.success('Manager updated'))
                        .catch((e: Error) => toast.error(e.message))
                  }
               >
                  <SelectTrigger className='w-full'>
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value='none'>No manager</SelectItem>
                     {choices.map((p) => (
                        <SelectItem key={p.id} value={String(p.id)}>
                           {p.name}
                           <span className='ml-1 text-muted-foreground'>· {p.designation}</span>
                        </SelectItem>
                     ))}
                  </SelectContent>
               </Select>
            ) : profile.manager ? (
               <div className='flex items-center gap-3'>
                  <PersonAvatar name={profile.manager.name} className='size-10' />
                  <div>
                     <p className='font-semibold'>{profile.manager.name}</p>
                     <p className='text-sm text-muted-foreground'>{profile.manager.designation}</p>
                  </div>
               </div>
            ) : (
               <p className='text-sm text-muted-foreground'>No manager assigned.</p>
            )}
         </Panel>
      </div>
   );
}

const LIST_PATHS: Record<string, ListSectionId> = {
   academic: 'academic',
   employment: 'employment',
   training: 'training',
   activities: 'activities',
   documents: 'documents',
};

/** A whole profile: header, section menu and the chosen section. */
export function ProfileView({
   employeeId,
   basePath,
   segments,
}: {
   employeeId: number;
   basePath: string;
   segments: string[];
}) {
   const trpc = useTRPC();
   const profile = useQuery(trpc.employee.profile.queryOptions({ id: employeeId }));
   const [first = '', second = ''] = segments;
   const active = first === 'basic' ? '' : first;

   if (profile.isPending) {
      return (
         <div className='flex flex-col gap-6'>
            <Skeleton className='h-56 rounded-2xl' />
            <Skeleton className='h-80 rounded-2xl' />
         </div>
      );
   }
   if (profile.error) {
      return (
         <p className='rounded-2xl bg-card p-8 text-center text-muted-foreground shadow-soft'>
            {profile.error.message}
         </p>
      );
   }
   const p = profile.data;

   return (
      <div className='flex flex-col gap-6'>
         <ProfileHeader profile={p} basePath={basePath} />
         <div className='grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]'>
            <SectionNav basePath={basePath} active={active} />
            <div className='min-w-0'>
               {active === '' && (
                  <BasicInfo profile={p} basePath={basePath} tab={first === 'basic' ? second : ''} />
               )}
               {active === 'job' && <JobDetails profile={p} />}
               {LIST_PATHS[active] && (
                  <RecordSection key={active} section={LIST_PATHS[active]!} employeeId={p.id} />
               )}
               {active === 'family' && (
                  <div className='flex flex-col gap-10'>
                     <RecordSection section='dependents' employeeId={p.id} />
                     <RecordSection section='nominees' employeeId={p.id} />
                  </div>
               )}
            </div>
         </div>
      </div>
   );
}
