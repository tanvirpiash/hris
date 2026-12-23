import { headers } from 'next/headers';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { inRequestScope } from '@/server/api/request-scope';
import { MAX_UPLOAD_BYTES } from '@/lib/sections';
import { eq } from 'drizzle-orm';
import { filePrefix, orgFromCookieHeader, viewerOf } from '@/server/api/access';
import { db } from '@/server/db';
import { employee } from '@/server/db/schema';
import { saveUpload } from '@/server/lib/storage';

export const dynamic = 'force-dynamic';

const KINDS = ['photo', 'attachment', 'document'] as const;
const ALLOWED =
   /^(image\/(png|jpeg|webp|gif)|application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/;

/**
 * Uploads one file for an employee: `multipart/form-data` with `file`, `employeeId` and `kind`.
 * Only the employee themself or HR may upload; the stored key is namespaced by employee so a
 * form can never attach someone else's file (see assertOwnFile).
 */
async function handlePOST(request: Request) {
   const session = await auth.api.getSession({ headers: await headers() });
   if (!session) return Response.json({ message: 'Sign in again.' }, { status: 401 });

   const form = await request.formData().catch(() => null);
   const parsed = z
      .object({ employeeId: z.coerce.number().int().positive(), kind: z.enum(KINDS) })
      .safeParse({ employeeId: form?.get('employeeId'), kind: form?.get('kind') });
   const file = form?.get('file');
   if (!parsed.success || !(file instanceof File)) {
      return Response.json({ message: 'Choose a file to upload.' }, { status: 400 });
   }

   // Your own profile, or (HR) a profile in YOUR ACTIVE company: never another company's employee.
   const viewer = await viewerOf(session.user, orgFromCookieHeader(request.headers.get('cookie')));
   const [target] = await db
      .select({ orgId: employee.organizationId })
      .from(employee)
      .where(eq(employee.id, parsed.data.employeeId))
      .limit(1);
   const sameCompany = viewer.orgId !== null && target?.orgId === viewer.orgId;
   if (!sameCompany || (!viewer.isHr && viewer.employeeId !== parsed.data.employeeId)) {
      return Response.json({ message: 'You can only upload to your own profile.' }, { status: 403 });
   }
   if (file.size > MAX_UPLOAD_BYTES) {
      return Response.json({ message: 'Files can be up to 4 MB.' }, { status: 413 });
   }
   if (!ALLOWED.test(file.type) || (parsed.data.kind === 'photo' && !file.type.startsWith('image/'))) {
      return Response.json({ message: 'Use an image (PNG, JPG, WebP), PDF or Word file.' }, { status: 415 });
   }

   const saved = await saveUpload(`${filePrefix(parsed.data.employeeId)}${parsed.data.kind}s`, file);
   return Response.json({
      key: saved.path,
      name: saved.originalName,
      mimeType: saved.mimeType,
      size: saved.size,
   });
}

/** Runs inside the caller's company scope: Postgres row-level security applies to every query. */
export async function POST(request: Request) {
   return inRequestScope(request, () => handlePOST(request));
}
