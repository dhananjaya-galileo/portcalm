# War Room Manual Testing Findings


## Internal transfer letter (PP-1063), branch `war-room/letters-transfer-font`

### Observed
Checked on 2026-12-08 at commit `4ef5a666b`.

| Check | Result |
|---|---|
| Automated tests (`npx vitest run src/modules/transfer`) | Pass, 6/6. The two new tests fail on the previous template (`4b8bf4059`), as expected. |
| Agreement date in both paragraphs | Pass: the employee's own date is shown, not "01st October 2025". |
| "Kandy with effect" (no stray full stop) | Pass |
| One font throughout | Pass: only Times New Roman (rendered as Liberation Serif). Monospace font gone. |
| Signatory name and designation font | Pass: Times New Roman, previously monospace. |
| Address lines | Pass: one address line per row, previously run together ("12 Test LaneColombo 05"). |
| Signature block, short address (2 lines) | Pass: "Yours faithfully" through the designation on page 1. |
| Signature block, long address (5 lines) | Pass: "Yours faithfully" through the designation on page 1. |

Also seen, not part of this ticket:
- The designation prints as "Head Of Hr": the template engine capitalises every word of the values it fills in.
