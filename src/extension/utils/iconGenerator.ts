import {
  GLUCOSE_COLORS,
  GLUCOSE_STATUS_LABELS,
  GLUCOSE_TEXT_COLORS,
  STALE_COLORS,
  getGlucoseZone,
} from "../config/glucoseConfig";

const DEFAULT_ICON_PATHS = {
  16: "icons/icon16.png",
  32: "icons/icon32.png",
  48: "icons/icon48.png",
  128: "icons/icon128.png",
};
const DEFAULT_TITLE = "CGM Glucose Monitor - Setup Required";
import { formatDelta, getTrendArrowSymbol } from "./trendUtils";

export class IconGenerator {
  /** Restores the static extension icon and title (no glucose shown). */
  static async resetIcon(): Promise<void> {
    await chrome.action?.setIcon?.({ path: DEFAULT_ICON_PATHS });
    await chrome.action?.setTitle?.({ title: DEFAULT_TITLE });
  }

  static async updateBrowserIcon(
    value: number,
    isStale: boolean = false,
    trendArrow?: number,
    delta?: number | null,
  ): Promise<void> {
    try {
      console.log(`Generating icon for glucose value: ${value} mg/dL`);

      const size = 32;
      const canvas = new OffscreenCanvas(size, size);
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        console.error(
          "Failed to get 2D rendering context for OffscreenCanvas.",
        );
        return;
      }

      // Determine colors based on glucose range using config or gray if stale
      let bgColor: string;
      let textColor: string;
      let status: string;

      if (isStale) {
        bgColor = STALE_COLORS.background;
        textColor = STALE_COLORS.text;
        status = "Data Stale";
      } else {
        const glucoseZone = getGlucoseZone(value);
        bgColor = GLUCOSE_COLORS[glucoseZone];
        textColor = GLUCOSE_TEXT_COLORS[glucoseZone];
        status = GLUCOSE_STATUS_LABELS[glucoseZone];
      }

      // Fill the entire canvas with the background color
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, size, size); // Fills the entire 32x32 area

      // Set text properties
      let fontSize = 20; // Start with a desired font size
      const displayValue = value.toString();
      const textPadding = 1; // Desired padding from the icon border

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = textColor;

      // Dynamically adjust font size to ensure it fits with padding
      do {
        ctx.font = `bold ${fontSize}px Arial`;
        const textMetrics = ctx.measureText(displayValue);
        // Check if text width with padding exceeds canvas width
        if (textMetrics.width + 2 * textPadding <= size) {
          break; // Text fits, exit loop
        }
        fontSize--; // Reduce font size
      } while (fontSize > 10); // Don't go below a reasonable minimum font size

      // Draw the glucose value centered within the entire icon
      ctx.fillText(displayValue, size / 2, size / 2 + 1); // +1 for slight vertical adjustment

      // Get ImageData from the canvas
      const imageData = ctx.getImageData(0, 0, size, size);

      // Update browser action icon
      if (chrome.action && chrome.action.setIcon) {
        await chrome.action.setIcon({
          imageData: {
            [size]: imageData,
          },
        });
        console.log(
          `✓ Updated browser icon showing "${displayValue}" (bg: ${bgColor}, text: ${textColor})`,
        );
      }

      // Update title with current value, trend arrow, delta, and status
      if (chrome.action && chrome.action.setTitle) {
        const trendSuffix =
          trendArrow !== undefined ? ` ${getTrendArrowSymbol(trendArrow)}` : "";
        const deltaSuffix =
          delta !== undefined && delta !== null
            ? ` (${formatDelta(delta)})`
            : "";
        const title = `Glucose: ${value} mg/dL${trendSuffix}${deltaSuffix} (${status})`;
        await chrome.action.setTitle({ title });
        console.log(`✓ Updated browser title: ${title}`);
      }
    } catch (error) {
      console.error("Failed to update browser icon:", error);
      // Fallback: Update title even if icon fails
      if (chrome.action && chrome.action.setTitle) {
        await chrome.action.setTitle({
          title: `Glucose: ${value} mg/dL`,
        });
      }
    }
  }
}
