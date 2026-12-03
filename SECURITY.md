# Security

## Reporting a problem

Use **[Report a vulnerability](https://github.com/recount-run/example-app/security/advisories/new)** on this repo, or email **hello@recount.run**. Both are private. Please include what you found, how to reproduce it, and what someone could do with it. Don't open a public issue for a security problem.

We reply within 3 working days and keep you posted until it's fixed. If you'd like credit, we'll name you in the changelog.

This covers the code in this repo and the Recount service at [recount.run](https://recount.run). How the service handles data is on its [privacy page](https://recount.run/privacy) and [security page](https://recount.run/security).

## About this example

- It's a sample app for trying Recount, not a product to run for real customers.
- It holds made-up data only (Acme Supply). The sign-in `demo@ledgerly.test` / `demo` and the OldBooks key
  `ob_test_acme_7f3k2` are public test values: change them before putting the app anywhere others can reach.
- Your `RECOUNT_SECRET` goes in `.env.local`, which git ignores. How the SDK handles your data is in the
  [SDK's security notes](https://github.com/recount-run/sdk/blob/main/SECURITY.md).
