import QRCode from "qrcode";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const data = new URL(request.url).searchParams.get("data") ?? "";

  if (!/^https?:\/\//.test(data) || data.length > 1200) {
    return new Response("Bad data", { status: 400 });
  }

  const svg = await QRCode.toString(data, {
    type: "svg",
    margin: 1,
    width: 320,
    color: { dark: "#17140F", light: "#FFFDF7" },
  });

  return new Response(svg, {
    headers: {
      "content-type": "image/svg+xml",
      "cache-control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
