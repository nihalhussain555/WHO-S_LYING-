from enum import Enum


class GameMode(str, Enum):
    CLASSIC = "classic"
    UNDERCOVER = "undercover"
    DOUBLE_IMPOSTER = "double_imposter"
    TIMED_CHALLENGE = "timed_challenge"


class RoomStatus(str, Enum):
    WAITING = "waiting"
    IN_GAME = "in_game"
    FINISHED = "finished"
    CLOSED = "closed"


class GamePhase(str, Enum):
    WAITING_ROOM = "WAITING_ROOM"
    ROLE_REVEAL = "ROLE_REVEAL"
    CLUE_SUBMISSION = "CLUE_SUBMISSION"
    DISCUSSION = "DISCUSSION"
    VOTING = "VOTING"
    VOTE_RESULT = "VOTE_RESULT"
    FINAL_GUESS = "FINAL_GUESS"
    GAME_OVER = "GAME_OVER"


class RoleType(str, Enum):
    INNOCENT = "innocent"
    IMPOSTER = "imposter"
    UNDERCOVER = "undercover"


class ConnectionStatus(str, Enum):
    CONNECTED = "connected"
    DISCONNECTED = "disconnected"


class ClueSubmissionMode(str, Enum):
    SIMULTANEOUS = "simultaneous"
    TURN_BASED = "turn_based"


class TieRule(str, Enum):
    NO_ELIMINATION = "no_elimination"
    RANDOM_TIED = "random_tied"


class AIPersonality(str, Enum):
    DETECTIVE = "The Detective"
    CONFIDENT = "The Confident One"
    QUIET = "The Quiet One"
    FUNNY = "The Funny One"
    BLUFFER = "The Bluffer"
    RANDOM = "The Random One"


AVATAR_IDS = [
    "phantom",
    "fox",
    "owl",
    "raven",
    "viper",
    "wolf",
    "lynx",
    "specter",
    "cipher",
    "nova",
    "ember",
    "frost",
]

DEFAULT_SCORING = {
    "identify_imposter": 100,
    "innocent_survives": 25,
    "imposter_survives_vote": 50,
    "imposter_guesses_word": 150,
    "undercover_wins": 150,
    "correct_final_vote": 50,
    "timed_bonus": 25,
}
