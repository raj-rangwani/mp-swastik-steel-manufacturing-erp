# MP Swastik Doors ERP — Manual Testing Guide

This guide walks you through the whole system by hand. No technical knowledge is needed.

**About the data.** Every customer, supplier, person, price, quantity and document in the testing dataset is made up. The GST numbers and contact details are placeholders. Do not treat any invoice or challan from it as a real document.

## 1. Before you start

### 1.1 Get the testing dataset

Records are saved inside the browser you are using.

- **A browser that has never opened this app** loads the testing dataset by itself.
- **A browser that has used the app before** keeps its old records. To load the testing dataset, follow section 10 (Restore). **Restoring deletes what is in that browser**, so do it only if you do not need those records.

Tip: for testing, use a separate browser or browser profile. Your real work then stays untouched.

### 1.2 Dates and document numbers

The dataset is dated around the day it is first loaded. Document numbers and dates in your copy may differ from the examples below. Find records by **customer or supplier name**. The values shown here (quantities and rupees) stay the same.

All expected values in this guide are for a **freshly loaded** dataset. Each test changes the data, so later values move. Do the tests in the order given.

## 2. Sign-in accounts

| Person | Login ID | Password | What this person works on |
| --- | --- | --- | --- |
| Company Owner | `owner` | `Owner@123` | Everything |
| Purchase Manager (purchase and stores) | `purchase` | `Purchase@123` | Purchase and raw-material stock |
| Production Manager | `production` | `Production@123` | Manufacturing, quality, finished goods |
| Sales Manager | `sales` | `Sales@123` | Enquiries, quotations, sales orders |

The sign-in page also has one button per profile for quick sign-in. To change person, sign out and sign in again.

**Change these passwords before real use.**

## 3. What is in the dataset

| Area | Count |
| --- | --- |
| Products / raw materials | 12 / 29 |
| Suppliers / customers / employees | 5 / 8 / 13 |
| Machines / warehouses | 10 / 7 |
| Purchase orders / goods receipts / supplier invoices | 11 / 8 / 4 |
| Work orders / sales orders | 8 / 6 |
| Dispatches / sales invoices / customer payments | 4 / 4 / 3 |

### Sales orders

| Customer | Product and quantity | Where it stands |
| --- | --- | --- |
| Skyline Realty Developers | Fire-Resistant Door 60 min × 3 | Awaiting production |
| Narmada Engineering Works | Fire-Resistant Door 60 min × 1 | Ready for dispatch |
| Kaveri Foods Pvt Ltd | HMPS Single Leaf Door × 6 | Made, waiting for quality check |
| Crestline Tech Campus | HMPS Single Leaf Door × 6 | 2 sent, 4 ready |
| Sahyadri Healthcare Trust | Fire-Resistant Door 60 min × 5 | 2 sent, 3 ready |
| Westport Logistics Park | HMPS Single Leaf Door × 8 | Fully sent |

### Customer invoices

| Customer | Total | Received | Outstanding | Status |
| --- | --- | --- | --- | --- |
| Crestline Tech Campus | ₹22,184 | ₹0 | ₹22,184 | Unpaid |
| Sahyadri Healthcare Trust | ₹36,580 | ₹15,000 | ₹21,580 | Partially paid |
| Westport Logistics Park | ₹31,917 | ₹10,000 | ₹21,917 | Overdue |
| Westport Logistics Park | ₹53,194 | ₹53,194 | ₹0 | Paid |

### Supplier invoices

| Supplier (their invoice number) | Outstanding |
| --- | --- |
| Shree Balaji Steel Traders (SST-1041) | ₹8,23,545.60 |
| Bharat Metal Corporation (SMC-887) | ₹1,96,470.00 |
| Thermoguard Insulation Pvt Ltd (EIP-219) | ₹97,420.80 |
| Apex Hardware Supply (EHS-552) | Paid |

### Materials that need attention (10 of 29)

| Status | Material | Available | Minimum | Reorder at |
| --- | --- | --- | --- | --- |
| Out of stock | Protective Packing Film | 0 m | 500 | 625 |
| Critical | SS Steel Sheet 1.2 mm | 18 sheet | 40 | 50 |
| Critical | Shutter Motor | 1 nos | 6 | 8 |
| Low | Door Hinges SS 100 mm | 639 | 600 | 750 |
| Low | Door Closers Heavy Duty | 35 | 50 | 63 |
| Low | Galvalume Coil | 900 | 1,500 | 1,875 |
| Low | Door Frame Section | 375 | 400 | 500 |
| Low | Honeycomb Infill 40 mm | 314 | 300 | 375 |
| Low | Guide Channel | 248 | 200 | 250 |
| Low | Rolling Shutter Shaft | 12 | 10 | 13 |

A material shows **Low Stock** when it is at or below the **reorder level**, which is higher than the minimum. This is why some items above their minimum are still marked low.

## 4. Test 1 — Dashboard (sign in as Owner)

| Check | Expected |
| --- | --- |
| Confirmed Order Value (Last 30 days) | ₹3.0 Lakhs |
| Raw Material Stock Value | ₹46.2 Lakhs |
| Active Production Orders | 3 |
| Customer Outstanding | ₹65,681, on 3 invoices, 1 overdue |
| Pending Quality Inspection | 6 units |
| Finished Goods Available | 8 units |
| Rejected Quantity | 1 unit |
| Inventory Alerts | 10 of 29 materials |
| Date range "This financial year" | Order value covers 1 April to today |

Click each line under **Needs Attention**. Each should open a page that matches its description.

## 5. Test 2 — Buying material

The Production Manager has already asked for **5 Shutter Motors**. One motor is in stock.

1. Sign in as **purchase**. Open **Purchase → Overview → Material Requests**.
2. **Review** the request for 5 Shutter Motors and accept it.
3. **Convert to Purchase Order.** Choose Apex Hardware Supply. Check quantity 5 and rate ₹9,500.
   - Expected total with GST: **₹56,050**.
4. **Place Order.**
5. Try to convert the same request again. Expected: there is nothing left to order.
6. Open **Goods Receipts** and receive against the new order.
   - First try receiving 10. Expected: refused, because only 5 were ordered.
   - Receive 5, accept 4, reject 1. Try without a rejection remark. Expected: refused.
   - Add the remark and confirm.
7. **Stock change:** Shutter Motor goes from **1 to 5**. The rejected motor is not added.
8. Open **Supplier Invoices → Record Invoice** for this receipt. Enter any supplier invoice number.
   - Expected total: **₹44,840** (4 motors), shown as matched.
9. As purchase, you should **not** see buttons to approve or pay the invoice.
10. Sign in as **owner**. Approve the invoice, then **Mark as paid**.
11. Open **Billing & Accounts → Payments & Outstanding → Supplier Payables**. The new invoice shows as Paid.

Note: if 1 rejected motor still has to come from the supplier, the order shows as fully received. There is no automatic re-order for rejected pieces.

## 6. Test 3 — From customer quotation to payment

1. Sign in as **owner**. Open **Sales & Orders → Quotations**. Open the accepted quotation for **Apex Pharma Labs** (HMPS Single Leaf Door × 4).
2. **Create Sales Order.** Try without a delivery date. Expected: refused. Add a date and save.
3. On the sales order choose **Create Production Order**. Try a quantity above 4. Expected: refused.
4. Open the work order and use **Issue & Start** to issue the material.
   - **Stock change:** raw materials on the bill of materials go down.
5. Complete the production stages in order (11 stages for this door).
6. Do the **quality inspection**.
   - Try leaving a check unanswered, or quantities that do not add up to 4. Expected: refused.
   - Accept all 4.
   - **Stock change:** finished goods go up by 4.
7. Create a **dispatch** for **3** doors. Open and check the delivery challan.
   - **Stock change:** finished goods go down by 3. The order shows 3 sent, 1 ready.
8. **Create Invoice** from the dispatch.
   - Expected for 3 doors: rate ₹9,500, delivery charge ₹2,000, GST 18%, total **₹35,990**.
   - Creating the invoice does not change stock.
9. **Record Payment.** First try more than ₹35,990. Expected: refused. Then record **₹15,000**.
10. Expected: invoice **Partially paid**, outstanding **₹20,990**.
11. **Money change:** Dashboard Customer Outstanding moves from **₹65,681 to ₹86,671**.

## 7. Test 4 — Stock transfer, adjustment and over-dispatch

1. **Inventory → Transfers & Adjustments → new transfer.** From *Steel Sheet Store · Sheet Rack 1* to *Production WIP Area · Pre-weld Area*, CR Steel Sheet 1.2 mm.
   - Try 99999. Expected: "only … is available", nothing moves.
   - Transfer 10. Expected: 10 moves from one place to the other. **Total stock does not change.**
2. **New adjustment.** CR Steel Sheet 1.2 mm, *Main Raw Material Store · Rack A*.
   - Enter counted quantity −5. Expected: refused.
   - Enter 2 with no reason. Expected: "Choose a reason."
   - Choose a reason and an approver, then confirm. **Stock change:** total goes up by 2.
3. **New dispatch** for the Crestline Tech Campus order. Type 999 as the quantity. Expected: **Confirm Dispatch** is greyed out.

## 8. Test 5 — Quality check with rework

1. Sign in as **production**. Open the work order for Kaveri Foods (6 HMPS doors, ready for quality check).
2. Inspect 6: accept 5, send 1 for rework.
3. Expected: finished goods go up by 5 only. The reworked door is not available until it passes inspection again.

## 9. Test 6 — GST documents, roles and saving

### 9.1 E-invoice and E-way bill (Owner, on any sales invoice)

- Without company GSTIN and address in Settings, the prepare buttons are greyed out and the missing details are listed.
- After adding them, you can **prepare** the data.
- **Submit to GST service** answers: "No authorised GST service is connected, so nothing was submitted."
- No IRN, e-way bill number or QR code ever appears. This is correct. Nothing is sent to the government.

Restore the dataset afterwards to remove the test GSTIN.

### 9.2 Roles

| Signed in as | Should be able to | Should see "Access restricted" |
| --- | --- | --- |
| Owner | Everything | — |
| Purchase Manager | Purchase, stock, material requests, stock adjustments | Billing, Settings, Sales Orders, Manufacturing |
| Production Manager | Work orders, quality, finished goods, raise material requests, view sales orders without prices | Material request queue, Billing, Settings, Suppliers, new dispatch, stock adjustments |
| Sales Manager | Quotations, sales orders, finished goods, ready-for-dispatch | Purchase, Inventory, Billing, Settings, Reports, work orders |

To check a restriction, copy a page address, sign in as the other person and paste it.

### 9.3 Records stay saved

1. After making changes, refresh the page. The records are still there.
2. Close the browser completely and open it again. The records are still there.
3. Sign out and sign in as another person. They see the same records.

## 10. Restore the testing dataset

Only the Owner can do this.

1. Sign in as **owner**.
2. Open **Settings → Advanced**.
3. Press **Restore starting records** and confirm.

**This permanently deletes** everything added or changed in this browser: master records, purchases, sales, stock entries and settings (including company and bank details). User accounts stay. There is no undo and no backup or export inside the app.

## 11. Good to know

- Records live only in this browser on this computer. They are not shared with other users or devices.
- Clearing the browser's site data deletes them.
- Sign-in here controls what each screen shows. It is not real security.

## 12. Reporting a problem

Note down: who you were signed in as, the page, what you pressed, what you expected, and what happened. A screenshot helps.
