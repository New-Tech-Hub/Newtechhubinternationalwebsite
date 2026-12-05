# Architecture rules

- Keep the Courses catalog exclusively on Academy; public homepage category links lead there without loading video embeds.
- Playback URLs are fetched only through an authenticated, course-entitlement-checking function; public course column grants exclude playback URLs, and code redemption is atomic and derives ownership from auth.uid().
- Enforce the active beginner-course price floor in both the database and purchase interface so it cannot be bypassed.
- Generate blog drafts in a server-side edge function, protect scheduled runs with managed cron authentication, and keep every generated post unpublished until an administrator approves it.
- Build admin course-enrollment reporting as a focused component under `src/components/admin`, aggregating existing access grants so counts stay aligned with playback entitlements.