import { headers } from 'next/headers';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { MAX_UPLOAD_BYTES } from '@/lib/sections';
import { filePrefix, viewerOf } from '@/server/api/access';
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
export async function POST(request: Request) {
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

   const viewer = await viewerOf(session.user);
   if (!viewer.isHr && viewer.employeeId !== parsed.data.employeeId) {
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
