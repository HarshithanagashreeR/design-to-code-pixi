<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## WasteWise AI architecture
- Pure domain logic (risk scoring, units, allergens) lives in src/lib/domain.ts so browser and server share one source of truth.
- Browser data access goes through src/lib/api.ts hooks; RLS enforces ownership.
- Quantity/status changes for inventory outcomes and rescue claims happen only in security-definer SQL RPCs so over-claiming and double-counting are impossible.
- AI calls live in src/lib/ai.functions.ts (auth-required server functions) and always return a rule-based/curated fallback so the app works without AI.
- Demo rows carry is_demo=true and are seeded per user by a signup trigger; reset/clear RPCs touch only demo rows.
- tsconfig relaxes index-signature/exactOptional strictness to keep form and Supabase row code readable.

- Weekly meal plans are generated only in src/lib/plan.functions.ts (planWeek), which re-reads items server-side and validates every entry (no item past its expiry, no spoiled/allergen items) before replacing future planned rows — so AI output can never schedule unsafe food.
- Barcode lookups go through src/lib/barcode.functions.ts (Open Food Facts + AI shelf-life estimate with a typical-by-category fallback); scanned barcode items save with expiry_source 'estimated' unless the user enters the printed date.
- AI cooking videos live in src/lib/cooking-video.functions.ts behind a provider adapter (Lovable AI video by default, Veo via VIDEO_PROVIDER=veo); rows in ai_videos (service-role writes), MP4s copied to the private cooking-videos bucket and served by signed URLs because provider links expire.
