# Open VSX — Claim Namespace Ownership (Issue #17378 follow-up)

## How to submit (IMPORTANT)

The maintainer (@kineticsquid) asked you to use the **namespace issue template**.
The template is a GitHub **form**, so you must fill it in through the form UI:

1. Go to: https://github.com/EclipseFdn/open-vsx.org/issues/new/choose
2. Click **"Claim namespace ownership"** → **Get started**
3. Fill in the fields exactly as below, then **Create**.
4. In the new issue, reply linking to the old issue:
   `Following up on https://github.com/EclipseFdn/open-vsx.org/issues/17378#issuecomment-7784848411`

---

## Exact answers for each form field

### Namespace
```
Tharun4743
```

### Ownership
> "The namespace is not currently owned on Open VSX (verify by a search on open-vsx.org)"

- ⚠️ NOTE: Your extension `tharun` already exists at
  https://open-vsx.org/extension/Tharun4743/tharun (v1.0.10), so the namespace
  appears to already exist. **Leave this box UNCHECKED** and explain in
  "Claim evidence" that you are the owner/publisher of the existing extension
  and are claiming/confirming ownership of the namespace.

### Account Age
- [x] **CHECK** — "The GitHub ID making this request has at least 12 months of public history"
  (Account created 2024-11-11, 38 public repos)

### Option 1 — VS Code Publisher with Repo
- [ ] Leave **UNCHECKED** — you are NOT a publisher on the VS Code Marketplace
  (https://marketplace.visualstudio.com/publishers/Tharun4743 returns 404)

### Option 2 — VS Code Publisher without Repo
- [ ] Leave **UNCHECKED** — same reason as Option 1

### Option 3 — Not a VS Code Marketplace Publisher  ← USE THIS ONE
- [x] **CHECK** — "The namespace is not a publisher account on the VS Code Marketplace"
- [x] **CHECK** — "The namespace matches the GitHub ID making this request"

### Option 4 — All Other Cases
- [ ] Leave **UNCHECKED**

### Claim evidence
Paste this text:

```
The namespace "Tharun4743" matches the GitHub ID making this request:
https://github.com/Tharun4743

Supporting details:
- GitHub account created: 2024-11-11 (38 public repositories)
- I am the publisher of the extension "tharun" already published under this
  namespace on Open VSX: https://open-vsx.org/extension/Tharun4743/tharun
- Extension source repository (public, owned by this GitHub ID):
  https://github.com/Tharun4743/TharunPilot
- The package.json of the extension declares:
  "publisher": "Tharun4743" and
  "repository": "https://github.com/Tharun4743/TharunPilot"

Requesting confirmation/ownership of the "Tharun4743" namespace.
Following up on: https://github.com/EclipseFdn/open-vsx.org/issues/17378#issuecomment-7784848411
```

---

## Why Option 3 (verified via API)

| Check | Result |
|---|---|
| VS Code Marketplace publisher `Tharun4743` | ❌ 404 Not Found → not a Marketplace publisher |
| Namespace matches GitHub ID | ✅ `Tharun4743` == `Tharun4743` |
| Account age ≥ 12 months | ✅ created 2024-11-11 |
| Public repo owned by requester | ✅ https://github.com/Tharun4743/TharunPilot |

→ Option 3, first checkbox ("namespace matches the GitHub ID") is the fastest path.