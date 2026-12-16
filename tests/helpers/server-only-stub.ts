// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// `server-only` is a build-time guard that only Next.js resolves. Import this first to load a route as the app has it.
import Module from "node:module";

const loader = Module as unknown as {
  _load: (request: string, ...rest: unknown[]) => unknown;
};
const load = loader._load;
loader._load = (request, ...rest) =>
  request === "server-only" ? {} : load(request, ...rest);
