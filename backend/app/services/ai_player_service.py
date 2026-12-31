import json
import secrets
from typing import Dict, List, Optional
import httpx
from app.core.config import get_settings
from app.models.domain import AIPersonality, RoleType

_rng = secrets.SystemRandom()

# Semantic association pools for rule-based AI clues (strictly never leaks the secret word!)
WORD_CLUE_BANK: Dict[str, List[str]] = {
    "pizza": ["Italian", "Slice", "Oven", "Crust", "Cheesy", "Delivery", "Round"],
    "calzone": ["Folded", "Dough", "Baked", "Stuffed", "Italian", "Golden"],
    "sushi": ["Seaweed", "Rice", "Chopsticks", "Fresh", "Bite-sized", "Wasabi"],
    "sashimi": ["Raw", "Sliced", "Ocean", "Delicate", "Chilled", "Japanese"],
    "burger": ["Grill", "Bun", "Patty", "Diner", "Stacked", "Savory"],
    "sandwich": ["Layered", "Lunch", "Bread", "Pressed", "Packed", "Deli"],
    "coffee": ["Morning", "Roasted", "Awake", "Bitter", "Mug", "Cafeteria"],
    "tea": ["Steeped", "Leaves", "Kettle", "Calm", "Aromatic", "Warm"],
    "tacos": ["Crunchy", "Shell", "Spicy", "Tuesday", "Folded", "Street"],
    "croissant": ["Flaky", "Bakery", "Butter", "French", "Breakfast", "Curved"],
    "ramen": ["Broth", "Slurp", "Noodles", "Bowl", "Steaming", "Savory"],
    "pasta": ["Sauce", "Twirl", "Boiled", "Dinner", "Wheat", "Comfort"],
    "cat": ["Whiskers", "Purr", "Pounce", "Independent", "Sofa", "Agile"],
    "tiger": ["Stripes", "Jungle", "Fierce", "Roar", "Orange", "Predator"],
    "dog": ["Loyal", "Bark", "Leash", "Fetch", "Tail", "Companion"],
    "wolf": ["Pack", "Moonlight", "Howl", "Wilderness", "Forest", "Snow"],
    "dolphin": ["Intelligent", "Splash", "Pod", "Ocean", "Echo", "Flipper"],
    "whale": ["Massive", "Deep", "Breach", "Song", "Horizon", "Ocean"],
    "penguin": ["Tuxedo", "Waddle", "Ice", "Colony", "Flightless", "Frost"],
    "eagle": ["Soar", "Talons", "Peak", "Feather", "Sharp", "Nest"],
    "inception": ["Layers", "Dream", "Spinning", "Heist", "Mind", "Time"],
    "titanic": ["Iceberg", "Voyage", "Ocean", "Ship", "Historic", "Sinking"],
    "matrix": ["Simulation", "Code", "Glasses", "Choice", "Digital", "Dodge"],
    "smartphone": ["Pocket", "Touchscreen", "Notification", "Pocket-sized", "Charger", "App"],
    "laptop": ["Hinge", "Portable", "Trackpad", "Desk", "Battery", "Work"],
    "tablet": ["Stylus", "Flat", "Swipe", "Portable", "Glass", "Touch"],
    "bluetooth": ["Wireless", "Pairing", "Short-range", "Signal", "Audio", "Connect"],
    "basketball": ["Hoop", "Bounce", "Court", "Dribble", "Tall", "Quarter"],
    "soccer": ["Pitch", "Goal", "Cleats", "Ninety", "Kick", "Pass"],
    "tennis": ["Racket", "Serve", "Court", "Bounce", "Match", "Net"],
    "badminton": ["Shuttle", "Feather", "Net", "Smash", "Indoor", "Light"],
    "japan": ["Islands", "Lantern", "Cherry", "Bullet", "Tradition", "East"],
    "paris": ["River", "Tower", "Cafe", "Art", "Boulevard", "Romance"],
    "tokyo": ["Neon", "Metro", "Crosswalk", "Skyline", "Shrine", "Bustling"],
    "apple": ["Orchard", "Minimal", "Silicon", "Crisp", "Logo", "Store"],
    "nike": ["Swoosh", "Sprint", "Sneaker", "Track", "Athlete", "Victory"],
    "chess": ["Check", "Sixty-four", "Strategy", "Knight", "Board", "Opening"],
    "minecraft": ["Blocks", "Craft", "Pickaxe", "Night", "Pixel", "Build"],
    "volcano": ["Magma", "Crater", "Ash", "Eruption", "Peak", "Heat"],
    "umbrella": ["Downpour", "Canopy", "Handle", "Fold", "Storm", "Dry"],
}

CATEGORY_BLUFF_CLUES: Dict[str, List[str]] = {
    "Food": ["Kitchen", "Flavor", "Popular", "Dinner", "Texture", "Sharing"],
    "Animals": ["Habitat", "Wild", "Instinct", "Tracks", "Movement", "Nature"],
    "Movies": ["Cinema", "Plot", "Scene", "Theater", "Iconic", "Director"],
    "Technology": ["Modern", "Digital", "Circuit", "Device", "Signal", "Update"],
    "Sports": ["Arena", "Teamwork", "Score", "Training", "Trophy", "Rival"],
    "Countries": ["Passport", "Border", "Culture", "Capital", "Map", "Journey"],
    "Cities": ["Skyline", "Street", "Traffic", "Landmark", "Nightlife", "Transit"],
    "Brands": ["Campaign", "Global", "Retail", "Signature", "Logo", "Trend"],
    "Famous personalities": ["Legacy", "Spotlight", "History", "Portrait", "Icon", "Stage"],
    "Everyday objects": ["Handy", "Daily", "Pocket", "Household", "Useful", "Routine"],
    "Games": ["Rules", "Strategy", "Winner", "Session", "Playful", "Challenge"],
    "Nature": ["Horizon", "Element", "Climate", "Outdoor", "Scenic", "Earth"],
    "Random": ["Classic", "Familiar", "Distinct", "Noticeable", "Everyday", "Memorable"],
}

PERSONALITY_CHAT_TEMPLATES = {
    AIPersonality.DETECTIVE.value: [
        "Look closely at {suspect}'s clue — it feels slightly detached from the rest.",
        "I'm comparing all clues carefully. {suspect} is playing it awfully safe.",
        "The pattern points to someone hedging their bets. Watching {suspect}.",
    ],
    AIPersonality.CONFIDENT.value: [
        "I'm 90% sure it's {suspect}. That clue gave it away instantly.",
        "Trust me on this one, {suspect} is sweating right now.",
        "No doubt about it, everyone look at {suspect}'s wording.",
    ],
    AIPersonality.QUIET.value: [
        "{suspect} feels off.",
        "Hmm. {suspect}.",
        "Not convinced by {suspect}.",
    ],
    AIPersonality.FUNNY.value: [
        "{suspect}'s clue has big 'I forgot to study for the test' energy.",
        "If {suspect} isn't the imposter, I'll eat my virtual hat.",
        "Either {suspect} is bluffing or living on another planet.",
    ],
    AIPersonality.BLUFFER.value: [
        "Wait, why is nobody questioning {suspect}? That was super vague!",
        "My clue made total sense if you think about it. {suspect} is the real diversion.",
        "I think {suspect} is trying to blend in with generic words.",
    ],
    AIPersonality.RANDOM.value: [
        "My gut says {suspect}, don't ask me why.",
        "Plot twist: what if {suspect} was bluffing the whole time?",
        "Vibes are weird around {suspect} right now.",
    ],
}


def _style_clue(clue: str, personality: Optional[str]) -> str:
    if personality == AIPersonality.QUIET.value:
        return clue.split()[0]
    if personality == AIPersonality.FUNNY.value and len(clue) < 20:
        return f"Totally {clue.lower()}" if _rng.random() < 0.25 else clue
    return clue


async def _call_llm_json(prompt: str) -> Optional[dict]:
    settings = get_settings()
    provider = (settings.ai_provider or "fallback").lower()
    api_key = (settings.ai_api_key or "").strip()
    if provider == "fallback" or not api_key:
        return None

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            if provider in ("openai", "groq"):
                base_url = (
                    "https://api.openai.com/v1/chat/completions"
                    if provider == "openai"
                    else "https://api.groq.com/openai/v1/chat/completions"
                )
                model = settings.ai_model or (
                    "gpt-4o-mini" if provider == "openai" else "llama-3.1-8b-instant"
                )
                resp = await client.post(
                    base_url,
                    headers={"Authorization": f"Bearer {api_key}"},
                    json={
                        "model": model,
                        "messages": [
                            {"role": "system", "content": "Return compact JSON only."},
                            {"role": "user", "content": prompt},
                        ],
                        "temperature": 0.7,
                        "max_tokens": 120,
                    },
                )
                if resp.status_code == 200:
                    text = resp.json()["choices"][0]["message"]["content"]
                    return json.loads(text.strip().strip("`").replace("json\n", "", 1))
            elif provider == "gemini":
                model = settings.ai_model or "gemini-2.0-flash"
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
                resp = await client.post(
                    url,
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"temperature": 0.7, "maxOutputTokens": 120},
                    },
                )
                if resp.status_code == 200:
                    text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                    return json.loads(text.strip().strip("`").replace("json\n", "", 1))
    except Exception:
        return None
    return None


async def generate_ai_clue(
    ai_player: dict,
    role: str,
    private_word: Optional[str],
    category: str,
    existing_clues: List[str],
) -> str:
    """
    Generates an AI clue strictly respecting information boundaries.
    If role == IMPOSTER, private_word MUST be None and is NEVER accessed.
    """
    personality = ai_player.get("ai_personality") or AIPersonality.DETECTIVE.value
    existing_lower = {c.lower() for c in existing_clues}

    # Optional external LLM call
    if role == RoleType.IMPOSTER.value:
        prompt = (
            f"You play a social deduction word game as '{ai_player['username']}' ({personality}). "
            f"You are the IMPOSTER in category '{category}' and DO NOT know the secret word. "
            f"Previous clues from others: {existing_clues}. "
            "Give ONE subtle 1-2 word clue that blends in without sounding absurd. "
            'Respond JSON: {"clue": "..."}'
        )
    else:
        # Innocent or Undercover only knows their own private_word
        prompt = (
            f"You play a social deduction word game as '{ai_player['username']}' ({personality}). "
            f"Your secret word in category '{category}' is '{private_word}'. "
            f"Already used clues: {existing_clues}. "
            "Give ONE subtle 1-2 word clue related to your word without saying the word itself. "
            'Respond JSON: {"clue": "..."}'
        )

    llm_data = await _call_llm_json(prompt)
    if llm_data and isinstance(llm_data.get("clue"), str):
        cand = llm_data["clue"].strip()[:40]
        if cand and cand.lower() not in existing_lower:
            if not private_word or private_word.lower() not in cand.lower():
                return cand

    # Rule-based intelligent fallback
    if role == RoleType.IMPOSTER.value:
        # Blend in using category & subtle mimicry of existing clue tone
        pool = list(CATEGORY_BLUFF_CLUES.get(category, CATEGORY_BLUFF_CLUES["Random"]))
        # Sometimes echo a broad concept if clues exist
        if existing_clues and personality == AIPersonality.BLUFFER.value:
            pool = ["Familiar", "Classic", "Everyday", "Popular"] + pool
        candidates = [c for c in pool if c.lower() not in existing_lower]
        choice = _rng.choice(candidates or ["Classic", "Familiar", "Common"])
        return _style_clue(choice, personality)

    # Innocent / Undercover knows only private_word
    word_key = (private_word or "").lower()
    bank = list(WORD_CLUE_BANK.get(word_key, []))
    if not bank:
        # Generate safe generic descriptive clues related to category without exposing word
        bank = list(CATEGORY_BLUFF_CLUES.get(category, CATEGORY_BLUFF_CLUES["Random"])) + [
            "Specific", "Recognizable", "Notable", "Distinct"
        ]
    candidates = [
        c for c in bank
        if c.lower() not in existing_lower and word_key not in c.lower()
    ]
    choice = _rng.choice(candidates or ["Distinct", "Iconic", "Relevant"])
    return _style_clue(choice, personality)


async def generate_ai_chat_message(
    ai_player: dict,
    role: str,
    private_word: Optional[str],
    clues_by_player: List[dict],
    alive_players: List[dict],
) -> Optional[str]:
    personality = ai_player.get("ai_personality") or AIPersonality.DETECTIVE.value
    others = [p for p in alive_players if p["player_id"] != ai_player["player_id"]]
    if not others:
        return None

    suspect = _choose_suspect(ai_player, role, private_word, clues_by_player, others)
    templates = PERSONALITY_CHAT_TEMPLATES.get(
        personality, PERSONALITY_CHAT_TEMPLATES[AIPersonality.DETECTIVE.value]
    )
    return _rng.choice(templates).format(suspect=suspect["username"])


def _choose_suspect(
    ai_player: dict,
    role: str,
    private_word: Optional[str],
    clues_by_player: List[dict],
    candidates: List[dict],
) -> dict:
    personality = ai_player.get("ai_personality") or AIPersonality.DETECTIVE.value
    if personality == AIPersonality.RANDOM.value and _rng.random() < 0.5:
        return _rng.choice(candidates)

    word_key = (private_word or "").lower()
    known_bank = {c.lower() for c in WORD_CLUE_BANK.get(word_key, [])}
    generic_bluffs = {c.lower() for vals in CATEGORY_BLUFF_CLUES.values() for c in vals}

    clue_map = {c.get("player_id"): (c.get("clue") or "").lower() for c in clues_by_player}

    scored: List[tuple[float, dict]] = []
    for p in candidates:
        pid = p["player_id"]
        clue = clue_map.get(pid, "")
        suspicion = _rng.uniform(0.0, 0.35)
        if not clue:
            suspicion += 0.8  # Missed clue looks suspicious!
        elif role != RoleType.IMPOSTER.value:
            if clue in generic_bluffs and clue not in known_bank:
                suspicion += 0.65
            elif known_bank and clue not in known_bank:
                suspicion += 0.35
        else:
            # Imposter deflects toward someone else
            if clue in generic_bluffs:
                suspicion += 0.3
        scored.append((suspicion, p))

    scored.sort(key=lambda item: item[0], reverse=True)
    return scored[0][1]


async def choose_ai_vote(
    ai_player: dict,
    role: str,
    private_word: Optional[str],
    clues_by_player: List[dict],
    eligible_targets: List[dict],
) -> Optional[str]:
    candidates = [p for p in eligible_targets if p["player_id"] != ai_player["player_id"]]
    if not candidates:
        return None
    suspect = _choose_suspect(ai_player, role, private_word, clues_by_player, candidates)
    return suspect["player_id"]


async def generate_ai_final_guess(category: str, clues: List[str]) -> str:
    """Imposter AI tries to deduce the secret word from observed clues."""
    clue_set = {c.lower() for c in clues}
    best_word = None
    best_overlap = 0
    for word, assoc in WORD_CLUE_BANK.items():
        overlap = len(clue_set.intersection({a.lower() for a in assoc}))
        if overlap > best_overlap:
            best_overlap = overlap
            best_word = word.title()
    if best_word:
        return best_word
    fallback_by_cat = {
        "Food": "Pizza",
        "Animals": "Cat",
        "Movies": "Inception",
        "Technology": "Smartphone",
        "Sports": "Soccer",
        "Countries": "Japan",
        "Cities": "Paris",
        "Brands": "Apple",
        "Games": "Chess",
        "Nature": "Volcano",
    }
    return fallback_by_cat.get(category, "Pizza")
