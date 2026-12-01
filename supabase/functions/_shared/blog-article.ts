export const BLOG_CATEGORIES = [
  "Technology",
  "Education",
  "STEM",
  "AI",
  "Innovation",
  "Opportunities",
] as const;

export type BlogCategory = (typeof BLOG_CATEGORIES)[number];

export type GeneratedArticle = {
  title: string;
  excerpt: string;
  category: BlogCategory;
  tags: string[];
  content: string;
};

export function slugifyBlogTitle(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 100)
    .replace(/-$/g, "");
}

export function parseGeneratedArticle(raw: string): GeneratedArticle {
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object") {
    throw new Error("The generated article was not an object.");
  }

  const article = parsed as Record<string, unknown>;
  if (
    typeof article.title !== "string" ||
    article.title.trim().length < 8 ||
    article.title.trim().length > 120 ||
    typeof article.excerpt !== "string" ||
    article.excerpt.trim().length < 30 ||
    article.excerpt.trim().length > 320 ||
    typeof article.content !== "string" ||
    article.content.trim().length < 400 ||
    typeof article.category !== "string" ||
    !BLOG_CATEGORIES.includes(article.category as BlogCategory) ||
    !Array.isArray(article.tags) ||
    article.tags.length > 8 ||
    !article.tags.every((tag) => typeof tag === "string" && tag.trim().length > 0 && tag.length <= 40)
  ) {
    throw new Error("The generated article did not meet the publishing requirements.");
  }

  return {
    title: article.title.trim(),
    excerpt: article.excerpt.trim(),
    category: article.category as BlogCategory,
    tags: article.tags.map((tag) => tag.trim()),
    content: article.content.trim(),
  };
}