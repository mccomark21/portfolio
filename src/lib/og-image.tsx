import { ImageResponse } from "next/og";
import { OG_IMAGE_SIZE } from "./metadata.ts";

/**
 * The shared image for a detail page: the title and the summary on the site
 * colors. The colors come from `:root` in src/app/globals.css. ImageResponse
 * cannot read CSS variables, so the values are copied here.
 *
 * The image uses the default font of `next/og`. The site adds no font file.
 */

const COLORS = {
  nav: "#0d5c63",
  bgPrimary: "#f7f4ef",
  textDark: "#2b2b2b",
};

export function renderOgImage(title: string, summary: string): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "72px 80px",
          background: COLORS.bgPrimary,
          borderTop: `24px solid ${COLORS.nav}`,
          color: COLORS.textDark,
        }}
      >
        <div style={{ display: "flex", fontSize: 68, color: COLORS.nav, lineHeight: 1.15 }}>
          {title}
        </div>
        <div style={{ display: "flex", fontSize: 34, marginTop: 32, lineHeight: 1.4 }}>{summary}</div>
      </div>
    ),
    { ...OG_IMAGE_SIZE },
  );
}
