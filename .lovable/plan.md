# Course Enrollment Tracking

## Goal
Add an admin dashboard page showing how many learners have course access in each tier, with a course-by-course breakdown.

## Approach
- Add an **Enrollments** tab inside the existing admin-only dashboard.
- Count distinct learners from course access grants, not access-code uses or payment attempts.
- Group courses using the pricing-tier labels already shown in the catalog: Basic, Standard, and Premium Bootcamp.
- Show summary counts and a compact course breakdown, with loading, empty, error, and manual refresh states.
- Preserve the existing admin sign-in and authorization checks.

## Technical details
- Add a focused dashboard view and a small tested helper for tier assignment and unique-learner aggregation.
- Read the existing course access and course records; no database schema change is planned.
- Add one test for each tier mapping and for counting a learner once per tier.