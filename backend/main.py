"""
Smart Browser Assistant — Хакатон
Агентный backend с MCP-подобными инструментами
"""

import json
import os
import re
import sys
from pathlib import Path
from typing import AsyncGenerator

import httpx
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel
from dotenv import load_dotenv

from mcp_tools import mcp, MCPToolCall
from scraper import Product, asdict

load_dotenv()

app = FastAPI(title="Smart Assistant Agent", version="3.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ========== КОНФИГУРАЦИЯ ==========

AI_PROVIDER = os.getenv("AI_PROVIDER", "openrouter").lower()
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY", "")
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "qwen/qwen-2.5-72b-instruct")
QWEN_API_KEY = os.getenv("QWEN_API_KEY", "")
QWEN_MODEL = os.getenv("QWEN_MODEL", "qwen-plus")

print(f"AI Provider: {AI_PROVIDER} | MCP Tools: {len(mcp.tools)}", file=sys.stderr)

# ========== СИСТЕМНЫЙ ПРОМПТ ==========

def _load_system_prompt() -> str:
    """Загружает системный промпт из файла или использует дефолтный"""
    prompt_path = Path(__file__).parent / "system_prompt.md"
    if prompt_path.exists():
        return prompt_path.read_text(encoding="utf-8")
    # Fallback промпт
    return """Ты — умный браузерный помощник по поиску и сравнению товаров.
Используй ТОЛЬКО данные из контекста (результаты MCP-инструментов).
НЕ придумывай товары, цены или характеристики."""

SYSTEM_PROMPT_BASE = _load_system_prompt()

# ========== АГЕНТНОЕ ПЛАНИРОВАНИЕ ==========

async def agent_plan_and_execute(query: str, history: list[dict]) -> AsyncGenerator[str, None]:
    """
    Агентный цикл:
    1. Анализирует запрос → извлекает ограничения
    2. Планирует шаги → вызывает MCP инструменты
    3. Собирает результаты → генерирует ответ
    """
    mcp.clear_log()

    # Шаг 1: Извлечение ограничений
    constraints_call = await mcp.call_tool("extract_constraints", {"query": query})
    constraints = constraints_call.result or {}

    # Шаг 2: Определение нужно ли искать новости
    topic_m = re.search(r'(Apple|NVIDIA|AMD|Intel|Samsung|ASUS|Lenovo|Microsoft|Huawei|Xiaomi|PlayStation|iPhone|RTX|Windows)', query, re.I)
    news_topic = topic_m.group(1) if topic_m else None

    # Шаг 3: Вызов search_products через MCP
    products_call = await mcp.call_tool("search_products", {"query": query, "source": "all", "limit": 5})
    products = products_call.result or []

    # Фильтрация по ограничениям
    filtered_products = []
    for p in products:
        ok = True
        if 'max_price' in constraints:
            price_s = p.get('price', '0').replace(' ', '').replace(',', '')
            price = float(price_s) if price_s.replace('.', '').isdigit() else 999999
            if price > constraints['max_price']:
                ok = False
        if ok:
            filtered_products.append(p)

    # Шаг 4: Вызов search_news через MCP (если есть тема)
    news_call = None
    if news_topic:
        news_call = await mcp.call_tool("search_news", {"topic": news_topic, "limit": 3})

    # Шаг 5: Формируем контекст для AI
    context_parts = ["=== РЕЗУЛЬТАТЫ ПОИСКА (реальные данные) ===", ""]

    if constraints:
        context_parts.append("📋 Ограничения пользователя:")
        if 'max_price' in constraints:
            context_parts.append(f"  Бюджет: до {constraints['max_price']}₽")
        if 'brands' in constraints:
            context_parts.append(f"  Бренды: {', '.join(constraints['brands'])}")
        context_parts.append("")

    if filtered_products:
        context_parts.append(f"🛒 Найдено товаров: {len(filtered_products)}")
        context_parts.append("ВСЕ цены и модели взяты из реального поиска — НЕ выдуманы:")
        context_parts.append("")
        for i, p in enumerate(filtered_products, 1):
            context_parts.append(f"  {i}. НАЗВАНИЕ: {p.get('name', '')}")
            context_parts.append(f"     ЦЕНА: {p.get('price', '?')}₽")
            if p.get('image'):
                context_parts.append(f"     ФОТО: {p['image']}")
            if p.get('description'):
                context_parts.append(f"     ОПИСАНИЕ: {p['description']}")
            if p.get('specs'):
                for k, v in p['specs'].items():
                    context_parts.append(f"     {k}: {v}")
            if p.get('url'):
                context_parts.append(f"     ССЫЛКА: {p.get('url', '')}")
            # Ссылки на другие маркетплейсы
            market_links = p.get('market_links', {})
            if market_links:
                links_str = ", ".join([f"{k.upper()}: {v}" for k, v in market_links.items()])
                context_parts.append(f"     МАРКЕТПЛЕЙСЫ: {links_str}")
            # Ссылки на официальные сайты производителей
            vendor_links = p.get('vendor_links', {})
            if vendor_links:
                vendor_str = ", ".join([f"{v}: {u}" for v, u in vendor_links.items()])
                context_parts.append(f"     ПРОИЗВОДИТЕЛИ: {vendor_str}")
            context_parts.append(f"     МАГАЗИН: {p.get('source', '').upper()}")
            context_parts.append("")
    else:
        context_parts.append("⚠️ Товары НЕ найдены. Скажи пользователю что не удалось найти конкретные модели.")
        context_parts.append("")

    if news_call and news_call.result:
        context_parts.append("📰 Новости:")
        for i, n in enumerate(news_call.result, 1):
            context_parts.append(f"  {i}. {n.get('title', '')}")
            if n.get('date'):
                context_parts.append(f"     📅 {n['date']}")
            if n.get('url'):
                context_parts.append(f"     🔗 {n['url']}")
            context_parts.append("")

    context_parts.append("=== КОНЕЦ ДАННЫХ ===")

    # Собираем текст товаров для прямой вставки
    products_text = ""
    if filtered_products:
        for i, p in enumerate(filtered_products, 1):
            specs_str = " | ".join([f"{k}: {v}" for k, v in (p.get('specs') or {}).items()])
            market_links = p.get('market_links', {})
            links_str = ""
            if market_links:
                links_str = " | Ссылки на товар: " + ", ".join([f"{k.upper()}: {v}" for k, v in market_links.items()])
            vendor_links = p.get('vendor_links', {})
            vendor_str = ""
            if vendor_links:
                vendor_str = " | Проверить актуальность: " + ", ".join([f"{v}: {u}" for v, u in vendor_links.items()])
            image_str = f" | Фото: {p.get('image', '')}" if p.get('image') else ""
            products_text += f"  • {p.get('name', '')} — {p.get('price', '?')}₽ | {specs_str}{image_str}{links_str}{vendor_str}\n"

    context = "\n".join(context_parts)

    # Шаг 6: Генерация ответа через AI — используем системный промпт из файла
    system_msg = SYSTEM_PROMPT_BASE + """

КРИТИЧЕСКИ ВАЖНО:
- Используй ТОЛЬКО товары и цены из раздела "КОНТЕКСТ" выше
- НЕ придумывай товары, цены, характеристики или новости
- Если в контексте нет товаров — скажи об этом и предложи уточнить запрос
- ВСЕ цены берутся из контекста — НЕ ИЗ СВОИХ ЗНАНИЙ
- Следуй структуре ответа из системного промпта выше

СТИЛЬ ОТВЕЕТА:
- Пиши КРАТКО — только ключевая информация
- Каждый раздел отделяй заголовком ## (например: ## 🎯 Лучшие предложения)
- Между разделами — пустая строка и ---
- Не пиши воду — только факты: цена, характеристики, ссылка
- Для КАЖДОГО товара укажи: фото, цену, 2-3 главные характеристики, ссылки на маркетплейсы
- Ссылки на маркетплейсы: DNS, OZON, WB, МЕГАМАРКЕТ — из данных контекста
- ФОТО товара вставляй как: ![Название](URL_фото)
- ⛔ ЗАПРЕЩЕНО использовать таблицы — только списки с •
- Для КАЖДОГО товара указывай ссылки на официальные сайты производителей (из данных "ПРОИЗВОДИТЕЛИ")
- Ссылки на производителей помогают проверить АКТУАЛЬНОСТЬ модели"""

    messages = [
        {"role": "system", "content": system_msg},
        {"role": "user", "content": f"""Запрос пользователя: {query}

ТВОЙ ОТВЕТ ДОЛЖЕН НАЧИНАТЬСЯ С ЗАГОЛОВКА:
## 📋 {query}

Затем следуй структуре из системного промпта.

ВОТ РЕАЛЬНЫЕ ТОВАРЫ, КОТОРЫЕ НАШЁЛ ПОИСК (ИСПОЛЬЗУЙ ТОЛЬКО ИХ):
{products_text if products_text else "⚠️ ТОВАРЫ НЕ НАЙДЕНЫ — скажи что не удалось найти"}

ВАЖНО:
- Сформируй ответ ПОЛНОСТЬЮ — НЕ обрывай на полуслове
- Раздел "🔑 Сравнение" должен быть ЗАВЕРШЁН — укажи лучший по цене, лучший по характеристикам, главное отличие
- НЕ добавляй никакие другие модели, цены или характеристики кроме тех что выше
- Для проверки актуальности — используй ссылки "Проверить актуальность" из данных выше
- Ссылки на маркетплейсы (DNS, OZON, WB) — это ссылки НА КОНКРЕТНЫЙ ТОВАР, не на страницу поиска"""}
    ]

    # Streaming
    body = {
        "model": OPENROUTER_MODEL,
        "messages": messages,
        "temperature": 0.7,
        "max_tokens": 4096,
        "stream": True
    }
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {OPENROUTER_API_KEY}",
        "HTTP-Referer": "http://localhost:8000",
        "X-Title": "Smart Browser Assistant"
    }

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            async with client.stream("POST", "https://openrouter.ai/api/v1/chat/completions", json=body, headers=headers) as resp:
                if resp.status_code != 200:
                    err = await resp.aread()
                    print(f"OpenRouter error {resp.status_code}", file=sys.stderr)
                    yield f"data: {json.dumps({'content': f'Ошибка: {resp.status_code}', 'type': 'error', 'done': True}, ensure_ascii=False)}\n\n"
                    return

                accumulated = ""
                async for line in resp.aiter_lines():
                    if not line.startswith("data: "):
                        continue
                    ds = line[6:]
                    if ds == "[DONE]":
                        break
                    try:
                        d = json.loads(ds)
                        text = d.get("choices", [{}])[0].get("delta", {}).get("content", "")
                        if text:
                            accumulated += text
                            yield f"data: {json.dumps({'content': accumulated, 'type': 'text', 'done': False}, ensure_ascii=False)}\n\n"
                    except:
                        continue
    except httpx.TimeoutException:
        yield f"data: {json.dumps({'content': 'Таймаут AI.', 'type': 'error', 'done': True}, ensure_ascii=False)}\n\n"
    except Exception as e:
        yield f"data: {json.dumps({'content': f'Ошибка: {str(e)}', 'type': 'error', 'done': True}, ensure_ascii=False)}\n\n"

    yield f"data: {json.dumps({'content': '', 'type': 'text', 'done': True}, ensure_ascii=False)}\n\n"


# ========== ENDPOINTS ==========

class StreamRequest(BaseModel):
    query: str
    timestamp: int = 0
    history: list[dict] = []


@app.post("/v1/agent/stream")
async def agent_stream(request: StreamRequest):
    """Агентный endpoint: plan → MCP tools → AI response"""
    return StreamingResponse(
        agent_plan_and_execute(request.query, request.history),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"}
    )


@app.get("/v1/mcp/tools")
async def mcp_list_tools():
    """Список MCP инструментов"""
    return {"tools": mcp.list_tools()}


@app.get("/v1/mcp/log")
async def mcp_get_log():
    """Лог вызовов MCP инструментов (трассировка агента)"""
    return {"steps": mcp.get_log()}


@app.get("/v1/mcp/log/clear")
async def mcp_clear_log():
    mcp.clear_log()
    return {"status": "cleared"}


@app.get("/v1/search/products")
async def api_search(query: str = Query(...), source: str = Query("all"), limit: int = Query(5)):
    call = await mcp.call_tool("search_products", {"query": query, "source": source, "limit": limit})
    return {"query": query, "results": call.result, "count": len(call.result or [])}


@app.get("/v1/search/news")
async def api_news(topic: str = Query(...), limit: int = Query(5)):
    call = await mcp.call_tool("search_news", {"topic": topic, "limit": limit})
    return {"topic": topic, "results": call.result, "count": len(call.result or [])}


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "provider": AI_PROVIDER,
        "mcp_tools": len(mcp.tools),
        "mcp_calls_logged": len(mcp.call_log),
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
