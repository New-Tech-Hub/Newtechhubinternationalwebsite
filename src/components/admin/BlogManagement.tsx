import { useCallback, useEffect, useState } from "react";
import { Archive, FileText, Loader2, Pause, Pencil, Play, Plus, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { BLOG_CATEGORIES, formatBlogDate, slugifyBlogTitle } from "@/lib/blog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type BlogPost = Database["public"]["Tables"]["blog_posts"]["Row"];
type GenerationControl = Database["public"]["Tables"]["blog_generation_control"]["Row"];

type EditorForm = {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: (typeof BLOG_CATEGORIES)[number];
  tags: string;
};

const emptyForm: EditorForm = {
  title: "",
  slug: "",
  excerpt: "",
  content: "",
  category: "Technology",
  tags: "",
};

type BlogManagementProps = { userId?: string };

export function BlogManagement({ userId }: BlogManagementProps) {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [control, setControl] = useState<GenerationControl | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [changingSchedule, setChangingSchedule] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);
  const [form, setForm] = useState<EditorForm>(emptyForm);

  const loadBlog = useCallback(async () => {
    setLoading(true);
    const [postResult, controlResult] = await Promise.all([
      supabase.from("blog_posts").select("*").order("created_at", { ascending: false }),
      supabase.from("blog_generation_control").select("*").eq("singleton", true).maybeSingle(),
    ]);

    if (postResult.error) toast.error("Could not load blog posts.");
    else setPosts(postResult.data ?? []);

    if (controlResult.error) toast.error("Could not load daily draft settings.");
    else setControl(controlResult.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadBlog();
  }, [loadBlog]);

  const startNewPost = () => {
    setEditingPost(null);
    setForm(emptyForm);
    setEditorOpen(true);
  };

  const startEditing = (post: BlogPost) => {
    setEditingPost(post);
    setForm({
      title: post.title,
      slug: post.slug,
      excerpt: post.excerpt,
      content: post.content,
      category: BLOG_CATEGORIES.includes(post.category as (typeof BLOG_CATEGORIES)[number])
        ? (post.category as (typeof BLOG_CATEGORIES)[number])
        : "Technology",
      tags: post.tags.join(", "),
    });
    setEditorOpen(true);
  };

  const savePost = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = form.title.trim();
    const slug = slugifyBlogTitle(form.slug || title);
    if (!title || !slug) {
      toast.error("Add a title to create a readable blog link.");
      return;
    }

    const values = {
      title,
      slug,
      excerpt: form.excerpt.trim(),
      content: form.content.trim(),
      category: form.category,
      tags: form.tags.split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 8),
      updated_at: new Date().toISOString(),
    };

    setSaving(true);
    const result = editingPost
      ? await supabase.from("blog_posts").update(values).eq("id", editingPost.id)
      : await supabase.from("blog_posts").insert({
          ...values,
          status: "draft",
          ai_generated: false,
          created_by: userId ?? null,
        });
    setSaving(false);

    if (result.error) {
      toast.error(result.error.code === "23505" ? "That blog link is already in use." : "Could not save this post.");
      return;
    }

    toast.success(editingPost ? "Blog post saved." : "Draft created.");
    setEditorOpen(false);
    await loadBlog();
  };

  const setPostStatus = async (post: BlogPost, status: "draft" | "published" | "archived") => {
    const { error } = await supabase
      .from("blog_posts")
      .update({
        status,
        published_at: status === "published" ? new Date().toISOString() : status === "draft" ? null : post.published_at,
        updated_at: new Date().toISOString(),
      })
      .eq("id", post.id);

    if (error) toast.error("Could not update this post.");
    else {
      toast.success(status === "published" ? "Post published." : status === "archived" ? "Post archived." : "Post unpublished.");
      await loadBlog();
    }
  };

  const generateDraft = async () => {
    setGenerating(true);
    const { data, error } = await supabase.functions.invoke("generate-blog-draft", { body: {} });
    setGenerating(false);
    if (error) {
      toast.error(data?.error ?? "Could not create today's draft. Check the generation status below.");
      await loadBlog();
      return;
    }

    if (data?.status === "draft_created") toast.success("Today's article is ready for review.");
    else if (data?.status === "already_created") toast.info("Today's draft has already been created.");
    else if (data?.status === "paused") toast.error("Draft writing was paused. Review the status below.");
    await loadBlog();
  };

  const toggleGeneration = async () => {
    if (!control) return;
    setChangingSchedule(true);
    const enable = !control.generation_enabled;
    const { data, error } = await supabase
      .from("blog_generation_control")
      .update({
        generation_enabled: enable,
        paused_reason: enable ? null : "Paused by an administrator.",
        updated_at: new Date().toISOString(),
      })
      .eq("singleton", true)
      .select("*")
      .maybeSingle();
    setChangingSchedule(false);

    if (error || !data) toast.error("Could not update the daily draft setting.");
    else {
      setControl(data);
      toast.success(enable ? "Daily draft creation resumed." : "Daily draft creation paused.");
    }
  };

  const today = new Date().toISOString().slice(0, 10);
  const createdToday = control?.last_generated_on === today;
  const generationInProgress = Boolean(control?.lock_until && Date.parse(control.lock_until) > Date.now());

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-accent" /> Daily blog drafts
              </CardTitle>
              <CardDescription className="mt-2 max-w-2xl">
                One original article is prepared daily for review. It stays private until you publish it.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={toggleGeneration} disabled={!control || changingSchedule}>
                {changingSchedule ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : control?.generation_enabled ? <Pause className="mr-2 h-4 w-4" /> : <Play className="mr-2 h-4 w-4" />}
                {control?.generation_enabled ? "Pause daily drafts" : "Resume daily drafts"}
              </Button>
              <Button type="button" onClick={generateDraft} disabled={!control?.generation_enabled || generating || createdToday || generationInProgress}>
                {generating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                {generating ? "Preparing draft…" : generationInProgress ? "Draft in progress" : createdToday ? "Today's draft is ready" : "Generate today's draft"}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={control?.generation_enabled ? "default" : "secondary"}>
              {control?.generation_enabled ? "Daily drafts on" : "Daily drafts paused"}
            </Badge>
            <span className="text-sm text-muted-foreground">
              {control?.last_generated_on
                ? `Last article prepared ${formatBlogDate(control.last_generated_on)}.`
                : "No article has been prepared yet."}
            </span>
          </div>
          {!control?.generation_enabled && control?.paused_reason && (
            <p className="text-sm text-muted-foreground" role="status">{control.paused_reason}</p>
          )}
          {control?.last_error && (
            <p className="text-sm text-destructive" role="status">{control.last_error}</p>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold">Editorial queue</h2>
          <p className="text-sm text-muted-foreground">Review generated drafts and manage published articles.</p>
        </div>
        <Button type="button" variant="outline" onClick={startNewPost}>
          <Plus className="mr-2 h-4 w-4" /> Write a post
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground" role="status">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading blog posts…
        </div>
      ) : posts.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <FileText className="h-8 w-8 text-muted-foreground" />
            <p className="font-medium">No blog posts yet</p>
            <p className="max-w-md text-sm text-muted-foreground">Create your first article or prepare today's AI draft for review.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <Card key={post.id}>
              <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={post.status === "published" ? "default" : "secondary"}>{post.status}</Badge>
                    <Badge variant="outline">{post.category}</Badge>
                    {post.ai_generated && <Badge variant="outline">AI draft</Badge>}
                    <span className="text-xs text-muted-foreground">{formatBlogDate(post.published_at ?? post.created_at)}</span>
                  </div>
                  <h3 className="break-words font-semibold">{post.title}</h3>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{post.excerpt}</p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => startEditing(post)}>
                    <Pencil className="mr-2 h-4 w-4" /> Edit
                  </Button>
                  {post.status === "published" ? (
                    <Button type="button" size="sm" variant="outline" onClick={() => setPostStatus(post, "draft")}>
                      Unpublish
                    </Button>
                  ) : post.status === "archived" ? (
                    <Button type="button" size="sm" variant="outline" onClick={() => setPostStatus(post, "draft")}>
                      Restore draft
                    </Button>
                  ) : (
                    <Button type="button" size="sm" onClick={() => setPostStatus(post, "published")}>
                      <Send className="mr-2 h-4 w-4" /> Publish
                    </Button>
                  )}
                  {post.status !== "archived" && (
                    <Button type="button" size="sm" variant="ghost" onClick={() => setPostStatus(post, "archived")} aria-label={`Archive ${post.title}`}>
                      <Archive className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-h-[92dvh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingPost ? "Edit blog post" : "Write a blog post"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={savePost} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="blog-title">Title</Label>
              <Input
                id="blog-title"
                required
                maxLength={160}
                value={form.title}
                onChange={(event) => setForm((current) => ({
                  ...current,
                  title: event.target.value,
                  slug: editingPost ? current.slug : slugifyBlogTitle(event.target.value),
                }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="blog-slug">Article link</Label>
              <Input id="blog-slug" required value={form.slug} onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="blog-category">Category</Label>
                <Select value={form.category} onValueChange={(category) => setForm((current) => ({ ...current, category: category as EditorForm["category"] }))}>
                  <SelectTrigger id="blog-category"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {BLOG_CATEGORIES.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="blog-tags">Tags</Label>
                <Input id="blog-tags" placeholder="AI, learning, digital skills" value={form.tags} onChange={(event) => setForm((current) => ({ ...current, tags: event.target.value }))} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="blog-excerpt">Short summary</Label>
              <Textarea id="blog-excerpt" rows={3} value={form.excerpt} onChange={(event) => setForm((current) => ({ ...current, excerpt: event.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="blog-content">Article</Label>
              <Textarea id="blog-content" required rows={14} className="min-h-72" value={form.content} onChange={(event) => setForm((current) => ({ ...current, content: event.target.value }))} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditorOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save draft
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}