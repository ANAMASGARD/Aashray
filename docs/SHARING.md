# Bilingual packets, privacy and handoff

Open a case and choose **Share packet**. Select an original report and the intended recipient. The default packet includes the case ID, reported category in English and Hindi, time where known, urgency, verification, internal status, recorded external response state and official India 112 guidance.

**Preview first.** The default withholds narrative, location, media descriptions and personal contact. Opting into details can reveal sensitive names, medical facts and locations in free text even when the separate location field is hidden. Read both languages. Leave details off if the draft includes information you cannot disclose. A reviewer can see linked material. The citizen view is restricted to the reporter’s own originals and excludes the merged AI narrative, reviewer rationale and staff notes. Neither view shares raw files, Blob paths or login credentials.

Only consent to a preview you have checked. The server rebuilds the packet from authorized records and checks the preview digest. A field or case change that alters the preview requires fresh consent. Prepare the packet for a local PDF, print, copy or versioned JSON. The downloadable PDF uses browser-shaped Devanagari rendered to local page images. The text and JSON alternatives are preferable for search and screen readers. The separate private JSON download contains sensitive case material and is intended only for private records.

**Secure links** use a random 256-bit bearer secret and a SHA-256 digest in PostgreSQL. Anyone given the link can read that snapshot. The recipient label describes intent and does not authenticate the reader. Choose 1, 6 or 24 hours. A QR code is generated locally. The reader uses a URL fragment, removes it from browser history, and exchanges it through a same-origin POST. It loads no analytics or external assets. Responses prohibit caching, referring URLs and indexing. Do not record request bodies, full links, QR images or browser traces from real cases.

Revoking the link prevents later retrieval. A merge or split also revokes existing links for the affected cases. Previously displayed text, screenshots, copies and downloaded files cannot be recalled. Expired and revoked rows still contain private snapshot data. Set an appropriate retention and deletion policy before using real data.

## Emergency handoff

Select **Handoff** to prepare an authority packet. Open the official 112 contact yourself if needed. Confirm each step with a reference and time. An authenticated participant can record initiation. Only an administrator can record later confirmations. The sequence is packet prepared → handoff initiated → delivery confirmed → authority acknowledgment confirmed → responder assignment confirmed. A record attests to a human action. There is no external receipt verification, ERSS API, CAP/EDXL transport, responder tracking or dispatch. Internal assignments and simulated vehicles never advance this sequence.

Every packet carries this notice.

> Aashray organizes reported emergency information. Emergency services have not been dispatched or confirmed unless an authorized response action is explicitly recorded.
