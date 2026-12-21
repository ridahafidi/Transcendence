import math
import threading
import time
from collections import defaultdict, deque


class RateLimiter:
    """Sliding window per user. In memory, so it assumes a single worker process."""

    def __init__(self, limit: int, window: float, clock=time.monotonic):
        self.limit = limit
        self.window = window
        self.clock = clock
        self.hits: defaultdict[int, deque[float]] = defaultdict(deque)
        self.lock = threading.Lock()

    def check(self, user_id: int) -> int:
        """Record a request and return 0, or return the seconds to wait."""
        with self.lock:
            now = self.clock()
            hits = self.hits[user_id]
            while hits and now - hits[0] >= self.window:
                hits.popleft()
            if len(hits) >= self.limit:
                return max(1, math.ceil(hits[0] + self.window - now))
            hits.append(now)
            return 0
