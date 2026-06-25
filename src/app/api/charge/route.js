import { NextResponse } from "next/server";

export async function POST(req) {
  try {
    const serverKey = process.env.MIDTRANS_SERVER_KEY;
    const isProduction =
      process.env.MIDTRANS_IS_PRODUCTION === "true";

    if (!serverKey) {
      return NextResponse.json(
        {
          error:
            "MIDTRANS_SERVER_KEY tidak ditemukan di .env.local",
        },
        { status: 500 }
      );
    }

    const orderData = await req.json();

    const orderId = `QORDER-${orderData.orderId}-${Date.now()}`;

    const payload = {
      payment_type: "gopay",
      transaction_details: {
        order_id: orderId,
        gross_amount: Number(orderData.total),
      },
      customer_details: {
        first_name: orderData.customerName || "Customer",
        phone: orderData.whatsapp || "",
      },
      item_details: (orderData.items || []).map((item) => ({
        id: String(item.id),
        price: Number(item.price),
        quantity: Number(item.quantity),
        name: item.name,
      })),
    };

    const authString = Buffer.from(
      `${serverKey}:`
    ).toString("base64");

    const midtransUrl = isProduction
      ? "https://api.midtrans.com/v2/charge"
      : "https://api.sandbox.midtrans.com/v2/charge";

    console.log("MIDTRANS URL:", midtransUrl);
    console.log("SERVER KEY EXISTS:", !!serverKey);

    const response = await fetch(midtransUrl, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Basic ${authString}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    console.log("MIDTRANS RESPONSE:", data);

    if (!response.ok) {
      return NextResponse.json(
        {
          success: false,
          status: response.status,
          midtrans: data,
        },
        { status: response.status }
      );
    }

    let qrUrl = "";

    if (Array.isArray(data.actions)) {
      const qrAction = data.actions.find(
        (action) =>
          action.name === "generate-qr-code"
      );

      if (qrAction) {
        qrUrl = qrAction.url;
      }
    }

    return NextResponse.json({
      success: true,
      order_id: orderId,
      transaction_id: data.transaction_id,
      qr_url: qrUrl,
      raw: data,
    });
  } catch (error) {
    console.error("MIDTRANS ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        error: error.message,
      },
      { status: 500 }
    );
  }
}