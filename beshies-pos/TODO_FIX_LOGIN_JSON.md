# TODO: Fix staff_login.php returning non-JSON

- [ ] Hardening: update backend/api/staff_login.php
  - [ ] disable display_errors and enable consistent JSON error payloads
  - [ ] wrap logic in try/catch
  - [ ] ensure every exit path returns valid JSON
  - [ ] optionally log exception message for server debugging

- [ ] Smoke test: call staff_login endpoint with wrong creds and correct creds
  - [ ] verify browser receives valid JSON
  - [ ] verify UI no longer throws “Server did not return valid JSON”

