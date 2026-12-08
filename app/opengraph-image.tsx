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
          background: "#FFFFFF",
          padding: "64px 72px",
          color: "#0B0D12",
          fontFamily:
            'Inter, "Segoe UI", system-ui, -apple-system, Helvetica, Arial, sans-serif',
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              fontSize: 34,
              fontWeight: 600,
              letterSpacing: "-0.03em",
            }}
          >
            Tab<span style={{ color: "#1B4DFF" }}>.</span>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 18,
              color: "#5B6472",
            }}
          >
            Consumer app · Solana
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: 72,
              fontWeight: 600,
              lineHeight: 1.04,
              letterSpacing: "-0.035em",
              maxWidth: 980,
            }}
          >
            <div style={{ display: "flex" }}>Split the bill.</div>
            <div style={{ display: "flex", color: "#5B6472", fontWeight: 400, fontStyle: "italic" }}>
              Settle in whatever you hold.
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 24, color: "#5B6472" }}>
            One link · USDC to the organizer · CoinGecko prices · Solana
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 18,
            color: "#5B6472",
            borderTop: "1px solid #E5E8EE",
            paddingTop: 20,
          }}
        >
          <div style={{ display: "flex" }}>No accounts · No custody</div>
          <div style={{ display: "flex" }}>Data by CoinGecko</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
