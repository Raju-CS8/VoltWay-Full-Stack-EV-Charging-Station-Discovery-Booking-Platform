"""Live updates: database notifications forwarded to signed-in browsers."""

import asyncio
import json
import logging
import threading
from collections.abc import Callable
from contextlib import suppress

import psycopg
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import make_url

from app import security
from app.config import get_settings
from app.database import get_session_factory
from app.models.user import User

CHANNEL = "app_events"
QUEUE_SIZE = 100
AUTH_TIMEOUT_SECONDS = 10
RECONNECT_SECONDS = 3
UNAUTHORIZED = 4401

logger = logging.getLogger(__name__)
router = APIRouter(tags=["live"])


class Hub:
    """The connected clients of this server process."""

    def __init__(self) -> None:
        self._clients: dict[asyncio.Queue, int] = {}

    def add(self, user_id: int) -> asyncio.Queue:
        queue: asyncio.Queue = asyncio.Queue(maxsize=QUEUE_SIZE)
        self._clients[queue] = user_id
        return queue

    def remove(self, queue: asyncio.Queue) -> None:
        self._clients.pop(queue, None)

    def publish(self, event: dict) -> None:
        for queue, user_id in list(self._clients.items()):
            if event.get("user_id") not in (None, user_id):
                continue
            # A client that has fallen far behind misses events and reloads later.
            with suppress(asyncio.QueueFull):
                queue.put_nowait(event)


hub = Hub()


def start_listener(loop: asyncio.AbstractEventLoop) -> Callable[[], None]:
    """Listen on a thread; returns a function that stops it."""
    url = make_url(str(get_settings().database_url)).set(drivername="postgresql")
    conninfo = url.render_as_string(hide_password=False)
    stop = threading.Event()

    def listen() -> None:
        while not stop.is_set():
            try:
                with psycopg.connect(conninfo, autocommit=True) as connection:
                    connection.execute(f"LISTEN {CHANNEL}")
                    while not stop.is_set():
                        for notice in connection.notifies(timeout=1.0):
                            event = json.loads(notice.payload)
                            loop.call_soon_threadsafe(hub.publish, event)
            except psycopg.Error:
                logger.exception("Live update listener lost the database; retrying")
                stop.wait(RECONNECT_SECONDS)

    thread = threading.Thread(target=listen, name="live-listener", daemon=True)
    thread.start()

    def stop_listener() -> None:
        stop.set()
        thread.join(timeout=2)

    return stop_listener


def _is_active(user_id: int) -> bool:
    with get_session_factory()() as session:
        user = session.get(User, user_id)
        return user is not None and not user.suspended


async def _authenticate(websocket: WebSocket) -> int | None:
    """The token is sent as the first message, so it never appears in a URL or log."""
    try:
        message = await asyncio.wait_for(websocket.receive_json(), AUTH_TIMEOUT_SECONDS)
        claims = security.decode_access_token(message["token"])
    except (asyncio.TimeoutError, KeyError, TypeError, ValueError, security.InvalidToken):
        return None
    active = await asyncio.to_thread(_is_active, claims.user_id)
    return claims.user_id if active else None


@router.websocket("/ws")
async def live_updates(websocket: WebSocket) -> None:
    await websocket.accept()
    try:
        user_id = await _authenticate(websocket)
    except WebSocketDisconnect:
        return
    if user_id is None:
        await websocket.close(UNAUTHORIZED)
        return

    queue = hub.add(user_id)
    queue.put_nowait({"type": "ready"})

    async def forward() -> None:
        while True:
            await websocket.send_json(await queue.get())

    async def until_closed() -> None:
        while True:
            await websocket.receive_text()

    tasks = [asyncio.create_task(forward()), asyncio.create_task(until_closed())]
    try:
        # Reconnecting after one token lifetime re-checks who the client is.
        lifetime = get_settings().access_token_ttl_minutes * 60
        done, _ = await asyncio.wait(
            tasks, timeout=lifetime, return_when=asyncio.FIRST_COMPLETED
        )
        if not done:
            await websocket.close(UNAUTHORIZED)
    finally:
        hub.remove(queue)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)