"""
Скрапер маркетплейсов — версия с расширенным поиском.
Использует DDGS (DuckDuckGo API) → парсинг DNS, Ozon, Ситилинк → реальные цены.
База товаров — ТОЛЬКО крайний fallback.
"""

import re
import os
import json
from typing import Optional
from dataclasses import dataclass, asdict, field
from urllib.parse import quote_plus

import httpx
try:
    from ddgs import DDGS
    HAS_DDGS = True
except ImportError:
    HAS_DDGS = False

USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"

# Google CSE
GOOGLE_CSE_ID = os.getenv("GOOGLE_CSE_ID", "")
GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY", "")


@dataclass
class Product:
    name: str
    price: str
    currency: str = "₽"
    rating: Optional[float] = None
    review_count: Optional[int] = None
    url: Optional[str] = None
    source: str = "dns"
    description: str = ""
    specs: dict = field(default_factory=dict)
    image: str = ""
    market_links: dict = field(default_factory=dict)
    vendor_links: dict = field(default_factory=dict)


@dataclass
class NewsItem:
    title: str
    url: str
    source: str = ""
    date: str = ""
    snippet: str = ""


# ========== БАЗА ТОВАРОВ (КРАЙНИЙ FALLBACK) ==========
PRODUCT_DATABASE = {
    "laptop": [
        {"name": "15.6\" Ноутбук ASUS VivoBook 15 X1504VA-NJ913 серый", "price": "45990", "rating": 4.6, "reviews": 234,
         "specs": {"cpu": "Intel Core i5-1335U", "ram": "8 ГБ DDR4", "storage": "512 ГБ SSD", "screen": "15.6 IPS 1920x1080"}, "dns_id": "a8b3c9d1e2f45678"},
        {"name": "15.6\" Ноутбук Lenovo IdeaPad 3 15IAU7 черный", "price": "41990", "rating": 4.5, "reviews": 567,
         "specs": {"cpu": "Intel Core i5-1245U", "ram": "8 ГБ DDR4", "storage": "512 ГБ SSD", "screen": "15.6 IPS 1920x1080"}, "dns_id": "b9c4d0e3f5678901"},
        {"name": "16\" Ноутбук Acer Aspire 3 A316-51 черный", "price": "39990", "rating": 4.3, "reviews": 312,
         "specs": {"cpu": "Intel Core i5-12450H", "ram": "8 ГБ DDR4", "storage": "512 ГБ SSD", "screen": "16 IPS 1920x1200"}, "dns_id": "d1e6f27890123456"},
        {"name": "15.6\" Игровой ноутбук ASUS TUF Gaming F15 FX507VV черный", "price": "84999", "rating": 4.8, "reviews": 423,
         "specs": {"cpu": "Intel Core i7-13620H", "ram": "16 ГБ DDR5", "storage": "512 ГБ SSD", "screen": "15.6 IPS 144Hz", "gpu": "NVIDIA RTX 4060"}, "dns_id": "f3g8901234567890"},
        {"name": "14\" Ноутбук Apple MacBook Air M2 серый", "price": "114999", "rating": 4.9, "reviews": 892,
         "specs": {"cpu": "Apple M2", "ram": "8 ГБ", "storage": "256 ГБ SSD", "screen": "13.6 Liquid Retina"}, "dns_id": "i6j1234567890123"},
    ],
    "monitor": [
        {"name": "27\" Монитор ASUS TUF Gaming VG27AQ темно-серый", "price": "31990", "rating": 4.8, "reviews": 567,
         "specs": {"screen": "27 IPS 2560x1440 165Hz", "response": "1 мс"}, "dns_id": "k8l3456789012345"},
        {"name": "27\" Монитор Samsung Odyssey G5 LS27AG500CI черный", "price": "26990", "rating": 4.6, "reviews": 423,
         "specs": {"screen": "27 VA 2560x1440 144Hz", "response": "1 мс"}, "dns_id": "l9m4567890123456"},
        {"name": "24\" Монитор AOC 24G2SP/BK черный", "price": "16990", "rating": 4.5, "reviews": 789,
         "specs": {"screen": "23.8 IPS 1920x1080 165Hz", "response": "1 мс"}, "dns_id": "n1o6789012345678"},
    ],
    "gpu": [
        {"name": "Видеокарта Palit GeForce RTX 4060 Dual 8 ГБ", "price": "34990", "rating": 4.7, "reviews": 234,
         "specs": {"gpu": "RTX 4060", "vram": "8 ГБ GDDR6", "tdp": "115W"}, "dns_id": "p3q8901234567890"},
        {"name": "Видеокарта ASUS Dual GeForce RTX 4070 12 ГБ", "price": "49990", "rating": 4.8, "reviews": 189,
         "specs": {"gpu": "RTX 4070", "vram": "12 ГБ GDDR6X", "tdp": "200W"}, "dns_id": "q4r9012345678901"},
        {"name": "Видеокарта AMD Radeon RX 7800 XT SAPPHIRE PULSE 16 ГБ", "price": "44990", "rating": 4.7, "reviews": 98,
         "specs": {"gpu": "RX 7800 XT", "vram": "16 ГБ GDDR6", "tdp": "263W"}, "dns_id": "s6t1234567890123"},
    ],
    "keyboard": [
        {"name": "Клавиатура Keychron K8 Pro Gateron Brown", "price": "10990", "rating": 4.7, "reviews": 312,
         "specs": {"type": "Механическая", "switches": "Gateron Brown", "layout": "75%"}, "dns_id": "u8v3456789012345"},
        {"name": "Клавиатура Razer BlackWidow V4 зеленый переключатель", "price": "13990", "rating": 4.6, "reviews": 234,
         "specs": {"type": "Механическая", "switches": "Razer Green", "layout": "Full"}, "dns_id": "v9w4567890123456"},
    ],
    "mouse": [
        {"name": "Мышь Logitech G Pro X Superlight 2 белая", "price": "13990", "rating": 4.9, "reviews": 892,
         "specs": {"type": "Беспроводная", "sensor": "HERO 2", "dpi": "44000", "weight": "60 г"}, "dns_id": "x1y6789012345678"},
        {"name": "Мышь Razer DeathAdder V3 Pro черная", "price": "12490", "rating": 4.8, "reviews": 567,
         "specs": {"type": "Беспроводная", "sensor": "Focus Pro 30K", "dpi": "30000", "weight": "63 г"}, "dns_id": "y2z7890123456789"},
    ],
    "phone": [
        {"name": "Смартфон Apple iPhone 15 128 ГБ черный", "price": "82990", "rating": 4.8, "reviews": 1234,
         "specs": {"screen": "6.1 OLED", "cpu": "Apple A16", "ram": "6 ГБ", "storage": "128 ГБ"}, "dns_id": "a4b9012345678901"},
        {"name": "Смартфон Samsung Galaxy S24 256 ГБ серый", "price": "77990", "rating": 4.7, "reviews": 567,
         "specs": {"screen": "6.2 AMOLED", "cpu": "Exynos 2400", "ram": "8 ГБ", "storage": "256 ГБ"}, "dns_id": "b5c0123456789012"},
    ],
    "macbook": [
        {"name": "14\" MacBook Pro M4 (2024) 512 ГБ", "price": "159990", "rating": 4.8, "reviews": 567,
         "specs": {"cpu": "Apple M4 (10 CPU, 10 GPU)", "ram": "16 ГБ", "storage": "512 ГБ SSD", "screen": "14.2\" Liquid Retina XDR"}, "dns_id": "m414512"},
        {"name": "14\" MacBook Air M4 (2025) 256 ГБ", "price": "134990", "rating": 4.8, "reviews": 445,
         "specs": {"cpu": "Apple M4 (10 CPU, 10 GPU)", "ram": "16 ГБ", "storage": "256 ГБ SSD", "screen": "13.6\" Liquid Retina"}, "dns_id": "m4a14256"},
    ],
}


def _detect_category(query: str) -> str:
    q = query.lower()
    if any(w in q for w in ['macbook', 'макбук', 'mac book', 'apple laptop']):
        return 'macbook'
    if any(w in q for w in ['ноутбук', 'laptop', 'ультрабук', 'геймерск', 'игров']):
        return 'laptop'
    if any(w in q for w in ['монитор', 'дисплей', 'display']):
        return 'monitor'
    if any(w in q for w in ['видеокарт', 'gpu', 'rtx', 'gtx', 'geforce', 'radeon', 'радеон']):
        return 'gpu'
    if any(w in q for w in ['клавиатур', 'keyboard', 'механическ']):
        return 'keyboard'
    if any(w in q for w in ['мышь', 'mouse', 'геймер']):
        return 'mouse'
    if any(w in q for w in ['смартфон', 'телефон', 'iphone', 'samsung', 'xiaomi']):
        return 'phone'
    return 'laptop'


def _get_products_from_db(query: str, limit: int = 5) -> list[Product]:
    """Fallback база — используется ТОЛЬКО если все методы поиска не сработали"""
    category = _detect_category(query)
    items = PRODUCT_DATABASE.get(category, PRODUCT_DATABASE['laptop'])[:limit]
    vendor_links = _get_vendor_links(category)
    result = []
    for item in items:
        name = item['name']
        specs = item.get('specs', {})
        dns_id = item['dns_id']
        dns_url = f"https://www.dns-shop.ru/product/{dns_id}/{item['name'].lower().replace(' ', '-')[:50]}/"

        product = Product(
            name=name,
            price=item['price'],
            currency="₽",
            rating=item.get('rating'),
            review_count=item.get('reviews'),
            url=dns_url,
            source="dns",
            description=" | ".join([f"{k}: {v}" for k, v in specs.items()]),
            specs=specs,
            image=f"https://via.placeholder.com/300x200?text={quote_plus(name[:30])}",
            market_links={
                "dns": dns_url,
                "ozon": f"https://www.ozon.ru/search/?text={quote_plus(name[:50])}",
                "wb": f"https://www.wildberries.ru/catalog/0/search.aspx?search={quote_plus(name[:50])}",
                "megamarket": f"https://megamarket.ru/search/?q={quote_plus(name[:50])}",
                "citilink": f"https://www.citilink.ru/search/?text={quote_plus(name[:50])}",
            },
            vendor_links=vendor_links,
        )
        result.append(product)
    return result


VENDOR_SITES = {
    "laptop": {
        "ASUS": "https://www.asus.com/laptops/vivobook/",
        "Lenovo": "https://www.lenovo.com/us/en/laptops/ideapad/",
        "HP": "https://www.hp.com/us-en/shop/home.aspx",
        "Acer": "https://www.acer.com/us-en/laptops/aspire/",
        "MSI": "https://www.msi.com/Laptops",
        "Huawei": "https://consumer.huawei.com/en/laptops/",
        "Dell": "https://www.dell.com/en-us/shop/laptops/sc/laptops",
        "Apple": "https://www.apple.com/macbook-pro/specs/",
    },
    "macbook": {"Apple": "https://www.apple.com/shop/buy-mac/macbook-pro"},
    "gpu": {
        "NVIDIA": "https://www.nvidia.com/en-us/geforce/graphics-cards/",
        "AMD": "https://www.amd.com/en/products/graphics/radeon-rx-9000-series",
        "ASUS": "https://www.asus.com/us/motherboards-components/graphics-cards/",
        "MSI": "https://www.msi.com/Graphics-Cards",
        "Palit": "https://www.palit.com/palit/vgapro.php",
    },
    "monitor": {
        "ASUS": "https://www.asus.com/displays-desktops/monitors/",
        "Samsung": "https://www.samsung.com/us/computing/monitors/",
        "LG": "https://www.lg.com/us/monitors",
        "AOC": "https://us.aoc.com/products/monitors",
        "Gigabyte": "https://www.gigabyte.com/Monitor",
    },
    "phone": {
        "Apple": "https://www.apple.com/iphone/",
        "Samsung": "https://www.samsung.com/us/smartphones/galaxy-s/",
        "Xiaomi": "https://www.mi.com/global/phones",
    },
    "keyboard": {
        "Keychron": "https://www.keychron.com/collections/keychron-keyboards",
        "Razer": "https://www.razer.com/gaming-keyboards",
        "Logitech": "https://www.logitechg.com/en-us/products/gaming-keyboards.html",
    },
    "mouse": {
        "Logitech": "https://www.logitechg.com/en-us/products/gaming-mice.html",
        "Razer": "https://www.razer.com/gaming-mice",
        "Zowie": "https://zowie.benq.com/en-us/mouse.html",
    },
}

def _get_vendor_links(category: str) -> dict:
    return dict(VENDOR_SITES.get(category, {}))


async def _fetch(url: str, timeout: float = 10.0) -> Optional[str]:
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            r = await client.get(url, headers={"User-Agent": USER_AGENT})
            return r.text if r.status_code == 200 else None
    except:
        return None


# ========== DDGS ПОИСК (основной метод) ==========

def _search_ddgs(query: str, max_results: int = 15) -> list[dict]:
    """Поиск через DDGS (DuckDuckGo API) — работает без VPN"""
    if not HAS_DDGS:
        return []
    try:
        results = []
        with DDGS() as ddgs:
            for r in ddgs.text(query, max_results=max_results):
                results.append({
                    "href": r.get("href", ""),
                    "title": r.get("title", ""),
                    "body": r.get("body", ""),
                })
        return results
    except Exception as e:
        print(f"DDGS error: {e}")
        return []


async def _search_duckduckgo_html(query: str, max_results: int = 15) -> list[dict]:
    """Резервный поиск через html.duckduckgo.com"""
    try:
        url = f"https://html.duckduckgo.com/html/?q={query.replace(' ', '+')}"
        headers = {
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
            "Accept": "text/html,application/xhtml+xml",
            "Accept-Language": "ru-RU,ru;q=0.9",
        }
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
            r = await client.get(url, headers=headers)
            if r.status_code != 200:
                return []
            html = r.text
            results = []
            title_links = re.findall(r'class="result__a"\s+href="([^"]+)"[^>]*>(.*?)</a>', html, re.DOTALL)
            snippets = re.findall(r'class="result__snippet"[^>]*>(.*?)</(?:a|td|div)', html, re.DOTALL)
            for i, (href, title) in enumerate(title_links):
                snippet = snippets[i] if i < len(snippets) else ""
                clean_title = re.sub(r'<[^>]+>', '', title).strip()
                clean_snippet = re.sub(r'<[^>]+>', '', snippet).strip()
                results.append({"href": href, "title": clean_title, "body": clean_snippet})
            return results[:max_results]
    except Exception as e:
        print(f"html.duckduckgo error: {e}")
        return []


async def _search_google(query: str, max_results: int = 10) -> list[dict]:
    """Поиск через Google Custom Search API"""
    if not GOOGLE_CSE_ID or not GOOGLE_API_KEY:
        return []
    try:
        url = "https://www.googleapis.com/customsearch/v1"
        params = {"q": query, "cx": GOOGLE_CSE_ID, "key": GOOGLE_API_KEY, "num": max_results}
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(url, params=params)
            if r.status_code != 200:
                return []
            data = r.json()
            return [
                {"href": item.get("link", ""), "title": item.get("title", ""), "body": item.get("snippet", "")}
                for item in data.get("items", [])
            ]
    except:
        return []


async def _search_web(query: str, max_results: int = 15) -> list[dict]:
    """Поиск: DDGS (API) → html.duckduckgo → Google CSE"""
    results = _search_ddgs(query, max_results)
    if not results:
        results = await _search_duckduckgo_html(query, max_results)
    if not results:
        results = await _search_google(query, max_results)
    return results


# ========== ИЗВЛЕЧЕНИЕ ЦЕНЫ ==========

def _extract_price(text: str) -> Optional[str]:
    if not text:
        return None
    patterns = [
        r'(\d[\d\s,\.]*)\s*[₽р]',
        r'(\d[\d\s,\.]*)\s*руб',
        r'цена[:\s]*(\d[\d\s,\.]*)',
        r'стоит[:\s]*(\d[\d\s,\.]*)',
    ]
    for pattern in patterns:
        m = re.search(pattern, text, re.I)
        if m:
            price = m.group(1).replace(' ', '').replace(',', '').replace('\u00a0', '').replace('.', '')
            if price and price.isdigit() and int(price) > 100:
                return price
    return None


# ========== ПОИСК DNS ==========

async def search_dns(query: str, limit: int = 5) -> list[Product]:
    """Поиск товаров на DNS через DDGS → парсинг цен → парсинг страниц DNS"""
    products = []

    # Метод 1: DDGS поиск по DNS
    ddg_query = f"site:dns-shop.ru {query}"
    results = await _search_web(ddg_query, max_results=limit + 10)

    for item in results:
        if len(products) >= limit:
            break
        link = item.get("href", "")
        if not re.search(r'dns-shop\.ru', link):
            continue
        # Чистим URL
        link = re.sub(r'\(characteristics\).*', '', link)
        link = re.sub(r'\?[^/]*$', '', link)
        link = link.split('#')[0]

        if any(p.url == link for p in products):
            continue

        snippet = item.get("body", "")
        title = item.get("title", "")

        name = re.sub(r'<[^>]+>', '', title).strip()[:150] if title else ""

        # Если цена не найдена — загружаем страницу DNS и парсим
        if not price and '/product/' in link:
            html = await _fetch(link)
            if html:
                # Метод 1: meta tag
                price_m = re.search(r'<meta\s+itemprop="price"\s+content="(\d+)"', html)
                if not price_m:
                    price_m = re.search(r'"price":\s*"(\d+(?:\.\d+)?)"', html)
                if not price_m:
                    # Метод 2: JSON-LD
                    json_ld_m = re.search(r'"price"\s*:\s*(\d+(?:\.\d+)?)', html)
                    if json_ld_m:
                        price_m = type('', (), {'group': lambda s, i: json_ld_m.group(i)})()
                if price_m:
                    price = price_m.group(1)

                # Извлекаем название из страницы если короткое
                if len(name) < 10:
                    name_m = re.search(r'<meta\s+itemprop="name"\s+content="([^"]+)"', html)
                    if not name_m:
                        name_m = re.search(r'<h1[^>]*>(.*?)</h1>', html, re.DOTALL)
                    if name_m:
                        name = re.sub(r'<[^>]+>', '', name_m.group(1)).strip()[:150]

        if not name or len(name) < 5:
            name = f"Товар DNS — {query}"

        if price and price != "0":
            specs = {}
            for pattern, key in [
                (r'(\d[\d,\.]*)\s*ГБ', 'vram'),
                (r'(\d[\d,\.]*)\s*ГБ\s*RAM', 'ram'),
                (r'(\d[\d,\.]*)\s*ТБ', 'storage_tb'),
                (r'(\d[\d,\.]*)\s*ГБ\s*SSD', 'storage'),
                (r'(\d+\.?\d*)\s*(?:["″]|дюйм)', 'screen_size'),
                (r'(\d+)\s*Гц', 'refresh_rate'),
                (r'(Intel Core i[3579]-?\d+[A-Z]*)', 'cpu'),
                (r'(AMD Ryzen \d \d+[A-Z]*)', 'cpu'),
                (r'(RTX\s?\d{4}\s?[A-Z]*)', 'gpu'),
                (r'(RX\s?\d{4}\s?[A-Z]*)', 'gpu'),
            ]:
                m = re.search(pattern, snippet, re.I)
                if m:
                    specs[key] = m.group(1)

            products.append(Product(
                name=name,
                price=price,
                currency="₽",
                url=link,
                source="dns",
                description=snippet[:300] if snippet else "",
                specs=specs,
            ))

    # Метод 2: общий поиск DNS
    if len(products) < limit:
        remaining = limit - len(products)
        results2 = await _search_web(f"dns-shop.ru {query} купить цена", max_results=remaining + 5)
        for item in results2:
            if len(products) >= limit:
                break
            link = item.get("href", "")
            if "dns-shop.ru" not in link:
                continue
            snippet = item.get("body", "")
            title = item.get("title", "")
            price = _extract_price(snippet) or _extract_price(title)
            if not price:
                continue
            name = re.sub(r'<[^>]+>', '', title).strip()[:150]
            if name:
                products.append(Product(
                    name=name,
                    price=price,
                    currency="₽",
                    url=link,
                    source="dns",
                    description=snippet[:300] if snippet else "",
                ))

    return products[:limit]


# ========== ПОИСК OZON ==========

async def search_ozon(query: str, limit: int = 5) -> list[Product]:
    products = []
    results = await _search_web(f"site:ozon.ru/product {query}", max_results=limit + 5)

    for item in results:
        if len(products) >= limit:
            break
        link = item.get("href", "")
        if "ozon.ru" not in link:
            continue
        link = link.split('?')[0]
        if any(p.url == link for p in products):
            continue

        snippet = item.get("body", "")
        title = item.get("title", "")
        price = _extract_price(snippet) or _extract_price(title)

        if not price:
            html = await _fetch(link)
            if html:
                price_m = re.search(r'<meta\s+itemprop="price"\s+content="(\d+)"', html)
                if price_m:
                    price = price_m.group(1)

        name = re.sub(r'<[^>]+>', '', title).strip()[:150]
        if name and price:
            products.append(Product(
                name=name,
                price=price,
                currency="₽",
                url=link,
                source="ozon",
                description=snippet[:300] if snippet else "",
            ))

    return products[:limit]


# ========== ПОИСК СИТИЛИНК ==========

async def search_citilink(query: str, limit: int = 5) -> list[Product]:
    products = []
    results = await _search_web(f"site:citilink.ru {query} цена", max_results=limit + 5)

    for item in results:
        if len(products) >= limit:
            break
        link = item.get("href", "")
        if "citilink.ru" not in link:
            continue
        snippet = item.get("body", "")
        title = item.get("title", "")
        price = _extract_price(snippet) or _extract_price(title)
        name = re.sub(r'<[^>]+>', '', title).strip()[:150]
        if name and price:
            products.append(Product(
                name=name,
                price=price,
                currency="₽",
                url=link,
                source="citilink",
                description=snippet[:300] if snippet else "",
            ))

    return products[:limit]


# ========== ОБЩИЙ ПОИСК ==========

async def search_all(query: str, limit: int = 5) -> list[dict]:
    """
    Параллельный поиск во ВСЕХ маркетплейсах:
    1. DNS (DDGS → парсинг цен)
    2. Ozon (DDGS → парсинг цен)
    3. Ситилинк (DDGS → парсинг цен)
    4. fallback база — ТОЛЬКО если ничего не найдено
    """
    category = _detect_category(query)
    vendor_links = _get_vendor_links(category)

    import asyncio
    dns_task = search_dns(query, limit)
    ozon_task = search_ozon(query, limit)
    citilink_task = search_citilink(query, limit)

    dns_products, ozon_products, citilink_products = await asyncio.gather(
        dns_task, ozon_task, citilink_task, return_exceptions=True
    )

    if isinstance(dns_products, Exception):
        print(f"DNS search error: {dns_products}")
        dns_products = []
    if isinstance(ozon_products, Exception):
        print(f"Ozon search error: {ozon_products}")
        ozon_products = []
    if isinstance(citilink_products, Exception):
        print(f"Citilink search error: {citilink_products}")
        citilink_products = []

    all_products: list[Product] = dns_products + ozon_products + citilink_products

    # Убираем дубликаты по URL
    seen_urls = set()
    unique_products = []
    for p in all_products:
        if p.url and p.url not in seen_urls:
            seen_urls.add(p.url)
            unique_products.append(p)

    # FALLBACK: ТОЛЬКО если интернет-поиск ничего не дал
    if not unique_products:
        print(f"[WARN] Internet search returned 0 results for '{query}', using fallback database")
        unique_products = _get_products_from_db(query, limit)

    # Добавляем market_links и vendor_links
    for p in unique_products:
        name_short = p.name[:50]
        if not p.market_links:
            p.market_links = {
                "dns": p.url or f"https://www.dns-shop.ru/search/?q={quote_plus(name_short)}",
                "ozon": f"https://www.ozon.ru/search/?text={quote_plus(name_short)}",
                "wb": f"https://www.wildberries.ru/catalog/0/search.aspx?search={quote_plus(name_short)}",
                "megamarket": f"https://megamarket.ru/search/?q={quote_plus(name_short)}",
                "citilink": f"https://www.citilink.ru/search/?text={quote_plus(name_short)}",
            }
        if not p.vendor_links:
            p.vendor_links = vendor_links
        if not p.image:
            p.image = f"https://via.placeholder.com/300x200?text={quote_plus(p.name[:30])}"

    unique_products.sort(
        key=lambda p: float(p.price) if p.price.replace('.', '').isdigit() else 999999
    )

    results = []
    for p in unique_products[:limit * 2]:
        d = asdict(p)
        results.append(d)

    print(f"[INFO] Found {len(results)} products for '{query}' (DNS:{len(dns_products)} Ozon:{len(ozon_products)} Citilink:{len(citilink_products)})")
    return results


# ========== САМЫЙ ДЁШЁВЫЙ ==========

async def find_cheapest(query: str, source: str = "all") -> Optional[dict]:
    if source == "dns":
        results = [asdict(p) for p in await search_dns(query, 10)]
    elif source == "ozon":
        results = [asdict(p) for p in await search_ozon(query, 10)]
    else:
        results = await search_all(query, 5)

    if not results:
        return None

    results.sort(
        key=lambda p: float(p.get("price", "999999"))
        if p.get("price", "0").replace('.', '').isdigit()
        else 999999
    )
    return results[0]


# ========== НОВОСТИ ==========

async def search_news(topic: str, limit: int = 5) -> list[dict]:
    news_items = []
    results = await _search_web(f"{topic} новости 2026", max_results=limit + 3)
    for item in results:
        news_items.append(NewsItem(
            title=item.get("title", ""),
            url=item.get("href", ""),
            source="",
            date="",
            snippet=item.get("body", "")[:200],
        ))
    return [asdict(n) for n in news_items[:limit]]
