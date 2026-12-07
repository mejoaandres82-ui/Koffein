# Koffein OS — local DEMO runbook (Windows)

This guide starts the pinned FloCafe engine and the separate Koffein procurement demo. It never targets the real Koffein café, WordPress site, payment processor or supplier accounts.

## 1. Clone the exact integration branch

In PowerShell:

```powershell
cd $HOME\Downloads
git clone --branch feat/koffein-os-foundation-2026-12-07 --recurse-submodules https://github.com/mejoaandres82-ui/Koffein.git Koffein-OS
cd .\Koffein-OS
git submodule status
```

The expected FloCafe SHA is:
`5efbb9e8ce332e896fed9fc355f938ed1e8aaf62`

Node.js must be version 22.12.0 or newer. Git and npm are required. FloCafe is a desktop Electron app with a local SQLite database. Its dev launch uses ports 3001, 3002 and 3003.

## 2. Prepare the Koffein menu bundle

From the Koffein OS repository root:

```powershell
node .\integrations\flocafe\tools\build-menu-import.mjs
Get-Content .\.generated\flocafe-koffein-demo\summary.json
```

Expected summary:
- 62 V15 source rows and four segment roots.
- 46 single-price transcribed records active for the disposable preparation store only.
- 16 pending/conflicting/range rows inactive at zero price.
- no costs, recipes, allergens or tax categories inferred.
- `liveImportAllowed: false`.

The CSV bundle is also published as a short-lived GitHub Actions artifact:
[Koffein OS Demo Menu V15](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47894852993).

## 3. Prepare a disposable local FloCafe store

Do not use the real Koffein store, real customer/staff/supplier records, payment credentials, cloud keys or integrations. This is a local synthetic store created only to seed the built-in Demo environment.

There is one important FloCafe safety rule: **its CSV import is blocked once built-in Demo mode is active**. Never bypass this guard.

1. Start a fresh FloCafe local development installation with no real data. From PowerShell:
   ```powershell
   .\scripts\setup-koffein-os-demo.ps1 -InstallDependencies
   .\scripts\setup-koffein-os-demo.ps1 -LaunchFloCafe
   ```
2. Complete first-run setup with synthetic business details. Keep cloud, online ordering, WhatsApp and online payment integrations disabled.
3. In the normal setup store, open the menu CSV import tool. Import `categories.csv` first, preview/review, then confirm. Import `products.csv` next, preview/review, then confirm.
4. Confirm that only the 46 single-price transcription rows are active; all 16 pending/conflicting/range records stay disabled.
5. Do not assign real recipes, taxes, ingredients or allergens. To demonstrate stock consumption, create clearly synthetic supplies and recipes in the disposable store with names that start `DEMO —`. Do not infer Koffein's actual recipe or portions from product names.
6. Open **Settings → Demo mode → Start → Copy of this store**. FloCafe creates a separate Demo database and copies permitted catalog/configuration data. Use the persistent `[DEMO]` banner as the visual safety check.
7. Only operate the new Demo database. The prep store is disposable; reset or remove it after verification.

FloCafe Demo blocks external integration APIs, webhooks, cloud, online payments and imports. Only the payment simulator is available. This is an intentional security boundary.

## 4. Open the Koffein Procurement demo

In a separate PowerShell terminal, from the Koffein OS repository root:

```powershell
python -m http.server 8787 --directory .\integrations\flocafe\procurement-demo
```

Open `http://localhost:8787`.

You can create synthetic suppliers, create/approve/send purchase orders, receive part of an order, and simulate the inventory outbox. The timeout action exercises reconciliation before retry. This console uses browser-local storage and **does not call FloCafe or change its inventory**. The outbox is a tested integration boundary, not yet a live stock-posting connector.

## 5. What is and is not connected

| Capability | Status in this DEMO |
|---|---|
| FloCafe POS / cash / orders / KDS / supplies / recipes / expenses / reports / customers | Existing upstream engine, running on its own local Demo database |
| Koffein V15 catalog bundle | Generated and contract-tested; seeded through the disposable preparation-store → Copy of this store flow |
| Koffein premium menu / 3D experience | Existing separate WordPress/WooCommerce candidate; not connected to local Demo POS |
| Koffein supplier / purchase-order workflow | First-party local demo console and tested domain |
| Procurement → FloCafe stock posting | Not yet connected; events remain local demo outbox records |
| Actual Koffein products, recipes, costs, suppliers, stock, tax, customers or sales | Not available / not verified |
| Real payments, supplier orders, customer campaigns or production writes | Disabled |

Before any supervised pilot, Koffein must authorize access and approve the current menu, prices, recipes, allergens, tax configuration, suppliers, inventory baseline, roles and integration source-of-truth. This DEMO is not a production deployment or evidence of business results.
