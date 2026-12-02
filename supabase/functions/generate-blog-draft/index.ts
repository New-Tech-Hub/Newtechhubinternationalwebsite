import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.75.0';
import { GatewayError, streamResponse } from 'npm:@lovable.dev/ai-gateway';
import type {} from '../_shared/ai-gateway/models.d.ts';
import { authenticateCronRequest } from '../_shared/cron-auth.ts';
import { BLOG_CATEGORIES, parseGeneratedArticle, slugifyBlogTitle } from '../_shared/blog-article.ts';

const MODEL = 'openai/gpt-6-astra';
const LOCK_MINUTES = 15;

const jsonResponse = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const datedThemes = [
  { category: 'Technology', focus: 'A practical digital tool or skill that helps young people solve everyday problems.' },
  { category: 'Education', focus: 'A useful, evidence-conscious learning method for digital and STEM skills.' },
  { category: 'STEM', focus: 'An approachable STEM concept with an activity readers can try safely.' },
  { category: 'AI', focus: 'A responsible, hands-on way learners can understand or use artificial intelligence.' },
  { category: 'Innovation', focus: 'How to turn a local challenge into a small, testable innovation project.' },
  { category: 'Opportunities', focus: 'A realistic guide to preparing for technology learning, work, or entrepreneurship opportunities.' },
] as const;

function categoryForDate(date: string): (typeof datedThemes)[number] {
  const day = Math.floor(Date.parse(`${date}T00:00:00.000Z`) / 86_400_000);
  return datedThemes[((day % datedThemes.length) + datedThemes.length) % datedThemes.length];
}

function safeFailureMessage(error: unknown): string {
  if (!(error instanceof GatewayError)) return 'The draft could not be completed. Check AI request history before trying again.';
  if (error.code === 'payment_required') return 'Automatic drafts are paused until workspace AI credits are available.';
  if (error.code === 'permission_denied') return 'Automatic drafts are paused because AI access is restricted. Restore access before resuming.';
  if (error.code === 'rate_limited') return 'The AI writing service is busy. The next scheduled attempt will try again.';
  if (error.code === 'request_rejected') return 'The AI rejected the draft request. Review the request before resuming.';
  return 'The writing request may have started but did not finish. Check AI request history before resuming.';
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse(405, { error: 'Use POST to request a draft.' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) return jsonResponse(500, { error: 'Blog writing is not configured.' });

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const authorization = request.headers.get('authorization') ?? '';
  const tokenMatch = /^Bearer ([^\s,]+)$/.exec(authorization);
  const token = tokenMatch?.[1];
  let isScheduledRun = false;

  if (token) {
    const { data: userResult, error: userError } = await adminClient.auth.getUser(token);
    if (!userError && userResult.user) {
      const { data: role, error: roleError } = await adminClient
        .from('user_roles')
        .select('role')
        .eq('user_id', userResult.user.id)
        .eq('role', 'admin')
        .maybeSingle();
      if (roleError || !role) return jsonResponse(403, { error: 'Administrator access is required.' });
    } else {
      const cronError = authenticateCronRequest(request);
      if (cronError) {
        return new Response(cronError.body, {
          status: cronError.status,
          headers: { ...Object.fromEntries(cronError.headers), ...corsHeaders },
        });
      }
      isScheduledRun = true;
    }
  } else {
    const cronError = authenticateCronRequest(request);
    if (cronError) {
      return new Response(cronError.body, {
        status: cronError.status,
        headers: { ...Object.fromEntries(cronError.headers), ...corsHeaders },
      });
    }
    isScheduledRun = true;
  }

  const { data: currentControl, error: controlError } = await adminClient
    .from('blog_generation_control')
    .select('*')
    .eq('singleton', true)
    .maybeSingle();
  if (controlError || !currentControl) return jsonResponse(500, { error: 'Blog generation settings are unavailable.' });
  if (!currentControl.generation_enabled) {
    return jsonResponse(423, { error: currentControl.paused_reason ?? 'Automatic blog drafts are paused.' });
  }

  const today = new Date().toISOString().slice(0, 10);
  const { data: existingPost, error: existingError } = await adminClient
    .from('blog_posts')
    .select('id, slug, status')
    .eq('ai_generated', true)
    .eq('generated_on', today)
    .maybeSingle();
  if (existingError) return jsonResponse(500, { error: 'Could not check today’s draft.' });
  if (existingPost) return jsonResponse(200, { status: 'already_created', post: existingPost });

  const now = new Date();
  const lockUntil = new Date(now.getTime() + LOCK_MINUTES * 60_000).toISOString();
  const { data: lease, error: leaseError } = await adminClient
    .from('blog_generation_control')
    .update({ lock_until: lockUntil, last_run_at: now.toISOString(), last_error: null, updated_at: now.toISOString() })
    .eq('singleton', true)
    .eq('generation_enabled', true)
    .or(`lock_until.is.null,lock_until.lt.${now.toISOString()}`)
    .select('singleton')
    .maybeSingle();
  if (leaseError) return jsonResponse(500, { error: 'Could not start blog writing.' });
  if (!lease) return jsonResponse(409, { error: 'A blog draft is already being prepared. Try again shortly.' });

  const releaseLease = async (updates: Record<string, unknown> = {}) => {
    const { error } = await adminClient
      .from('blog_generation_control')
      .update({ ...updates, lock_until: null, updated_at: new Date().toISOString() })
      .eq('singleton', true);
    if (error) console.error('Could not release blog-generation lease.');
  };

  try {
    const { data: recheck, error: recheckError } = await adminClient
      .from('blog_posts')
      .select('id, slug, status')
      .eq('ai_generated', true)
      .eq('generated_on', today)
      .maybeSingle();
    if (recheckError) throw new Error('Could not verify today’s draft.');
    if (recheck) {
      await releaseLease();
      return jsonResponse(200, { status: 'already_created', post: recheck });
    }

    const theme = categoryForDate(today);
    const prompt = [
      'Write one original, practical blog article for New Tech Hub International, serving learners, educators, and early-career builders across Africa.',
      `Today's editorial category: ${theme.category}.`,
      `Focus: ${theme.focus}`,
      `The current date is ${today}.`,
      'Create a useful, welcoming article of approximately 600–800 words, with a specific title, a 1–2 sentence excerpt, 3–6 tags, and Markdown body with concise section headings.',
      'Prioritize actionable learning, local problem-solving, digital skills, responsible technology, and realistic next steps.',
      'Do not invent breaking news, statistics, named people, events, quotations, links, or claims of recent verification. Prefer durable guidance and clearly state uncertainty when a claim cannot be supported.',
      `Choose exactly one category from: ${BLOG_CATEGORIES.join(', ')}.`,
      'Return only the requested structured article fields.',
    ].join('\n');

    const stream = await streamResponse({
      model: MODEL,
      input: [{ role: 'user', content: prompt }],
      text: {
        format: {
          type: 'json_schema',
          name: 'new_tech_hub_blog_article',
          strict: true,
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string', minLength: 8, maxLength: 120 },
              excerpt: { type: 'string', minLength: 30, maxLength: 320 },
              category: { type: 'string', enum: [...BLOG_CATEGORIES] },
              tags: { type: 'array', items: { type: 'string', maxLength: 40 }, maxItems: 8 },
              content: { type: 'string', minLength: 400 },
            },
            required: ['title', 'excerpt', 'category', 'tags', 'content'],
            additionalProperties: false,
          },
        },
      },
    });

    let output = '';
    let refused = false;
    for await (const event of stream) {
      if (event.type === 'response.refusal.delta' || event.type === 'response.refusal.done') {
        refused = true;
        break;
      }
      if (event.type === 'response.output_text.delta') output += event.delta;
      if (event.type === 'response.output_text.done') output = event.text;
    }

    if (refused) {
      const reason = 'The AI declined the last writing request. Review the request before resuming automatic drafts.';
      await releaseLease({ generation_enabled: false, paused_reason: reason, last_error: reason });
      return jsonResponse(200, { status: 'paused', reason });
    }

    const article = parseGeneratedArticle(output);
    const slug = `${slugifyBlogTitle(article.title)}-${today}`;
    const { data: post, error: insertError } = await adminClient
      .from('blog_posts')
      .insert({
        title: article.title,
        slug,
        excerpt: article.excerpt,
        content: article.content,
        category: article.category,
        tags: article.tags,
        status: 'draft',
        ai_generated: true,
        generated_on: today,
      })
      .select('id, title, slug, status, generated_on')
      .single();

    if (insertError) {
      if (insertError.code === '23505') {
        const { data: duplicate } = await adminClient
          .from('blog_posts')
          .select('id, slug, status')
          .eq('ai_generated', true)
          .eq('generated_on', today)
          .maybeSingle();
        if (duplicate) {
          await releaseLease();
          return jsonResponse(200, { status: 'already_created', post: duplicate });
        }
      }
      throw new Error('The generated draft could not be saved.');
    }

    await releaseLease({
      last_generated_on: today,
      last_error: null,
      paused_reason: null,
      rate_limit_failures: 0,
    });
    return jsonResponse(200, { status: 'draft_created', post, scheduled: isScheduledRun });
  } catch (error) {
    const gatewayError = error instanceof GatewayError ? error : null;
    const nextRateLimitFailures = gatewayError?.code === 'rate_limited'
      ? currentControl.rate_limit_failures + 1
      : currentControl.rate_limit_failures;
    const repeatedRateLimit = gatewayError?.code === 'rate_limited' && nextRateLimitFailures >= 3;
    const permanentFailure = gatewayError?.code === 'payment_required' ||
      gatewayError?.code === 'permission_denied' ||
      gatewayError?.code === 'configuration_error' ||
      gatewayError?.code === 'authentication_error' ||
      gatewayError?.code === 'request_rejected' ||
      gatewayError?.outcome === 'unknown' ||
      !gatewayError;
    const message = safeFailureMessage(error);
    const paused = permanentFailure || repeatedRateLimit;
    const cooldownSeconds = gatewayError?.code === 'rate_limited'
      ? Math.max(gatewayError.retryAfter ?? 300, 300)
      : null;

    const controlUpdates: Record<string, unknown> = {
      last_error: message,
      rate_limit_failures: nextRateLimitFailures,
      lock_until: null,
      ...(paused ? {
        generation_enabled: false,
        paused_reason: repeatedRateLimit
          ? 'Automatic drafts are paused after repeated rate limits. Resume after checking AI availability.'
          : message,
      } : {}),
      ...(cooldownSeconds !== null ? {
        lock_until: new Date(Date.now() + cooldownSeconds * 1000).toISOString(),
      } : {}),
    };
    await adminClient.from('blog_generation_control').update({ ...controlUpdates, updated_at: new Date().toISOString() }).eq('singleton', true);

    console.error('Blog draft generation failed', {
      code: gatewayError?.code ?? 'application_error',
      httpStatus: gatewayError?.httpStatus,
      outcome: gatewayError?.outcome,
      ids: gatewayError?.ids,
    });
    const status = gatewayError?.httpStatus === 402 || gatewayError?.httpStatus === 403 || gatewayError?.code === 'rate_limited'
      ? gatewayError.httpStatus === 402 || gatewayError.httpStatus === 403 ? gatewayError.httpStatus : 429
      : 500;
    return jsonResponse(status, { error: message, paused });
  }
});