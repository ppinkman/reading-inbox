# Agent implementation

**Research & Study track**

In feed mode, a scheduled poll or a saved Atom snapshot starts the workflow. The agent reads and sanitizes public paper metadata, screens against the operator's topics, saves relevant papers in SQLite and writes a reading brief. The canonical arXiv identifier makes revisions and repeated announcements idempotent. The saved card keeps the evidence from the version that was assessed.

In folder mode, a scan or a changed file starts the workflow. The agent extracts evidence from notes, HTML, transcripts and reading-list exports. Both modes reject duplicate titles and DOIs in the database and append a run trace.

| Step | Implementation |
| --- | --- |
| Read input | Official arXiv Atom endpoint, saved Atom snapshot or a watched directory |
| Decide relevance | Keyword retrieval followed by optional Jev classification in feed mode. Folder mode supports keywords or a configured local Ollama model. |
| Check exceptions | Format validation, recovery of complete JSON records, rejection of duplicate IDs and invalid years, and preservation of competing deadline statements |
| Stop safely | `src/killswitch.py`: STOP file, Ctrl+C or SIGTERM cancels an in-flight tool call and blocks further writes |
| Archive and report | Parameterized SQLite insert, source-backed reading cards, a per-run JSONL trace and a text brief written at the end of a feed pass |

Models select from sanitized source sentences. Code validates the selection and controls network destinations, archive writes and file paths. A reproduction check is a prompt to verify the paper's artifacts and settings. It does not imply that the experiment has been reproduced.
