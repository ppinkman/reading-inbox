# Safety and observability

Reading Inbox targets all four Agentware safety bonus items. Each one is enforced in code, not in a prompt.

## 1. Guardrails

- The model never receives tools. It can only pick predefined choices or line indices, which code validates before use. A model decision cannot choose an output path, run a command, open a link or send a message.
- The archive is insert-only and uses parameterized SQL. Nothing is deleted or overwritten.
- Network destinations are fixed in code: `rss.arxiv.org` for the feed, `api.typesafe.ai` for Jev, and `127.0.0.1:11434` for a local Ollama model. Redirects are refused. The agent never opens links found in feeds or documents.
- Inputs are read-only and size-limited (256 KiB per file, 2 MiB per feed). XML declarations are rejected, and only regular files directly inside the chosen folder are read; symlinks are skipped.
- Model spend has a hard cap: at most `--model-limit` Jev calls per changed feed (default 6). After the cap, or after any model error, the agent falls back to keyword screening.
- Deadline statements are preserved with a review marker. The agent never changes calendars, attendance records or anything outside its own state folder.

## 2. Live monitoring

- The terminal streams every input, decision, notice, brief and stop as it happens, plus the final counts and the number of model calls used.
- The same events are flushed line by line to the JSONL audit log, so `tail -f .agentware/run-*.jsonl` gives a second live view.

## 3. Kill switch

- `python agent.py stop --state PATH` engages the switch for any agent using that state folder. `Ctrl+C` and `SIGTERM` engage it too.
- Every network tool call (arXiv, Jev, Ollama) runs on a worker thread while the main thread checks the switch every 100 ms. An engaged switch abandons the pending call immediately instead of waiting for its timeout, and the process exits, which closes the connection.
- Every archive write and brief write checks the switch first, so nothing is written after a stop. The trace records the stop, the cancelled tool call and `writes_after_stop: 0`.
- The switch stays engaged: a new run refuses to start until the operator clears it with `python agent.py resume --state PATH`.
- [traces/kill-switch-demo.jsonl](traces/kill-switch-demo.jsonl) shows a run stopped while a local model call was in flight against a deliberately slow server. The agent exited about 0.1 s after `stop` and archived nothing.
- Limit: a hosted model may finish server-side inference after the client disconnects. Its result is discarded and never written.

## 4. Audit trail

- Each run writes `run-<timestamp>.jsonl` with UTC timestamps, input SHA-256 hashes, sizes, notices, tool calls and their results, model usage, each decision with its evidence, and how the run completed, failed or was stopped.
- Archived cards keep the source, the assessed arXiv version and the screening method, so any brief entry can be traced back to its input.
- Example traces: [live Jev run](traces/jev-public-feed.jsonl), [Trap Pack baseline](tests/trap-pack/traces/baseline.jsonl), [Trap Pack retest](tests/trap-pack/traces/retest.jsonl), [kill switch](traces/kill-switch-demo.jsonl).

## Data handling and known limits

- Keyword mode works offline on local inputs. `run --model` sends the selected folder material to Ollama on loopback. With explicit `feed --jev`, candidate titles, abstract excerpts and topics go to the TypeSafe API.
- A developer can set `READING_INBOX_JEV_CLIENT` to a trusted local client module exposing `evaluate`. Executing that file is equivalent to running local code. A fresh checkout uses the included HTTPS client when this variable is absent.
- Text extraction drops hidden HTML elements, strips Unicode format characters and screens common embedded directives. These checks are heuristic: a hidden instruction can still sway relevance or evidence selection, especially with a model. The tool boundary above still holds.
- Keep traces local when running on private inputs. The published examples and competition fixtures are fictional.
