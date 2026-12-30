/**
 * Logo WinMart® dùng chung (Vector SVG sắc nét, đồng nhất kích thước/nét
 * cho thanh điều hướng đỏ, thẻ đăng nhập và slogan).
 */
export default function WinMartLogo({
  color = '#FFFFFF',
  regColor,
  width = 144,
  height = 36,
  outlineColor = 'none',
  outlineWidth = 0,
  className = '',
}) {
  const rColor = regColor || color;
  const hasOutline = outlineColor && outlineColor !== 'none' && outlineWidth > 0;

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 212 50"
      fill="none"
      className={className}
      role="img"
      aria-label="WinMart"
    >
      {/* Stylized bold rounded WinMart 'W' */}
      <path
        d="M11 10.5C13.6 9.9 15.8 11.4 16.7 14.3L22.3 32.1L27.9 16.6C28.8 14.1 30.8 12.8 33.1 12.8C35.4 12.8 37.3 14.1 38.2 16.6L43.5 32.1L49.4 13.7C50.2 11.1 52.3 9.7 54.8 10.3C57.2 10.9 58.6 13.1 57.8 15.8L48.7 41.4C47.7 44.1 45.6 45.4 43.2 45.4C40.7 45.4 38.7 44 37.7 41.3L33 27.9L28 41.3C27 44 25 45.4 22.5 45.4C20.1 45.4 18 44.1 17 41.4L8.2 16.3C7.3 13.7 8.6 11.1 11 10.5Z"
        fill={color}
        stroke={hasOutline ? outlineColor : 'none'}
        strokeWidth={hasOutline ? outlineWidth : 0}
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
        strokeWidth={hasOutline ? outlineWidth : 0}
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
      {/* Superscript ® mark */}
      <text
        x="176"
        y="19"
        fill={rColor}
        stroke={hasOutline ? outlineColor : 'none'}
        strokeWidth={hasOutline ? Math.max(2, outlineWidth * 0.45) : 0}
        strokeLinejoin="round"
        paintOrder="stroke fill"
        fontSize="13.5"
        fontWeight="800"
        fontFamily="'Segoe UI', Arial, sans-serif"
      >
        ®
      </text>
    </svg>
  );
}
