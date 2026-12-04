import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parseGeneratedArticle, slugifyBlogTitle } from "../_shared/blog-article.ts";

Deno.test("parses a complete, categorized blog article", () => {
  const article = parseGeneratedArticle(JSON.stringify({
    title: "Practical AI Skills for Students",
    excerpt: "A practical guide to building useful AI skills through small projects.",
    category: "AI",
    tags: ["AI", "Education"],
    content: "A".repeat(400),
  }));

  assertEquals(article.category, "AI");
  assertEquals(article.tags.length, 2);
});

Deno.test("rejects content with an unapproved category", () => {
  assertThrows(() => parseGeneratedArticle(JSON.stringify({
    title: "Practical AI Skills for Students",
    excerpt: "A practical guide to building useful AI skills through small projects.",
    category: "Politics",
    tags: [],
    content: "A".repeat(400),
  })));
});

Deno.test("creates readable article URLs", () => {
  assertEquals(slugifyBlogTitle("AI for Africa: A Practical Guide"), "ai-for-africa-a-practical-guide");
});