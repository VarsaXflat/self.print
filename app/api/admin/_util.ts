export async function adminOk(req: Request) {
  const envPin =
    process.env.ADMIN_PIN || "123456";

  const header =
    req.headers.get("x-admin-pin");

  if (header === envPin) {
    return true;
  }

  try {
    const url = new URL(req.url);

    return (
      url.searchParams.get("pin") ===
      envPin
    );
  } catch {
    return false;
  }
}