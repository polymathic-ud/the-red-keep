# The Red Keep — Second Brain & Thought Sanctum

A local-first personal knowledge system and dialectical brainstorming workspace inspired by the Red Keep Throne Room. Capture ideas, weave bidirectional `[[wikilinks]]` and typed semantic relationships, interrogate beliefs across six Small Council lenses, map arguments spatially on the War Table, and import PDFs, Word docs, Markdown, and media—100% offline in your browser.

---

## Quick Start (Mac & Desktop)

**Requires:** Node.js `20.19.0+` or `22.12.0+` (or Python 3 to serve the pre-built `dist/` folder directly).

### Option A — Build & run with Node.js
```bash
cd ~/"Second Brain"/red-keep
npm install
npm run build
npm run preview
```
Open **`http://localhost:4173`** in Safari, Chrome, Arc, or Firefox.

### Option B — Instant launch (no `npm install`)
Since `dist/` is already pre-built inside the archive:
```bash
cd ~/"Second Brain"/red-keep/dist
python3 -m http.server 4173
```
Open **`http://localhost:4173`**.

### Development mode
```bash
npm run dev      # http://localhost:5173 with live reload
npm run lint     # Run oxlint checks
```

### Static web hosting
Upload the `dist/` folder to **Netlify Drop**, **Vercel**, or **Cloudflare Pages** (build command: `npm run build`, output directory: `dist`). The Vite config uses `base: './'`, so it works at either a root domain or a subpath.

> **Important:** All vault data lives inside **that specific browser and URL's IndexedDB**. Stick to one browser/port (e.g., `http://localhost:4173`) and export periodic backups from **Settings → Vault I/O**.

---

## Core Architecture & Maturity Pipeline

Knowledge progresses through four Zettelkasten forging stages:

| Stage | Role | Color Marker |
|---|---|---|
| **Whisper** | *Fleeting* — raw sparks, questions, fragments captured in flight | Stone grey |
| **Scroll** | *Literature* — readings, quotes, PDFs, web clips, observations | Antique gold |
| **Tome** | *Evergreen* — atomic, original, well-linked principles and models | Burnished copper |
| **Decree** | *Thesis* — synthesized doctrines, essays, manifestos, firm convictions | Crimson |

Default **Houses & Wings (Domains)** organize the Keep around six customizable chambers (*Tower of the Hand*, *Citadel of Inquiry*, *Alchemists' Guild*, *Baelor's Archive*, *Maesters' Observatory*, *Shadow Court*). You can add, recolor, or remove Chambers anytime in **Settings → Chambers**.

---

## The Six Chambers & How to Use Them

### 1. The Throne Hall (3D Sanctum & 2D Knowledge Graph)
An interactive Three.js **3D Red Keep Great Hall** (with seamless **`3D | 2D`** switching to the high-DPI HTML5 Canvas fallback) featuring PMREM metallic reflections, a **reference-accurate woven HBO Iron Throne** (tall Gothic-arch radial crown of forged steel broadswords, dense criss-crossed backrest lattice, exposed central hilt/pommel cluster, flared X-crossed front pedestal skirt, knobby pommel flanks, dark recessed iron seat, hammered steel texture, and smoky mist rim halo) atop a 10-step North-dais staircase, Seven-Pointed Rose Window, leaded stained-glass lancets, clustered Gothic piers, swaying crimson-gold banners, flickering flame-sprite braziers, enclosed South Great Doors, glowing golden dust motes, and curved 3D relationship arcs.
- **3D Sanctum Controls:** Orbit, pan, and zoom smoothly inside the enclosed hall (strict per-frame camera bounds keep you inside the walls). Jump between **`Nave`**, **`Top`**, and **`Throne`** (centered low-angle hero view) camera presets, toggle slow **`Drift`** auto-orbit, or click **`Explore Hall` / `Show Nodes`** to hide the crystal orbs and admire the unobstructed Great Hall. Nodes scale by **PageRank** centrality, elevate by maturity, and crown Decrees/pinned Scrolls with golden rings.
- **2D Layout Modes:** Switch to **`2D`** for *Throne Radial*, *Organic Force* physics, or *Maturity Tiers* columns.
- **Auto-Weave Button:** Click **`Auto-Weave`** in the top bar (or the wand icon inside any selected node's Inspector) to automatically analyze your Scrolls and forge typed semantic links (`supports`, `contradicts`, `questions`, `derives_from`, `analogizes`, `inspires`) with confidence scores and human-readable rationales.
- **Edge Filters:** Toggle between **All**, **Typed**, and **Tensions** (`contradicts` / `questions`).
- **Hidden Bridge Pathfinder:** Click **`Bridge`**, pick an origin and destination Scroll, and the shortest BFS conceptual path illuminates in gold across both 3D and 2D views with a clickable hop-by-hop ribbon.
- **Node Inspector Drawer:** Click any node to preview its prose, centrality score (**PageRank `PR`**), typed connections (with `auto` badges on auto-woven links), and unlinked semantic echoes; jump straight into **Codex**, **Auto-Weave**, **Council**, or **Bridge**.
- **Mouse controls:** Drag to orbit (3D) or pan (2D) · Scroll wheel to zoom · **Double-click** any node to open it in The Codex.

### 2. The Codex (Writing, Linking & Attachments)
A three-column Second-Brain editor built for atomic thinking and refactoring.
- **Left Scroll Rail:** Search, sort by *Recent*, *Crown Hubs (PageRank)*, *Maturity*, or *A → Z*, create blank Scrolls, or click **`Tpl`** to spawn from **10 structured templates**:
  - *Atomic Evergreen Tome*
  - *Book / Paper Distillation*
  - *Decision Pre-Mortem*
  - *First-Principles Breakdown*
  - *Creative / Worldbuilding Codex*
  - *Conversation / Synthesis Log*
  - *IRAC Case Brief*
  - *Statute / Treaty Provision*
  - *Debate / Moot Case Brief*
  - *Research Literature Note*
- **Editor Modes:** **Write**, **Split** (live Markdown + `[[wikilink]]` preview), and **Read**.
- **Bidirectional `[[Wikilinks]]`:** Type `[[` to open live inline autocomplete (matches titles and aliases). Clicking a resolved link jumps there; clicking a dashed crimson broken link **forges that new Scroll** on the spot.
- **Typed Semantic Relationships:** Use the **Links** tab in the right Inspector to bind explicit typed edges with a rationale: `supports`, `contradicts`, `inspires`, `derives_from`, `analogizes`, or `questions`.
- **Unlinked Mentions:** Automatically detects plain-text mentions of a Scroll's title or aliases inside other Scrolls and offers a 1-click **Link** conversion.
- **Formatting & Refactoring Toolbar:** Headings, bold, italic, blockquote, bullet list, code block, Markdown table, `[[Link]]` insert, **Extract Selection → Linked Scroll** (`Scissors` icon—replaces highlighted text with `[[New Scroll]]` and wires a `derives_from` edge), **Find & Replace**, and **Paperclip Attach**.
- **Scroll Header Controls:** Back/Forward navigation arrows, **Pin to Throne**, **Duplicate Scroll**, **Export Single `.md`**, **Convene Small Council**, and **Move to Trash** (recoverable).
- **Focus / Zen Mode:** Press **`⌘ + ⇧ + F`** (or click the expand icon) to hide the sidebar, Scroll rail, and Inspector for full-width distraction-free writing.
- **Right Intelligence Inspector (4 tabs):**
  - **Links:** Typed relation builder, outgoing links, incoming backlinks, unlinked mentions, and aliases.
  - **Echoes:** Local **TF-IDF + cosine similarity + tag affinity + 2-hop graph overlap** surfacing related and cross-domain Scrolls with 1-click **+ Link**.
  - **Files:** Drag-and-drop attachment zone and list for PDFs, images, audio, and docs attached to the active Scroll (**View / Play / Save / Delete**).
  - **History:** Automatic timestamped revision snapshots saved in IndexedDB with 1-click **Restore**.

### 3. The Small Council (6-Lens Dialectical Desk & Debate / Moot Court Suite)
Switch seamlessly between two modes:
- **6-Lens Council:** Six thinking lenses (*Master of Whispers*, *Hand of the King*, *Grand Maester*, *Lord Commander*, *Master of Laws*, *Master of Coin*) pulling live contradictions, closest neighbors, and distant cross-domain Scrolls from your vault (plus optional BYO-LLM **Ask AI**).
- **Debate / Moot Prep:** Switch between **`Debate (BP/AP)`** (*Framing, Definitions & Burden*, *Gov / Proposition Case*, *Opp / Rebuttal & Counter-Case*, *Weighing & Judge Ballot*) and **`Moot Court`** (*Issue, Jurisdiction & Standard*, *Petitioner / Appellant Submissions*, *Respondent / Distinguishing Precedent*, *Relief Sought & Hot Bench Qs*).
  - **Built-in Speech Timer:** Presets (`7m BP/AP`, `5m Reply`, `10m Moot`, `1m POI`), **Speaker Role pills** (`PM/LO`, `DPM/DLO`, `Member`, `Whip`, `Reply`, `Appellant`, `Respondent`, `Sur-Rebuttal`) that auto-set round length, **Protected Time** / **Open for POIs** / **TIME** alerts, offline Web Audio chime, and a live **POI / Bench Qs counter** (`+1`).
  - **Brief Audit & Hot Bench / POI Bank:** Click **`Audit Brief`** to flag missing sections, uncited claims, absolutist phrasing (`always`, `never`, `obviously`), and vault contradictions across attached authorities—plus generate targeted **POI / Bench Questions** with 1-click **`+ Insert`**.
  - **Pull Authorities:** Auto-pulls matching `[[Scroll]]` citations and detected contradictions directly from your vault, then **`Compile Draft`** or **`Seal as Decree`**.

### 4. The War Table (Spatial Argument & Evidence Map)
An infinite pan/zoom carved-slate spatial board for mapping essays, legal authorities, strategy, and root-cause clashes.
- Switch or create multiple saved **War Maps**.
- Add **Vault Scroll cards**, **Claim / Contention cards**, **`§ Authority / Citation` cards** (for cases, statutes, treaties, or empirical studies), and labeled **Region frames**.
- Draw directional **typed SVG connectors** between cards (click the link icon on card A, then click card B). **Click** a label to cycle relation type; **`Shift + Click`** to remove.
- **Compile:** Gathers regions, cards, and relationships into a structured new Markdown Scroll in your Codex.

### 5. Archive & Forge (Table of Authorities, Recall Forge & Pipeline)
- **Research Command Header:** Live **Total Words**, **Sources Cited** (click to jump straight to the Table of Authorities), **Avg Links / Scroll**, **Active Tensions**, **Stored Files**, and **Last Backup**.
- **Pipeline:** 4-column Zettelkasten Kanban (*Whisper* → *Scroll* → *Tome* → *Decree*) with 1-click **Promote** buttons.
- **Ledger Table:** Searchable, **Room → Area → Stage** filterable table with inline dropdowns for bulk organization.
- **Table of Authorities (`Sources` tab):** Auto-classifies every cited Scroll into **Cases**, **Treaties & Statutes**, or **Secondary** authorities with category filters, 1-click **`Copy TOA (MD)`**, **`Export .md`** (moot memorial ready), **`Prep in Moot`**, and **`Copy Cite`**.
- **Recall Forge (`Recall` tab):** Offline SM-2-lite spaced-repetition flashcard trainer stored in `localStorage` (`rk_recall_srs`). Auto-extracts key sections (`Ratio`, `Holding`, `Rule`, `Core Claim`, `Thesis`, `Decision`, `Constructive`, `Provisions`) plus citations and detects prompt type (*Case Ratio*, *Statute / Treaty*, *Debate Claim*, *Scroll Concept*). Filter by Room or toggle **`Legal & Debate Only`**, and grade cards with **`Again · 1d`**, **`Good · 4d`**, or **`Mastered · 14d`**.
- **Diagnostics & Review:** **Crown Hubs** (PageRank), **Un-forged Links**, **Dialectical Tensions**, **Orphans**, and **Spaced Synthesis Queue**.

### 6. The Oracle (Converse with the Collective Repo)
A dedicated 3-column conversational workspace grounded directly in your entire archive—every Scroll, extracted PDF `Page N` chunk, tag, and typed graph relationship.
- **100% Offline Hybrid RAG:** Uses local BM25 ranking + title/tag/phrase boosts + 1-hop graph expansion to retrieve the most relevant passages and synthesize cited answers with clickable `[[Scroll]]` links and a live **Retrieved Sources** panel (match `%`, PDF page label, excerpts, and graph context).
- **Optional Live AI Upgrade:** Configure an OpenAI-compatible key, Google Gemini key, or local Ollama endpoint in **Settings → AI Bridge** and The Oracle automatically upgrades to live generative answers strictly grounded in your retrieved passages.
- **Scope Filtering & Persistence:** Query the **Entire Repo** or isolate a single **Chamber**. All conversation threads save locally in IndexedDB (`oracle` store).
- **Seal as Decree:** Turn any Oracle response into a permanent linked **Decree** wired with `derives_from` edges to every cited Scroll.

### Auto-Weave Relationship Engine
Eliminates manual linking when your vault grows:
- **Automatic on Import & Capture:** Importing PDFs, Word docs, Markdown, or saving a Quick Capture Whisper automatically analyzes similarity (TF-IDF cosine, shared non-generic tags, title mentions, discourse cues for contrasts/questions/derivations/analogies, and cross-domain bridges) and creates typed edges flagged `auto: true`.
- **On-Demand Triggers:** Click **Auto-Weave** in the Throne Hall, **Auto-Weave Links** in the Sidebar, **Auto-Weave This Scroll** in The Codex **Links** tab, or run it via **`⌘ + K`**.
- **Full Control (`Settings → Vault I/O`):** Toggle auto-weaving on import, tune the **Similarity Threshold** (`5–45%`) and **Max Auto-Links / Scroll** (`1–8`), run **Weave Entire Vault Now**, or **Clear Auto-Links** without touching any manual relationships.

### Auto-Tag New Uploads (Existing Tags Only)
- Runs **strictly when new files are uploaded** (never on manual note creation or Quick Capture).
- Matches the uploaded file's title and text against **existing vault tags only** using direct lexical matching and TF-IDF tag profiles (`src/engine/autoTagger.js`). Never invents brand-new tags.
- Configure the toggle and **Max Auto-Tags per Upload** (`1–10`) under **Settings → Uploads & Backups**.
- You can always add brand-new tags manually via **`+ Add / new tag`** inside any Scroll (showing a **`+ Create #tag`** option), inline `#tags`, or **Quick Capture**.

### Rooms & Areas (Subgrouping)
- Organize your vault into **Rooms** (top-level wings) and divide each Room into **Areas** (subgroups).
- Expand any Room in the Sidebar to browse its Areas, see live counts, or click **`+ Add area`**.
- Assign or create Areas directly in **The Codex** header, bulk-edit them in **Archive → Ledger Table**, pick a target Area on file upload, or rename/delete them in **Settings → Rooms**.
- Toggle **`Grp`** in The Codex left rail when viewing a Room to group Scrolls cleanly under Area headings.

### Rituals & Quick Actions
- Compact **`Weave`**, **`Today`**, and **`Random`** buttons sit cleanly in the Sidebar footer so your **Workspace**, **Rooms**, and **Tags** stay uncluttered.
- **Tags (`#tags`):** Click any tag to filter, expand beyond the top 10 with **`+N more` / `Show less`**, or click the pencil icon to open **Settings → Tags**.

---

## Tags / Sigils Management

- **Add a tag on one Scroll:** Type into the dashed **`+ tag`** input below the metadata row and press **Return** (or pick from the live autocomplete dropdown). You can also write inline `#tags` directly inside the Markdown body.
- **Rename a tag on one Scroll:** **Double-click** any `#tag` pill (or click its tiny pencil icon), edit, and press **Return** (`Esc` to cancel).
- **Remove a tag from one Scroll:** Click the **`×`** on the tag pill.
- **Global Tag Manager (`Settings → Sigils` or Sidebar pencil icon):**
  - Search all tags with live Scroll counts.
  - **Rename / Merge:** Renaming `#old` → `#new` updates both metadata `tags[]` and inline `#old` text across **every Scroll** (code blocks are never modified). Renaming to an existing tag merges and deduplicates them cleanly.
  - **Delete globally:** Removes a tag across every Scroll in one click.

---

## Document, PDF & Media Uploads

Open **Settings → Vault I/O** (drag & drop or **Choose Files**) to import files into any Chamber, or use the **Paperclip button / `Files` tab** inside any Scroll to attach files directly.

| Format | What happens on import |
|---|---|
| **PDF (`.pdf`)** | Parsed offline via bundled `pdfjs-dist` worker into a page-by-page Scroll (`## Page 1`, `## Page 2`…); original PDF stays attached offline for inline viewing. Scanned/image-only PDFs attach cleanly for viewing with a notice. |
| **Word (`.docx`)** | Raw text extracted offline via `mammoth` into a Scroll; original `.docx` stays attached. |
| **Markdown / Text (`.md`, `.markdown`, `.txt`)** | Imports YAML frontmatter, `#tags`, aliases, and `[[wikilinks]]` straight into the graph. |
| **CSV / TSV (`.csv`, `.tsv`)** | Converts header + first 200 rows into a Markdown table Scroll; original file stays attached. |
| **HTML (`.html`, `.htm`)** | Safely parsed via `DOMParser` (scripts/styles removed) into structured Markdown. |
| **Images (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg`)** | Stored offline in IndexedDB with inline modal preview & download. |
| **Audio (`.mp3`, `.m4a`, `.wav`, `.ogg`, `.webm`)** | Stored offline in IndexedDB with inline HTML5 audio player & download. |

> **Limits:** 40 MB max per file. Very large PDF text extracts are capped at ~85,000 characters inside the Scroll body to keep search fast while preserving the full original PDF inside **Files**.

---

## Keyboard Shortcuts & Interactions

### Global
| Action | Mac | Windows / Linux |
|---|---|---|
| Open Command Palette (omni-search & actions) | `⌘ + K` | `Ctrl + K` |
| Quick Capture Whisper (Wax Seal) | `⌘ + Shift + N` | `Ctrl + Shift + N` |
| Toggle Focus / Zen Writing Mode | `⌘ + Shift + F` | `Ctrl + Shift + F` |
| Previous Scroll in history | `Alt + ←` | `Alt + ←` |
| Next Scroll in history | `Alt + →` | `Alt + →` |
| Close modal / palette / autocomplete | `Esc` | `Esc` |

### Editor & Autocomplete
| Action | Keys / Gesture |
|---|---|
| Trigger `[[wikilink]]` autocomplete | Type `[[` |
| Navigate autocomplete / Command Palette | `↑` / `↓` |
| Accept highlighted link or command | `Enter` or `Tab` |
| Dismiss autocomplete | `Esc` |
| Rename `#tag` chip inline | Double-click chip or click pencil icon → `Enter` (`Esc` cancels) |
| Extract text into a new linked Scroll | Highlight text → click **Scissors** icon |

### Throne Hall & War Table
| Action | Gesture |
|---|---|
| Pan canvas | Drag empty background |
| Zoom canvas | Scroll wheel / trackpad pinch |
| Open Scroll in Codex | **Double-click** node or Vault Scroll card |
| Cycle War Table connector type | **Click** connector label |
| Delete War Table connector | **`Shift + Click`** connector label |

---

## Backups, Trash & Privacy

- **100% Local-First:** Everything persists in your browser's **IndexedDB** (`red_keep_vault_db`, schema v4: `notes`, `edges`, `domains`, `maps`, `council`, `oracle`, `revisions`, `attachments`, `trash`). No accounts, telemetry, or external backend required.
- **Trash Recovery (`Settings → Trash`):** Deleted Scrolls are soft-deleted with their relationship edges preserved so you can **Restore**, **Delete Forever**, or **Empty Trash** anytime.
- **Exports (`Settings → Vault I/O`):**
  - **Obsidian Markdown (`.zip`):** Exports every Scroll grouped into Chamber folders with full YAML frontmatter and typed relation references—ready for Obsidian or Logseq.
  - **Full JSON Snapshot (`.json`):** Backs up all notes, edges, chambers, War Table maps, Small Council sessions, revisions, and an `attachmentManifest` (note: binary PDFs/media remain inside IndexedDB; download originals via each Scroll's **Files** tab).
  - **Single-Scroll `.md`:** Export directly from the Codex header.
- **Optional AI Bridge (`Settings → AI Bridge`):** The entire app works offline without any API key. If desired, configure your own key (OpenAI-compatible endpoints like OpenAI/OpenRouter/Groq, Google Gemini REST API, or local Ollama)—stored **exclusively in your browser's `localStorage`** (`rk_ai_config`) and never sent anywhere except the provider you specify.
