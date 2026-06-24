import { NextResponse } from 'next/server';

const MIDTRANS_SERVER_KEY = process.env.MIDTRANS_SERVER_KEY;

export async function POST(req) {
  try {
    const orderData = await req.json();

    if (!MIDTRANS_SERVER_KEY) {
      return NextResponse.json({ error: 'Server Key Midtrans belum dikonfigurasi!' }, { status: 400 });
    }

    const orderIdStr = 'QORDER-' + orderData.orderId + '-' + Math.round(new Date().getTime() / 1000);
    const payload = {
      payment_type: 'gopay',
      transaction_details: {
        order_id: orderIdStr,
        gross_amount: orderData.total
      },
      customer_details: {
        first_name: orderData.customerName,
        phone: orderData.whatsapp
      },
      item_details: orderData.items.map(item => ({
        id: item.id.toString(),
        price: item.price,
        quantity: item.quantity,
        name: item.name
      }))
    };

    const authString = Buffer.from(MIDTRANS_SERVER_KEY + ':').toString('base64');
    const response = await fetch('https://api.midtrans.com/v2/charge', {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'Authorization': `Basic ${authString}`
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();

    if (response.ok) {
      // Cari URL gambar QRIS dari array actions
      let qrUrl = '';
      if (data.actions && data.actions.length > 0) {
        const qrAction = data.actions.find(a => a.name === 'generate-qr-code');
        if (qrAction) qrUrl = qrAction.url;
      }

      return NextResponse.json({ order_id: orderIdStr, qr_url: qrUrl, raw: data });
    } else {
      return NextResponse.json({ error: data.status_message || data.error_messages || 'Midtrans Error' }, { status: response.status });
    }
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
