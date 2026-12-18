import { expect, type Page } from "@playwright/test";

export async function confirmDelete(page: Page) {
  const dialog = page.getByRole("dialog", { name: /^Delete / });
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(dialog).not.toBeVisible();
}
