<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project Architecture Rules

- **External Supabase only**: Connect strictly via `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `src/lib/supabaseClient.ts` without enabling Lovable Cloud; keep `dummyData.ts` and `/images/reports/` fallback active when env vars are absent.
- **Column-level RLS & UUID integrity**: Generate `reports.id` upfront with `generateUuid()` (`crypto.randomUUID()`) so Storage paths (`${userId}/${reportId}/...`) match the UUID primary key; never send trigger-owned columns (`status`, `confirmations_count`, `proof_image_url`, `is_hidden`, `points`, `role`) in client inserts or updates, using the allowlist builders in `src/lib/geo.ts`.
- **Client-only Leaflet map**: Keep `leaflet` and `react-leaflet` imports confined to `src/components/MapCanvas.client.tsx` and load it lazily through `src/components/MapView.tsx` after hydration so SSR stays crash-free.
- **Report deletion**: Keep deletion in the reports provider, constrain it by report ID and current owner, and require a returned deleted ID before removing remote data locally; RLS remains the final authority and denied deletes must not look successful.
