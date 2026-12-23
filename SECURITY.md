# Security Policy

NODALTRA is being developed as a multi-tenant restaurant-commerce platform. Security reports are welcome, especially reports involving tenant isolation, authorization, session handling, payment integrity, supplier data, and software supply-chain compromise.

## Reporting a vulnerability

**Do not report exploitable vulnerabilities in public GitHub issues, pull requests, discussions, screenshots, or social media.**

Use GitHub's private vulnerability reporting for this repository:

1. Open the repository's **Security** tab.
2. Select **Report a vulnerability** (private vulnerability reporting).
3. Include the affected commit or release, impact, prerequisites, reproduction steps, and a proposed mitigation if known.
4. Avoid including real customer data, payment data, credentials, or other secrets in the report.

If private vulnerability reporting is unavailable, contact the repository owner through a private GitHub channel and request a secure reporting route. Do not publish technical exploit details while coordinating disclosure.

## Scope

In scope:
- Authentication, sessions, password handling, recovery and invitation flows.
- Authorization, tenant boundaries, branch/location scope and object-level access.
- API security, CSRF, origin validation, request parsing and rate limiting.
- Data integrity for orders, payments, inventory, procurement and audit records.
- Secrets, CI/CD workflows, dependencies, build artifacts and deployment configuration.
- Cloudflare Workers, storage bindings and edge/API boundaries operated by this project.

Out of scope:
- Findings requiring access to a device or account already controlled by the reporter, without a demonstrated privilege escalation.
- Social engineering, physical attacks, denial-of-service testing against live services, or scans of infrastructure without prior authorization.
- Vulnerabilities in third-party services that cannot be reproduced in project-controlled code.

## Coordinated disclosure

Please allow reasonable time to investigate, reproduce, remediate and prepare an update before public disclosure. The project will acknowledge valid reports, keep the reporter informed where practical, and credit researchers only with their permission.

## Supported versions

The latest main branch is the only actively supported development line until tagged releases and a formal support policy exist.
