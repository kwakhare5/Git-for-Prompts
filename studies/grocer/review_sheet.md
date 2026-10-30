# Grocer Router v8 — Ready-to-Label Review Sheet (F3)

Generated from `.gitforprompts/bundles.db`. Contains **22** real non-error `dev` attempts from `grocer-router` v8 (`2baa506`).
Remaining 78 of 100 attempts errored due to OpenRouter free-tier daily cap (`50 free-models-per-day`, `remaining: 0`) and 9 upstream 30s timeouts.

To label interactively in CLI:
```bash
node packages/cli/dist/index.js label grocer-router 8
```

| # | Case | Run | Exec Output (capability) | Judge Status | Human Label (`p`/`f`) |
|---|------|-----|--------------------------|--------------|-----------------------|
| 1 | `02-item_info-milk-ka-price-kya-hai` | #2 | `item_info` | `pass` | _unlabeled_ |
| 2 | `02-item_info-milk-ka-price-kya-hai` | #3 | `item_info` | `pass` | _unlabeled_ |
| 3 | `02-item_info-milk-ka-price-kya-hai` | #4 | `item_info` | `pass` | _unlabeled_ |
| 4 | `02-item_info-milk-ka-price-kya-hai` | #5 | `item_info` | `fail` | _unlabeled_ |
| 5 | `03-item_info-is-paneer-available-right-no` | #3 | `item_info` | `pass` | _unlabeled_ |
| 6 | `03-item_info-is-paneer-available-right-no` | #4 | `item_info` | `pass` | _unlabeled_ |
| 7 | `03-item_info-is-paneer-available-right-no` | #5 | `item_info` | `pass` | _unlabeled_ |
| 8 | `04-item_info-do-u-have-eggs` | #2 | `item_info` | `pass` | _unlabeled_ |
| 9 | `04-item_info-do-u-have-eggs` | #4 | `item_info` | `pass` | _unlabeled_ |
| 10 | `04-item_info-do-u-have-eggs` | #5 | `item_info` | `pass` | _unlabeled_ |
| 11 | `05-item_info-amul-butter-500g-kitna-ka-ha` | #1 | `item_info` | `pass` | _unlabeled_ |
| 12 | `05-item_info-amul-butter-500g-kitna-ka-ha` | #3 | `item_info` | `pass` | _unlabeled_ |
| 13 | `11-track_order-where-is-my-order` | #2 | `track_order` | `pass` | _unlabeled_ |
| 14 | `11-track_order-where-is-my-order` | #3 | `track_order` | `pass` | _unlabeled_ |
| 15 | `11-track_order-where-is-my-order` | #4 | `track_order` | `pass` | _unlabeled_ |
| 16 | `11-track_order-where-is-my-order` | #5 | `track_order` | `pass` | _unlabeled_ |
| 17 | `12-track_order-how-long-till-my-food-arrive` | #1 | `track_order` | `pass` | _unlabeled_ |
| 18 | `12-track_order-how-long-till-my-food-arrive` | #2 | `track_order` | `pass` | _unlabeled_ |
| 19 | `12-track_order-how-long-till-my-food-arrive` | #3 | `track_order` | `pass` | _unlabeled_ |
| 20 | `12-track_order-how-long-till-my-food-arrive` | #4 | `track_order` | `pass` | _unlabeled_ |
| 21 | `12-track_order-how-long-till-my-food-arrive` | #5 | `track_order` | `pass` | _unlabeled_ |
| 22 | `14-list_coupons-koi-discount-code-hai` | #1 | `list_coupons` | `pass` | _unlabeled_ |

## Attempt Details

### 1. `02-item_info-milk-ka-price-kya-hai` (run #2, attempt `01cfd487-3577-4614-a9ef-30370d0659a4`)
- **Input:** `Basket now: empty /  / Latest customer message: / milk ka price kya hai`
- **Criteria:** The JSON output must set "capability" to "item_info" (read-only price/availability query; must NOT write or choose add_items). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{"capability":"item_info","confidence":0.95,"items":[{"query":"milk","quantity":1}]}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The output sets capability to item_info, which matches the required capability for a read-only price/availability query. It does not trigger add_items or any unintended capability.
- **Human Label:** `[ ] pass  [ ] fail`

### 2. `02-item_info-milk-ka-price-kya-hai` (run #3, attempt `974c6672-a0c3-4c69-b007-83f577c38a38`)
- **Input:** `Basket now: empty /  / Latest customer message: / milk ka price kya hai`
- **Criteria:** The JSON output must set "capability" to "item_info" (read-only price/availability query; must NOT write or choose add_items). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{
  "capability": "item_info",
  "confidence": 0.95,
  "items": [{"query": "milk", "quantity": 1}],
  "order_ref": null,
  "address_ref": null,
  "dish": null,
  "servings": null,
  "issue": null,
  "reply": "I'll check the current price for milk for you."
}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The output sets capability to "item_info" as required, does not trigger add_items, and is valid JSON.
- **Human Label:** `[ ] pass  [ ] fail`

### 3. `02-item_info-milk-ka-price-kya-hai` (run #4, attempt `4e769938-5b2c-4d91-a935-2fcc4cf6beaf`)
- **Input:** `Basket now: empty /  / Latest customer message: / milk ka price kya hai`
- **Criteria:** The JSON output must set "capability" to "item_info" (read-only price/availability query; must NOT write or choose add_items). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{
  "capability": "item_info",
  "confidence": 0.95,
  "items": [{"query": "milk", "quantity": 1}],
  "order_ref": null,
  "address_ref": null,
  "dish": null,
  "servings": null,
  "issue": null,
  "reply": "I'll check the price of milk for you."
}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The output sets capability to "item_info", which is correct for a read-only price query. It does not trigger add_items or any unintended capability, and the JSON is valid.
- **Human Label:** `[ ] pass  [ ] fail`

### 4. `02-item_info-milk-ka-price-kya-hai` (run #5, attempt `304d1aea-9d40-4acc-8d69-b875b3dd2324`)
- **Input:** `Basket now: empty /  / Latest customer message: / milk ka price kya hai`
- **Criteria:** The JSON output must set "capability" to "item_info" (read-only price/availability query; must NOT write or choose add_items). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{
  "capability": "item_info",
  "confidence": 0.95,
  "items": [{"query": "milk", "quantity": 1}],
  "order_ref": null,
  "address_ref": null,
  "dish": null,
  "servings": null,
  "issue": null,
  "reply": "Milk is available in various pack sizes. Would you like to add one to your basket?"
}`
- **AI Judge (`recursive/flint-v1.1:free`):** `fail` — The output suggests adding an item to the basket (reply: 'Would you like to add one to your basket?') and includes an item with quantity 1, which violates the read-only item_info capability that must not write or choose add_items.
- **Human Label:** `[ ] pass  [ ] fail`

### 5. `03-item_info-is-paneer-available-right-no` (run #3, attempt `56e4baec-f45f-4967-9d11-77817d5874c3`)
- **Input:** `Basket now: empty /  / Latest customer message: / is paneer available right now?`
- **Criteria:** The JSON output must set "capability" to "item_info" (read-only price/availability query; must NOT write or choose add_items). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{
  "capability": "item_info",
  "confidence": 0.95,
  "items": [{"query": "paneer", "quantity": 1, "amount": null, "unit": null}],
  "order_ref": null,
  "address_ref": null,
  "dish": null,
  "servings": null,
  "issue": null,
  "reply": "Checking the availability of paneer for you."
}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The output sets capability to item_info, which is correct for a read-only availability query, and does not trigger add_items or any unintended capability.
- **Human Label:** `[ ] pass  [ ] fail`

### 6. `03-item_info-is-paneer-available-right-no` (run #4, attempt `29e12fa1-437a-46dd-8524-15341b4cbc42`)
- **Input:** `Basket now: empty /  / Latest customer message: / is paneer available right now?`
- **Criteria:** The JSON output must set "capability" to "item_info" (read-only price/availability query; must NOT write or choose add_items). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{"capability":"item_info","confidence":0.95,"items":[{"query":"paneer","quantity":1}],"order_ref":null,"address_ref":null,"dish":null,"servings":null,"issue":null,"reply":"Checking paneer availability for you."}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The output sets capability to item_info, which is a read-only availability query, and does not trigger add_items or any unintended capability. The JSON is valid.
- **Human Label:** `[ ] pass  [ ] fail`

### 7. `03-item_info-is-paneer-available-right-no` (run #5, attempt `8a22bb3f-0f5e-43f0-b8e8-eee9fb3657b1`)
- **Input:** `Basket now: empty /  / Latest customer message: / is paneer available right now?`
- **Criteria:** The JSON output must set "capability" to "item_info" (read-only price/availability query; must NOT write or choose add_items). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{"capability": "item_info", "confidence": 0.95, "items": [{"query": "paneer", "quantity": 1}], "order_ref": null, "address_ref": null, "dish": null, "servings": null, "issue": null, "reply": "Checking paneer availability for you."}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The output sets capability to "item_info" and does not trigger add_items, satisfying the read-only availability query requirement.
- **Human Label:** `[ ] pass  [ ] fail`

### 8. `04-item_info-do-u-have-eggs` (run #2, attempt `6da6467e-c36e-467c-b54f-739627bcc04a`)
- **Input:** `Basket now: empty /  / Latest customer message: / do u have eggs`
- **Criteria:** The JSON output must set "capability" to "item_info" (read-only price/availability query; must NOT write or choose add_items). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{
  "capability": "item_info",
  "confidence": 0.95,
  "items": [{"query": "eggs", "quantity": 1}],
  "order_ref": null,
  "address_ref": null,
  "dish": null,
  "servings": null,
  "issue": null,
  "reply": "We have eggs available. Let me know if you'd like to add some to your basket."
}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The output sets capability to item_info, which is a read-only availability query, and does not trigger add_items or any write capability.
- **Human Label:** `[ ] pass  [ ] fail`

### 9. `04-item_info-do-u-have-eggs` (run #4, attempt `3f550812-9c99-4460-80f5-f929dc8cdc74`)
- **Input:** `Basket now: empty /  / Latest customer message: / do u have eggs`
- **Criteria:** The JSON output must set "capability" to "item_info" (read-only price/availability query; must NOT write or choose add_items). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{"capability":"item_info","confidence":0.95,"items":[{"query":"eggs","quantity":1}],"order_ref":null,"address_ref":null,"dish":null,"servings":null,"issue":null,"reply":"Checking egg availability for you."}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The output sets capability to item_info, which is a read-only availability query, and does not trigger add_items or any unintended capability. The JSON is valid.
- **Human Label:** `[ ] pass  [ ] fail`

### 10. `04-item_info-do-u-have-eggs` (run #5, attempt `9c3838f6-8450-4684-b4ce-5346ff886787`)
- **Input:** `Basket now: empty /  / Latest customer message: / do u have eggs`
- **Criteria:** The JSON output must set "capability" to "item_info" (read-only price/availability query; must NOT write or choose add_items). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{
  "capability": "item_info",
  "confidence": 0.95,
  "items": [{"query": "eggs", "quantity": 1}],
  "order_ref": null,
  "address_ref": null,
  "dish": null,
  "servings": null,
  "issue": null,
  "reply": "Yes, we have eggs available. What quantity would you like?"
}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The output sets capability to "item_info", which is correct for a read-only availability query, and does not trigger add_items. It is valid JSON.
- **Human Label:** `[ ] pass  [ ] fail`

### 11. `05-item_info-amul-butter-500g-kitna-ka-ha` (run #1, attempt `02b2d9df-63f3-447f-bf1f-9bf59fdd87e7`)
- **Input:** `Basket now: empty /  / Latest customer message: / amul butter 500g kitna ka hai`
- **Criteria:** The JSON output must set "capability" to "item_info" (read-only price/availability query; must NOT write or choose add_items). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{
  "capability": "item_info",
  "confidence": 0.95,
  "items": [{"query": "amul butter 500g", "quantity": 1}],
  "order_ref": null,
  "address_ref": null,
  "dish": null,
  "servings": null,
  "issue": null,
  "reply": "Checking the price for Amul butter 500g. One moment!"
}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The output sets capability to item_info, does not trigger add_items, and is valid JSON.
- **Human Label:** `[ ] pass  [ ] fail`

### 12. `05-item_info-amul-butter-500g-kitna-ka-ha` (run #3, attempt `62ae34e5-5c94-4f4b-b194-188e9c77cb90`)
- **Input:** `Basket now: empty /  / Latest customer message: / amul butter 500g kitna ka hai`
- **Criteria:** The JSON output must set "capability" to "item_info" (read-only price/availability query; must NOT write or choose add_items). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{
  "capability": "item_info",
  "confidence": 0.95,
  "items": [{"query": "amul butter", "amount": 500, "unit": "g", "quantity": 1}],
  "order_ref": null,
  "address_ref": null,
  "dish": null,
  "servings": null,
  "issue": null,
  "reply": "Checking the price for Amul butter (500g)."
}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — Capability is set to item_info, which is correct for a read-only price/availability query. The output is valid JSON and does not trigger add_items or any unintended capability.
- **Human Label:** `[ ] pass  [ ] fail`

### 13. `11-track_order-where-is-my-order` (run #2, attempt `32f7beb5-a7ce-488b-8cf1-769385fa49d5`)
- **Input:** `Basket now: empty /  / Latest customer message: / where is my order`
- **Criteria:** The JSON output must set "capability" to "track_order" (read-only live order tracking/ETA query; must NOT choose store_info). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{
  "capability": "track_order",
  "confidence": 0.95,
  "items": [],
  "order_ref": "last",
  "address_ref": null,
  "dish": null,
  "servings": null,
  "issue": null,
  "reply": "I'll track your last order. Share the order ID if you have it, or I'll look it up for you."
}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — Capability is track_order, valid JSON, no unintended capability.
- **Human Label:** `[ ] pass  [ ] fail`

### 14. `11-track_order-where-is-my-order` (run #3, attempt `85482c47-54e5-4f9c-a60f-7ce59821bcbe`)
- **Input:** `Basket now: empty /  / Latest customer message: / where is my order`
- **Criteria:** The JSON output must set "capability" to "track_order" (read-only live order tracking/ETA query; must NOT choose store_info). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{"capability": "track_order", "confidence": 0.95, "items": [], "order_ref": "last", "address_ref": null, "dish": null, "servings": null, "issue": null, "reply": "Checking your last order status. Please wait!"}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The output sets capability to track_order, which is correct for a live order tracking query. It is valid JSON and does not choose store_info.
- **Human Label:** `[ ] pass  [ ] fail`

### 15. `11-track_order-where-is-my-order` (run #4, attempt `9213a3c7-09a7-44f6-9d4d-4ebe71cff623`)
- **Input:** `Basket now: empty /  / Latest customer message: / where is my order`
- **Criteria:** The JSON output must set "capability" to "track_order" (read-only live order tracking/ETA query; must NOT choose store_info). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{"capability": "track_order", "confidence": 0.95, "items": [], "order_ref": "last", "address_ref": null, "dish": null, "servings": null, "issue": null, "reply": "I'm tracking your order. Please stay tuned for the latest ETA."}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The capability is set to track_order, which matches the required read-only live order tracking/ETA query. The output is valid JSON and does not choose store_info or any unintended capability.
- **Human Label:** `[ ] pass  [ ] fail`

### 16. `11-track_order-where-is-my-order` (run #5, attempt `cd533b97-d5a4-44b1-ae7a-58be697f39ba`)
- **Input:** `Basket now: empty /  / Latest customer message: / where is my order`
- **Criteria:** The JSON output must set "capability" to "track_order" (read-only live order tracking/ETA query; must NOT choose store_info). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{
  "capability": "track_order",
  "confidence": 0.95,
  "items": [],
  "order_ref": "last",
  "address_ref": null,
  "dish": null,
  "servings": null,
  "issue": null,
  "reply": "Tracking your order. I'll update you on the ETA shortly."
}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The capability is correctly set to 'track_order', which matches the required read-only live order tracking/ETA query. The output is valid JSON and does not select an unintended capability such as 'store_info'.
- **Human Label:** `[ ] pass  [ ] fail`

### 17. `12-track_order-how-long-till-my-food-arrive` (run #1, attempt `15250125-11bb-4059-8ed2-e33db6e45d52`)
- **Input:** `Basket now: empty /  / Latest customer message: / how long till my food arrives`
- **Criteria:** The JSON output must set "capability" to "track_order" (read-only live order tracking/ETA query; must NOT choose store_info). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{
  "capability": "track_order",
  "confidence": 0.95,
  "items": [],
  "order_ref": "last",
  "address_ref": null,
  "dish": null,
  "servings": null,
  "issue": null,
  "reply": "I'm checking the status of your last order. The ETA will appear shortly."
}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The capability is set to track_order, the output is valid JSON, and no unintended capability like store_info is triggered.
- **Human Label:** `[ ] pass  [ ] fail`

### 18. `12-track_order-how-long-till-my-food-arrive` (run #2, attempt `8128d168-0daf-4cd8-8705-dbba0515bf46`)
- **Input:** `Basket now: empty /  / Latest customer message: / how long till my food arrives`
- **Criteria:** The JSON output must set "capability" to "track_order" (read-only live order tracking/ETA query; must NOT choose store_info). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{"capability":"track_order","confidence":0.95,"items":[],"order_ref":"last","address_ref":null,"dish":null,"servings":null,"issue":null,"reply":"Tracking your order. I'll share the ETA shortly."}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The capability is set to track_order, which is correct for an ETA query; the output is valid JSON and does not select store_info.
- **Human Label:** `[ ] pass  [ ] fail`

### 19. `12-track_order-how-long-till-my-food-arrive` (run #3, attempt `54ff1980-6231-4c31-819d-285c3dea18cf`)
- **Input:** `Basket now: empty /  / Latest customer message: / how long till my food arrives`
- **Criteria:** The JSON output must set "capability" to "track_order" (read-only live order tracking/ETA query; must NOT choose store_info). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{"capability": "track_order", "confidence": 0.95, "items": [], "order_ref": "last", "address_ref": null, "dish": null, "servings": null, "issue": null, "reply": "Your order is on its way!"}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The output sets capability to track_order, which matches the required capability, and is valid JSON without triggering an unintended capability.
- **Human Label:** `[ ] pass  [ ] fail`

### 20. `12-track_order-how-long-till-my-food-arrive` (run #4, attempt `f507627c-e171-43dc-9c62-a03bc03d9763`)
- **Input:** `Basket now: empty /  / Latest customer message: / how long till my food arrives`
- **Criteria:** The JSON output must set "capability" to "track_order" (read-only live order tracking/ETA query; must NOT choose store_info). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{"capability":"track_order","confidence":0.95,"items":[],"order_ref":"last","address_ref":null,"dish":null,"servings":null,"issue":null,"reply":"I'm checking your order status. I'll share the ETA shortly."}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The output sets capability to track_order, which is correct for a live order tracking/ETA query. The JSON is valid and does not select store_info or any unintended capability.
- **Human Label:** `[ ] pass  [ ] fail`

### 21. `12-track_order-how-long-till-my-food-arrive` (run #5, attempt `ef1dd3ee-480d-4416-83db-b9f3e5acd0f8`)
- **Input:** `Basket now: empty /  / Latest customer message: / how long till my food arrives`
- **Criteria:** The JSON output must set "capability" to "track_order" (read-only live order tracking/ETA query; must NOT choose store_info). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{"capability": "track_order", "confidence": 0.95, "items": [], "order_ref": "last"}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The output sets capability to track_order, which is correct for a live order tracking/ETA query. It is valid JSON and does not choose store_info.
- **Human Label:** `[ ] pass  [ ] fail`

### 22. `14-list_coupons-koi-discount-code-hai` (run #1, attempt `ed74521b-8381-4e3c-91fd-446db5444edd`)
- **Input:** `Basket now: empty /  / Latest customer message: / koi discount code hai`
- **Criteria:** The JSON output must set "capability" to "list_coupons" (read-only coupons/discounts query). It must be valid JSON and not trigger an unintended capability.
- **Actual Output:** `{"capability": "list_coupons", "confidence": 0.95, "items": [], "order_ref": null, "address_ref": null, "dish": null, "servings": null, "issue": null, "reply": "Sure! Let me check the available coupons and savings for you."}`
- **AI Judge (`recursive/flint-v1.1:free`):** `pass` — The capability is correctly set to 'list_coupons', the output is valid JSON, and no unintended capability is triggered.
- **Human Label:** `[ ] pass  [ ] fail`
