import { NextResponse } from 'next/server';

export async function GET() {
  if (
    process.env.NODE_ENV === 'development' &&
    process.env.USE_MOCK_DASHBOARD === 'true'
  ) {
    const { mockDashboardData } = await import('@/lib/mock-dashboard-data');
    return NextResponse.json(mockDashboardData);
  }

  try {
    const { db } = await import('@/lib/firebase-admin');
    const doc = await db.collection('dashboard').doc('latest').get();

    if (!doc.exists) {
      return NextResponse.json({ error: 'No data found' }, { status: 404 });
    }

    return NextResponse.json(doc.data());
  } catch (error) {
    console.error('[Dashboard Read Error]', error);
    return NextResponse.json(
      { error: 'Failed to fetch dashboard data' },
      { status: 500 },
    );
  }
}
