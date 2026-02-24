import { NextRequest, NextResponse } from 'next/server';

const PYTHON_SERVICE_URL = process.env.PYTHON_SERVICE_URL || 'http://localhost:8001';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const res = await fetch(`${PYTHON_SERVICE_URL}/api/export-expense-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errorText = await res.text();
      return NextResponse.json(
        { error: `Export failed: ${errorText}` },
        { status: res.status }
      );
    }

    const blob = await res.blob();
    const contentDisposition = res.headers.get('content-disposition') || 'attachment; filename="Expense_Claim.xlsm"';

    return new NextResponse(blob, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.ms-excel.sheet.macroEnabled.12',
        'Content-Disposition': contentDisposition,
      },
    });
  } catch (error) {
    console.error('Export proxy error:', error);
    return NextResponse.json(
      { error: 'Failed to connect to receipt processing service' },
      { status: 502 }
    );
  }
}
