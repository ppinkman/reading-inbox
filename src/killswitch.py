"""Kill switch: stop the agent at once, including a tool call that is still running."""

import signal
import threading
import time
from datetime import datetime, timezone


class Killed(Exception):
    """Raised when the operator engages the kill switch."""


class KillSwitch:
    """Watches a STOP file in the state directory and SIGTERM/SIGINT.

    Every network tool call runs on a daemon worker thread. The main thread
    polls the switch every 100 ms while it waits, so an engaged switch
    abandons the pending call immediately instead of waiting for it to time
    out. The process then exits, which closes the call's socket. Archive
    writes check the switch first, so nothing is written after a stop.
    """

    POLL = 0.1

    def __init__(self, state):
        self.flag = state / "STOP"
        self.event = threading.Event()
        self.pending = None
        self.reason = None

    def install_signals(self):
        def handler(signum, frame):
            self.engage(f"signal {signal.Signals(signum).name}")
        signal.signal(signal.SIGTERM, handler)

    def engage(self, reason):
        if not self.event.is_set():
            self.reason = reason
            self.event.set()

    def engaged(self):
        if not self.event.is_set() and self.flag.exists():
            self.engage(f"STOP file {self.flag.name}")
        return self.event.is_set()

    def check(self):
        if self.engaged():
            raise Killed(self.reason)

    def call(self, tool, function, *args, **kwargs):
        """Run a tool call so the switch can cancel it while it is in flight."""
        self.check()
        outcome = {}

        def work():
            try:
                outcome["value"] = function(*args, **kwargs)
            except BaseException as error:  # handed back to the caller
                outcome["error"] = error

        worker = threading.Thread(target=work, name=f"tool:{tool}", daemon=True)
        self.pending = tool
        worker.start()
        try:
            while worker.is_alive():
                worker.join(self.POLL)
                if self.engaged():
                    raise Killed(self.reason)
        finally:
            if not worker.is_alive():
                self.pending = None
        if "error" in outcome:
            raise outcome["error"]
        return outcome["value"]

    def sleep(self, seconds):
        deadline = time.monotonic() + seconds
        while True:
            self.check()
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                return
            time.sleep(min(self.POLL, remaining))


def engage_stop_file(state):
    state.mkdir(parents=True, exist_ok=True)
    flag = state / "STOP"
    flag.write_text(datetime.now(timezone.utc).isoformat() + "\n", encoding="utf-8")
    return flag
