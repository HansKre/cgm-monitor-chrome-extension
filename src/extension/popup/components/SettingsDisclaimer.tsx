import React from "react";
import { useTheme } from "../contexts/ThemeContext";

export const SettingsDisclaimer: React.FC = () => {
  const { themeColors } = useTheme();

  return (
    <div
      data-testid="settings-disclaimer"
      style={{
        color: themeColors.text.secondary,
        padding: "12px 0",
        marginBottom: "12px",
        fontSize: "13px",
        lineHeight: "1.5",
        borderTop: `1px solid ${themeColors.border.primary}`,
        borderBottom: `1px solid ${themeColors.border.primary}`,
      }}
    >
      <div
        data-testid="settings-disclaimer-warning"
        style={{ marginBottom: "12px" }}
      >
        <strong>⚠️ Important Disclaimer:</strong> This project is not affiliated
        with Abbott Laboratories or the official FreeStyle Libre product line.
        Use at your own risk. Data accuracy may vary. Always follow guidance
        from your healthcare provider. This extension is for informational
        purposes only and should not replace professional medical advice,
        diagnosis, or treatment.
      </div>
      <div data-testid="settings-disclaimer-sync-note">
        <strong>Note:</strong> FreeStyle Libre 3 CGM readings occur every
        minute, but FreeStyle Libre cloud sync updates only every 5 minutes.
        This is a technical limitation of FreeStyle Libre, not this extension.
      </div>
    </div>
  );
};
