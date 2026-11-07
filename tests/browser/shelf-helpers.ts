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
      for (const control of controls) {
        const b = control.getBoundingClientRect();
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
    await expect(page.locator(".global-audio-pill")).toBeVisible({ timeout: 800 });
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
  await expect(page.locator(".ai-job-bar")).toBeVisible({ timeout: 8000 });
};
