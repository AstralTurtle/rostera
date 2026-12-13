import { NextResponse } from "next/server";

const LICENSING_API_URL =
  process.env.LICENSING_API_URL ?? "http://licensing-api:8001";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const response = await fetch(
      `${LICENSING_API_URL}/licensing/admin/login`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: body.email,
          password: body.password,
        }),
        cache: "no-store",
      },
    );

    const result = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        { detail: result.detail ?? "Login failed" },
        { status: response.status },
      );
    }

    const { access_token, admin } = result;

    if (typeof access_token !== "string" || !admin) {
      return NextResponse.json(
        { detail: "Invalid licensing service response" },
        { status: 502 },
      );
    }

    const res = NextResponse.json({ admin });

    res.cookies.set("rostera.admin_token", access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/api/admin",
      maxAge: 60 * 60,
    });

    return res;
  } catch {
    return NextResponse.json(
      { detail: "Unable to reach the licensing service" },
      { status: 502 },
    );
  }
}
