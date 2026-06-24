import { NextResponse } from 'next/server';

const MIDTRANS_SERVER_KEY = process.env.MIDTRANS_SERVER_KEY;

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const orderId = searchParams.get('orderId');

    if (!orderId) {
      return NextResponse.json({ error: 'orderId is required' }, { status: 400 });
    }

    if (!MIDTRANS_SERVER_KEY) {
      return NextResponse.json({ error: 'Server Key Midtrans belum dikonfigurasi!' }, { status: 400 });
    }

    const authString = Buffer.from(MIDTRANS_SERVER_KEY + ':').toString('base64');
    const response = await fetch(`https://api.midtrans.com/v2/${orderId}/status`, {
      headers: {
        'Accept': 'application/json',
        'Authorization': `Basic ${authString}`
      }
    });

    const data = await response.json();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
