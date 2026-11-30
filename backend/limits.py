"""A cap on how much speech recognition a public server will pay for."""

from collections import deque


class Budget:
    # shortcut: counted in memory for one server, so a restart starts afresh; use a shared store
    # (and a spend alert on the Sarvam account) before running more than one instance.
    def __init__(self, per_minute: int, per_day: int):
        self.per_minute, self.per_day = per_minute, per_day
        self.day, self.used, self.recent = None, 0, {}

    def allow(self, client: str, now: float) -> bool:
        """Count one request for `client` unless it, or the whole day, is used up."""
        if self.day != now // 86400:
            self.day, self.used, self.recent = now // 86400, 0, {}
        times = self.recent.get(client, deque())
        while times and now - times[0] >= 60:
            times.popleft()
        # the daily cap holds even if a client fakes its address
        if self.used >= self.per_day or len(times) >= self.per_minute:
            return False
        times.append(now)
        self.recent[client] = times
        self.used += 1
        return True
