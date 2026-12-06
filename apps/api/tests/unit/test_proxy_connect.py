"""The egress proxy tries every validated address, IPv4 first."""

from __future__ import annotations

import asyncio

from leadradar.modules.netsafe.proxy import connect_any, prefer_ipv4


def test_prefer_ipv4_orders_v4_first() -> None:
    assert prefer_ipv4(["2001:db8::1", "93.184.216.34", "2001:db8::2"]) == ["93.184.216.34", "2001:db8::1", "2001:db8::2"]


def test_connect_any_falls_back_to_next_address() -> None:
    async def run() -> bytes:
        async def handle(r: asyncio.StreamReader, w: asyncio.StreamWriter) -> None:
            w.write(b"ok")
            await w.drain()
            w.close()

        server = await asyncio.start_server(handle, "127.0.0.1", 0)
        port = server.sockets[0].getsockname()[1]
        async with server:
            # Nothing listens on 127.0.0.2 (connection refused): the second address must be used.
            r, w = await connect_any(["127.0.0.2", "127.0.0.1"], port, per_address=2, total=5)
            data = await r.read(2)
            w.close()
            return data

    assert asyncio.run(run()) == b"ok"
