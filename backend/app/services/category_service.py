import secrets
from typing import Dict, List, Optional, Tuple
from fastapi import HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from app.core.security import generate_id, sanitize_text
from app.database.mongodb import utc_now

_rng = secrets.SystemRandom()

BUILTIN_CATEGORIES: List[dict] = [
    {
        "name": "Food",
        "is_builtin": True,
        "words": [
            "Pizza", "Sushi", "Tacos", "Croissant", "Ramen", "Burger", "Pasta",
            "Gelato", "Pancakes", "Chocolate", "Avocado", "Espresso", "Curry",
            "Dumplings", "Steak", "Donut", "Cheesecake", "Falafel",
        ],
        "word_pairs": [
            {"normal": "Pizza", "undercover": "Calzone"},
            {"normal": "Burger", "undercover": "Sandwich"},
            {"normal": "Coffee", "undercover": "Tea"},
            {"normal": "Ice Cream", "undercover": "Frozen Yogurt"},
            {"normal": "Pasta", "undercover": "Noodles"},
            {"normal": "Croissant", "undercover": "Bagel"},
            {"normal": "Sushi", "undercover": "Sashimi"},
            {"normal": "Pancakes", "undercover": "Waffles"},
        ],
    },
    {
        "name": "Animals",
        "is_builtin": True,
        "words": [
            "Cat", "Dolphin", "Penguin", "Octopus", "Elephant", "Eagle",
            "Chameleon", "Kangaroo", "Wolf", "Panda", "Flamingo", "Shark",
            "Owl", "Cheetah", "Hedgehog", "Giraffe", "Peacock", "Koala",
        ],
        "word_pairs": [
            {"normal": "Cat", "undercover": "Tiger"},
            {"normal": "Dog", "undercover": "Wolf"},
            {"normal": "Dolphin", "undercover": "Whale"},
            {"normal": "Eagle", "undercover": "Hawk"},
            {"normal": "Frog", "undercover": "Toad"},
            {"normal": "Alligator", "undercover": "Crocodile"},
            {"normal": "Butterfly", "undercover": "Moth"},
            {"normal": "Rabbit", "undercover": "Hare"},
        ],
    },
    {
        "name": "Movies",
        "is_builtin": True,
        "words": [
            "Inception", "Titanic", "Matrix", "Interstellar", "Avatar", "Gladiator",
            "Jurassic Park", "Toy Story", "The Godfather", "Parasite", "Dune",
            "Frozen", "Jaws", "Spider-Man", "Casablanca", "Spirited Away",
        ],
        "word_pairs": [
            {"normal": "Inception", "undercover": "Shutter Island"},
            {"normal": "Star Wars", "undercover": "Star Trek"},
            {"normal": "Harry Potter", "undercover": "Lord of the Rings"},
            {"normal": "Finding Nemo", "undercover": "Shark Tale"},
            {"normal": "Batman", "undercover": "Iron Man"},
            {"normal": "The Matrix", "undercover": "Blade Runner"},
        ],
    },
    {
        "name": "Technology",
        "is_builtin": True,
        "words": [
            "Smartphone", "Bluetooth", "Satellite", "Algorithm", "Firewall",
            "Keyboard", "Drone", "Virtual Reality", "Cloud", "Microchip",
            "Headphones", "Blockchain", "Webcam", "Laser", "Router", "Battery",
        ],
        "word_pairs": [
            {"normal": "Laptop", "undercover": "Tablet"},
            {"normal": "Wi-Fi", "undercover": "Bluetooth"},
            {"normal": "Keyboard", "undercover": "Typewriter"},
            {"normal": "Email", "undercover": "Text Message"},
            {"normal": "Google", "undercover": "Bing"},
            {"normal": "Smartwatch", "undercover": "Fitness Tracker"},
        ],
    },
    {
        "name": "Sports",
        "is_builtin": True,
        "words": [
            "Basketball", "Soccer", "Tennis", "Swimming", "Archery", "Boxing",
            "Surfing", "Baseball", "Golf", "Volleyball", "Fencing", "Skiing",
            "Cricket", "Marathon", "Gymnastics", "Badminton",
        ],
        "word_pairs": [
            {"normal": "Tennis", "undercover": "Badminton"},
            {"normal": "Baseball", "undercover": "Cricket"},
            {"normal": "Skiing", "undercover": "Snowboarding"},
            {"normal": "Soccer", "undercover": "Rugby"},
            {"normal": "Boxing", "undercover": "Wrestling"},
            {"normal": "Ice Hockey", "undercover": "Field Hockey"},
        ],
    },
    {
        "name": "Countries",
        "is_builtin": True,
        "words": [
            "Japan", "Brazil", "Iceland", "Egypt", "Italy", "Canada",
            "Australia", "Morocco", "Norway", "India", "Peru", "Switzerland",
            "Greece", "South Korea", "France", "Mexico",
        ],
        "word_pairs": [
            {"normal": "Japan", "undercover": "South Korea"},
            {"normal": "Spain", "undercover": "Portugal"},
            {"normal": "Australia", "undercover": "New Zealand"},
            {"normal": "Norway", "undercover": "Sweden"},
            {"normal": "Canada", "undercover": "United States"},
            {"normal": "Italy", "undercover": "Greece"},
        ],
    },
    {
        "name": "Cities",
        "is_builtin": True,
        "words": [
            "Tokyo", "Paris", "New York", "Venice", "Dubai", "London",
            "Rio de Janeiro", "Cairo", "Barcelona", "Seoul", "Sydney",
            "Amsterdam", "Istanbul", "Prague", "Singapore", "Reykjavik",
        ],
        "word_pairs": [
            {"normal": "Paris", "undercover": "Rome"},
            {"normal": "New York", "undercover": "Chicago"},
            {"normal": "Tokyo", "undercover": "Kyoto"},
            {"normal": "Dubai", "undercover": "Abu Dhabi"},
            {"normal": "London", "undercover": "Edinburgh"},
            {"normal": "Venice", "undercover": "Amsterdam"},
        ],
    },
    {
        "name": "Brands",
        "is_builtin": True,
        "words": [
            "Apple", "Nike", "Lego", "Netflix", "Spotify", "Tesla",
            "Nintendo", "Coca-Cola", "IKEA", "Adidas", "Sony", "Starbucks",
            "Google", "Ferrari", "Amazon", "Rolex",
        ],
        "word_pairs": [
            {"normal": "Nike", "undercover": "Adidas"},
            {"normal": "Coca-Cola", "undercover": "Pepsi"},
            {"normal": "Netflix", "undercover": "Disney+"},
            {"normal": "Apple", "undercover": "Samsung"},
            {"normal": "McDonald's", "undercover": "Burger King"},
            {"normal": "PlayStation", "undercover": "Xbox"},
        ],
    },
    {
        "name": "Famous personalities",
        "is_builtin": True,
        "words": [
            "Albert Einstein", "Leonardo da Vinci", "Cleopatra", "Marie Curie",
            "Nikola Tesla", "Shakespeare", "Mozart", "Michael Jordan",
            "Taylor Swift", "Elon Musk", "Serena Williams", "Frida Kahlo",
            "Charlie Chaplin", "Bruce Lee", "Beyonce", "Neil Armstrong",
        ],
        "word_pairs": [
            {"normal": "Einstein", "undercover": "Newton"},
            {"normal": "Leonardo da Vinci", "undercover": "Picasso"},
            {"normal": "Michael Jordan", "undercover": "LeBron James"},
            {"normal": "Mozart", "undercover": "Beethoven"},
            {"normal": "Sherlock Holmes", "undercover": "Hercule Poirot"},
            {"normal": "Taylor Swift", "undercover": "Ariana Grande"},
        ],
    },
    {
        "name": "Everyday objects",
        "is_builtin": True,
        "words": [
            "Umbrella", "Mirror", "Backpack", "Sunglasses", "Toothbrush",
            "Flashlight", "Compass", "Pillow", "Scissors", "Candle",
            "Watch", "Keychain", "Thermos", "Calendar", "Headset", "Wallet",
        ],
        "word_pairs": [
            {"normal": "Spoon", "undercover": "Fork"},
            {"normal": "Chair", "undercover": "Stool"},
            {"normal": "Pencil", "undercover": "Pen"},
            {"normal": "Glasses", "undercover": "Sunglasses"},
            {"normal": "Pillow", "undercover": "Cushion"},
            {"normal": "Backpack", "undercover": "Suitcase"},
        ],
    },
    {
        "name": "Games",
        "is_builtin": True,
        "words": [
            "Chess", "Minecraft", "Monopoly", "Poker", "Mario Kart",
            "Tetris", "Among Us", "Zelda", "Scrabble", "Valorant",
            "Uno", "Fortnite", "Cluedo", "Sudoku", "Pac-Man", "Rocket League",
        ],
        "word_pairs": [
            {"normal": "Chess", "undercover": "Checkers"},
            {"normal": "Minecraft", "undercover": "Terraria"},
            {"normal": "Poker", "undercover": "Blackjack"},
            {"normal": "Monopoly", "undercover": "Life"},
            {"normal": "Fortnite", "undercover": "Apex Legends"},
            {"normal": "Uno", "undercover": "Crazy Eights"},
        ],
    },
    {
        "name": "Nature",
        "is_builtin": True,
        "words": [
            "Volcano", "Waterfall", "Aurora", "Glacier", "Desert", "Rainforest",
            "Canyon", "Ocean", "Thunderstorm", "Rainbow", "Coral Reef",
            "Mountain", "Eclipse", "Geyser", "Tornado", "Meadow",
        ],
        "word_pairs": [
            {"normal": "River", "undercover": "Stream"},
            {"normal": "Ocean", "undercover": "Sea"},
            {"normal": "Volcano", "undercover": "Geyser"},
            {"normal": "Hurricane", "undercover": "Tornado"},
            {"normal": "Forest", "undercover": "Jungle"},
            {"normal": "Glacier", "undercover": "Iceberg"},
        ],
    },
]


async def seed_builtin_categories(db: AsyncIOMotorDatabase) -> None:
    now = utc_now()
    for cat in BUILTIN_CATEGORIES:
        existing = await db.word_categories.find_one({"name_lower": cat["name"].lower()})
        if not existing:
            await db.word_categories.insert_one(
                {
                    "category_id": generate_id("cat"),
                    "name": cat["name"],
                    "name_lower": cat["name"].lower(),
                    "is_builtin": True,
                    "words": cat["words"],
                    "word_pairs": cat["word_pairs"],
                    "created_at": now,
                }
            )


async def list_categories(db: AsyncIOMotorDatabase) -> List[dict]:
    cursor = db.word_categories.find({}, {"_id": 0}).sort([("is_builtin", -1), ("name", 1)])
    items = await cursor.to_list(length=200)
    if not items:
        await seed_builtin_categories(db)
        cursor = db.word_categories.find({}, {"_id": 0}).sort([("is_builtin", -1), ("name", 1)])
        items = await cursor.to_list(length=200)
    return items


async def create_custom_category(
    db: AsyncIOMotorDatabase,
    name: str,
    words: List[str],
    word_pairs: List[dict],
) -> dict:
    clean_name = sanitize_text(name, 40)
    if len(clean_name) < 2 or clean_name.lower() == "random":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid category name.",
        )

    existing = await db.word_categories.find_one({"name_lower": clean_name.lower()})
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Category '{clean_name}' already exists.",
        )

    clean_words = []
    seen = set()
    for w in words:
        cw = sanitize_text(w, 40)
        if cw and cw.lower() not in seen:
            seen.add(cw.lower())
            clean_words.append(cw)

    if len(clean_words) < 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide at least 3 unique words.",
        )

    clean_pairs = []
    seen_pairs = set()
    for pair in word_pairs:
        normal = sanitize_text(pair.get("normal", ""), 40)
        undercover = sanitize_text(pair.get("undercover", ""), 40)
        if not normal or not undercover or normal.lower() == undercover.lower():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Undercover word pairs must contain two distinct non-empty words.",
            )
        key = (normal.lower(), undercover.lower())
        if key not in seen_pairs:
            seen_pairs.add(key)
            clean_pairs.append({"normal": normal, "undercover": undercover})

    doc = {
        "category_id": generate_id("cat"),
        "name": clean_name,
        "name_lower": clean_name.lower(),
        "is_builtin": False,
        "words": clean_words,
        "word_pairs": clean_pairs,
        "created_at": utc_now(),
    }
    await db.word_categories.insert_one(doc)
    doc.pop("_id", None)
    return doc


async def pick_word_for_round(
    db: AsyncIOMotorDatabase,
    category_name: str,
    undercover_mode: bool = False,
    used_words: Optional[List[str]] = None,
) -> Tuple[str, Optional[dict], str]:
    """Selects (secret_word, word_pair_dict_or_none, resolved_category_name)."""
    categories = await list_categories(db)
    used_lower = {w.lower() for w in (used_words or [])}

    chosen_cat = None
    if category_name and category_name.lower() != "random":
        for cat in categories:
            if cat["name_lower"] == category_name.lower():
                chosen_cat = cat
                break

    if chosen_cat is None:
        if undercover_mode:
            candidates = [c for c in categories if c.get("word_pairs")]
            chosen_cat = _rng.choice(candidates or categories)
        else:
            chosen_cat = _rng.choice(categories)

    if undercover_mode:
        pairs = chosen_cat.get("word_pairs") or []
        if not pairs:
            # Fallback to any category with word pairs
            all_pairs_cats = [c for c in categories if c.get("word_pairs")]
            if all_pairs_cats:
                chosen_cat = _rng.choice(all_pairs_cats)
                pairs = chosen_cat["word_pairs"]
        if pairs:
            fresh_pairs = [p for p in pairs if p["normal"].lower() not in used_lower]
            pair = _rng.choice(fresh_pairs or pairs)
            if _rng.random() < 0.5:
                pair = {"normal": pair["undercover"], "undercover": pair["normal"]}
            return pair["normal"], pair, chosen_cat["name"]

    words = chosen_cat.get("words") or ["Mystery"]
    fresh_words = [w for w in words if w.lower() not in used_lower]
    word = _rng.choice(fresh_words or words)
    return word, None, chosen_cat["name"]
