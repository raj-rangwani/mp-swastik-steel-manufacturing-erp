# Stage 11 — System Audit and Test Report

**Project:** MP Swastik Doors Manufacturing ERP
**Test date:** 1 January 2027
**Environment:** production build on a local machine, Windows 10, headless Microsoft Edge

## Summary

- The main chain works end to end in the browser: purchase → stock → production → quality → dispatch → invoice → payment.
- Four application defects were found and fixed.
- The system is **suitable for a guided client demo** with the conditions in section 16.
- It is **not ready for production use**. Data and sign-in live in the browser (sections 13 and 17).
- Other developers were changing the code during testing. See section 12 for what the results cover.

## 1. Audit summary

- **Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4.
- **Storage:** browser local storage. There is no server database.
- **Business logic:** separate rule functions; raw-material stock and finished-goods stock each have a single writer; every save passes a role check.
- **Tests in the repository:** none. Checks were run from temporary scripts kept outside the project.
- **Sample data before this stage:** present but thin; several workflow states had no record to show.
- **Scope held:** no Drawings & Documents, no advanced reporting, no new sidebar items from this stage.

## 2. Features verified

Status meanings: **Passed** (tested in the browser with expected results), **Partially Verified** (some paths only, or checked only through rule scripts), **Not Tested**, **Blocked**.

| Workflow | Status | Notes |
| --- | --- | --- |
| Material request → purchase order → goods receipt → stock | Passed | Including over-receipt, missing rejection remark, duplicate conversion, double click |
| Supplier invoice → approval → payment → payables | Passed | Full payment only |
| Purchase returns | Partially Verified | Rule scripts only |
| Stock transfer (immediate) and adjustment | Passed | Draft and submitted transfers not exercised in the browser |
| Stock ledger and valuation | Partially Verified | Pages open; values not recalculated independently |
| BOM creation | Passed | Routing creation not tested in the browser |
| Quotation, sales order, production order | Passed | Enquiry entry, quotation rejection and revision not exercised |
| Material issue and production stages | Passed | 11 stages |
| Quality inspection and finished goods | Partially Verified | Acceptance and input checks in browser; rework and rejection by rule scripts only |
| Dispatch and delivery challan | Passed | Draft dispatch and reversal by rule scripts only |
| Sales invoice and customer payment | Passed | Cancellation and payment reversal by rule scripts only |
| E-invoice and e-way bill preparation | Passed | Preparation and refusal when no service is connected |
| E-invoice and e-way bill submission | Blocked | No authorised GST service is connected |
| Dashboard figures, date ranges, alerts | Passed | Custom date range not tested |
| Role-based access (four profiles) | Passed | Page access and main actions |
| Adding users, changing permissions, disabling sign-in | Partially Verified | Rule scripts only |
| Master records: create and edit | Not Tested | Pages open |
| Reports | Partially Verified | Pages open; figures not checked independently |

## 3. Testing dataset

All names, numbers and amounts are fictional. No website photographs or logos were copied.

| Records | Count |
| --- | --- |
| Products / raw materials | 12 / 29 |
| Suppliers / customers / employees | 5 / 8 / 13 |
| Machines / warehouses / units / categories | 10 / 7 / 12 / 62 |
| Material requests / purchase orders / goods receipts / supplier invoices | 6 / 11 / 8 / 4 |
| Bills of material / routings / work orders / inspections | 3 / 3 / 8 / 5 |
| Quotations / sales orders / dispatches | 3 / 6 / 4 |
| Sales invoices / customer payments | 4 / 3 |

The existing masters were reused. Their counts are above the suggested 6–8 products, 12–18 materials and 4–5 customers; nothing was removed.

The dataset is built through the same business rules the screens use. Integrity check (balances, orphan references, duplicate numbers): **0 problems**.

**Restore method:** Owner → Settings → Advanced → Restore starting records. Tested: dataset returns, user accounts stay, settings and company details are reset.

Purchase orders have no approval step in this design, and supplier invoices cannot be part-paid, so the dataset has no records in those two states.

## 4. End-to-end scenarios executed

| Scenario | How | Result |
| --- | --- | --- |
| 10 doors: quotation → order → production → purchase of shortage → QC → two dispatches → two invoices → full payment | Rule script with role checks | 80 of 80 checkpoints |
| Invalid actions (duplicates, over-quantities, wrong order of steps, cancellations) | Rule script | 33 of 33 |
| 4 doors: accepted quotation → order → work order → 11 stages → QC → dispatch 3 → invoice → part payment | Browser, as Owner | Passed |
| Shortage request → purchase order → receipt → supplier invoice → payment | Browser, as Purchase Manager and Owner | Passed |
| Request raised from a work order; tracking own requests | Browser, as Production Manager | Passed |
| Page access as Sales Manager | Browser | Passed |

## 5. Expected and actual results

### Browser

| Checkpoint | Expected | Actual |
| --- | --- | --- |
| Purchase order for 5 motors, GST included | ₹56,050 | ₹56,050 |
| Stock after accepting 4 of 5 | +4 | +4 (1 to 5) |
| Supplier invoice for 4 | ₹44,840 | ₹44,840 |
| Invoice for 3 doors with delivery charge | ₹35,990 | ₹35,990 |
| Outstanding on it after ₹15,000 | ₹20,990 | ₹20,990 |
| Dashboard customer outstanding | ₹86,671 | ₹86,671 |
| Payment button pressed twice | 1 payment | 1 payment |
| Total stock after a transfer of 10 | unchanged (300) | 300 |
| Stored data after closing and reopening the browser | identical | identical |

### 10-door rule scenario

| Checkpoint | Expected = actual |
| --- | --- |
| Steel sheets / hinges / honeycomb from BOM | 20 / 30 / 52.92 |
| Shortage after stock adjustment | 32.92 |
| Only accepted quantity enters stock | 40.92, then 50.92 |
| Units accepted into finished goods before and after rework | 9, then 10 |
| First invoice, 6 doors with GST | ₹65,136 (CGST ₹4,968 + SGST ₹4,968) |
| Second invoice, 4 doors | ₹43,424 |
| Stock change caused by invoicing | none |

## 6. Results by module

| Module | Result |
| --- | --- |
| Dashboard | Figures match records; updates after transactions; no fixed sample values seen |
| Masters | Pages open; create/edit not tested |
| Purchase and material requests | Passed; returns checked by rules only |
| Inventory | Passed for transfer, adjustment, alerts; valuation not re-derived |
| Manufacturing, work orders, production board | Passed |
| Quality and finished goods | Passed for acceptance; rework by rules only |
| Sales and orders | Passed |
| Dispatch and challans | Passed; paper printing not tested |
| Billing, outstanding, payments, payables | Passed |
| Settings and roles | Access and restore passed; user management by rules only |
| Page sweep | 154 of 154 checks: pages open, links valid, no console errors, no sideways overflow at 390 px |

## 7. Defects found

| # | Priority | Defect |
| --- | --- | --- |
| 1 | P1 | A material request raised from a work order subtracted available stock twice: the review showed a shortage of 4 instead of 5 and would have under-ordered |
| 2 | P2 | Materials showed Low Stock while above the displayed minimum, with no explanation |
| 3 | P2 | An impossible date (for example month 13) caused a technical error instead of a validation message |
| 4 | P3 | Dispatch offered a confirmation dialog for more than the available quantity (saving was already blocked) |

## 8. Defects fixed

| # | Fix | Re-tested |
| --- | --- | --- |
| 1 | Shortage now allows for stock the work order has already counted | 5 of 5 rule cases; browser shows 5 |
| 2 | "Reorder at" level shown beside the minimum. The stock rule itself was correct | Browser |
| 3 | Invalid dates are rejected with a normal message | Rule script |
| 4 | Confirm Dispatch is disabled while a quantity is too high | Browser |

## 9. Regression results

| Rule script | Result |
| --- | --- |
| Access / billing / dispatch | 156/156, 74/74, 51/51 |
| Quality / manufacturing | 62/62, 87/87 |
| Sales | 58/59 — an enquiry without a requirement is accepted; left as another developer's choice |
| End to end / invalid actions / request shortage | 80/80, 33/33, 5/5 |

The older scripts run against a frozen copy of the previous sample data.

## 10. Unresolved issues

| Priority | Issue |
| --- | --- |
| P2 | Settings describes "Data backup, export", but the app has no backup or export of its data |
| P3 | Stock transfer and adjustment show a confirmation dialog for invalid quantities; saving is then refused with a clear message |
| P3 | A production request defaults to the "Cutting" department because there is no "Production" department |
| Design limit | No partial supplier payment; no purchase order approval step |
| Design limit | Rejected goods count as received; there is no automatic re-order for them |
| Design limit | The stores role can confirm its own stock adjustment and picks the approver's name from a list |
| Data | GST numbers, email addresses and phone numbers of suppliers and customers are placeholders |
| Data | Company GSTIN, address and bank details are blank; printed documents show placeholders |
| Cosmetic | The sign-in page factory image carries a small AI watermark |

## 11. Tests not executed

| Not tested | Reason |
| --- | --- |
| Live e-invoice / e-way submission | No authorised GST service or credentials |
| Firefox, Safari, real phones and tablets | Not available; only Edge was used |
| Paper printing and PDF output quality | Headless browser; challan page viewed on screen only |
| Several users at the same time, large data volumes | Storage is one browser on one computer |
| Security testing | No server-side authentication exists to test |
| Master create/edit, user management, custom date range in the browser | Not covered in this round |

## 12. Type check, lint and build

| Check | Result |
| --- | --- |
| Type check | Clean (14:07) |
| Lint | **1 error** at 14:07 in `src/components/manufacturing/board.tsx` line 170 (a component is created during render), in a change made by another developer. Lint was otherwise clean |
| Production build | Succeeded (13:45) |
| Page sweep on that build | 154 of 154, no runtime errors |

**Coverage of these results:** another developer kept editing during testing. Four files under `src/components/` changed after the last tested build and are **not verified**: `manufacturing/board.tsx`, `manufacturing/reports.tsx`, `manufacturing/work-order-view.tsx`, `sales/orders.tsx`. The interactive browser tests in section 5 were run on earlier builds, before some of that developer's layout changes; the page sweep and rule scripts were repeated on the 13:45 build.

## 13. Persistence and security limitations

- Records, users and salted password hashes are held in the browser. Anyone with access to the computer's browser tools can read or change them.
- Role restrictions are enforced by the application in the browser only.
- Clearing site data, or a lost computer, loses all records. There is no backup.
- Two tabs or two computers do not share a server copy.
- The default passwords and quick sign-in buttons are for demonstration.
- Browsers that already held data do not receive the new dataset until records are restored, which discards what they held.

## 14. Files modified in this stage

| File | Change |
| --- | --- |
| `src/server/data/mock/operations.scenarios.ts` (new) | Connected testing records |
| `src/server/data/mock/operations.seed.ts` | Loads those records |
| `src/operations/manufacturing.ts` | Shortage calculation for material requests |
| `src/components/ops/material-requests-queue.tsx`, `ops/orders.tsx` | Use the corrected shortage |
| `src/lib/date.ts` | Reject impossible dates |
| `src/types/dashboard.ts`, `components/dashboard/live-data.ts`, `components/dashboard/inventory-alerts.tsx`, `components/ops/stock-view/raw-materials-view.tsx`, `components/ops/stock-pages.tsx`, `components/access/role-dashboard.tsx` | Show the reorder level |
| `src/components/dispatch/form.tsx` | Disable confirm for excess quantity |
| `MANUAL_TESTING_GUIDE.md`, `STAGE_11_TEST_REPORT.md` (new) | Documentation |

Some of these files were also edited by other developers during the stage, so their differences include work that is not part of this list. Other changed files in the working copy belong to other developers. Nothing was committed.

A copy of the project taken before this stage is at `Documents/steel_productions-backup-before-stage11` (code only, not browser data).

## 15. Manual testing instructions

See `MANUAL_TESTING_GUIDE.md`.

## 16. Client demo readiness

**Ready for a guided demo**, provided that:

1. Code changes are finished and frozen, the lint error in section 12 is fixed, and the project is built again and the main path clicked through once.
2. The demo browser is freshly set up, or its records are restored (only if they are not needed).
3. Company GSTIN, address and bank details are entered, or the client is told the blanks are placeholders.
4. The client is told the data is fictional and that nothing is submitted to any government portal.
5. Backup/export is not promised.
6. The demo is on one computer; multi-user use is not claimed.

## 17. Requirements before production use

- Server database with backups and a way to move existing records
- Real sign-in, server-side permission checks, HTTPS, no default passwords
- Safe handling of several users saving at once
- A record of changes that users cannot edit
- Authorised GST provider integration, tested in its sandbox
- Review of tax, numbering and document formats by an accountant
- Real master data with verified GST numbers
- An automated test suite kept in the repository
- Testing on the browsers and devices the staff will use
