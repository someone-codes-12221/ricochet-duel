import '@fontsource/londrina-outline';
import '@fontsource/londrina-solid';
import '@fontsource/syne-tactile';
import '@fontsource/metal-mania';
import '@fontsource/rubik-glitch';

export const FONT_MENU = '"Londrina Outline", "Londrina Solid", system-ui, sans-serif';
export const FONT_MENU_SOLID = '"Londrina Solid", system-ui, sans-serif';
export const FONT_GAME = '"Syne Tactile", "Metal Mania", system-ui, sans-serif';
export const FONT_CARD = '"Rubik Glitch", system-ui, sans-serif';
export const FONT_UI_BODY = 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif';

export async function ensureFontsLoaded(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      await Promise.allSettled([
        document.fonts.load('400 32px "Londrina Outline"'),
        document.fonts.load('400 32px "Londrina Solid"'),
        document.fonts.load('400 24px "Syne Tactile"'),
        document.fonts.load('400 24px "Metal Mania"'),
        document.fonts.load('400 26px "Rubik Glitch"'),
      ]);
      await document.fonts.ready;
    } catch {
      // Fall back gracefully if font loading API fails
    }
  }
}
