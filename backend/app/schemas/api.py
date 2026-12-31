from datetime import datetime
from typing import Dict, List, Optional
from pydantic import BaseModel, Field, field_validator
from app.models.domain import (
    AIPersonality,
    ClueSubmissionMode,
    GameMode,
    GamePhase,
    RoomStatus,
    TieRule,
)


class RoomSettingsSchema(BaseModel):
    room_name: str = Field(default="Secret Lounge", min_length=2, max_length=40)
    max_players: int = Field(default=6, ge=2, le=10)
    imposter_count: int = Field(default=1, ge=1, le=3)
    game_mode: GameMode = GameMode.CLASSIC
    category: str = Field(default="Random", min_length=1, max_length=40)
    num_rounds: int = Field(default=3, ge=1, le=10)
    role_reveal_seconds: int = Field(default=15, ge=5, le=45)
    clue_seconds: int = Field(default=45, ge=15, le=120)
    discussion_seconds: int = Field(default=60, ge=15, le=240)
    voting_seconds: int = Field(default=35, ge=10, le=120)
    final_guess_seconds: int = Field(default=25, ge=10, le=60)
    clue_submission_mode: ClueSubmissionMode = ClueSubmissionMode.SIMULTANEOUS
    anonymous_clues: bool = False
    allow_imposter_final_guess: bool = True
    allow_ai_players: bool = True
    allow_late_joining: bool = False
    is_public: bool = False
    host_migration: bool = True
    tie_rule: TieRule = TieRule.NO_ELIMINATION


class CreateRoomRequest(BaseModel):
    host_username: str = Field(min_length=2, max_length=24)
    host_avatar: str = Field(default="phantom", min_length=1, max_length=24)
    guest_id: Optional[str] = Field(default=None, max_length=64)
    settings: RoomSettingsSchema = Field(default_factory=RoomSettingsSchema)


class JoinRoomRequest(BaseModel):
    room_code: str = Field(min_length=4, max_length=10)
    username: str = Field(min_length=2, max_length=24)
    avatar: str = Field(default="fox", min_length=1, max_length=24)
    guest_id: Optional[str] = Field(default=None, max_length=64)
    spectator: bool = False

    @field_validator("room_code")
    @classmethod
    def normalize_code(cls, v: str) -> str:
        return v.strip().upper()


class UpdatePlayerRequest(BaseModel):
    username: Optional[str] = Field(default=None, min_length=2, max_length=24)
    avatar: Optional[str] = Field(default=None, min_length=1, max_length=24)


class ReadyRequest(BaseModel):
    is_ready: bool = True


class AddAIRequest(BaseModel):
    personality: Optional[AIPersonality] = None
    username: Optional[str] = Field(default=None, min_length=2, max_length=24)


class RemovePlayerRequest(BaseModel):
    target_player_id: str


class ClueSubmitRequest(BaseModel):
    clue: str = Field(min_length=1, max_length=80)


class VoteSubmitRequest(BaseModel):
    target_player_id: str


class FinalGuessRequest(BaseModel):
    guess: str = Field(min_length=1, max_length=60)


class ChatMessageRequest(BaseModel):
    message: str = Field(min_length=1, max_length=300)


class ReactionRequest(BaseModel):
    emoji: str = Field(min_length=1, max_length=8)


class WordPairInput(BaseModel):
    normal: str = Field(min_length=1, max_length=40)
    undercover: str = Field(min_length=1, max_length=40)


class CreateCategoryRequest(BaseModel):
    name: str = Field(min_length=2, max_length=40)
    words: List[str] = Field(min_length=3, max_length=100)
    word_pairs: List[WordPairInput] = Field(default_factory=list, max_length=100)


class GuestProfileRequest(BaseModel):
    guest_id: Optional[str] = Field(default=None, max_length=64)
    username: str = Field(min_length=2, max_length=24)
    avatar: str = Field(default="phantom", min_length=1, max_length=24)


class PlayerPublicView(BaseModel):
    player_id: str
    username: str
    avatar: str
    is_ai: bool = False
    ai_personality: Optional[str] = None
    is_host: bool = False
    is_ready: bool = False
    is_spectator: bool = False
    eliminated: bool = False
    connection_status: str = "connected"
    joined_at: Optional[datetime] = None


class RoomPublicView(BaseModel):
    room_id: str
    room_code: str
    host_player_id: str
    status: RoomStatus
    settings: RoomSettingsSchema
    players: List[PlayerPublicView]
    active_game_id: Optional[str] = None
    created_at: Optional[datetime] = None


class PublicRoomSummary(BaseModel):
    room_code: str
    room_name: str
    game_mode: GameMode
    category: str
    player_count: int
    max_players: int
    status: RoomStatus


class PrivateRoleView(BaseModel):
    role: str
    secret_word: Optional[str] = None
    has_acknowledged: bool = False
    teammate_names: List[str] = Field(default_factory=list)


class CluePublicView(BaseModel):
    clue_id: str
    player_id: Optional[str] = None
    username: Optional[str] = None
    avatar: Optional[str] = None
    clue: str
    submitted_at: datetime


class ChatMessageView(BaseModel):
    message_id: str
    player_id: str
    username: str
    avatar: str
    message: str
    is_system: bool = False
    created_at: datetime


class GameStateResponse(BaseModel):
    game_id: str
    room_code: str
    game_mode: GameMode
    category: str
    phase: GamePhase
    round_number: int
    total_rounds: int
    phase_ends_at: Optional[datetime] = None
    server_time: datetime
    players: List[PlayerPublicView]
    my_role: Optional[PrivateRoleView] = None
    clues: List[CluePublicView] = Field(default_factory=list)
    clue_submitted_player_ids: List[str] = Field(default_factory=list)
    current_turn_player_id: Optional[str] = None
    voted_player_ids: List[str] = Field(default_factory=list)
    my_vote_target_id: Optional[str] = None
    eliminated_player_id: Optional[str] = None
    eliminated_player_role: Optional[str] = None
    vote_counts: Dict[str, int] = Field(default_factory=dict)
    vote_tie: bool = False
    final_guess_player_id: Optional[str] = None
    final_guess_result: Optional[dict] = None
    winner: Optional[str] = None
    winner_reason: Optional[str] = None
    messages: List[ChatMessageView] = Field(default_factory=list)
    settings: RoomSettingsSchema
