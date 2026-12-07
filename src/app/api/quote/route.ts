import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const backendUrl = (
      process.env.BACKEND_URL ||
      process.env.NEXT_PUBLIC_BACKEND_URL ||
      "http://localhost:4000"
    ).replace(/\/+$/, "");

    const upstream = await fetch(`${backendUrl}/api/public/quotes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await upstream.json();
    return NextResponse.json(data, { status: upstream.status });
  } catch (error) {
    console.error("Quote proxy error:", error);
    return NextResponse.json(
      {
        success: false,
        message: "An unexpected error occurred while processing your quote request. Please try again or call us directly.",
      },
      { status: 500 }
    );
  }
}
