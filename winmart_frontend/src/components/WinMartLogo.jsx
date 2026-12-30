/**
 * Logo WinMart+ dùng chung (Vector SVG sắc nét, đồng nhất tuyệt đối giữa
 * header đỏ, thẻ đăng nhập và slogan).
 */
export function WinMartLogoContent({
  color = '#FFFFFF',
  plusColor,
  outlineColor = 'none',
  outlineWidth = 0,
}) {
  const pColor = plusColor || color;
  const hasOutline = outlineColor && outlineColor !== 'none' && outlineWidth > 0;
  const strokeWidth = hasOutline ? outlineWidth : 0;

  return (
    <>
      {/* Stylized bold rounded WinMart 'W' */}
      <path
        d="M11 10.5C13.6 9.9 15.8 11.4 16.7 14.3L22.3 32.1L27.9 16.6C28.8 14.1 30.8 12.8 33.1 12.8C35.4 12.8 37.3 14.1 38.2 16.6L43.5 32.1L49.4 13.7C50.2 11.1 52.3 9.7 54.8 10.3C57.2 10.9 58.6 13.1 57.8 15.8L48.7 41.4C47.7 44.1 45.6 45.4 43.2 45.4C40.7 45.4 38.7 44 37.7 41.3L33 27.9L28 41.3C27 44 25 45.4 22.5 45.4C20.1 45.4 18 44.1 17 41.4L8.2 16.3C7.3 13.7 8.6 11.1 11 10.5Z"
        fill={color}
        stroke={hasOutline ? outlineColor : 'none'}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        strokeLinecap="round"
        paintOrder="stroke fill"
      />
      {/* Unified geometric bold wordmark 'inMart' */}
      <text
        x="61"
        y="40.5"
        fill={color}
        stroke={hasOutline ? outlineColor : 'none'}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        strokeLinecap="round"
        paintOrder="stroke fill"
        fontSize="35.5"
        fontWeight="900"
        fontFamily="'Nunito', 'Quicksand', 'Segoe UI Rounded', 'Arial Rounded MT Bold', 'Segoe UI', Arial, sans-serif"
        letterSpacing="-0.8"
      >
        inMart
      </text>
      {/* Superscript bold geometric '+' */}
      <path
        d="M181 10.5V22.5M175 16.5H187"
        stroke={hasOutline ? outlineColor : pColor}
        strokeWidth={hasOutline ? Math.max(6, strokeWidth * 0.72) : 3.2}
        strokeLinecap="round"
      />
      {hasOutline && (
        <path
          d="M181 10.5V22.5M175 16.5H187"
          stroke={pColor}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      )}
    </>
  );
}

export default function WinMartLogo({
  color = '#FFFFFF',
  plusColor,
  width = 148,
  height = 36,
  outlineColor = 'none',
  outlineWidth = 0,
  className = '',
}) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 202 50"
      fill="none"
      className={className}
      role="img"
      aria-label="WinMart+"
    >
      <WinMartLogoContent
        color={color}
        plusColor={plusColor}
        outlineColor={outlineColor}
        outlineWidth={outlineWidth}
      />
    </svg>
  );
}
