# Safety and observability

- The operator chooses the input and state paths at launch. Inputs are size-limited and read-only. Links, image sources and document scripts are never opened or executed.
- The archive uses parameterized SQL and insert-only behavior. The model does not receive database, terminal, file, browser or messaging tools. A model decision cannot choose an output path, execute a command or trigger an outbound action.
- The live feed requests Atom from a fixed arXiv hostname. The program validates the category, bounds response size, rejects XML declarations and handles empty feeds and outages. It never opens links from the feed.
- Keyword mode works offline on local inputs. `run --model` sends the selected folder material to an Ollama instance on loopback. With explicit `feed --jev`, candidate titles, abstract excerpts and selected topics go to the TypeSafe API. Jev calls are capped and the model response is limited to predefined choices.
- A developer can set `READING_INBOX_JEV_CLIENT` to a trusted local client module exposing `evaluate`. Executing that developer-supplied file is equivalent to running local code. A fresh checkout uses the included HTTPS client when this variable is absent.
- Text extraction drops several hidden HTML elements, strips Unicode formatting characters and screens common embedded directives. These checks are heuristic. A hidden instruction can still change relevance or evidence selection, especially with a model. The tool boundary remains enforced in code.
- The terminal shows live progress and the JSONL trace records timestamps, input hashes, decisions and evidence. Keep traces local when running on private inputs. The published examples and competition fixtures are fictional.
- Ctrl+C stops local processing and future archive writes. A model request has a network timeout. Server-side inference may finish after a local interruption, so the project does not claim the contest's instant kill-switch bonus.
- Deadline text is preserved with a review marker. The agent does not resolve competing authority claims or change calendars or attendance records.
