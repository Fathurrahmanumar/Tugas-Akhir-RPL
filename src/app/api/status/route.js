import { NextResponse } from "next/server";

export async function GET(req) {
  try {
    const serverKey = process.env.MIDTRANS_SERVER_KEY;
    const isProduction =
      process.env.MIDTRANS_IS_PRODUCTION === "true";

    const { searchParams } = new URL(req.url);
    const orderId = searchParams.get("orderId");

    if (!orderId) {
      return NextResponse.json(
        { error: "orderId is required" },
        { status: 400 }
      );
    }

    if (!serverKey) {
      return NextResponse.json(
        {
          error:
            "MIDTRANS_SERVER_KEY tidak ditemukan",
        },
        { status: 500 }
      );
    }

    const authString = Buffer.from(
      `${serverKey}:`
    ).toString("base64");

    const baseUrl = isProduction
      ? "https://api.midtrans.com"
      : "https://api.sandbox.midtrans.com";

    const response = await fetch(
      `${baseUrl}/v2/${orderId}/status`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Basic ${authString}`,
        },
      }
    );

    const data = await response.json();

    return NextResponse.json(data);
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      {
        error: error.message,
      },
      { status: 500 }
    );
  }
}