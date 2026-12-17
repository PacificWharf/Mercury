# Mercury — Project Specification

**Revision** 0.16 · 2026-12-16

> Mercury is in early development. This document describes the intended architecture, requirements
> and proposed roadmap. Features may still be under evaluation or awaiting implementation. See the
> [README](README.md) for the project overview and current capabilities as they become available.

## 1. Purpose and authority

Mercury is a Pacific Wharf project to build a general-purpose Linux router and centralized network
administration system. This specification records product scope, architectural decisions, acceptance
criteria and open questions for maintainers and contributors.

### Decision classifications

| Classification  | Meaning                                                             |
| --------------- | ------------------------------------------------------------------- |
| **REQUIRED**    | An approved requirement that the implementation must satisfy.       |
| **DECIDED**     | An approved technical or architectural choice.                      |
| **PROVISIONAL** | A preferred approach, subject to validation or additional approval. |
| **UNDECIDED**   | No choice has been approved; do not treat a candidate as selected.  |

Scope exclusions are explicitly identified separately from these four classifications. A required
capability does not mean it has already been implemented. An approved architecture does not imply
its dependencies have been successfully integrated or benchmarked.

### Architectural decision process

Contributors can choose routine implementation details within the agreed architecture. Changes to
established decisions and resolutions of open questions require maintainer approval. Present the
relevant evidence, alternatives and tradeoffs for review.

If a proposed approach fails validation, document the result and identify alternatives. Flag
conflicting requirements, security risks and capability gaps. Record approved decisions using the
process in section 10.

## 2. Product vision and design philosophy

**DECIDED — Make the right thing easier to do than the wrong thing.**

Mercury should make sound network administration the easiest available path. Administrators should
be able to describe the outcome they want without needing to understand the exact underlying Linux
command, firewall syntax, or manufacturer's management protocol. Advanced users must still be able
to inspect and control the underlying system when necessary.

Mercury is a router and network administration product, not a custom packet-forwarding engine, a
replacement operating system, or a general-purpose server management dashboard. It coordinates
proven networking services, validates configuration changes, exposes coherent administrative
workflows, and provides meaningful visibility into the network.

### Deployment flexibility

Mercury targets households and labs with a mix of trusted and untrusted devices. Network layout,
equipment and access policies vary by installation. Mercury must support Tailscale and managed
equipment while allowing administrators to leave those integrations disabled. Installations can use
unmanaged switches, omit guest networks and operate at different link speeds.

### Scope exclusions

- Rack-wide computer administration, GPU temperatures, AI workload scheduling, storage-server
  administration, media-server administration, and generic remote machine monitoring belong outside
  Mercury.
- Mercury may expose its own network health to other systems. General infrastructure dashboards
  remain outside its scope.
- Do not implement a router data plane in JavaScript or TypeScript.
- Do not replace established DNS, DHCP, VPN, or firewall engines with custom implementations solely
  for Mercury.
- Wireless access points provide Wi-Fi. Mercury manages them where supported.
- No separate emergency recovery web interface; the CLI is the recovery interface.
- Multi-WAN failover and load balancing are outside the initial release, but must not be
  architecturally precluded.
- Continuous packet capture is not a normal operating mode. TLS interception and reading encrypted
  communications are not required; do not implement interception as an assumed feature.
- Production deployment must not require Docker, a remote cloud dashboard, a vendor subscription, or
  proprietary port-unlock fees.

## 3. Architecture and software stack

### 3.1 Reference platform

| Item              | Classification      | Selection or constraint                                                                                                                                       |
| ----------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Operating system  | DECIDED             | Debian 13 stable is the reference platform; Linux capability-based portability, not Debian-only artificial restrictions.                                      |
| Runtime           | DECIDED             | Node.js current LTS baseline selected as 26.x; verify actual release/support status when deploying rather than assuming version numbers establish LTS status. |
| Language          | DECIDED             | TypeScript, ES modules; native TypeScript execution in development where supported.                                                                           |
| Web management    | DECIDED             | Node.js / Express management application.                                                                                                                     |
| Database          | DECIDED             | Genuine MySQL 8.4 LTS, local Unix socket only; no network listener needed.                                                                                    |
| Testing/tooling   | DECIDED             | Jest, ESLint, Prettier; verify compatibility with native TypeScript and ESM.                                                                                  |
| Build             | DECIDED             | Separate development, type checking, build, and production deployment; production compiled JavaScript is the planned distribution approach.                   |
| Services          | DECIDED             | Bare-metal Linux systemd services and timers; no Docker requirement.                                                                                          |
| Package/CLI names | DECIDED             | `mercury-gateway` package; `mercury` executable.                                                                                                              |
| Firewall/NAT      | DECIDED             | Linux nftables; policy model compiled to validated rules.                                                                                                     |
| Networking        | PROVISIONAL         | iproute2 and systemd-networkd as reference mechanisms; exact integration and ownership boundaries to be validated.                                            |
| DNS               | PROVISIONAL         | Technitium DNS Server as a candidate/preferred starting point.                                                                                                |
| DHCP              | UNDECIDED           | Technitium DHCP versus ISC Kea; evaluate capabilities jointly with DNS.                                                                                       |
| VPN               | DECIDED / UNDECIDED | Tailscale supported in initial release; native WireGuard considered, but exact separate WireGuard scope and implementation not yet approved.                  |
| Switch management | PROVISIONAL         | SNMPv3 and modular equipment adapters; exact writable objects and other APIs unverified.                                                                      |
| UI frontend       | UNDECIDED           | Framework, rendering strategy, styling system, detailed navigation, API contract.                                                                             |

Use capability checks and platform adapters where needed. Do not claim support for an untested
operating system merely because a dependency can be installed there. Development TypeScript
execution must not assume that Node can run uncompiled TypeScript shipped inside `node_modules`;
confirm executable packaging behavior. Type-check separately (e.g., `tsc --noEmit`) and validate the
actual released executable.

### 3.2 Separation of management plane and data plane

**REQUIRED:** Core networking must continue operating using its last valid configuration if the
Mercury Node.js application, Express web interface, or MySQL database is stopped, being updated, or
temporarily unavailable.

```mermaid
flowchart TD
    UI[Web administration] --> Core[Unprivileged Mercury management service]
    CLI[Mercury CLI] --> Core
    Core --> DB[(Local MySQL)]
    Core --> Agent[Restricted privileged agent]
    CLI --> Recovery[Authorized recovery path]
    Recovery --> Agent
    Agent --> Config[Validated persistent configuration]
    Config --> Kernel[Linux routing and nftables]
    Config --> DNS[Independent DNS daemon]
    Config --> DHCP[Independent DHCP daemon]
    Config --> VPN[Independent VPN service]
    Core --> Equipment[Switch / AP adapters]
```

This diagram is conceptual, not a finalized IPC or process specification. The kernel forwards
traffic. DHCP, DNS, and Tailscale run as independent systemd-managed services. Routing and firewall
state must not be maintained only in Node memory or only in MySQL. Persist the last working system
configuration on disk and ensure that core services can start after a reboot without the management
database or web interface being available.

**DECIDED:** Use an unprivileged management service and a narrowly scoped privileged agent,
communicating locally over a restricted Unix socket. The privileged component independently
validates authorization, parameters, configuration, and permitted operations. Do not implement an
arbitrary shell-command interface or trust frontend validation alone. The CLI must have an
authorized recovery path that does not require the normal management service or database.

**UNDECIDED:** Precise process boundaries, systemd unit names, IPC schema, privilege model,
configuration storage formats, service account names, state reconciliation strategy, and
transaction/rollback implementation. Validate these before committing to an architecture that would
undermine independent operation.

### 3.3 Configuration ownership and safe application

Maintain a clear distinction between desired configuration, observed runtime state, and
last-known-good configuration. Validate proposed changes before applying them. Provide an
understandable preview and detect conflicts. Use staged application and rollback for changes that
could disconnect administrators or disrupt routing. Do not silently overwrite changes performed
through native equipment interfaces. Confirm actual runtime state after applying changes; do not
equate a successful command exit with full network recovery.

**PROVISIONAL implementation principle:** Treat potentially disruptive changes as transactions with
a confirmation window and an independent rollback mechanism. The exact state machine, timeout,
connectivity probes, crash/reboot behavior, and handling of partial switch changes are undecided. A
rollback timer must not depend solely on the process whose configuration is being changed.

## 4. Functional requirements

The sixteen areas below define the product scope. The decision labels distinguish approved
capabilities from implementation choices still under review. Section 8 describes the proposed
delivery sequence.

### 4.1 Network interfaces

**REQUIRED:**

- Discover physical and virtual network interfaces automatically. Display name, MAC address,
  hardware identifier, link status, negotiated speed, and addresses where available.
- Allow persistent, human-readable names and logical role assignments. Do not hardcode interface
  names or rely on enumeration order.
- Detect newly installed, missing, or replaced hardware; preserve assignments across restarts and
  reboots.
- Support single-WAN and multiple-LAN configurations, including virtual adapters for development.

**DECIDED:** Never silently substitute another interface for missing hardware. Support single-WAN
operation in the initial release; design for future multi-WAN failover and load balancing without
implementing those capabilities initially.

**UNDECIDED:** Stable matching rules for hardware replacement, WAN acquisition modes and detailed
ISP-specific requirements, interface bonding/LAG support, and exact discovery mechanisms. Validate
DHCP-based WAN and IPv6 prefix delegation in the reference deployment; do not assume other WAN modes
are already supported.

### 4.2 Network segmentation

**REQUIRED:** Create, modify, and remove named logical networks with descriptions; support dedicated
physical interfaces and IEEE 802.1Q VLANs; configure IPv4 subnets and gateway addresses; detect
overlapping subnets, conflicting addresses and duplicate VLAN IDs within the relevant scope. Provide
independent DNS, DHCP and firewall policies per network and show associated devices. Prevent
accidental administrative lockout.

**REQUIRED:** Native IPv6 in the initial release, including IPv6 firewall rules, router
advertisements, and prefix delegation. IPv6 must not become a path around IPv4-only policy controls.
Account for SLAAC and multiple IPv6 addresses per device.

**DECIDED:** Newly created local networks deny initiating connections to other local networks unless
explicitly permitted. Optional templates supply initial rules, not immutable policy:

| Template   | Internet access | Local network access                |
| ---------- | --------------- | ----------------------------------- |
| Trusted    | Allowed         | Allowed by explicit template policy |
| Guest      | Allowed         | Denied                              |
| IoT        | Allowed         | Denied by default                   |
| Management | Configurable    | Authorized administrative access    |
| Isolated   | Denied          | Denied                              |
| Custom     | Configurable    | Configurable                        |

Do not require any specific number of networks or VLAN assignments. Distinguish routed isolation
from same-segment Layer 2 isolation, which may require switch/AP support. Templates must make
exceptions visible.

### 4.3 Device management

**REQUIRED:** Maintain a persistent inventory of known devices even while offline. Store internal
identity, administrator-assigned name, reported hostname, MAC/interface addresses, current and
historical IP addresses, manufacturer/device type where identifiable, network, switch port where
known, first/last seen, online/offline/unknown state, notes, owner and groups.

Discover devices using available DHCP, ARP, IPv6 neighbor discovery, DNS, and managed equipment
observations. Label inferred versus administrator-confirmed data; record uncertainty rather than
inventing identity or online status.

A device has a stable internal ID independent of MAC or IP address. One device may have multiple
interfaces. Support manual merging, separating, archiving, and deletion. Do not automatically merge
devices solely on similar names or manufacturers. Randomized MAC addresses, spoofing, and address
churn limit reliable identity; a MAC address is not authentication.

**REQUIRED:** Separate owners and groups. A device may belong to multiple groups; an owner need not
have a Mercury administrative account. Firewall, DNS filtering, access controls, and reporting may
reference devices, owners, groups and networks.

**REQUIRED:** Unknown-device handling per network: allow, quarantine, or block routed access until
approved. Administrators can approve, restrict, quarantine or block directly from a device page.
Provide new-device notifications.

**DECIDED:** Ordinary networks default to allow newly discovered devices to avoid unexpected
disruption during installation. Quarantine/block guarantees apply only to traffic under Mercury's
control; peer-to-peer local traffic may need equipment-level enforcement.

**UNDECIDED:** Policy precedence when device, owner, group and network rules conflict; quarantine
access details; advanced authentication such as 802.1X; identity reconciliation and history
retention. Define conflict behavior explicitly before implementation.

### 4.4 DHCP and IP address management (IPAM)

**DECIDED:** Use a dedicated established DHCP service, independently managed by systemd, rather than
implementing DHCP in Node/Express. Mercury manages and monitors it. Existing and new leases must
continue functioning with the last valid configuration when the management plane is unavailable.

**REQUIRED / approved core workflow:** An administrator can open a device's page and assign it a
persistent address through a DHCP reservation. The device continues using normal automatic
configuration; Mercury centrally manages its reservation, tied to the appropriate interface. No
manual per-device static configuration should be necessary for this workflow.

**PROVISIONAL expanded feature set:** Integrated IPAM view; per-network DHCP enablement, multiple
allocation ranges, lease duration, reservations, exclusions, standard/custom DHCP options,
active/historical leases, pool utilization and exhaustion warnings, relay/external DHCP support,
DHCPv6 where appropriate alongside SLAAC. These extensions remain subject to review. The independent
service and reservation workflow are approved.

IPAM should distinguish manually static addresses, reservations, dynamic leases, and observed
addresses of unknown assignment method. Validate ranges, prohibited addresses (gateway, broadcast,
etc. as applicable), duplicate reservations, subnet membership, and options. Warn about observed
conflicts and suspected unauthorized DHCP servers where detectable. Validate service configuration,
preserve the last working configuration, and support rollback, consistent with the general approved
safety architecture.

**UNDECIDED:** Technitium versus Kea; DHCP adapter API; DHCPv6 reservation identity, lease
import/reconciliation and exact IPAM implementation. Evaluate backend compatibility with DNS
integration, local records, IPv6, independent operation, configuration validation, and failure
recovery. Prefer a manageable backend boundary rather than unnecessarily building a general plugin
framework before there is a need.

### 4.5 DNS

**REQUIRED:** Local name resolution for known devices; automatically maintain local records for DHCP
devices where enabled; administrator-assigned names take precedence over reported hostnames. Provide
configurable upstream resolvers, per-network split DNS behavior, local overrides, and optional
filtering policies assignable to devices, owners, groups, and networks. Support ad/malware/category
filtering as appropriate, with transparent policy and exceptions.

DNS must run independently under systemd, retain its working configuration when Mercury is down, and
support validated changes and rollback. Preserve Tailscale MagicDNS functionality.

**PROVISIONAL:** Technitium DNS Server is the preferred candidate, not a verified implementation.
Evaluate together with DHCP rather than deciding purely by convenience.

**UNDECIDED:** DNS service selection confirmation, local domain naming, forwarding vs recursive
resolution defaults, DNSSEC/encrypted upstream policies, blocklist sources and update schedule,
encrypted DNS bypass handling, and cross-policy precedence. DNS visibility and filtering cannot
guarantee identification of every application or site; do not claim that a resolved domain proves a
user visited a particular page.

### 4.6 Firewall and NAT

**REQUIRED:** Stateful network firewall, default-deny initiation between local networks with
explicit exceptions, outbound access policies, NAT where required, port forwarding, and controlled
UPnP. Provide IPv4 and IPv6 enforcement. Express rules using meaningful device, owner, group, and
network selectors as well as addresses and ports. Compile policies to nftables instead of evaluating
packets in Node.

Offer previews, conflict detection, validation, test/commit, and automatic rollback for disruptive
changes. Present the consequences of a rule in plain language. Typical outcomes include allowing a
gaming console internet access but blocking access to workstations, or allowing children's devices
internet only during defined hours.

**UNDECIDED:** Rule precedence/ordering model, policy conflict semantics, NAT types beyond basic
requirements, UPnP implementation and defaults, handling of existing Linux/Tailscale rules, traffic
classification and exact atomic update strategy. Avoid exposing router administration directly to
WAN by default; ensure IPv6 has equivalent protection without assuming NAT is required for IPv6.

### 4.7 Internet access controls

**REQUIRED:** Support all six approved capabilities:

1. Schedules with different periods for school nights, weekends, holidays or custom times.
2. Daily usage/time limits.
3. Content/category restrictions (e.g. adult content, gambling, social media, malware).
4. Application/service restrictions where identifiable and technically feasible.
5. Instant pause and restore for a device, owner or group.
6. Temporary exceptions with explicit expiry without permanently changing underlying policy.

Internet and local-network access must be independently controllable. For example, a device with
paused internet access could still access a permitted local media server. Apply restrictions across
IPv4 and IPv6 and make effective policy visible.

**DECIDED:** Application-specific identification/blocking and active usage time accounting are best
effort, not guaranteed. Explain inaccuracies, shared endpoints, encrypted traffic and background
activity. Do not present inferred internet activity as proof that a person was using a device.

**UNDECIDED:** How time limits measure activity, schedule timezone/DST semantics, precedence of
pause and temporary exceptions, enforcement across device identity changes, category data sources
and per-service classification. No requirement for device-side spyware or interception of encrypted
messages.

### 4.8 Traffic monitoring and reporting

**REQUIRED:** Real-time bandwidth by device and network, historical usage summaries, and useful
alerts for unusual activity or unusually heavy usage. Monitor routed traffic Mercury can actually
observe; same-switch or same-AP traffic may be invisible without equipment telemetry. Distinguish
unknown attribution from zero traffic.

**DECIDED:** Three configurable monitoring levels, selectable per network:

- Traffic statistics: byte/packet counts and rates, upload/download, aggregate usage.
- Activity logging: observed domain information, connection timing and duration, and identifiable
  services; explicitly communicate uncertainty and encrypted-traffic limitations.
- Targeted packet capture: on-demand, authorized, time- and storage-bounded capture for
  troubleshooting selected traffic. Normal operation does not continuously record all packets.

Approved default statistical retention proposal:

| Resolution            | Retention                                          |
| --------------------- | -------------------------------------------------- |
| Live rates            | Transient/live display                             |
| One-minute aggregates | 24 hours                                           |
| Hourly aggregates     | 30 days                                            |
| Daily aggregates      | One year                                           |
| Monthly aggregates    | Indefinitely, subject to configured storage bounds |

Retention is configurable; automatically expire data and enforce storage quotas so telemetry cannot
fill the system disk. Monthly retention does not override the storage safety limit. Aggregate
efficiently, avoid double-counting and handle counter resets/reboots. Estimates of storage
requirements from planning are not measured benchmarks.

Inform guests of monitoring. Respect access permissions, minimize sensitive data, and do not claim
to read encrypted message-board posts, chat messages, or video contents. HTTPS, encrypted DNS, VPNs,
and other privacy-preserving protocols limit network-level visibility. TLS interception is not an
approved capability.

**UNDECIDED:** Collector/counter implementation, flow metadata schema, separate activity and capture
retention, exact storage budgets, sampling, alert thresholds, privacy controls, capture
authorization and export workflow. Require explicit validation of overhead at target throughput.
Keep logs and captures restricted, bounded, and auditable.

### 4.9 VPN and remote administration

**REQUIRED:** Tailscale as a first-class but optional integration, with four initial-release
capabilities:

- Private remote administration of Mercury over the tailnet without WAN exposure.
- Existing Tailscale clients continue working independently of Mercury.
- Optional subnet router for authorized remote access to LAN devices without individual Tailscale
  clients.
- Optional exit node for routing remote internet traffic through Mercury.

Tailscale runs as an independent systemd service. Mercury monitors and manages integration; its
management application is not required for established Tailscale functionality. Subnet routing and
exit-node advertising are disabled until explicitly configured and must respect tailnet
authorization/approval requirements. Test firewall and DNS changes against Tailscale and MagicDNS,
including reboot and management-plane outage scenarios.

When short-name access is enabled, redirect to the fully qualified tailnet hostname over HTTPS
before accepting credentials. Use private Tailscale Serve as appropriate, not public Funnel.
Short-name resolution alone does not provide a valid TLS certificate for the short hostname. Verify
the redirect and certificate workflow. Apply tailnet access controls and Mercury's own
login/permissions.

**REQUIRED:** Local administration and CLI recovery remain available if Tailscale, DNS, or the
internet is down. Do not rely on cloud identity for basic local recovery.

**UNDECIDED:** Local HTTPS certificate/trust strategy, exact Serve configuration, Tailscale API/CLI
integration, ACL and route approval workflow, and separate native WireGuard server/client/tunnel
feature scope. Tailscale's use of WireGuard does not establish approval for a separate generic
WireGuard management product.

### 4.10 Managed switches

**REQUIRED:** Mercury is the primary network administration interface, not the exclusive interface.
Discover and monitor supported managed switches; display port link status, negotiated speeds,
counters/bandwidth, errors and connected devices where discoverable. Support port enable/disable,
VLAN assignments and PoE control where equipment exposes them. Provide network topology
visualization with uncertainty clearly indicated.

Use modular manufacturer/capability adapters. Unsupported capabilities must be explicitly identified
rather than showing controls that cannot work. Unmanaged switches must remain compatible with normal
routing operation. Preserve access to each manufacturer's native interface.

**DECIDED:** Detect configuration changes made outside Mercury; do not silently overwrite them. Show
divergence between desired and actual state and require a deliberate resolution for conflicting
changes. Validate changes and protect management connectivity, especially trunk and management VLAN
changes.

**PROVISIONAL:** Use SNMPv3 for monitoring and configuration where supported. Use secure
manufacturer APIs where appropriate, but do not assume read/write SNMP support implies every desired
object is writable.

**UNDECIDED:** Exact device models deployed, adapter protocols, MIBs/OIDs, capability detection,
credential storage, polling rate, LLDP/topology discovery, and external-change reconciliation UX. Do
not use brittle undocumented control mechanisms without owner review of tradeoffs.

### 4.11 Wireless access points

**REQUIRED:** Central management from Mercury where supported: create/configure SSIDs, change Wi-Fi
credentials, assign VLANs, show associated clients, and monitor AP health. Preserve native
administration interfaces and detect externally made changes. Support heterogeneous equipment and
explicitly show unavailable capabilities.

Mercury does not need to contain a Wi-Fi radio or replace AP firmware. Unmanaged/external APs may
still provide connectivity even without an integration.

**UNDECIDED:** AP hardware choice, controller/API dependencies, roaming and radio management scope,
guest captive portal, mesh, and detailed security settings. Do not assume any particular controller
integration or AP vendor is approved.

### 4.12 Web administration and permissions

**REQUIRED:** Responsive web interface usable from phones and desktops, task-oriented rather than
organized solely by underlying daemon. Provide three interaction levels:

- Dashboard: WAN status, connected devices, bandwidth, service health, alerts.
- Everyday management: locate devices, pause/restore internet, reserve addresses, manage Wi-Fi and
  parental controls.
- Advanced configuration: interfaces, routing, VLANs, firewall, DNS, diagnostics and infrastructure
  settings.

Explain disruptive changes before applying them and display effective configuration and health.
Mercury's dashboard covers network/router administration, not general rack machine telemetry.

**DECIDED:** Mercury maintains independent user accounts with passwords and granular access
controls. Authentication must work without another application’s user database or runtime services.
The specification does not require single sign-on.

Permissions must distinguish viewing status, managing devices, administering household access
controls, viewing sensitive activity logs, changing infrastructure, and administering accounts.
Enforce authorization server-side; UI hiding is not an access control. Owner records for devices are
separate from login accounts.

**PROVISIONAL:** Predefined roles such as administrator, household manager, read-only observer, plus
custom roles. The permission catalog and account lifecycle remain open.

**UNDECIDED:** Frontend stack, information architecture, authentication/session implementation, MFA,
password recovery, CSRF/session controls, bootstrap admin workflow, role model, API design and
potential code reuse. Review security, compatibility, licensing and attribution before reusing code.

### 4.13 Notifications and logging

**PROVISIONAL:** Evaluate existing logging components for reuse in notification dispatch.

Proposed event levels: informational, warning, critical; examples include new devices, unusually
heavy bandwidth, service failures, WAN connectivity loss, backup failures, and updates available.
Required alerts established in other sections still apply regardless of the chosen notification
implementation.

**UNDECIDED:** Notification handler architecture, delivery channels (in-app, email, Home Assistant
or others), per-user subscriptions, event schema, deduplication, rate limits, retention, escalation
and outage delivery behavior. Keep operational logs distinct from security audit records and network
activity logs, with suitable retention and permissions.

### 4.14 Configuration management, backups and restoration

**REQUIRED:** Automatic configuration snapshots before significant changes, scheduled backups,
manual downloadable backups, encryption of sensitive backup content, restoration to replacement
hardware, and multiple independent automated backup destinations.

Each destination must support its own schedule, credentials, retention and status. A failure to back
up to one destination must not prevent successful backups to another. Encrypt on Mercury before
transmitting to external destinations; hosting a backup must not imply access to its plaintext.
Verify backup integrity, report failures, and make restoration straightforward.

Example destinations include a local NAS and an independent offsite server. Backups stored solely on
Mercury do not protect against Mercury disk loss.

Recovery workflow: install the reference OS and Mercury on replacement hardware, import an
authorized backup, verify physical interface assignments, restore services and validate
routing/policies. Never silently map an old interface to an unrelated adapter. CLI restoration must
not depend on a functioning web application.

**UNDECIDED:** Backup format and versioning, exact included data (configuration, account data, logs
and history), consistency mechanism, transfer protocols, encryption/key recovery and rotation,
retention defaults, integrity checks, destination validation, restore compatibility and migration
tests. Keys needed to restore an offsite backup must be recoverable independently of a failed
Mercury installation. Do not assume a VM snapshot is an offsite backup.

### 4.15 Reliability, recovery and maintenance

**REQUIRED:** Independent core networking, automatic service restart and health monitoring,
last-known-good recovery, and management software maintenance without interrupting core networking
wherever technically possible. Distinguish management-service health from actual WAN reachability
and forwarding health.

**REQUIRED:** CLI diagnostics, service management, configuration validation, backup, restore and
rollback; essential recovery operations must work when MySQL and the normal Node management service
are unavailable.

**PROVISIONAL:** Hardware watchdog support if supported by the eventual platform; verify behavior
and ensure reboot loops or repeated unsafe changes are prevented.

**DECIDED:** No separate emergency recovery interface; the CLI provides recovery functionality.
Provide a maintenance workflow that clearly identifies actions that may disrupt networking; do not
imply OS/kernel reboots can be zero-downtime on a single router.

**UNDECIDED:** Watchdog hardware, health probes, restart thresholds, degraded-state behavior,
rollback timeout, persistent transaction recovery, and service-specific restart strategy. Test
power/reboot recovery and management/database outage rather than only happy-path setup.

### 4.16 Installation and updates

**REQUIRED:** Separate Mercury application updates (including schema changes) from operating system
and dependency updates. Automatically check availability and notify administrators, but require
explicit administrator approval before installation by default. Support configurable maintenance
windows and optional automatic security updates.

Before applying updates, perform compatibility checks and pre-update configuration backups. After
applying updates, perform health checks. Minimize disruption to routing, DHCP, DNS, firewall and VPN
operation. Clearly communicate required reboots and failures. Support repeatable installation,
verification of dependencies, and safe reruns; do not reset existing configuration merely because
setup runs again.

**UNDECIDED:** Distribution and signing mechanism, package manager integration, version
compatibility matrix, migration strategy, application and OS rollback mechanisms, security-update
policy and dependency pinning. Do not promise rollback of irreversible database or package
migrations without a tested restoration mechanism.

## 5. CLI and audit contract

The `mercury` executable is a supported administration interface, not merely a developer utility.
Its basic recovery operations must be usable locally even if the web interface, management daemon,
or MySQL is unavailable. A working OS and the necessary executable/runtime are still prerequisites;
the CLI is not an independent rescue operating system.

### 5.1 Command surface

**DECIDED:** Running `mercury` without arguments or requesting general help lists every implemented
command with its aliases. `mercury help <command>` describes that command's usage and applicable
options without executing it. For example, `mercury help check` will describe `check` once
available. Successful help requests print to stdout and exit with code 0. Unknown topics produce a
diagnostic on stderr and exit with code 2. Command names are case-sensitive and must be spelled in
full. The standalone alias `-h` selects `help`, and `-v` and `--version` select `version`. Reject
unknown commands, unsupported options and unexpected arguments with a diagnostic and brief usage on
stderr, empty stdout and exit code 2.

**DECIDED:** `mercury version` and its aliases print only the version from
[`package.json`](package.json) followed by a newline on stdout and exit with code 0. The general
help header uses the same value so both displays stay in sync across releases.

**DECIDED:** Provide commands for dependency/environment checks, installation/setup, service
lifecycle, health/audit, repair, updates, backup/restore, validation, rollback, logs, version and
help. Exact subcommands, option combinations, and output fields may be refined within the approved
contract; do not remove a required recovery capability.

| Command                              | Intended responsibility                                                           |
| ------------------------------------ | --------------------------------------------------------------------------------- |
| `mercury check`                      | Inspect platform capabilities, dependencies and installation prerequisites.       |
| `mercury setup`                      | Install/configure Mercury safely; preserve existing configuration by default.     |
| `mercury start` / `stop` / `restart` | Manage Mercury services with explicit component scope; explain networking impact. |
| `mercury status`                     | Report application, database and relevant networking service state.               |
| `mercury audit`                      | Run a structured health/configuration/security assessment.                        |
| `mercury repair`                     | Apply explicitly authorized repairs; validate and report the result.              |
| `mercury update`                     | Manage approved update operations and associated checks.                          |
| `mercury backup` / `restore`         | Create and restore configuration backups.                                         |
| `mercury validate`                   | Check proposed or stored configuration before applying it.                        |
| `mercury rollback`                   | Restore a previous validated configuration.                                       |
| `mercury logs`                       | Inspect relevant logs within authorization boundaries.                            |
| `mercury version` / `help`           | Report version and discover available command syntax.                             |

Do not imply `stop` should stop core routing, DNS, DHCP or VPN by default; the distinction between
stopping the management application and intentionally disabling a network service must be explicit.
Exact service-target syntax remains undecided.

### 5.2 Safety and permissions

**REQUIRED:** Read-only diagnostics should work without root wherever permissions permit. Operations
that require elevated privileges must require explicit authorization (e.g. `sudo`); do not
automatically escalate privileges behind the user's back. Clearly identify destructive operations,
affected components, and likely connectivity impact. Never silently reset existing configuration.
Retain a recoverable backup before destructive changes where possible; fail safely if required
preconditions cannot be satisfied.

#### Proposed command options

| Option            | Intended behavior                                                                             |
| ----------------- | --------------------------------------------------------------------------------------------- |
| `--json`          | Raw machine-readable output; no decorative text mixed into JSON stdout.                       |
| `--save`          | Persist an audit result when requested, subject to the audit contract.                        |
| `--dry-run`       | Describe planned changes without applying them; identify operations that cannot be simulated. |
| `--no-reset`      | Explicitly preserve existing state; preservation is also the default.                         |
| `--reset`         | Explicitly request a reset; never an implied side effect of setup.                            |
| `--confirm-reset` | Additional explicit destructive confirmation, with authorized privilege and safety checks.    |
| `--yes`           | Skip routine confirmations only; never bypass destructive confirmation or authorization.      |

These are the established planning names and semantics, not proof that any flag currently exists.
Exact flag parsing, scope, confirmation syntax, and mutually exclusive combinations remain to be
specified. Avoid secret values in command-line arguments and logs.

**DECIDED:** Machine-readable output goes to stdout; diagnostics go to stderr. Preserve meaningful
process exit status in interactive and automated execution. Use stable codes and document them. The
table below gives the proposed mapping, with codes 0 and 2 adopted as described in section 5.1.

| Code | Meaning                            |
| ---: | ---------------------------------- |
|    0 | Successful operation               |
|    1 | General operation failure          |
|    2 | Invalid arguments                  |
|    3 | Missing prerequisites/dependencies |
|    4 | Insufficient permissions           |
|    5 | Invalid configuration              |
|    6 | Audit failure                      |

Exact classification of partial audit results, warnings, unavailable checks, and multiple
simultaneous failures remains to be finalized; do not represent incomplete checks as passing.

### 5.3 Structured audits

**REQUIRED:** Support raw JSON audits, scheduled daily saved audits, historical results available to
the web interface, and meaningful exit codes. Schedule through systemd timers, not a cron-like loop
in the Express process. Proposed default daily execution time is 03:00 local time; make the schedule
configurable. `mercury audit --json --save` illustrates a scheduled invocation.

Maintain a versioned, machine-readable audit format, stable check identifiers, and statuses `pass`,
`warn`, `fail`, `unknown`. Include schema version, Mercury version, timestamp, hostname, duration,
completeness, summary counts, individual checks (stable ID, category, severity, status, message),
and overall exit code. This is the planning contract; exact field names and types beyond the
established semantic requirements are provisional. An illustrative shape (not a final schema):

```json
{
    "schemaVersion": 1,
    "mercuryVersion": "0.0.0",
    "timestamp": "2026-12-11T00:00:00Z",
    "hostname": "router.example.test",
    "durationMs": 42,
    "complete": true,
    "summary": { "pass": 1, "warn": 0, "fail": 0, "unknown": 0 },
    "checks": [
        {
            "id": "example.check",
            "category": "example",
            "severity": "info",
            "status": "pass",
            "message": "Illustrative only; not a real audit result."
        }
    ],
    "exitCode": 0
}
```

Persist raw JSON results independently of MySQL so that an outage does not eliminate the ability to
run or save an audit. Index/import audit history into the database for the UI when available. Define
retention and storage limits. Avoid sensitive configuration values in audit exports. Audit checks
should evaluate capabilities and actual state rather than blindly test for one exact distro package
name or a single hardware model.

## 6. Hardware and performance considerations

Mercury has no fixed hardware bill of materials. Evaluate the intended workload and network
interfaces when selecting a platform. Check Linux driver and firmware support, expansion bandwidth,
transceiver compatibility, power and cooling. Verify that switches and access points support each
management operation Mercury offers for that model.

Measure sustained forwarding in both directions across representative packet sizes with IPv4, IPv6,
VLANs, firewall policies and monitoring enabled as applicable. Record the hardware, configuration,
resource use and thermal behavior alongside the results. A negotiated link speed alone cannot
establish routing throughput. Verify that any acceleration preserves policy enforcement.

## 7. Development and testing requirements

Use the reference platform and tools in section 3.1. Check types, linting, formatting and automated
tests separately. Exercise both native TypeScript execution and the compiled CLI. Use synthetic
data, disposable database fixtures and simulated system services for routine tests. Keep privileged
integration tests separate from the default suite.

### Project directories

- [`src/`](src/) holds TypeScript application code, including the CLI entry point at `src/cli.ts`.
- [`tests/`](tests/) mirrors the source layout for Jest tests. Run `npm run test` to execute
  `*.test.ts` files using ES modules and Node.js type stripping. Jest reports source coverage in the
  console only. Type checking runs separately. Use `npm run test:cli` to build Mercury and run
  [CLI integration tests](tests/cli.integration.ts) against the executable declared in
  [`package.json`](package.json).
- `dist/` holds JavaScript build output. Git ignores this directory. Run
  [`npm run build`](README.md#build-and-run-the-cli) to generate the executable `dist/cli.js`.

### Code and documentation standards

Run `npm run lint` to check source, tests and configuration files. The
[ESLint configuration](eslint.config.js) uses TypeScript-aware rules, applies Jest rules to tests
and reports Prettier differences. Warnings fail the check. The CLI entry point may use the console
directly. Keep `npm run format:check` as a separate check that also covers Markdown.

Use TSDoc conventions in TypeScript source and tests. Document function declarations, classes and
methods with a summary, `@param name - description` for each parameter and `@returns` for meaningful
return values. Constructors, arrow functions and function expressions are exempt from the comment
requirement. Prefer descriptive test names for Jest callbacks.

Keep types in TypeScript signatures. Use `@typeParam` for generics and `@remarks` for details such
as units, privileges, network side effects and recovery guarantees. Document significant failures
with `@throws`. The `eslint-plugin-jsdoc` TSDoc preset and project rules enforce comment presence,
parameter names and descriptions, and flag redundant types. These checks cover a subset of TSDoc
syntax.

### TypeScript compiler compatibility

Mercury temporarily uses TypeScript 6 (`^6.0.3`) for compilation and static checks. The version of
`typescript-eslint` evaluated for task 1.2.2 (8.75.0) supports TypeScript 6.0 but excludes 7.x.
Using one compiler avoids a separate lint workspace and an additional dependency override. Node.js
26 continues to run TypeScript source directly.

The isolated ESLint trial passed with TypeScript 6.0.3. In the project, the existing
[compiler configuration](tsconfig.json) produced byte-for-byte identical CLI output with 6.0.3 and
7.0.2. Both Jest tests and the source and test type checks passed on 6.0.3.

Revisit TypeScript 7 when a stable `typescript-eslint` release officially supports it as the sole
TypeScript installation. Before migrating, verify a clean install, linting, source and test type
checks, Jest, compilation and equivalent CLI behavior from source and the release build.

### Temporary npm overrides

The [root package](package.json) overrides `glob` to `^15.0.3` and `minimatch` to `^11.0.13` across
the dependency tree. Jest 30.5.2 and its coverage tooling otherwise resolve older major versions
affected by security advisories. The overrides exceed upstream version ranges and can also affect
future dependencies.

On Node.js 26.15.0, the locked versions reduced the full npm audit from 18 moderate findings to
zero. The production audit remained clean. Verification covered nested test discovery, coverage of
untested files, intentional test failure, type checking and an unchanged compiled CLI.

Revisit the overrides when updating Jest or its coverage tooling. Test removal of each override in
an isolated install. Remove it when upstream ranges resolve patched versions and the audit, test and
build checks still pass.

### Isolated network tests

- Provide a simulated WAN and separate LAN and guest segments. Attach test clients only to their
  intended segments. Use the production interface discovery and role assignment logic with no fixed
  interface names or addresses.
- Before enabling forwarding or address services, verify IPv4 and IPv6 isolation from the host,
  unrelated networks and remote administration paths. Preserve authorized management access and
  verify independent console recovery. A NAT connection alone does not establish isolation.
- Keep experimental DHCP traffic and router advertisements inside the lab. Test permitted and denied
  traffic, management outages, rollback and reboot recovery using the scenarios in section 8.
- Label simulated equipment results clearly. Verify hardware capabilities and forwarding performance
  on physical equipment before making compatibility or throughput claims.

## 8. Proposed implementation sequence and acceptance gates

**PROVISIONAL:** Each phase groups related changes with the evidence needed to review them.
Maintainers approve individual milestones. The sequence leaves open decisions in section 9 for
separate review.

| Phase | Focus                                                                                                                   | Exit evidence                                                                                                                                                                           |
| ----- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0     | Review the codebase and architecture, prepare isolated test networks and clients                                        | Document the environment, verify isolation and recovery access, and identify unresolved decisions.                                                                                      |
| 1     | Project foundation, TypeScript/build/test tooling, CLI skeleton, environment checks and structured audit                | Repeatable build/install/test; JSON stdout and exit codes verified; safe reruns; audit works without management DB.                                                                     |
| 2     | Privileged boundary, configuration persistence and safe apply/rollback; interface discovery, basic routing and firewall | Unprivileged application cannot perform arbitrary privileged operations; tested single-WAN/multiple-LAN operation; forwarding survives Node/MySQL shutdown and reboot; rollback tested. |
| 3     | IPv4/IPv6, VLANs, approved DHCP/DNS backend integration and IPAM                                                        | Clients receive valid addresses and resolve names; reservations work; inter-network isolation and IPv6 parity verified; service independence demonstrated.                              |
| 4     | Device identity, policy model, independent accounts and permissions, core web UI and Tailscale                          | Device/group/owner policies enforced; granular authorization tests; local and tailnet admin workflows work; no public WAN management exposure.                                          |
| 5     | Household access controls, traffic statistics/activity logging, targeted captures, notifications                        | Schedules and exceptions expire correctly; local access can remain allowed; bounded retention and storage tested; monitoring limitations documented.                                    |
| 6     | Managed switch/AP integrations and topology                                                                             | Capability detection and safe configuration validated against supported equipment; externally changed state detected; native management remains accessible.                             |
| 7     | Backup/restore, upgrades, fault recovery, production readiness                                                          | Multi-destination encrypted backup and replacement restore tested; interrupted update and database/management failure tested; hardware throughput and thermal behavior measured.        |

Backup/recovery primitives and security design must be addressed early where other phases depend on
them; phase ordering does not authorize postponing essential safety mechanisms. IPv6 is part of the
initial product, not a later optional retrofit. Tailscale integration is required for the initial
product, although optional to enable. Switch/AP integration scope is capability-dependent, not a
promise of universal hardware support.

### Milestone tracking

Group milestones by roadmap phase. Use permanent identifiers for milestones (`1`), tasks (`1.2`) and
subtasks (`1.2.1`). Keep identifiers when reordering work and never reuse them. Reference them in
commit messages where useful, for example `feat(1.3.2): implement mercury help command`.

Check off each item when its acceptance criteria pass and link to the tests or other public
evidence. A milestone can cover part of a phase.

#### Milestone 1 — Project foundation

**Phase 1** — A contributor can build Mercury, run the quality checks and inspect local
prerequisites without elevated privileges, a running management service or a database.

- [x] **1.1 — Project scaffolding**
    - [x] 1.1.1 — Initialize the [`mercury-gateway` npm package](package.json) and define the
          [`mercury` executable](src/cli.ts). Verified that `node src/cli.ts` and the linked
          `mercury` command both printed `Running Mercury CLI`.
    - [x] 1.1.2 — Configure [ES modules](package.json) and verify direct TypeScript execution under
          Node.js 26.x. On Node.js 26.15.0, `node src/cli.ts` ran with a temporary `string`
          annotation and a static import from `node:console`. The test, restored source and linked
          CLI each printed `Running Mercury CLI` and exited successfully.
    - [x] 1.1.3 — Establish separate [project directories](#project-directories) for source, tests
          and build output. Git tracks source and tests and ignores `dist/`.
    - [x] 1.1.4 — Provide a [documented npm build script](README.md#build-and-run-the-cli) that
          compiles JavaScript without deploying it. Verified that a fresh build produced an
          executable matching the source CLI's output. An intentional type error caused the build to
          exit with code 1 without emitting a new executable.
- [x] **1.2 — Development tooling**
    - [x] 1.2.1 — Configure [Jest](jest.config.js) and run a
          [TypeScript CLI test](tests/cli.test.ts). Verified that `npm run test` passed and that an
          intentional output mismatch in an isolated copy caused exit code 1. The production build
          excluded tests.
    - [x] 1.2.2 — Configure [ESLint](eslint.config.js) to check source, tests and configuration
          files. Verified that `npm run lint` passed, ignored `dist/` and `coverage/`, and exited
          with code 1 for intentional errors in isolated source and test fixtures.
    - [x] 1.2.3 — Configure [Prettier](.prettierrc.json) to check formatting without rewriting
          files. Verified that `npm run format:check` detected formatting differences without
          changing files. In an isolated copy, `npm run format` corrected formatting and preserved
          [excluded files](.prettierignore).
    - [x] 1.2.4 — Configure [static type checking](tsconfig.typecheck.json) with `noEmit`. Verified
          that `npm run typecheck` caught intentional errors in separate source and test fixtures
          without writing JavaScript. A clean build emitted only `dist/cli.js`.
- [x] **1.3 — CLI foundation**
    - [x] 1.3.1 — [Parse commands](src/cli/parse.ts) and report invalid arguments. Verified
          [command and alias recognition](tests/cli/parse.test.ts) and
          [CLI output and exit codes](tests/cli.test.ts).
    - [x] 1.3.2 — Implement [`mercury help`](src/cli/commands/help.ts) and `mercury help <command>`.
          Verified [help text](tests/cli/commands/help.test.ts) and
          [CLI behavior](tests/cli.test.ts) for aliases, invocation without arguments, command
          details and unknown topics.
    - [x] 1.3.3 — Implement [`mercury version`](src/cli.ts) and include the same package version in
          the help header. Verified [version output and aliases](tests/cli.test.ts) and
          [general and version-specific help](tests/cli/commands/help.test.ts).
    - [x] 1.3.4 — [Compare stdout, stderr and exit codes](tests/cli.integration.ts) across the
          TypeScript entry point and packaged JavaScript executable. Verified general and
          command-specific help, version, aliases and an invalid command with `npm run test:cli`.
- [ ] **1.4 — Environment checks**
    - [ ] 1.4.1 — Define and document the initial prerequisites and how to detect each one.
    - [ ] 1.4.2 — Implement `mercury check` to inspect local capabilities without changing system
          state.
    - [ ] 1.4.3 — Verify that `mercury check --json` produces parseable JSON on stdout and sends
          diagnostics to stderr.
    - [ ] 1.4.4 — Use fixtures for available, missing and inaccessible prerequisites. Verify
          repeatable results, JSON output and meaningful exit codes in both execution modes.

**Completion check** — From a clean development setup, run the four separately documented npm
scripts for testing, linting, formatting checks and type checking. Build the package, verify that it
excludes private files and credentials, and exercise all three commands from the packaged
executable.

Structured audits remain part of phase 1. Express, MySQL integration and privileged network
operations are outside this milestone.

### Acceptance scenarios to carry into tests

- Discover and persist physical/virtual interface identities; missing/replaced NIC does not get
  silently remapped.
- Create LAN and guest networks with independent address services and prove guest cannot initiate
  unauthorized local traffic over IPv4 or IPv6.
- Stop Express and MySQL; test existing and newly connected clients, DNS, routing, firewall and
  Tailscale independently. Reboot under controlled failure conditions and confirm last-known-good
  configuration starts.
- Attempt invalid or overlapping configurations and a change that would cause administrative
  lockout; verify rejection or independent timed rollback.
- Reserve an address from a device page; renew a client lease and verify correct address/local DNS
  behavior.
- Test device/owner/group policy conflicts against a documented precedence model (to be approved
  before implementing).
- Verify household manager cannot modify infrastructure or view restricted activity logs without
  permission; prevent privilege escalation through API/CLI paths.
- Pause internet access while allowing an authorized local media service; validate scheduled release
  and temporary exception expiry.
- Enforce storage budgets even with sustained telemetry and targeted capture; ensure high logging
  load cannot exhaust the system disk.
- Validate Tailscale short-name HTTPS redirect before login, MagicDNS, subnet routing and exit-node
  opt-in, existing client connectivity, and local admin access without internet.
- Detect a direct switch configuration change; do not silently revert it. Verify native interface
  remains accessible and unsupported controls are unavailable.
- Back up to two or more destinations; simulate one failure and confirm others continue. Restore
  encrypted backup onto a replacement VM with changed interface identities.
- Test update preview, pre-update backup, compatibility checks, failure reporting, and post-update
  service checks.
- On chosen production hardware, measure throughput in both directions with representative packet
  sizes and approved features enabled; validate thermals, stability, and resource overhead. Do not
  infer throughput from nominal NIC speeds alone.

## 9. Decision register — items requiring further approval or evidence

This register summarizes the open questions in the preceding sections. Proposed approaches need
evidence and maintainer review before adoption.

| Area                       | Status                                         | Next decision/evidence needed                                                                                                                            |
| -------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DHCP expanded requirements | PROVISIONAL                                    | Explicitly confirm IPAM, external DHCP/relay, multiple pools/options and lease history details not individually approved in the original DHCP checklist. |
| DNS/DHCP implementation    | PROVISIONAL / UNDECIDED                        | Compare Technitium DNS/DHCP and Kea; verify IPv6, local DNS integration, policy support, persistence, and configuration APIs.                            |
| Linux interface management | PROVISIONAL                                    | Validate iproute2/systemd-networkd ownership, persistent config and coexistence with Tailscale.                                                          |
| Privileged agent           | UNDECIDED details                              | IPC, permission model, independently validated operations, service boundaries, transaction/recovery design.                                              |
| Network policy             | UNDECIDED details                              | Device/group/owner/network precedence, quarantine, WAN modes, IPv6 prefix lifecycle, UPnP policy.                                                        |
| UI                         | UNDECIDED                                      | Frontend framework, layout/navigation, API and UX design.                                                                                                |
| Authentication/permissions | DECIDED architecture; UNDECIDED implementation | Independent accounts; evaluate code reuse, permission model and secure bootstrap/recovery.                                                               |
| Notification/logging       | PROVISIONAL                                    | Evaluate logging components; propose event schema, dispatch and delivery channels.                                                                       |
| Tailscale                  | DECIDED capability; UNDECIDED details          | Confirm local/TLS access strategy, Serve integration and route/ACL workflow.                                                                             |
| Standalone WireGuard       | UNDECIDED                                      | Whether/how to provide generic non-Tailscale WireGuard management.                                                                                       |
| Switch/AP integration      | PROVISIONAL / UNDECIDED                        | Confirm hardware models, MIB/API read-write support, capabilities and reconciliation.                                                                    |
| Traffic monitoring         | UNDECIDED details                              | Counter/flow mechanisms, activity classification, retention budgets, privacy, capture access, active usage measurement.                                  |
| Backup/restore             | UNDECIDED details                              | Protocols, encryption/key management, schema/versioning, included data, independent recovery procedure.                                                  |
| Updates                    | UNDECIDED details                              | Package distribution, authenticity, dependency compatibility, migrations and rollback.                                                                   |
| Hardware                   | PROVISIONAL / UNDECIDED                        | Validate driver and equipment compatibility, sustained forwarding performance and thermal limits.                                                        |
| Lab safety                 | VERIFICATION NEEDED                            | Verify isolation, independent recovery access and client placement before network tests.                                                                 |
| Roadmap                    | PROVISIONAL                                    | Approve next implementation milestone after repository/environment review.                                                                               |

`VERIFICATION NEEDED` in the lab row is an operational status, not a fifth decision classification.
The four classifications in section 1 remain authoritative.

## 10. Maintaining this specification

- Record approved decisions with the date, rationale and affected sections. Update superseded
  guidance and summarize significant changes in the revision history.
- Keep requirements separate from implementation status. Link to public tests, benchmarks or release
  documentation when reporting support.
- Use fictional examples. Keep site-specific configuration, credentials, recovery secrets and
  private operational records out of the repository.

### Revision history

| Date       | Revision | Changes                                                                                                                     |
| ---------- | -------- | --------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-11 | 0.1      | Defined the sixteen functional areas, architecture, CLI and audit contracts, and preliminary roadmap.                       |
| 2026-12-12 | 0.2      | Prepared the public specification, generalized deployment examples and documented hardware evaluation and isolated testing. |
| 2026-12-12 | 0.3      | Added the draft phase 1 checklist for project tooling and the first three CLI commands.                                     |
| 2026-12-12 | 0.4      | Assigned permanent task and subtask identifiers to Milestone 1.                                                             |
| 2026-12-12 | 0.5      | Completed project scaffolding and documented the source and compiled CLI workflows.                                         |
| 2026-12-12 | 0.6      | Added the Jest workflow and verified the first TypeScript CLI test.                                                         |
| 2026-12-12 | 0.7      | Documented temporary npm overrides for `glob` and `minimatch` and criteria for removing them in section 7.                  |
| 2026-12-12 | 0.8      | Adopted TypeScript 6 temporarily for ESLint compatibility and recorded the TypeScript 7 migration criteria in section 7.    |
| 2026-12-12 | 0.9      | Added ESLint checks for source, tests and configuration files.                                                              |
| 2026-12-12 | 0.10     | Added separate formatting checks and write commands for source, configuration and Markdown.                                 |
| 2026-12-12 | 0.11     | Adopted TSDoc conventions and integrated documentation, Jest and Prettier checks into ESLint.                               |
| 2026-12-12 | 0.12     | Completed development tooling with a separate type check for source and tests.                                              |
| 2026-12-13 | 0.13     | Defined CLI usage, aliases and invalid argument handling in section 5.1.                                                    |
| 2026-12-13 | 0.14     | Added full CLI help as the default action and scheduled the header version for task 1.3.3.                                  |
| 2026-12-16 | 0.15     | Added the package version to general help and documented version output and aliases in section 5.1.                         |
| 2026-12-16 | 0.16     | Completed the CLI foundation with a separate integration test for source and compiled CLI behavior.                         |
