# Findings

Issues spotted during war room review that aren't covered by the main ticket docs.

## UI: Replace confirm modal is transparent (PP-1020)
`client/src/components/modules/police-clearance/PoliceClearancePage.tsx` — the "Replace approved police clearance?" confirm dialog (the `AlertDialog` around line 209) renders with a transparent background instead of a solid one.

Confirmed, not just a visual guess:
- `AlertDialogContent` (`client/src/components/ui/alert-dialog.tsx:57`) is styled with `bg-background`, a CSS-variable-backed color.
- No `--background` / `--color-background` variable is defined anywhere in the client (`globals.css` has no `:root`/`@theme` block, repo-wide grep finds nothing) and Tailwind has no built-in `background` token, so the class resolves to nothing — the surface stays see-through.
- The plain `Dialog` component (`client/src/components/ui/dialog.tsx:63`), used right next to this same confirm dialog for the upload/manage modal, was already patched to `bg-white border-slate-200` instead of `bg-background` — i.e. this exact bug was hit and fixed there before, but `AlertDialog` never got the same fix.

Not fixed here, just flagged. Fix would be either adding `bg-white` (matching `dialog.tsx`'s fix) to this `AlertDialogContent`, or defining `--background` globally and fixing all `bg-background` usages at once (`sidebar.tsx`, `calendar.tsx`, `button.tsx`, `tabs.tsx`, `searchable-select.tsx`, `sheet.tsx` also use it).

## Update 7 Dec 2026
Fixed on this branch: `AlertDialogContent` now uses `bg-white border-slate-200` (same as `dialog.tsx`). Needs a quick re-check on the sandbox: open "Replace approved police clearance?" and confirm the dialog is solid.
