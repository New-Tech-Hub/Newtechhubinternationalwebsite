export const COURSE_TIERS = ["Basic", "Standard", "Premium Bootcamp"] as const;

export type CourseTier = (typeof COURSE_TIERS)[number];

export type EnrollmentCourse = {
  id: string;
  title: string;
  difficulty_level: string;
  price: number;
};

export type CourseAccessGrant = {
  course_id: string;
  user_id: string;
};

export type TierEnrollmentCount = {
  tier: CourseTier;
  learnerCount: number;
};

export type CourseEnrollmentCount = {
  courseId: string;
  courseTitle: string;
  tier: CourseTier;
  learnerCount: number;
};

export type EnrollmentSummary = {
  tiers: TierEnrollmentCount[];
  courses: CourseEnrollmentCount[];
};

export function getCourseTier(course: Pick<EnrollmentCourse, "difficulty_level" | "price">): CourseTier {
  if (course.price >= 400_000) return "Premium Bootcamp";
  if (course.difficulty_level === "beginner") return "Basic";
  return "Standard";
}

export function summarizeCourseAccess(
  courses: EnrollmentCourse[],
  grants: CourseAccessGrant[],
): EnrollmentSummary {
  const tierLearners = new Map<CourseTier, Set<string>>(
    COURSE_TIERS.map((tier) => [tier, new Set<string>()]),
  );
  const courseLearners = new Map(
    courses.map((course) => [course.id, {
      courseId: course.id,
      courseTitle: course.title,
      tier: getCourseTier(course),
      learners: new Set<string>(),
    }]),
  );

  grants.forEach((grant) => {
    const course = courseLearners.get(grant.course_id);
    if (!course || !grant.user_id) return;

    course.learners.add(grant.user_id);
    tierLearners.get(course.tier)?.add(grant.user_id);
  });

  return {
    tiers: COURSE_TIERS.map((tier) => ({
      tier,
      learnerCount: tierLearners.get(tier)?.size ?? 0,
    })),
    courses: Array.from(courseLearners.values())
      .map(({ learners, ...course }) => ({
        ...course,
        learnerCount: learners.size,
      }))
      .sort((a, b) => {
        const tierDifference = COURSE_TIERS.indexOf(a.tier) - COURSE_TIERS.indexOf(b.tier);
        return tierDifference || a.courseTitle.localeCompare(b.courseTitle);
      }),
  };
}