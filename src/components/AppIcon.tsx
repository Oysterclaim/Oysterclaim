import Svg, { Circle, Line, Path, Polyline } from "react-native-svg";

type AppIconName =
  | "arrow-up-right"
  | "bell"
  | "filter"
  | "heart"
  | "minus"
  | "notifications"
  | "plus"
  | "search"
  | "trash-2"
  | "x";

type Props = {
  name: AppIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
};

export function AppIcon({ name, size = 16, color = "#153F33", strokeWidth = 2 }: Props) {
  const common = {
    stroke: color,
    strokeWidth,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none",
  };

  switch (name) {
    case "heart":
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path
            {...common}
            d="M20.8 5.6a5 5 0 0 0-7.1 0L12 7.3l-1.7-1.7a5 5 0 1 0-7.1 7.1L12 21.5l8.8-8.8a5 5 0 0 0 0-7.1Z"
          />
        </Svg>
      );
    case "search":
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Circle {...common} cx="11" cy="11" r="7" />
          <Line {...common} x1="20" y1="20" x2="16.65" y2="16.65" />
        </Svg>
      );
    case "x":
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Line {...common} x1="18" y1="6" x2="6" y2="18" />
          <Line {...common} x1="6" y1="6" x2="18" y2="18" />
        </Svg>
      );
    case "trash-2":
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Polyline {...common} points="3 6 5 6 21 6" />
          <Path {...common} d="M19 6l-1 14H6L5 6" />
          <Path {...common} d="M10 11v6" />
          <Path {...common} d="M14 11v6" />
          <Path {...common} d="M9 6V4h6v2" />
        </Svg>
      );
    case "filter":
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path {...common} d="M4 6h16" />
          <Path {...common} d="M7 12h10" />
          <Path {...common} d="M10 18h4" />
        </Svg>
      );
    case "arrow-up-right":
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Line {...common} x1="7" y1="17" x2="17" y2="7" />
          <Polyline {...common} points="7 7 17 7 17 17" />
        </Svg>
      );
    case "bell":
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path {...common} d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <Path {...common} d="M10.5 21a1.5 1.5 0 0 0 3 0" />
        </Svg>
      );
    case "plus":
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Line {...common} x1="12" y1="5" x2="12" y2="19" />
          <Line {...common} x1="5" y1="12" x2="19" y2="12" />
        </Svg>
      );
    case "minus":
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Line {...common} x1="5" y1="12" x2="19" y2="12" />
        </Svg>
      );
    case "notifications":
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path {...common} d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <Path {...common} d="M10.5 21a1.5 1.5 0 0 0 3 0" />
          <Circle cx="18.5" cy="5.5" r="2.5" fill={color} stroke="none" />
        </Svg>
      );
    default:
      return null;
  }
}
