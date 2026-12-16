import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Picks a radio or checkbox the way a person does: through its visible label.
 * The choice cards draw a styled span over a hidden input, so a forced check on
 * the input once missed; the label click always lands, and the assertion proves it.
 */
export async function choose(page: Page, input: Locator): Promise<void> {
  await page.locator('label').filter({ has: input }).click();
  await expect(input).toBeChecked();
}
