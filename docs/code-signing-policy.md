# Code signing policy

## Current status

Windows releases of soniv are **currently unsigned**. The application to the [SignPath Foundation](https://signpath.org) free OSS signing program was not approved because the project does not yet have the public visibility the program requires, and no other trusted signing certificate is configured. Until a signing provider is approved, stable Windows builds are published unsigned and Windows SmartScreen may warn that the publisher is unverified.

The setup described below is prepared in the repository so signing can be enabled once a provider is approved, without changing how releases are built.

## When signing is configured

Every stable release of soniv for Windows is built by GitHub Actions from the tagged source in [mhafizhibrahim/dengerin-web](https://github.com/mhafizhibrahim/dengerin-web) and signed through SignPath's GitHub trusted build system, which verifies the workflow, repository, commit and CI artifact before signing. Nightly builds are not signed.

The signed files are:

- `soniv-setup-<version>.exe` and `soniv-setup-<version>-arm64.exe` (the installers)
- `soniv.exe` inside `soniv-portable-<version>.zip` and `soniv-portable-<version>-arm64.zip`

The [artifact configuration](../.github/signpath/windows-release.xml) restricts `ProductName=soniv` on every signed binary. The release workflow checks `ProductVersion`/`FileVersion` against the release version before submission and verifies each signed file's Authenticode signature and publisher before attaching it to the release.

## Roles

- **Authors and reviewers:** [mhafizhibrahim](https://github.com/mhafizhibrahim). Changes from contributors are reviewed before they are merged.
- **Approvers:** [mhafizhibrahim](https://github.com/mhafizhibrahim). Each SignPath signing request is approved by hand in SignPath before it is signed.

These roles apply once signing is active. All accounts with repository or signing-provider access use multi-factor authentication. Changes to build scripts, packaging and CI configuration are reviewed with the same care as application code because they determine what gets signed.

## Privacy policy

See [PRIVACY.md](../PRIVACY.md), which lists every service soniv contacts, what it sends and why. The Windows installer displays a summary of this policy during installation and includes the full text in the installed folder, along with an option to **Limit automatic online features**: when selected, the installer writes an opt-out marker that turns off automatic update checks, theme marketplace checks, online lyrics lookups and SponsorBlock until the marker is removed.
