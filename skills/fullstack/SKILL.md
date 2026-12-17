---
name: fullstack
description: End-to-end Full-Stack web engineering workflow (React/Next.js, Node/Python APIs, SQL/Supabase, auth, and performance).
---

# Full-Stack Engineering Skill

When building or debugging Full-Stack web applications:
1. **API & Schema Contract:** Define clear TypeScript/Pydantic types and validate all request/response payloads at the boundary.
2. **Database & Security:** Use parameterized queries, row-level security (RLS) or auth middleware on protected routes, and never expose secrets in client bundles.
3. **Frontend Performance:** Avoid unnecessary re-renders, lazy-load heavy components, and handle loading/error/empty states cleanly.
4. **End-to-End Verification:** Test the full flow (UI → API → DB → response), run `build` / `typecheck`, and verify zero console or network errors.
