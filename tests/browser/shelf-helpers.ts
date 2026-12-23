// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { expect, type Page } from "./fixtures";

/**
 * U.3: what the shelf must never sit on. Lists the floating pieces touching any control the
 * selector names on the page. The mini's own controls aren't its covering anything; with `dock`
 * it counts as a piece for the page's controls, as it docks beside them on a computer.
 */
export function shelfCovers(page: Page, selector: string, { dock = false } = {}) {
  return page.evaluate(
    ({ selector, dock }) => {
      const pieces = [...document.querySelectorAll("[data-floating-layer] [data-floating-piece]")].filter(
        (piece) => dock || !piece.matches("[data-tutor-dock]"),
      );
      const touching: string[] = [];
      const controls = [...document.querySelectorAll(selector)].filter((control) => {
        const box = control.getBoundingClientRect();
        return box.width > 0 && box.height > 0;
      });
      // What can be seen of a control: a tab scrolled out of view inside its own bar (12.10's Tabs
      // scroll) is clipped by that bar, so only the part inside every clipping ancestor counts.
      const seenBox = (control: Element) => {
        const r = control.getBoundingClientRect();
        let [left, right, top, bottom] = [r.left, r.right, r.top, r.bottom];
        for (let el = control.parentElement; el && el !== document.body; el = el.parentElement) {
          const style = getComputedStyle(el);
          if (style.overflowX === "visible" && style.overflowY === "visible") continue;
          const c = el.getBoundingClientRect();
          if (style.overflowX !== "visible") [left, right] = [Math.max(left, c.left), Math.min(right, c.right)];
          if (style.overflowY !== "visible") [top, bottom] = [Math.max(top, c.top), Math.min(bottom, c.bottom)];
        }
        return { left, right, top, bottom };
      };
      for (const control of controls) {
        const b = seenBox(control);
        if (b.right <= b.left || b.bottom <= b.top) continue;
        for (const piece of pieces) {
          if (piece.contains(control)) continue;
          const a = piece.getBoundingClientRect();
          if (a.width && a.height && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
            touching.push(
              `${piece.className.toString().slice(0, 24)} on ${(control.getAttribute("aria-label") || control.textContent || control.tagName).trim().slice(0, 24)}`,
            );
        }
      }
      return { touching, seen: controls.length };
    },
    { selector, dock },
  );
}

/**
 * The same, one control at a time with each brought to the middle of the view: a phone's strip sits
 * over a page scrolling past it, so what counts is that every control can be reached uncovered.
 */
export async function shelfCoversAnyInReach(page: Page, selector: string) {
  const count = await page.locator(selector).count();
  const touching: string[] = [];
  let seen = 0;
  for (let index = 0; index < count; index++) {
    const control = page.locator(selector).nth(index);
    if (!(await control.isVisible())) continue;
    seen += 1;
    await control.evaluate((node) => node.scrollIntoView({ block: "center" }));
    const one = await control.evaluate((node) => {
      const b = node.getBoundingClientRect();
      return [...document.querySelectorAll("[data-floating-layer] [data-floating-piece]")]
        .filter((piece) => !piece.contains(node))
        .filter((piece) => {
          const a = piece.getBoundingClientRect();
          return a.width && a.height && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        })
        .map((piece) => `${piece.className.toString().slice(0, 24)} on ${(node.textContent || "").trim().slice(0, 24)}`);
    });
    touching.push(...one);
  }
  return { touching, seen };
}

/** The row's preparations: the row itself, their button and their window. */
export const queueOf = (page: Page) => page.locator("[data-shelf]");
export const queueButton = (page: Page) => queueOf(page).locator('[data-shelf-button="queue"]');
export const queueWindow = (page: Page) => page.locator('[data-shelf-panel="queue"]');
export const openQueue = async (page: Page) => {
  await queueButton(page).click();
  await expect(queueWindow(page)).toBeVisible();
};
export const closeQueue = async (page: Page) => {
  await queueWindow(page).getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(queueWindow(page)).toHaveCount(0);
};
export const queueHistory = (page: Page) => queueWindow(page).getByRole("button", { name: "Historique", exact: true }).click();
export const queueRules = (page: Page) => queueWindow(page).getByRole("button", { name: "Régler cette liste", exact: true }).click();

/** Says sound is playing, again until the player has loaded and heard it. */
export const showSound = (page: Page) =>
  expect(async () => {
    await page.evaluate(() =>
      window.dispatchEvent(
        new CustomEvent("frenchprep_audio_state_changed", {
          detail: { playing: true, paused: false, text: "Bien que le télétravail séduise de nombreux salariés." },
        }),
      ),
    );
    await expect(page.locator("[data-sound-entry]")).toBeVisible({ timeout: 800 });
  }).toPass();

/** A job in the bar, whatever the spec's own queue answers. */
export const showJob = async (page: Page) => {
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [{ id: "shelf-job", label: "Le télétravail en France", status: "processing", createdAt: new Date().toISOString() }],
        words: [],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
  await expect(queueButton(page)).toBeVisible({ timeout: 8000 });
};
