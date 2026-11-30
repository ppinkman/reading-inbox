# Reading Inbox

Reading Inbox builds a shortlist of experiments worth reproducing. It reads arXiv announcements, screens their abstracts against your research topics, deduplicates papers and writes a reading brief. Each card records why to read the paper, source evidence and what to verify before reproducing the experiment.

[Watch the three-minute Agentware demo](https://github.com/ppinkman/reading-inbox/releases/download/agentware-2026/reading-inbox-agentware-2026.mp4).

## Run a complete paper-screening example

Python 3.10+ is sufficient. From the repository root:

```sh
python agent.py feed --snapshot examples/arxiv-tool-use.atom.xml --topic "tool call can fail" --topic "tool-use policies" --state .agentware/demo
python agent.py brief --state .agentware/demo
```

The snapshot contains public arXiv descriptive metadata collected on November 28, 2026. The command runs locally with keyword screening. It archives the matching paper in SQLite and writes `brief-*.txt` and a JSONL audit log in the state directory. Run it again to see the duplicate decision. A separate fictional feed, `examples/today.atom.xml`, exercises version deduplication and hidden HTML.

## Watch arXiv

```sh
python agent.py feed --arxiv cs.AI --topic "tool call" --topic "tool-use evaluation" --watch-every 60 --state .agentware/arxiv
```

Use `--arxiv` without `--watch-every` for a single poll. The watcher checks for changed feed content at the interval you set and prints its progress. An empty announcement feed is valid. The agent uses only title and abstract metadata, and the brief links to the reviewed paper version when available.

Add `--jev` to screen keyword candidates with [TypeSafe Jev](https://docs.typesafe.ai/introduction/quickstart). Set `TYPESAFE_API_KEY` in the process environment first. This option sends candidate titles and abstracts, along with the selected topics, to the TypeSafe API. Use public materials when enabling it. The default cap is six API calls per changed feed, configurable with `--model-limit`. The agent logs model usage and labels each card with its screening method. If the model fails or reaches the call cap, it uses keyword screening for remaining candidates. The included [live-model trace](traces/jev-public-feed.jsonl) records a one-call verification.

arXiv's [feed documentation](https://info.arxiv.org/help/rss.html) describes the announcement cadence. The included snapshot uses descriptive metadata under arXiv's [CC0 policy](https://info.arxiv.org/help/api/tou.html).

## Process a folder of research material

The inbox mode handles downloaded papers' HTML pages, bibliographic exports, notes and transcripts. It can also preserve competing deadline statements for review.

```sh
python agent.py run examples --topic agent --topic evaluation
python agent.py brief
```

The command archives the fictional paper and seminar, skips the gardening note and prints the audit log path.

## Watch your own folder

Put UTF-8 `.html`, `.json`, `.md` or `.txt` files in a folder you control. Then run:

```sh
python agent.py run ./inbox --topic "research agents" --topic evaluation --watch
```

The agent scans the folder every five seconds. Press Ctrl+C to stop it. Your inputs stay in place. State defaults to `.agentware/`, and both commands accept `--state PATH` to use a separate library.

HTML is parsed as text. Markdown and plain text use their first nonblank line as a title. JSON can be one entry, an array, or an export with a top-level `items` array. Each entry needs a `title` and at least one of `abstract`, `summary`, `notes`, `description` or `year`. The optional `doi` improves deduplication. Put updated editions under distinct titles if you need both versions.

## Use a local model for the folder inbox

Run [Ollama](https://ollama.com/) on the same machine and install a local model that supports [structured output](https://docs.ollama.com/capabilities/structured-outputs). Add `--model YOUR_MODEL_NAME` to the run command. Provide a local model you control. The agent calls `127.0.0.1:11434` and falls back to keyword matching on an error. The model is optional for setup and use.

## Stop the agent (kill switch)

From another terminal:

```sh
python agent.py stop --state .agentware/arxiv
```

The running agent stops within about 0.1 s, abandons any tool call still in flight and writes nothing more. `Ctrl+C` does the same. A new run refuses to start until you clear the switch with `python agent.py resume --state .agentware/arxiv`. See [SAFETY.md](SAFETY.md) and the [kill switch trace](traces/kill-switch-demo.jsonl).

## Review a run

The terminal shows file-level decisions as they happen. Open the indicated JSONL trace to see the input hashes, notices, evidence and archive results. `python agent.py brief` reads the current library without modifying it. Use a clean `--state` directory when recording a first-run demo.

Run the regression checks with `python -m unittest discover -s tests -v`.

## Layout

The source code is in `src/` (`reading_inbox.py` for the CLI and workflow, `paper_feed.py`, `materials.py`, `killswitch.py`). The root `agent.py` is a small launcher so every command above runs from the repository root.

See [AGENT.md](AGENT.md) for the workflow, [SAFETY.md](SAFETY.md) for permissions and limitations, and [the Trap Pack results](tests/trap-pack/RESULTS.md) for the competition fixtures.
