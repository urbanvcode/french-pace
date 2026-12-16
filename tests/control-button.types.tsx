// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Compile-time rules for labelled buttons, checked by `npm run typecheck`. Every @ts-expect-error
 * below fails the typecheck if the rule stops being enforced. This file is never run.
 */
import ControlButton from "../src/components/ui/ControlButton";
import { MenuItem } from "../src/components/ui/Popover";

export const allowed = (
  <>
    <ControlButton size="comfortable" icon={<svg />}>
      Avec une icône
    </ControlButton>
    <ControlButton variant="icon" tooltip="Copier">
      <svg />
    </ControlButton>
    {/* Screens not yet moved to the new size, until 9.1c. */}
    <ControlButton>Ancienne taille</ControlButton>
    <MenuItem icon={<svg />}>Renommer</MenuItem>
  </>
);

export const refused = (
  <>
    {/* @ts-expect-error A labelled button on a rebuilt screen must have a leading icon. */}
    <ControlButton size="comfortable">Sans icône</ControlButton>
    {/* @ts-expect-error The same for every labelled variant. */}
    <ControlButton variant="primary" size="comfortable">
      Sans icône
    </ControlButton>
    {/* @ts-expect-error An icon-only button must say what it does. */}
    <ControlButton variant="icon">
      <svg />
    </ControlButton>
    {/* @ts-expect-error A menu item must have an icon. */}
    <MenuItem>Sans icône</MenuItem>
  </>
);
