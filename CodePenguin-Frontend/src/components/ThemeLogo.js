"use client";
import { useTheme } from "@/context/ThemeProvider";

/**
 * ThemeLogo - Renders the correct CodePenguin logo based on the current theme.
 * - Dark mode  → /assets/code_penguin_logo.png       (white/light logo)
 * - Light mode → /assets/code_penguin_dark_logo.png   (dark logo)
 *
 * Uses a plain <img> tag to avoid React 19 Image constructor preload bug
 * with next/image.
 */
export default function ThemeLogo({
  width = 210,
  height = 60,
  priority = false,
  className = "",
  alt = "Code Penguin",
}) {
  const { theme } = useTheme();

  const src =
    theme === "dark"
      ? "/assets/code_penguin_logo.png"
      : "/assets/code_penguin_dark_logo.png";

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      className={className}
      style={{ width, height, objectFit: "contain" }}
      {...(priority ? { fetchPriority: "high" } : {})}
    />
  );
}

