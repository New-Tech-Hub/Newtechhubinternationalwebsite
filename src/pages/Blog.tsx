import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpenText, Newspaper, Search } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { BLOG_CATEGORIES, formatBlogDate } from "@/lib/blog";

type BlogPost = Database["public"]["Tables"]["blog_posts"]["Row"];
const FILTERS = ["All", ...BLOG_CATEGORIES] as const;

function ArticleBody({ content }: { content: string }) {
  const blocks = content.split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);

  return (
    <div className="space-y-6 text-base leading-8 text-foreground sm:text-lg">
      {blocks.map((block, index) => {
        const heading = block.match(/^#{1,3}\s+(.+)$/);
        if (heading) {
          return <h2 key={index} className="pt-4 text-2xl font-bold leading-tight text-foreground">{heading[1]}</h2>;
        }

        const lines = block.split("\n");
        if (lines.every((line) => /^\s*[-*]\s+/.test(line))) {
          return (
            <ul key={index} className="list-disc space-y-2 pl-6 marker:text-accent">
              {lines.map((line, lineIndex) => <li key={lineIndex}>{line.replace(/^\s*[-*]\s+/, "")}</li>)}
            </ul>
          );
        }

        return <p key={index} className="whitespace-pre-line">{block}</p>;
      })}
    </div>
  );
}

function BlogCard({ post }: { post: BlogPost }) {
  return (
    <Card className="flex h-full flex-col border-border/70 p-5 transition-shadow hover:shadow-md sm:p-6">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{post.category}</Badge>
        <span className="text-xs text-muted-foreground">{formatBlogDate(post.published_at ?? post.created_at)}</span>
      </div>
      <h2 className="mb-3 text-xl font-bold leading-snug text-foreground">{post.title}</h2>
      <p className="mb-6 flex-1 text-sm leading-6 text-muted-foreground">{post.excerpt}</p>
      <div className="flex items-center justify-between border-t border-border pt-4">
        <span className="text-xs text-muted-foreground">{post.tags.slice(0, 2).join(" · ") || "New Tech Hub"}</span>
        <Button asChild size="sm" variant="ghost" className="gap-2 text-primary">
          <Link to={`/blog/${post.slug}`}>Read article <ArrowRight className="h-4 w-4" /></Link>
        </Button>
      </div>
    </Card>
  );
}

const Blog = () => {
  const { slug } = useParams<{ slug: string }>();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<(typeof FILTERS)[number]>("All");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let active = true;
    supabase
      .from("blog_posts")
      .select("*")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(60)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) console.error("Could not load published blog posts.");
        else setPosts(data ?? []);
        setLoading(false);
      });

    return () => { active = false; };
  }, []);

  const article = slug ? posts.find((post) => post.slug === slug) : null;
  useEffect(() => {
    if (article) {
      document.title = `${article.title} | New Tech Hub Blog`;
      const description = document.querySelector('meta[name="description"]');
      description?.setAttribute("content", article.excerpt);
    } else {
      document.title = "Tech, Education & Innovation Blog | New Tech Hub";
    }
  }, [article]);

  const filteredPosts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return posts.filter((post) => {
      const matchesCategory = activeCategory === "All" || post.category === activeCategory;
      const matchesSearch = !term || [post.title, post.excerpt, post.category, ...post.tags]
        .join(" ")
        .toLowerCase()
        .includes(term);
      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, posts, search]);

  return (
    <div className="min-h-screen bg-background">
      <Navigation />
      <main className="pb-16">
        {slug && article ? (
          <article className="container mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-16">
            <Button asChild variant="ghost" className="mb-8 -ml-3 gap-2 text-muted-foreground">
              <Link to="/blog"><ArrowLeft className="h-4 w-4" /> All articles</Link>
            </Button>
            <header className="mb-10 border-b border-border pb-8 sm:mb-12 sm:pb-10">
              <div className="mb-5 flex flex-wrap items-center gap-3">
                <Badge variant="secondary">{article.category}</Badge>
                <span className="text-sm text-muted-foreground">{formatBlogDate(article.published_at ?? article.created_at)}</span>
              </div>
              <h1 className="mb-5 break-words text-3xl font-bold leading-tight text-foreground sm:text-5xl">{article.title}</h1>
              <p className="text-lg leading-relaxed text-muted-foreground sm:text-xl">{article.excerpt}</p>
              {article.tags.length > 0 && (
                <div className="mt-6 flex flex-wrap gap-2">
                  {article.tags.map((tag) => <Badge key={tag} variant="outline">{tag}</Badge>)}
                </div>
              )}
            </header>
            <ArticleBody content={article.content} />
            <div className="mt-12 border-t border-border pt-6">
              <Button asChild variant="outline" className="gap-2">
                <Link to="/blog"><ArrowLeft className="h-4 w-4" /> More from the blog</Link>
              </Button>
            </div>
          </article>
        ) : (
          <>
            <header className="border-b border-border bg-muted/30">
              <div className="container mx-auto px-4 py-12 sm:px-6 sm:py-16">
                <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
                  <div className="max-w-3xl">
                    <p className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-primary">
                      <BookOpenText className="h-4 w-4" /> NEW TECH HUB JOURNAL
                    </p>
                    <h1 className="mb-4 text-4xl font-bold leading-tight text-foreground sm:text-5xl">Ideas for what comes next.</h1>
                    <p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                      Practical perspectives on technology, education, STEM, AI, innovation, and opportunities for Africa’s next generation of builders.
                    </p>
                  </div>
                  <Button asChild variant="outline" className="w-fit gap-2">
                    <Link to="/news"><Newspaper className="h-4 w-4" /> Daily news <ArrowRight className="h-4 w-4" /></Link>
                  </Button>
                </div>
              </div>
            </header>

            <section className="container mx-auto px-4 pt-8 sm:px-6 sm:pt-10" aria-label="Blog articles">
              <div className="mb-7 flex flex-col gap-5">
                <div className="relative max-w-xl">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Search blog articles"
                    placeholder="Search topics and articles"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="pl-9"
                  />
                </div>
                <div className="flex flex-wrap gap-2" aria-label="Filter by category">
                  {FILTERS.map((category) => (
                    <Button
                      key={category}
                      type="button"
                      size="sm"
                      variant={activeCategory === category ? "default" : "outline"}
                      aria-pressed={activeCategory === category}
                      onClick={() => setActiveCategory(category)}
                    >
                      {category}
                    </Button>
                  ))}
                </div>
              </div>

              {loading ? (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-label="Loading articles">
                  {[0, 1, 2].map((item) => (
                    <Card key={item} className="space-y-4 p-6">
                      <Skeleton className="h-5 w-28" />
                      <Skeleton className="h-7 w-4/5" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-5/6" />
                      <Skeleton className="h-8 w-32" />
                    </Card>
                  ))}
                </div>
              ) : filteredPosts.length > 0 ? (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {filteredPosts.map((post) => <BlogCard key={post.id} post={post} />)}
                </div>
              ) : (
                <div className="border-y border-border py-16 text-center">
                  <BookOpenText className="mx-auto mb-4 h-8 w-8 text-muted-foreground" />
                  <h2 className="mb-2 text-xl font-semibold">{posts.length ? "No matching articles" : "The first article is on its way"}</h2>
                  <p className="mx-auto max-w-lg text-sm text-muted-foreground">
                    {posts.length ? "Try a different search or category." : "New Tech Hub articles will appear here after editorial review and publication."}
                  </p>
                </div>
              )}
            </section>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default Blog;