import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const LICENSING_API_URL =
  process.env.LICENSING_API_URL ?? "http://licensing-api:8001";

const ALLOWED_PATHS = [
  "licensing/admin/me",
  "licensing/institutions",
  "licensing/plans",
  "licensing/subscriptions",
  "licensing/payments",
];

async function proxy(request: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get("rostera.admin_token")?.value;

  if (!token) {
    return NextResponse.json(
      { detail: "Administrator authentication required" },
      { status: 401 },
    );
  }

  let path: string;
  try {
    const encodedPath = request.nextUrl.pathname.replace(/^\/api\/admin\//, "");
    path = decodeURIComponent(encodedPath);
  } catch {
    return NextResponse.json(
      { detail: "Endpoint not allowed" },
      { status: 404 },
    );
  }

  const pathSegments = path.split("/");
  const hasUnsafePathSegment =
    path.includes("\\") ||
    path.includes("%") ||
    pathSegments.some(
      (segment) => segment === "" || segment === "." || segment === "..",
    );

  if (hasUnsafePathSegment) {
    return NextResponse.json(
      { detail: "Endpoint not allowed" },
      { status: 404 },
    );
  }

  const allowed = ALLOWED_PATHS.some(
    (base) => path === base || path.startsWith(`${base}/`),
  );

  if (!allowed) {
    return NextResponse.json(
      { detail: "Endpoint not allowed" },
      { status: 404 },
    );
  }

  try {
    const response = await fetch(
      `${LICENSING_API_URL}/${path}${request.nextUrl.search}`,
      {
        method: request.method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(request.headers.get("content-type")
            ? { "Content-Type": request.headers.get("content-type")! }
            : {}),
        },
        ...(request.method !== "GET" && request.method !== "HEAD"
          ? { body: await request.text() }
          : {}),
        cache: "no-store",
      },
    );

    const body = await response.text();

    return new NextResponse(body || null, {
      status: response.status,
      headers: {
        "Content-Type":
          response.headers.get("content-type") ?? "application/json",
      },
    });
  } catch {
    return NextResponse.json(
      { detail: "Unable to reach the licensing service" },
      { status: 502 },
    );
  }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
