# TODO_API_FIX.md

- [ ] Step 1: PHP lint on backend/api/helpers.php, staff_login.php, staff_signup.php
Fix “cannot connect to server” API calls by using the correct API base URL path and verifying backend reachability.


## Step 1: Confirm URL path used by frontend
- Frontend currently sets:
  - `window.API_BASE = '/beshies-pos/backend/api/';`
- Ensure the app is opened at:
  - `http://localhost:8080/beshies-pos/index.html`

## Step 2: Make API base path auto-detect (recommended)
- Update `script.js` to compute API base from `window.location.pathname`.
- This removes dependency on hardcoded `/beshies-pos/...`.

## Step 3: Verify each endpoint responds
After Step 2, test in browser:
- `http://localhost:8080/beshies-pos/backend/api/inventory.php`
- `http://localhost:8080/beshies-pos/backend/api/customers.php`
- `http://localhost:8080/beshies-pos/backend/api/sales.php`

## Step 4: Fix DB mismatch if needed
If API responds with JSON error from DB:
- Check `backend/config/db.php` DB name: `beshies_pos`.
- Ensure MySQL database exists with same name and schema loaded.


