import { NextResponse } from 'next/server';
import { requireApiSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';

export async function GET() {
  try {
    const { session, farmId } = await requireApiSession('farm.read');
    const snapshot = await getFarmWorkspaceSnapshot(session.user.id, farmId, {
      backendMode: session.backendMode,
    });
    return NextResponse.json(
      { ok: true, session, snapshot },
      {
        headers: {
          'Cache-Control': 'private, no-store, max-age=0',
        },
      }
    );
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode ?? 500;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memuat data peternakan.' },
      { status }
    );
  }
}
