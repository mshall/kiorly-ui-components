---
guideId: p-stock-count
product: pharmacy
locale: en
dir: ltr
status: SOURCE_AUTHORED
riskTier: OPERATIONAL_FINANCIAL
personas: [assistant, pharmacist, manager]
lastVerified: origin/main@879d419
---

# Count stock and approve the variances

## 1. Outcome

- Who: Anyone with count permission counts; a person with count-approval permission approves or rejects.
- Result: Counted quantities are compared with the expected ones; after approval, stock is set to the counted figures and every difference is a recorded movement.

## 2. Where to start

- Path: Inventory › Stock counts
- Open shortcut: `/inventory`
- On a phone or tablet: The app is a touch-friendly web app: open the same screen in a phone or tablet browser.

## 3. Before you begin

- Count every lot before submitting: the screen shows how many are still uncounted.
- Pause sales of the items being counted if possible, so quantities do not move during the count.

## 4. Steps

1. Select **Inventory**.
2. Select **Stock counts**. _(applies when: `perm:inventory.count`)_
3. Select **Start full count**. _(applies when: `perm:inventory.count`)_
4. Fill in **Counted**. Enter the counted quantity for every lot (a whole number, 0 or more). Progress shows as **{{done}} of {{total}} lots counted**. _(applies when: `perm:inventory.count`)_
5. Select **Submit for approval**. _(applies when: `perm:inventory.count`)_
6. Select **Approve variances**. Review **Variance** per lot, then confirm **Approve and post**. A controlled medicine variance needs a witness. _(applies when: `perm:inventory.count.approve`)_
7. Select **Reject count**. Alternative: close the count without changing stock. _(applies when: `perm:inventory.count.approve`)_

## 5. What can differ for you

- **Count only** (`!perm:inventory.count.approve`): You count and submit. Approval is done by another person with approval permission.

## 6. What you should see when it worked

After approval the count closes, stock matches the counted figures and the journal shows the adjustments with the counter and approver.

## 7. Correct, cancel or reverse

- Before approval: reject the count with **Reject count** and start again. After approval the adjustments are permanent records; a wrong one is corrected by another adjustment with a reason.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **Count every lot before submitting: {{n}} still empty.** | Some lots have no counted quantity. | Count the remaining lots, then submit. |
| **Enter a whole number of 0 or more.** | A quantity is not a whole number of 0 or more. | Correct the highlighted quantity. |

## 9. Related, questions, version

- Related guides: `p-stock-alerts`, `p-bank-reconciliation`
- Last verified against: origin/main@879d419 (checked against the shipped code and locale resources; local synthetic capture only where a screenshot is listed)
- Feedback: Use the feedback link in the guide panel to report anything that no longer matches the screen.
