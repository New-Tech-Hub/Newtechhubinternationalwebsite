# Academy video access
- [x] Remove video embeds from public listings and keep modules inside Academy.
- [x] Enforce signed-in, course-specific access-code video permissions and protect source URLs.
- [x] Test public denial, invalid-code rejection, and authenticated admin playback.
- [ ] Verify learner redemption and playback with a real assigned code: blocked by no existing learner code grants or supplied learner test code.

# Visitor landing page
- [x] Rebuild `/` as a public landing page for any visitor (welcome hero, quick links to Academy/News/Community, impact stats, founder spotlight, testimonials, tier pricing, contact); verified desktop + 375px with no errors or overflow, and pricing/menu links work.
- [x] Confirm jerryguma01@gmail.com holds the admin role and the admin dashboard (courses, access codes, installments, users, analytics) loads fully under his sign-in.

# Mobile-first audit
- [x] Check phone-sized public pages and signed-in navigation for layout and runtime errors.
- [x] Fix reproduced countdown, news-card, navigation and admin layout bugs while preserving Academy access restrictions.
- [x] Recheck seven pages at 320, 375, 768 and 1280px, Academy search-to-course navigation, and five signed-in admin tabs; no runtime errors observed.
- [x] Add interactivity pass: scroll-reveal sections, reading-progress bar, back-to-top button, and active menu highlighting; verified at 390px with no console errors.

# Basic course pricing and interactivity
- [x] Set beginner-level course prices to at least ₦120,000 and enforce the floor for future edits in the database and admin editor.
- [x] Add a Beginner · Basic level filter and visible course difficulty labels; verify selection on a 571px phone-sized preview.
- [x] Add price-floor rule tests and verify all 13 published beginner courses meet the minimum.

# Daily blog drafts
- [ ] Add a public published-post feed and a private admin review/editor with publish, archive, and pause/resume controls.
- [ ] Generate at most one AI blog draft per day through an authenticated, bounded, single-flight edge function; pause on permanent provider or credit failures.
- [ ] Schedule one draft attempt daily at 10am Nigeria time and verify it remains a draft until admin publication.