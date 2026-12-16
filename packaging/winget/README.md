# winget

These are templates for the [winget-pkgs](https://github.com/microsoft/winget-pkgs) repository. winget only
accepts a package once its release is public, so they are submitted after each published release:

1. Replace `{{VERSION}}` with the release version (for example `2.0.10`) and `{{SETUP_SHA256}}` with the
   Setup file's line in that release's `SHA256SUMS.txt`.
2. Check them with `winget validate --manifest packaging/winget`.
3. Submit with [`wingetcreate submit`](https://github.com/microsoft/winget-create), or as a pull request
   to `manifests/u/urbanvcode/FrenchPrep/<version>/` in winget-pkgs.

Once accepted, anyone can install with `winget install urbanvcode.FrenchPrep` and update with
`winget upgrade urbanvcode.FrenchPrep`. The installer is unsigned; winget still accepts it, and
Windows may show the same SmartScreen notice as a direct download.
