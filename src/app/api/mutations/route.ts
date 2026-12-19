import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { ZodError } from 'zod';
import { ACTIVE_FARM_COOKIE, requireApiSession } from '@/lib/auth/session';
import { applyDomainMutation, type MutationActionName } from '@/lib/db/repository';
import { AuthorizationError } from '@/lib/permissions/rbac';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: MutationActionName;
      payload?: Record<string, unknown>;
    };

    if (!body.action || !body.payload) {
      return NextResponse.json(
        { error: 'Parameter action dan payload wajib disertakan.' },
        { status: 400 }
      );
    }

    const { session, farmId, role } = await requireApiSession(undefined, {
      allowWithoutFarm: body.action === 'create_farm',
    });

    const result = await applyDomainMutation({
      userId: session.user.id,
      actorName: session.user.full_name,
      farmId,
      role,
      action: body.action,
      payload: body.payload,
      backendMode: session.backendMode,
    });

    if (body.action === 'create_farm' && result.ok && result.id) {
      const cookieStore = await cookies();
      cookieStore.set(ACTIVE_FARM_COOKIE, result.id, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 86400 * 30,
      });
    }

    if (result.status === 'conflict') {
      return NextResponse.json(result, { status: 409 });
    }

    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        {
          error: err.issues[0]?.message ?? 'Data formulir tidak valid.',
          issues: err.issues,
        },
        { status: 400 }
      );
    }
    const status = (err as Error & { statusCode?: number }).statusCode ?? 400;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menyimpan perubahan.' },
      { status }
    );
  }
}
