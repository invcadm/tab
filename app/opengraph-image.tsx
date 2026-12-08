import { ImageResponse } from "next/og";

export const alt = "Tab · Split the bill, settle in any token";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          background: "#F6F1E7",
          padding: "64px 72px",
          color: "#17140F",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", fontSize: 54, letterSpacing: "-0.04em" }}>
            Tab<span style={{ color: "#E4572E" }}>.</span>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 20,
              color: "#726A5C",
              letterSpacing: "0.08em",
              textTransform: "uppercase",
            }}
          >
            Consumer app · Solana
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div
            style={{
              display: "flex",
              fontSize: 76,
              lineHeight: 1.02,
              letterSpacing: "-0.045em",
              maxWidth: 980,
            }}
          >
            One bill. Everyone pays in the coin they already hold.
          </div>
          <div style={{ display: "flex", fontSize: 26, color: "#726A5C" }}>
            Split the check · settle in USDC · powered by CoinGecko + Solana
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 20,
            color: "#726A5C",
          }}
        >
          <div style={{ display: "flex" }}>No accounts · No custody · One link</div>
          <div style={{ display: "flex" }}>Data by CoinGecko</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
