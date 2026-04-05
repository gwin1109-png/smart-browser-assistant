"""
MCP-подобный слой инструментов для хакатона.
Имитирует Model Context Protocol — логирование вызовов, стандартизированный интерфейс.
"""

import json
import time
from typing import Any, Optional
from dataclasses import dataclass, field

from scraper import (
    search_dns, search_ozon, search_citilink, search_all,
    search_news, find_cheapest, asdict, Product
)


@dataclass
class MCPToolCall:
    id: str
    tool_name: str
    arguments: dict
    timestamp: float
    status: str = "pending"  # pending | success | error
    result: Any = None
    error: Optional[str] = None
    duration_ms: float = 0


class MCPRegistry:
    """Реестр инструментов — имитация MCP сервера"""

    def __init__(self):
        self.tools: dict[str, dict] = {}
        self.call_log: list[MCPToolCall] = []
        self.call_id = 0

    def register(self, name: str, description: str, params: list[str], handler):
        self.tools[name] = {
            "name": name,
            "description": description,
            "parameters": params,
            "handler": handler,
        }

    def list_tools(self) -> list[dict]:
        return [
            {"name": t["name"], "description": t["description"], "parameters": t["parameters"]}
            for t in self.tools.values()
        ]

    async def call_tool(self, tool_name: str, args: dict) -> MCPToolCall:
        self.call_id += 1
        call = MCPToolCall(
            id=f"call_{self.call_id}",
            tool_name=tool_name,
            arguments=args,
            timestamp=time.time(),
        )
        self.call_log.append(call)

        if tool_name not in self.tools:
            call.status = "error"
            call.error = f"Tool '{tool_name}' not found"
            call.duration_ms = 0
            return call

        start = time.time()
        try:
            handler = self.tools[tool_name]["handler"]
            result = await handler(**args)
            call.result = result
            call.status = "success"
        except Exception as e:
            call.error = str(e)
            call.status = "error"

        call.duration_ms = (time.time() - start) * 1000
        return call

    def get_log(self) -> list[dict]:
        return [
            {
                "id": c.id,
                "tool": c.tool_name,
                "args": c.arguments,
                "status": c.status,
                "result_preview": str(c.result)[:200] if c.result else None,
                "error": c.error,
                "duration_ms": round(c.duration_ms, 1),
                "timestamp": round(c.timestamp, 3),
            }
            for c in self.call_log
        ]

    def clear_log(self):
        self.call_log = []
        self.call_id = 0


# Создаём глобальный реестр
mcp = MCPRegistry()

# ========== РЕГИСТРАЦИЯ ИНСТРУМЕНТОВ ==========

async def _search_products(query: str, source: str = "all", limit: int = 5) -> list[dict]:
    """Поиск товаров на маркетплейсах"""
    if source == "dns":
        return [asdict(p) for p in await search_dns(query, limit)]
    elif source == "ozon":
        return [asdict(p) for p in await search_ozon(query, limit)]
    elif source == "citilink":
        return [asdict(p) for p in await search_citilink(query, limit)]
    return await search_all(query, limit)

async def _search_news(topic: str, limit: int = 5) -> list[dict]:
    """Поиск новостей по теме"""
    return await search_news(topic, limit)

async def _find_cheapest(query: str, source: str = "all") -> Optional[dict]:
    """Найти самый дешёвый товар"""
    return await find_cheapest(query, source)

async def _extract_constraints(query: str) -> dict:
    """Извлечь ограничения из запроса (бюджет, бренд, тип)"""
    import re
    c = {}
    q = query.lower()
    m = re.search(r'(?:до|бюджет|не\s+дороже|максимум)\s*:??\s*(\d+)\s*(?:к|тыс)?\s*(?:рубл|₽|р)?', q)
    if m:
        val = int(m.group(1))
        if 'к' in m.group() or 'тыс' in m.group() or val < 5000:
            val *= 1000
        c['max_price'] = val
    brands = re.findall(r'\b(asus|samsung|apple|lenovo|hp|acer|msi|huawei|xiaomi|sony|lg|dell)\b', q, re.I)
    if brands:
        c['brands'] = list(set(b.capitalize() for b in brands))
    return c


mcp.register(
    "search_products",
    "Поиск товаров на маркетплейсах (DNS, Ozon, Ситилинк). Возвращает название, цену, характеристики, ссылку.",
    ["query", "source", "limit"],
    _search_products
)

mcp.register(
    "search_news",
    "Поиск новостей по теме. Возвращает заголовок, дату, источник, ссылку.",
    ["topic", "limit"],
    _search_news
)

mcp.register(
    "find_cheapest",
    "Найти самый дешёвый товар по запросу.",
    ["query", "source"],
    _find_cheapest
)

mcp.register(
    "extract_constraints",
    "Извлечь ограничения из пользовательского запроса: бюджет, бренд, тип товара.",
    ["query"],
    _extract_constraints
)
