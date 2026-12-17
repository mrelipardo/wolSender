# TODO — WOL Sender

Living task list from a repository scan (2026-12-17).

**Scope:** harden the Decky Loader plugin that scans the local network, stores
devices, checks online status, and sends Wake-on-LAN packets from a Steam Deck.

Snapshot: Python backend compiles (`py_compile`); Rollup bundle builds; no test
files are currently tracked; GitHub repo has no CI workflow. The working tree
already has uncommitted frontend dependency/type edits.

Priorities follow the phase order. Sizes: **S** < 1 h · **M** ~half a day ·
**L** multi-day.

## Phase 0 — Repository, docs, and tooling

- [ ] **Make `tsc --noEmit` pass and add a `typecheck` script** (S)

  TypeScript currently fails with library type errors: `@decky/api`
  references `react-router` which is not installed, and `react-icons` cannot
  find the `JSX` namespace (likely a React 18 runtime vs `@types/react` 19
  mismatch). Align the React/type dependencies (or configure
  `skipLibCheck`/matching versions), remove the unused `@decky/ui`
  `TextFieldProps` augmentation in `src/types.d.ts` if `description` is the
  final prop, and add `pnpm run typecheck`.

- [ ] **Remove or document the unused `backend/` C template** (S)

  `backend/` is the default Decky C template (`main.c` prints "Hello World",
  `Makefile` builds `hello`). The real plugin backend is `main.py`; the C
  folder is dead weight and its Makefile is malformed at the last line.
  Either delete `backend/`, or convert it into a real native helper if one is
  planned, and update the README project structure.

- [ ] **Fix `.vscode/defsettings.json` template leftovers** (S)

  It still has `pluginname: "Example Plugin"` and a sample `deckpass: "ssap"`.
  Update it for WOL Sender, remove the password field, and document the
  intended local Decky development setup.

- [ ] **Update README to match the implementation** (S)

  Document actual requirements/build commands (including the missing `pnpm`
  prerequisite in this environment), the `main.py` + `src/` + `plugin.json`
  structure, the `_root` permission requirement, network scan fallbacks and
  SteamOS read-only caveats, and that device data lives in
  `DECKY_PLUGIN_SETTINGS_DIR/devices.json`. Fix the store availability claim
  if the plugin is not actually published there yet.

- [ ] **Add CI for frontend build and backend tests** (S)

  There is no `.github/` workflow. Add a GitHub Actions workflow that runs
  `pnpm install`, build/typecheck, Python tests/lint, and optionally builds a
  Decky plugin zip; keep dependency lockfile changes with the dependency
  bumps already in the working tree.

- [ ] **Protect `devices.json` and the plugin package from dirty state** (S)

  Clarify ignored/generated files (`dist/` is currently ignored but present
  locally; `test_main.py` is ignored by `.gitignore`, which hides tests).
  Stop ignoring test files, document generated outputs, and decide whether
  `dist/` or release zips belong in CI artifacts only.

## Phase 1 — Backend reliability and security

- [ ] **Make the JSON device store atomic and resilient** (M)

  `save_devices()` writes directly to `devices.json`; a crash or concurrent
  call can corrupt it. Write to a temp file and atomically replace, validate
  loaded JSON is a list of objects with expected fields, recover from a
  corrupt file with a warning/backup, and serialize CRUD operations with an
  `asyncio.Lock`.

- [ ] **Unify MAC/IP/name validation everywhere** (S)

  `_is_valid_mac()` only checks segment length and does not verify hex digits;
  `_is_valid_ip()` accepts IPv6 while scanning/ARP logic assumes IPv4; names
  are not trimmed or length-limited. Reuse one validator: normalize
  (`AA:BB:CC:DD:EE:FF`), require valid 2-digit hex, restrict to IPv4 for
  current scanning (or add explicit IPv6 handling), reject empty/oversized
  names, and use the validator in all scan/CRUD paths.

- [ ] **Fix duplicate checks in `update_device()`** (S)

  `update_device()` can rename/change a device's MAC to one that already
  exists, creating duplicate entries. Reject duplicate MACs on update (unless
  unchanged), return a clear false/error reason, and cover duplicate add/update
  cases with tests.

- [ ] **Improve WOL packet delivery** (M)

  `send_wol()` only sends once to `255.255.255.255` ports 9 and 7. Make the
  broadcast address/interface configurable, send to both limited and
  subnet-directed broadcast, add retries/spacing, and log the destination.
  Return/handle per-send errors and close the socket safely (`with` context).
  Add unit tests for magic-packet bytes and broadcast targets.

- [ ] **Stop blocking the asyncio event loop** (M)

  All `async` backend methods call blocking `subprocess.run`, `socket`, and
  file I/O directly, so a 30–60 s scan blocks Decky calls and UI responses.
  Convert scan/ping/hostname/ARP operations to `asyncio.create_subprocess_exec`
  or `asyncio.to_thread`, add timeouts and cancellation, and keep a lock so
  only one scan runs at a time.

- [ ] **Make local-network detection robust** (M)

  `get_local_network_info()` connects to `8.8.8.8` solely to discover the local
  IP (breaks offline / may choose VPN or `tailscale0`) and parses `ip addr`
  text loosely with a `/24` fallback. Use `ip -j addr`/route information,
  prefer the active LAN interface, allow interface/CIDR override, and return
  an error instead of guessing when no suitable network exists.

- [ ] **Harden network scanning and hostname resolution** (M)

  - Pass the detected CIDR/interface to `arp-scan` instead of relying on
    `--localnet`; validate CIDR before passing it to `nmap`.
  - Validate nmap-reported IPs before `_get_hostname()`; deduplicate results by
    MAC/IP and exclude invalid/incomplete entries.
  - Replace serially spawned `nslookup` calls (2 s timeout each, absent on some
    SteamOS images) with parallel `socket.gethostbyaddr`/`asyncio` resolution
    with bounded concurrency; handle reverse-DNS failures cleanly.
  - Verify behavior when `arp-scan`/`nmap` are missing or lack permissions and
    improve user-facing errors.

- [ ] **Review the root privilege surface** (S)

  `plugin.json` requires `_root` for scanning. Audit every subprocess/network
  operation to ensure no shell invocation or unvalidated argument reaches a
  privileged command, document why root is required, and consider whether
  ARP-cache reading/ping can work without it for the fallback path.

## Phase 2 — Frontend UX and Steam Deck controller support

- [ ] **Make scan results controller-navigable** (M)

  `NetworkScanModal` renders results as plain `<div onClick>` rows, which are
  not focusable with the Steam Deck gamepad/Decky navigation. Convert rows to
  `Focusable`/`ButtonItem` controls with visible focus, ensure modal initial
  focus and focus restoration on close, and test the full add/edit/delete/scan
  flows with controller-only input.

- [ ] **Fix device status state and race conditions** (M)

  Devices start with `isOnline: undefined` but render red (offline) before any
  check; add an "unknown/not checked" state (or auto-check), and update state
  by MAC key rather than array index to avoid races when rows change. Disable
  Wake/Check buttons while an operation is active and handle backend error
  reasons instead of always showing generic "Failed…" toasts.

- [ ] **Add inline validation and better error messages** (S)

  `DeviceModal` only checks non-empty fields and backend failures collapse to
  one generic toast. Trim inputs, validate MAC/IP format client-side with
  clear inline errors, and surface distinct backend errors (duplicate MAC,
  invalid IP, save failure).

- [ ] **Polish modals for the Steam Deck QAM viewport** (S)

  `DeviceModal` and `NetworkScanModal` use fixed `minWidth: 400px` / `500px`
  and large `maxHeight`; verify fit/scroll on the actual Deck QAM and smaller
  displays, avoid duplicated nested layout, and ensure modal close/cancel
  behaves consistently.

- [ ] **Prevent duplicate scans and handle unmount** (S)

  `NetworkScanModal` auto-scans on mount via `useEffect` and also exposes
  Rescan; guard against concurrent scans and React StrictMode double effects,
  ignore state updates after unmount/close, and show progress/cancel feedback
  for long scans.

- [ ] **Add wake verification / status refresh UX** (S)

  After sending WOL, optionally poll the device status for a short window and
  refresh indicators; add a manual "Refresh all" action and show the last
  checked time. Keep polling bounded and cancelable.

## Phase 3 — Tests and verification

- [ ] **Add Python unit tests for backend logic** (M)

  No tracked tests exist (`test_main.py` is gitignored). Add tests for
  `_normalize_and_validate_mac`, `_is_valid_ip`/`_is_valid_mac`, device CRUD
  and duplicate handling, atomic persistence/corrupt JSON recovery, magic
  packet construction and broadcast targets, `_parse_nmap_output`, ARP/IP
  parsing, and hostname fallback behavior. Expose pure helpers where needed
  so tests can run without Decky imports.

- [ ] **Wire tests into `package.json` and CI** (S)

  Replace the placeholder `test` script (`exit 1`) with the real test command
  and run Python tests plus `tsc --noEmit` and Rollup build in CI.

- [ ] **Smoke-test plugin packaging and installation** (M)

  Build with Decky CLI/zip packaging and install on the Steam Deck (including
  the `_root` flag/permissions), then verify: device add/edit/delete, scan via
  arp-scan and ARP-cache fallback, status ping, WOL wake on a real sleeping
  machine, persistence across reload/reboot, and uninstall cleanup.

- [ ] **Document manual test matrix and supported SteamOS versions** (S)

  Record tested Decky Loader/SteamOS versions, whether arp-scan/nmap can be
  installed on read-only root, and known limitations (no ARP/MAC without root,
  ICMP blocked devices showing offline, Wi-Fi WOL limitations).

## Parking lot (post-v1.0)

- [ ] Device import/export and backup/restore from the UI.
- [ ] Configurable WOL ports, broadcast addresses, and per-device options.
- [ ] Auto-discovery scheduled scans / "wake and wait" automation.
- [ ] Translations and richer hostname/device-type icons.
- [ ] Alternative non-root scanner backend if Decky permissions change.

## Done / baseline (for reference)

- [x] Device CRUD, WOL sending, ping status check, and network scan
  (arp-scan → nmap → ARP cache) implemented.
- [x] Python backend compiles (`python3 -m py_compile main.py`).
- [x] Rollup frontend bundle builds successfully with local dependencies.
